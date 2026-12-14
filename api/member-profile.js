const admin = require("firebase-admin");
const { getDb, setCors } = require("./_lib/firebase");

const MEMBER_DOMAIN = "member.singarajasoccerfield.my.id";

function parseDisplayName(raw, email) {
  let username = "";
  let phone = "";
  let displayName = "";
  if (raw) {
    try {
      const p = JSON.parse(raw);
      if (p && typeof p === "object") {
        username = String(p.u || "").trim();
        phone = String(p.p || "").trim();
        displayName = String(p.n || "").trim();
      }
    } catch {
      displayName = String(raw).trim();
    }
  }
  if (!username && email) {
    username = String(email).split("@")[0].replace(/^u_/, "");
  }
  return { username: username || "member", display_name: displayName || username || "member", phone };
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const authHeader = String(req.headers?.authorization || "");
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({ error: "Token login Member tidak ditemukan." });
    }

    const db = getDb();
    const decoded = await admin.auth().verifyIdToken(match[1].trim());
    const email = String(decoded.email || "").toLowerCase();
    if (!email.endsWith("@" + MEMBER_DOMAIN)) {
      return res.status(403).json({ error: "Akun bukan Member." });
    }

    // POST: Member mengganti passwordnya sendiri
    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const newPassword = String(body.new_password || "");
      if (newPassword.length < 6 || newPassword.length > 64) {
        return res.status(400).json({ error: "Password baru minimal 6 karakter." });
      }
      await admin.auth().updateUser(decoded.uid, { password: newPassword });
      return res.status(200).json({ ok: true, updated: true });
    }

    const [authUser, fsSnap] = await Promise.all([
      admin.auth().getUser(decoded.uid),
      db.collection("members").doc(decoded.uid).get()
    ]);

    const fromAuth = parseDisplayName(authUser.displayName, email);
    const fromFs = fsSnap.exists ? (fsSnap.data() || {}) : {};

    return res.status(200).json({
      ok: true,
      profile: {
        uid: decoded.uid,
        username: String(fromFs.username || fromAuth.username).trim(),
        display_name: String(fromFs.display_name || fromAuth.display_name || fromAuth.username).trim(),
        phone: String(fromFs.phone || fromAuth.phone || "").trim(),
        member_type: fromFs.member_type === "special" ? "special" : "regular"
      }
    });
  } catch (err) {
    console.error("member-profile error:", err);
    return res.status(401).json({ error: err.message || "Gagal memuat profil member." });
  }
};
