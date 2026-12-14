const admin = require("firebase-admin");
const { getDb, setCors } = require("./_lib/firebase");

const ADMIN_EMAILS = ["antosfery@gmail.com"];
const MEMBER_DOMAIN = "member.singarajasoccerfield.my.id";

function parseMemberDisplayName(rawDisplayName, email) {
  let username = "";
  let phone = "";
  let displayName = "";
  if (rawDisplayName) {
    try {
      const parsed = JSON.parse(rawDisplayName);
      if (parsed && typeof parsed === "object") {
        username = String(parsed.u || "").trim();
        phone = String(parsed.p || "").trim();
        displayName = String(parsed.n || "").trim();
      }
    } catch {
      displayName = String(rawDisplayName).trim();
    }
  }
  if (!username && email) {
    username = String(email).split("@")[0].replace(/^u_/, "");
  }
  return {
    username: username || "member",
    display_name: displayName || username || "member",
    phone
  };
}

function normalizePhoneDigits(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("62")) return "0" + d.slice(2);
  if (d.startsWith("8")) return "0" + d;
  return d;
}

async function verifyAdminToken(req) {
  const authHeader = String(req.headers?.authorization || "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw Object.assign(new Error("Token autentikasi Admin tidak ditemukan."), { statusCode: 401 });
  }
  // Ensure firebase-admin app initialized
  getDb();
  const decoded = await admin.auth().verifyIdToken(match[1].trim());
  const email = String(decoded.email || "").toLowerCase();
  if (!ADMIN_EMAILS.includes(email)) {
    throw Object.assign(new Error("Akses ditolak: khusus Admin."), { statusCode: 403 });
  }
  return decoded;
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    await verifyAdminToken(req);
    const db = getDb();

    if (req.method === "GET") {
      // Ambil semua akun Member dari Firebase Auth + gabungkan dengan data Firestore `members`
      const [authList, fsSnap] = await Promise.all([
        admin.auth().listUsers(1000),
        db.collection("members").get()
      ]);

      const fsMap = {};
      fsSnap.forEach((doc) => {
        fsMap[doc.id] = doc.data() || {};
      });

      const members = [];
      for (const u of authList.users) {
        const email = String(u.email || "").toLowerCase();
        if (!email.endsWith("@" + MEMBER_DOMAIN)) continue;

        const fromAuth = parseMemberDisplayName(u.displayName, email);
        const fromFs = fsMap[u.uid] || {};

        const username = String(fromFs.username || fromAuth.username).trim();
        const displayName = String(fromFs.display_name || fromAuth.display_name || username).trim();
        const phone = String(fromFs.phone || fromAuth.phone || "").trim();
        const memberType = fromFs.member_type === "special" ? "special" : "regular";

        members.push({
          uid: u.uid,
          username,
          display_name: displayName,
          phone,
          member_type: memberType,
          created_at: fromFs.created_at || (u.metadata?.creationTime ? new Date(u.metadata.creationTime).toISOString() : ""),
          updated_at: fromFs.updated_at || ""
        });
      }

      // Urutkan: Member Special di atas, lalu berdasarkan nama/username
      members.sort((a, b) => {
        if (a.member_type !== b.member_type) return a.member_type === "special" ? -1 : 1;
        return (a.display_name || a.username).localeCompare(b.display_name || b.username, "id");
      });

      return res.status(200).json({ ok: true, members });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const op = String(body.op || "update").toLowerCase();
      const uid = String(body.uid || "").trim();

      if (!uid) {
        return res.status(400).json({ error: "UID member wajib diisi." });
      }

      const authUser = await admin.auth().getUser(uid);
      const email = String(authUser.email || "").toLowerCase();
      if (!email.endsWith("@" + MEMBER_DOMAIN)) {
        return res.status(400).json({ error: "Akun ini bukan akun Member." });
      }

      // Reset password akun Member oleh Admin
      if (op === "reset_password") {
        const newPassword = String(body.new_password || "");
        if (newPassword.length < 6 || newPassword.length > 64) {
          return res.status(400).json({ error: "Password baru harus 6–64 karakter." });
        }
        await admin.auth().updateUser(uid, { password: newPassword });
        return res.status(200).json({ ok: true, uid, reset: true });
      }

      const displayName = String(body.display_name || "").trim();
      const phoneRaw = String(body.phone || "").trim();
      const memberType = body.member_type === "special" ? "special" : "regular";

      if (displayName.length < 2 || displayName.length > 60) {
        return res.status(400).json({ error: "Nama member harus 2–60 karakter." });
      }

      const parsed = parseMemberDisplayName(authUser.displayName, email);
      const phoneClean = phoneRaw ? normalizePhoneDigits(phoneRaw) : parsed.phone;
      const nowIso = new Date().toISOString();

      // 1) Update Firebase Auth displayName agar instan & sinkron
      await admin.auth().updateUser(uid, {
        displayName: JSON.stringify({
          u: parsed.username,
          p: phoneClean,
          n: displayName
        })
      });

      // 2) Update Firestore `members/{uid}` & phone lookup
      const batch = db.batch();
      batch.set(db.collection("members").doc(uid), {
        uid,
        username: parsed.username,
        display_name: displayName,
        phone: phoneClean,
        member_type: memberType,
        role: "member",
        updated_at: nowIso,
        updated_by: "admin"
      }, { merge: true });

      if (phoneClean) {
        batch.set(db.collection("member_phone_lookup").doc(phoneClean), {
          username: parsed.username,
          updated_at: nowIso
        }, { merge: true });
      }
      await batch.commit();

      return res.status(200).json({
        ok: true,
        member: {
          uid,
          username: parsed.username,
          display_name: displayName,
          phone: phoneClean,
          member_type: memberType,
          updated_at: nowIso
        }
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error("admin-members error:", err);
    return res.status(code).json({ error: err.message || "Gagal memproses data member." });
  }
};
