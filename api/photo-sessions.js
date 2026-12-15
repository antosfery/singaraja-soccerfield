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
    updated_at: data.updated_at || ""
  };
}

async function listVideosInDriveSession(token, folderId, apiKey) {
  try {
    // Cek subfolder (misal 'slomo', 'slowmo', 'video') DAN video langsung di folder sesi secara paralel
    const subParams = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'`,
      fields: "files(id,name)",
      pageSize: "10",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      key: apiKey
    });
    const rootVidParams = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false and mimeType contains 'video/'`,
      fields: "files(id,name,mimeType,size)",
      orderBy: "name",
      pageSize: "40",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      key: apiKey
    });
    const [subResp, rootVidResp] = await Promise.all([
      fetch(`https://www.googleapis.com/drive/v3/files?${subParams.toString()}`),
      fetch(`https://www.googleapis.com/drive/v3/files?${rootVidParams.toString()}`)
    ]);
    const subJson = subResp.ok ? await subResp.json().catch(() => ({})) : {};
    const rootVidJson = rootVidResp.ok ? await rootVidResp.json().catch(() => ({})) : {};

    const allRaw = [...(rootVidJson.files || [])];
    const subFolders = (subJson.files || []).filter((f) => /slomo|slow|video|reel|clip/i.test(f.name || ""));
    for (const sf of subFolders.slice(0, 3)) {
      const p = new URLSearchParams({
        q: `'${sf.id}' in parents and trashed = false and mimeType contains 'video/'`,
        fields: "files(id,name,mimeType,size)",
        orderBy: "name",
        pageSize: "40",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
        key: apiKey
      });
      const r = await fetch(`https://www.googleapis.com/drive/v3/files?${p.toString()}`);
      if (r.ok) {
        const j = await r.json().catch(() => ({}));
        for (const v of (j.files || [])) allRaw.push(v);
      }
    }

    const seen = new Set();
    const videos = [];
    for (const v of allRaw) {
      if (!v.id || seen.has(v.id)) continue;
      seen.add(v.id);
      videos.push({
        id: v.id,
        name: v.name || "slomo.mp4",
        mimeType: v.mimeType || "video/mp4",
        size: Number(v.size || 0),
        sig: signPhotoFile(token, v.id),
        thumb: `https://lh3.googleusercontent.com/d/${encodeURIComponent(v.id)}=w520`,
        download_url: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(v.id)}`
      });
    }
    return videos;
  } catch {
    return [];
  }
}

async function handleDriveListFiles(token, sessionData, pageToken, res) {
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
  const params = new URLSearchParams({
    q,
    fields: "nextPageToken,files(id,name,mimeType,size)",
    orderBy: "name",
    pageSize: "36",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
    key: apiKey
  });
  if (pageToken) params.set("pageToken", pageToken);

  const [gResp, videos] = await Promise.all([
    fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`),
    pageToken ? Promise.resolve(null) : listVideosInDriveSession(token, folderId, apiKey)
  ]);
  const gJson = await gResp.json().catch(() => ({}));
  if (!gResp.ok) {
    const msg = gJson?.error?.message || `Google Drive API error (${gResp.status})`;
    return res.status(502).json({ ok: false, error: msg });
  }

  const files = (gJson.files || []).map((f) => ({
    id: f.id,
    name: f.name || "foto.jpg",
    sig: signPhotoFile(token, f.id),
    thumb: `https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w520`
  }));

  res.setHeader("Cache-Control", "public, max-age=120");
  return res.status(200).json({
    ok: true,
    files,
    videos: videos !== null ? videos : undefined,
    nextPageToken: gJson.nextPageToken || null
  });
}

async function handleDriveProxyVideo(req, token, sessionData, fileId, sig, res) {
  const apiKey = String(process.env.GOOGLE_DRIVE_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: "GOOGLE_DRIVE_API_KEY belum dikonfigurasi." });
  }
  if (!/^[a-zA-Z0-9_-]{10,90}$/.test(fileId)) {
    return res.status(400).json({ ok: false, error: "ID video tidak valid." });
  }
  if (!verifyPhotoFileSig(token, fileId, sig)) {
    return res.status(403).json({ ok: false, error: "Akses video tidak valid untuk sesi privat ini." });
  }

  // Streaming chunked 2 MB per request: bebas limit Google Drive preview player & aman di bawah batas 4.5 MB Vercel!
  const MAX_CHUNK = 2 * 1024 * 1024;
  const rawRange = String(req.headers?.range || "");
  let start = 0;
  let end = MAX_CHUNK - 1;
  const m = rawRange.match(/bytes=(\d+)-(\d*)/i);
  if (m) {
    start = Math.max(0, parseInt(m[1], 10) || 0);
    if (m[2]) {
      const reqEnd = parseInt(m[2], 10);
      end = Math.min(reqEnd, start + MAX_CHUNK - 1);
    } else {
      end = start + MAX_CHUNK - 1;
    }
  }

  const driveMediaUrl =
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}` +
    `?alt=media&acknowledgeAbuse=true&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;

  const vResp = await fetch(driveMediaUrl, {
    headers: { Range: `bytes=${start}-${end}` },
    redirect: "follow"
  });

  if (!vResp.ok && vResp.status !== 206) {
    return res.status(vResp.status === 416 ? 416 : 502).json({
      ok: false,
      error: `Gagal memuat stream video (${vResp.status}).`
    });
  }

  const buf = Buffer.from(await vResp.arrayBuffer());
  const ct = vResp.headers.get("content-type") || "video/mp4";
  const contentRange = vResp.headers.get("content-range");

  res.setHeader("Content-Type", ct.startsWith("video/") ? ct : "video/mp4");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Length", String(buf.length));
  res.setHeader("Cache-Control", "public, max-age=3600");
  if (contentRange) {
    res.setHeader("Content-Range", contentRange);
    return res.status(206).send(buf);
  }
  return res.status(vResp.status === 206 ? 206 : 200).send(buf);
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

  // Hemat 95% bandwidth Vercel: ambil resolusi tajam 2048px siap IG (~400-600 KB) dari CDN Google, fallback ke alt=media
  let imgResp = await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w2048`, {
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
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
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

      if (action === "list_files" || action === "proxy_image" || action === "proxy_video") {
        if (pubSession.status !== "ready" || !pubSession.drive_url) {
          return res.status(403).json({ ok: false, error: "Foto masih dalam proses upload (belum 100%)." });
        }
        if (action === "list_files") {
          const pageToken = String(req.query?.pageToken || "").trim();
          return await handleDriveListFiles(publicToken, rawData, pageToken, res);
        }
        const fileId = String(req.query?.fileId || "").trim();
        const sig = String(req.query?.sig || "").trim();
        if (action === "proxy_video") {
          return await handleDriveProxyVideo(req, publicToken, rawData, fileId, sig, res);
        }
        return await handleDriveProxyImage(publicToken, rawData, fileId, sig, res);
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
