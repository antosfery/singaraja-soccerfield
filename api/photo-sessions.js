const crypto = require("crypto");
const admin = require("firebase-admin");
const { getDb, setCors } = require("./_lib/firebase");

const ADMIN_EMAILS = ["antosfery@gmail.com"];

async function verifyAdminOrBot(req) {
  const expectedKey = String(process.env.SYNC_SECRET || "").trim();
  const headerKey = String(req.headers?.["x-sync-key"] || "").trim();
  if (expectedKey && headerKey && headerKey === expectedKey) {
    return { email: "auto_sdcard_bot@local", isBot: true };
  }
  const m = String(req.headers?.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) throw Object.assign(new Error("Token Admin tidak ditemukan."), { statusCode: 401 });
  getDb();
  const decoded = await admin.auth().verifyIdToken(m[1].trim());
  if (!ADMIN_EMAILS.includes(String(decoded.email || "").toLowerCase())) {
    throw Object.assign(new Error("Khusus Admin."), { statusCode: 403 });
  }
  return decoded;
}

function generateSecureToken() {
  return "ssf_" + crypto.randomBytes(8).toString("hex");
}

function sanitizePublicSession(token, data) {
  const progress = Math.max(0, Math.min(100, Math.round(Number(data.progress || 0))));
  const isReady = data.status === "ready" && progress >= 100 && Boolean(data.drive_url);
  return {
    token,
    date: data.date || "",
    time_range: data.time_range || "",
    customer_name: data.customer_name || "",
    status: isReady ? "ready" : "uploading",
    progress: isReady ? 100 : Math.min(99, progress),
    uploaded_count: Number(data.uploaded_count || 0),
    total_files: Number(data.total_files || 0),
    note: data.note || "",
    // Privasi & proteksi 100%: URL Google Drive HANYA dikirim server jika upload benar-benar 100% selesai!
    drive_url: isReady ? String(data.drive_url) : null,
    updated_at: data.updated_at || ""
  };
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const db = getDb();
    const col = db.collection("photo_sessions");

    // 1) PUBLIC (PRIVATE LINK ONLY): GET /api/photo-sessions?token=ssf_xxxx
    //    Hanya mengembalikan 1 sesi milik token tersebut — foto jam lain TIDAK PERNAH muncul!
    const publicToken = String(req.query?.token || "").trim();
    if (req.method === "GET" && publicToken) {
      if (!/^[a-zA-Z0-9_-]{8,40}$/.test(publicToken)) {
        return res.status(400).json({ error: "Link foto tidak valid." });
      }
      const snap = await col.doc(publicToken).get();
      if (!snap.exists) {
        return res.status(404).json({ error: "Link foto tidak ditemukan atau sudah dihapus Admin." });
      }
      return res.status(200).json({
        ok: true,
        session: sanitizePublicSession(publicToken, snap.data() || {})
      });
    }

    // 2) ADMIN / BOT ONLY di bawah ini
    await verifyAdminOrBot(req);

    if (req.method === "GET") {
      const snap = await col.get();
      const sessions = [];
      snap.forEach((doc) => {
        const d = doc.data() || {};
        sessions.push({
          token: doc.id,
          ...d
        });
      });
      sessions.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
      return res.status(200).json({ ok: true, sessions });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const op = String(body.op || "create").toLowerCase();
      const nowIso = new Date().toISOString();

      if (op === "delete") {
        const token = String(body.token || "").trim();
        if (!token) return res.status(400).json({ error: "Token wajib diisi." });
        await col.doc(token).delete();
        return res.status(200).json({ ok: true, deleted: token });
      }

      if (op === "update_progress") {
        const token = String(body.token || "").trim();
        if (!token) return res.status(400).json({ error: "Token wajib diisi." });
        const snap = await col.doc(token).get();
        if (!snap.exists) return res.status(404).json({ error: "Sesi foto tidak ditemukan." });
        const existing = snap.data() || {};

        const nextDriveUrl =
          body.drive_url !== undefined && String(body.drive_url).trim()
            ? String(body.drive_url).trim()
            : String(existing.drive_url || "").trim();

        const rawProgress = body.progress !== undefined ? Number(body.progress) : Number(existing.progress || 0);
        const progress = Math.max(0, Math.min(100, Math.round(rawProgress)));
        let status = body.status === "ready" || progress >= 100 ? "ready" : "uploading";
        if (status === "ready" && !/^https?:\/\//i.test(nextDriveUrl)) {
          return res.status(400).json({ error: "Link Google Drive harus diisi sebelum membuka sesi ke 100%." });
        }

        const patch = {
          progress: status === "ready" ? 100 : Math.min(99, progress),
          status,
          updated_at: nowIso
        };
        if (body.uploaded_count !== undefined) patch.uploaded_count = Math.max(0, Number(body.uploaded_count || 0));
        if (body.total_files !== undefined) patch.total_files = Math.max(0, Number(body.total_files || 0));
        if (body.note !== undefined) patch.note = String(body.note || "").trim();
        if (body.customer_name !== undefined) patch.customer_name = String(body.customer_name || "").trim();
        if (body.customer_phone !== undefined) patch.customer_phone = String(body.customer_phone || "").trim();
        if (nextDriveUrl && /^https?:\/\//i.test(nextDriveUrl)) {
          patch.drive_url = nextDriveUrl;
        }
        await col.doc(token).set(patch, { merge: true });
        const updated = { token, ...(await col.doc(token).get()).data() };
        return res.status(200).json({ ok: true, session: updated });
      }

      // Create sesi foto baru (drive_url boleh kosong dulu saat status=uploading — diisi otomatis oleh bot/admin!)
      const dateStr = String(body.date || "").trim();
      const timeRange = String(body.time_range || "").trim();
      const customerName = String(body.customer_name || "").trim();
      const customerPhone = String(body.customer_phone || "").trim();
      const driveUrl = String(body.drive_url || "").trim();
      const totalFiles = Math.max(0, Number(body.total_files || 0));
      const initialProgress = Math.max(0, Math.min(100, Math.round(Number(body.progress || 0))));
      const status = body.status === "ready" || initialProgress >= 100 ? "ready" : "uploading";
      const note = String(body.note || "").trim();
      const folderName = String(body.folder_name || "").trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return res.status(400).json({ error: "Tanggal sesi wajib diisi (YYYY-MM-DD)." });
      }
      if (!timeRange) {
        return res.status(400).json({ error: "Jam main wajib diisi (contoh: 20:00 - 21:00)." });
      }
      if (driveUrl && !/^https?:\/\//i.test(driveUrl)) {
        return res.status(400).json({ error: "Link Google Drive harus diawali https://..." });
      }
      if (status === "ready" && !driveUrl) {
        return res.status(400).json({ error: "Link Google Drive wajib diisi jika status langsung 100% Siap." });
      }

      const token = generateSecureToken();
      const payload = {
        token,
        date: dateStr,
        time_range: timeRange,
        customer_name: customerName,
        customer_phone: customerPhone,
        drive_url: driveUrl,
        folder_name: folderName,
        status,
        progress: status === "ready" ? 100 : Math.min(99, initialProgress),
        uploaded_count: status === "ready" ? totalFiles : 0,
        total_files: totalFiles,
        note,
        created_at: nowIso,
        updated_at: nowIso
      };

      await col.doc(token).set(payload);
      return res.status(200).json({ ok: true, session: payload });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error("photo-sessions api error:", err);
    return res.status(code).json({ error: err.message || "Gagal memproses sesi foto." });
  }
};
