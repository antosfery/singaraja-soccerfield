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

function extractStartHourFromRange(timeRange) {
  const m = String(timeRange || "").match(/(\d{1,2})\s*[:.]\s*\d{2}/) || String(timeRange || "").match(/\b(\d{1,2})\b/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  return Number.isInteger(h) && h >= 0 && h <= 23 ? String(h).padStart(2, "0") : null;
}

async function lookupBookingContactForSlot(db, dateStr, timeRange) {
  const hh = extractStartHourFromRange(timeRange);
  if (!hh || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return { name: "", phone: "" };
  const slotId = `${dateStr}_${hh}:00`;
  try {
    const [upSnap, manSnap] = await Promise.all([
      db.collection("upcoming_bookings").doc(slotId).get(),
      db.collection("manual_closures").doc(slotId).get()
    ]);
    if (upSnap.exists) {
      const u = upSnap.data() || {};
      const phone = String(u.handphone || "").trim();
      const name = String(u.fullname || "").trim();
      if (phone || name) return { name, phone };
    }
    if (manSnap.exists) {
      const m = manSnap.data() || {};
      const phone = String(m.no_wa || "").trim();
      const name = String(m.nama_booking || "").trim();
      if (phone || name) return { name, phone };
    }
  } catch (e) {
    console.warn("lookupBookingContactForSlot:", e.message);
  }
  return { name: "", phone: "" };
}

function generateSecureToken() {
  return "ssf_" + crypto.randomBytes(8).toString("hex");
}

function signPhotoFile(token, fileId) {
  const secret = String(process.env.SYNC_SECRET || process.env.GOOGLE_DRIVE_API_KEY || "ssf-photo-sig-v1");
  return crypto.createHmac("sha256", secret).update(`${token}:${fileId}`).digest("hex").slice(0, 20);
}

function verifyPhotoFileSig(token, fileId, sig) {
  if (!sig || typeof sig !== "string") return false;
  const expected = signPhotoFile(token, fileId);
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function extractDriveFolderId(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  const m1 = s.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m2) return m2[1];
  return "";
}

function sanitizePublicSession(token, data) {
  const progress = Math.max(0, Math.min(100, Math.round(Number(data.progress || 0))));
  const isReady = data.status === "ready" && progress >= 100 && Boolean(data.drive_url);
  const hasFolderId = Boolean(extractDriveFolderId(data.drive_url));
  const hasDriveKey = Boolean(String(process.env.GOOGLE_DRIVE_API_KEY || "").trim());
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
    drive_gallery_enabled: isReady && hasFolderId && hasDriveKey,
    has_folder_id: isReady && hasFolderId,
    face_indexed_count: Number(data.face_indexed_count || 0),
    updated_at: data.updated_at || ""
  };
}

async function handleDriveListFiles(token, sessionData, pageToken, loadAll, res) {
  const apiKey = String(process.env.GOOGLE_DRIVE_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(200).json({
      ok: false,
      needs_api_key: true,
      error: "GOOGLE_DRIVE_API_KEY belum dipasang di Vercel (galeri otomatis Drive akan aktif begitu API Key diisi)."
    });
  }
  const folderId = extractDriveFolderId(sessionData.drive_url);
  if (!folderId) {
    return res.status(400).json({ ok: false, error: "URL Google Drive bukan folder yang valid." });
  }

  const q = `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`;
  const allFiles = [];
  let curPageToken = pageToken || "";
  let nextPageToken = null;
  const maxPages = loadAll ? 6 : 1; // all=1 bisa ambil hingga ~600 foto untuk index wajah cepat!

  for (let p = 0; p < maxPages; p++) {
    const params = new URLSearchParams({
      q,
      fields: "nextPageToken,files(id,name,mimeType,size)",
      orderBy: "name",
      pageSize: loadAll ? "100" : "36",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      key: apiKey
    });
    if (curPageToken) params.set("pageToken", curPageToken);

    const gResp = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
    const gJson = await gResp.json().catch(() => ({}));
    if (!gResp.ok) {
      const msg = gJson?.error?.message || `Google Drive API error (${gResp.status})`;
      return res.status(502).json({ ok: false, error: msg });
    }
    for (const f of (gJson.files || [])) {
      allFiles.push({
        id: f.id,
        name: f.name || "foto.jpg",
        sig: signPhotoFile(token, f.id),
        thumb: `https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w520`
      });
    }
    nextPageToken = gJson.nextPageToken || null;
    if (!nextPageToken) break;
    curPageToken = nextPageToken;
  }

  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=300");
  return res.status(200).json({
    ok: true,
    files: allFiles,
    nextPageToken
  });
}

async function handleDriveProxyImage(token, sessionData, fileId, sig, res) {
  const apiKey = String(process.env.GOOGLE_DRIVE_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: "GOOGLE_DRIVE_API_KEY belum dikonfigurasi." });
  }
  if (!/^[a-zA-Z0-9_-]{10,90}$/.test(fileId)) {
    return res.status(400).json({ ok: false, error: "ID file tidak valid." });
  }
  const folderId = extractDriveFolderId(sessionData.drive_url);
  if (!folderId) {
    return res.status(400).json({ ok: false, error: "Folder sesi tidak valid." });
  }

  // KEAMANAN PRIVAT: Verifikasi tanda tangan kriptografis HMAC yang diterbitkan list_files khusus folder sesi ini!
  if (!verifyPhotoFileSig(token, fileId, sig)) {
    return res.status(403).json({ ok: false, error: "Akses foto tidak valid untuk sesi privat ini." });
  }

  // Resolusi Ultra-HD 3840px (~1.2-1.8 MB): tetap tajam bening bahkan setelah di-crop vertikal 9:16 Story!
  let imgResp = await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w3840`, {
    redirect: "follow"
  });
  if (!imgResp.ok) {
    imgResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`,
      { redirect: "follow" }
    );
  }
  if (!imgResp.ok) {
    return res.status(502).json({ ok: false, error: "Gagal mengambil gambar dari Google Drive." });
  }

  const arrBuf = await imgResp.arrayBuffer();
  const buf = Buffer.from(arrBuf);
  const ct = imgResp.headers.get("content-type") || "image/jpeg";
  res.setHeader("Content-Type", ct);
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
  return res.status(200).send(buf);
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
      const rawData = snap.data() || {};
      const pubSession = sanitizePublicSession(publicToken, rawData);
      const action = String(req.query?.action || "").trim().toLowerCase();

      if (action === "list_files" || action === "proxy_image" || action === "face_index") {
        if (pubSession.status !== "ready" || !pubSession.drive_url) {
          return res.status(403).json({ ok: false, error: "Foto masih dalam proses upload (belum 100%)." });
        }
        if (action === "list_files") {
          const pageToken = String(req.query?.pageToken || "").trim();
          const loadAll = String(req.query?.all || "") === "1";
          return await handleDriveListFiles(publicToken, rawData, pageToken, loadAll, res);
        }
        if (action === "face_index") {
          const idxSnap = await col.doc(publicToken).collection("extra").doc("face_index").get();
          res.setHeader("Cache-Control", "public, max-age=120, s-maxage=3600, stale-while-revalidate=600");
          if (!idxSnap.exists) {
            return res.status(200).json({ ok: true, indexed: false, faces: [] });
          }
          const idxData = idxSnap.data() || {};
          return res.status(200).json({
            ok: true,
            indexed: true,
            total_photos: Number(idxData.total_photos || 0),
            total_faces: Number(idxData.total_faces || 0),
            updated_at: idxData.updated_at || "",
            faces: Array.isArray(idxData.faces) ? idxData.faces : []
          });
        }
        const fileId = String(req.query?.fileId || "").trim();
        const sig = String(req.query?.sig || "").trim();
        return await handleDriveProxyImage(publicToken, rawData, fileId, sig, res);
      }

      // Edge CDN cache: 100 HP polling bersamaan hanya = 1 Firestore read tiap 5 detik!
      if (pubSession.status === "ready") {
        res.setHeader("Cache-Control", "public, max-age=15, s-maxage=60, stale-while-revalidate=120");
      } else {
        res.setHeader("Cache-Control", "public, max-age=0, s-maxage=5, stale-while-revalidate=5");
      }
      return res.status(200).json({
        ok: true,
        session: pubSession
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
        try { await col.doc(token).collection("extra").doc("face_index").delete(); } catch {}
        await col.doc(token).delete();
        return res.status(200).json({ ok: true, deleted: token });
      }

      if (op === "save_face_index") {
        const token = String(body.token || "").trim();
        if (!token) return res.status(400).json({ error: "Token wajib diisi." });
        const snap = await col.doc(token).get();
        if (!snap.exists) return res.status(404).json({ error: "Sesi foto tidak ditemukan." });
        const rawFaces = Array.isArray(body.faces) ? body.faces : [];
        // Batasi maksimal 2500 vektor wajah terkompresi (~450 KB -> aman di bawah limit 1 MB dokumen Firestore!)
        const cleanFaces = rawFaces.slice(0, 2500).map((f) => ({
          id: String(f.id || ""),
          n: String(f.n || f.name || "foto.jpg").slice(0, 80),
          v: String(f.v || "")
        })).filter((f) => f.id && f.v);

        const totalPhotos = Math.max(0, Number(body.total_photos || 0));
        await col.doc(token).collection("extra").doc("face_index").set({
          model: "face-api-128-int8",
          updated_at: nowIso,
          total_photos: totalPhotos,
          total_faces: cleanFaces.length,
          faces: cleanFaces
        });
        await col.doc(token).set({
          face_indexed_count: cleanFaces.length,
          face_indexed_photos: totalPhotos,
          updated_at: nowIso
        }, { merge: true });
        return res.status(200).json({
          ok: true,
          token,
          total_photos: totalPhotos,
          total_faces: cleanFaces.length
        });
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
      let customerName = String(body.customer_name || "").trim();
      let customerPhone = String(body.customer_phone || "").trim();
      if (!customerPhone || !customerName) {
        const autoContact = await lookupBookingContactForSlot(db, dateStr, timeRange);
        if (!customerName && autoContact.name) customerName = autoContact.name;
        if (!customerPhone && autoContact.phone) customerPhone = autoContact.phone;
      }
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
