const crypto = require("crypto");
const admin = require("firebase-admin");
const { getDb, setCors } = require("./_lib/firebase");

const ADMIN_EMAILS = ["antosfery@gmail.com"];

function normalizePhone(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("62")) return "0" + d.slice(2);
  if (d.startsWith("8")) return "0" + d;
  return d;
}

function hashPin(phone, pin) {
  return crypto.createHash("sha256").update(`ssf-loyalty:${phone}:${String(pin).trim()}`).digest("hex");
}

async function verifyAdmin(req) {
  const m = String(req.headers?.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) throw Object.assign(new Error("Token Admin tidak ditemukan."), { statusCode: 401 });
  getDb();
  const decoded = await admin.auth().verifyIdToken(m[1].trim());
  if (!ADMIN_EMAILS.includes(String(decoded.email || "").toLowerCase())) {
    throw Object.assign(new Error("Khusus Admin."), { statusCode: 403 });
  }
  return decoded;
}

function publicCardView(docId, data) {
  const stamps = Number(data.stamps || 0);
  const target = Math.max(1, Number(data.target_stamps || 5));
  const rewardsAvailable = Number(data.rewards_available || 0);
  const discountPct = Number(data.reward_discount_percent || 10);
  return {
    phone: docId,
    name: data.name || "Pelanggan",
    stamps,
    target_stamps: target,
    total_stamps_lifetime: Number(data.total_stamps_lifetime || stamps),
    rewards_available: rewardsAvailable,
    rewards_redeemed: Number(data.rewards_redeemed || 0),
    reward_discount_percent: discountPct,
    updated_at: data.updated_at || ""
  };
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const db = getDb();
    const col = db.collection("loyalty_cards");
    const action = String(req.query?.action || "").trim().toLowerCase();

    // PUBLIC: Cek Kartu Stempel pakai Nomor Telepon + PIN Kartu
    if (req.method === "POST" && (action === "check" || action === "verify_reward")) {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const phone = normalizePhone(body.phone);
      const pin = String(body.pin || "").trim();

      if (phone.length < 9 || phone.length > 15) {
        return res.status(400).json({ error: "Masukkan Nomor HP yang valid (9–15 digit)." });
      }
      if (!/^\d{4,6}$/.test(pin)) {
        return res.status(400).json({ error: "PIN kartu harus 4–6 digit angka." });
      }

      const snap = await col.doc(phone).get();
      if (!snap.exists) {
        return res.status(404).json({
          error: "Kartu Stempel belum terdaftar untuk nomor HP ini. Hubungi Admin lapangan untuk pembuatan kartu gratis!"
        });
      }

      const data = snap.data() || {};
      if (data.pin_hash !== hashPin(phone, pin)) {
        return res.status(401).json({ error: "PIN kartu salah. Silakan cek kembali atau minta Admin reset PIN." });
      }

      const card = publicCardView(phone, data);
      if (action === "verify_reward" && card.rewards_available <= 0) {
        return res.status(400).json({
          error: `Stempel Anda saat ini ${card.stamps}/${card.target_stamps}. Kumpulkan sampai penuh untuk klaim diskon ${card.reward_discount_percent}%!`
        });
      }

      return res.status(200).json({ ok: true, card });
    }

    // ADMIN ONLY di bawah ini
    await verifyAdmin(req);

    if (req.method === "GET") {
      const snap = await col.get();
      const cards = [];
      snap.forEach((doc) => cards.push(publicCardView(doc.id, doc.data() || {})));
      cards.sort((a, b) => {
        if (b.rewards_available !== a.rewards_available) return b.rewards_available - a.rewards_available;
        return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
      });
      return res.status(200).json({ ok: true, cards });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const op = String(body.op || "create").toLowerCase();
      const phone = normalizePhone(body.phone);
      if (phone.length < 9 || phone.length > 15) {
        return res.status(400).json({ error: "Nomor HP harus 9–15 digit." });
      }

      const ref = col.doc(phone);
      const nowIso = new Date().toISOString();

      if (op === "delete") {
        await ref.delete();
        return res.status(200).json({ ok: true, deleted: phone });
      }

      if (op === "create" || op === "update_pin") {
        const name = String(body.name || "").trim();
        const pin = String(body.pin || "").trim();
        const target = Math.max(2, Math.min(20, Number(body.target_stamps || 5)));
        const discountPct = Math.max(1, Math.min(50, Number(body.reward_discount_percent || 10)));

        const existing = await ref.get();
        if (op === "create" && !existing.exists) {
          if (name.length < 2) return res.status(400).json({ error: "Nama pemilik kartu wajib diisi." });
          if (!/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: "PIN kartu wajib 4–6 digit angka." });
          const payload = {
            phone,
            name,
            pin_hash: hashPin(phone, pin),
            stamps: Math.max(0, Number(body.initial_stamps || 0)),
            target_stamps: target,
            total_stamps_lifetime: Math.max(0, Number(body.initial_stamps || 0)),
            rewards_available: 0,
            rewards_redeemed: 0,
            reward_discount_percent: discountPct,
            created_at: nowIso,
            updated_at: nowIso
          };
          if (payload.stamps >= payload.target_stamps) {
            const earned = Math.floor(payload.stamps / payload.target_stamps);
            payload.rewards_available += earned;
            payload.stamps = payload.stamps % payload.target_stamps;
          }
          await ref.set(payload);
          return res.status(200).json({ ok: true, card: publicCardView(phone, payload) });
        }

        // Update nama / PIN / target
        if (!existing.exists) return res.status(404).json({ error: "Kartu tidak ditemukan." });
        const patch = { updated_at: nowIso };
        if (name.length >= 2) patch.name = name;
        if (pin) {
          if (!/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: "PIN baru harus 4–6 digit angka." });
          patch.pin_hash = hashPin(phone, pin);
        }
        if (body.target_stamps) patch.target_stamps = target;
        if (body.reward_discount_percent) patch.reward_discount_percent = discountPct;
        await ref.set(patch, { merge: true });
        const updated = (await ref.get()).data() || {};
        return res.status(200).json({ ok: true, card: publicCardView(phone, updated) });
      }

      if (op === "stamp") {
        const delta = Number(body.delta || 1);
        const result = await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) throw Object.assign(new Error("Kartu stempel tidak ditemukan."), { statusCode: 404 });
          const d = snap.data() || {};
          const target = Math.max(1, Number(d.target_stamps || 5));
          let stamps = Math.max(0, Number(d.stamps || 0) + delta);
          let rewards = Number(d.rewards_available || 0);
          let lifetime = Number(d.total_stamps_lifetime || 0) + (delta > 0 ? delta : 0);

          if (stamps >= target) {
            const earned = Math.floor(stamps / target);
            rewards += earned;
            stamps = stamps % target;
          }

          const updated = {
            ...d,
            stamps,
            rewards_available: rewards,
            total_stamps_lifetime: lifetime,
            updated_at: nowIso
          };
          tx.set(ref, updated, { merge: true });
          return updated;
        });
        return res.status(200).json({ ok: true, card: publicCardView(phone, result) });
      }

      if (op === "redeem") {
        const result = await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) throw Object.assign(new Error("Kartu stempel tidak ditemukan."), { statusCode: 404 });
          const d = snap.data() || {};
          const rewards = Number(d.rewards_available || 0);
          if (rewards <= 0) {
            throw Object.assign(new Error("Belum ada reward Diskon 10% yang siap ditukar."), { statusCode: 400 });
          }
          const updated = {
            ...d,
            rewards_available: rewards - 1,
            rewards_redeemed: Number(d.rewards_redeemed || 0) + 1,
            last_redeemed_at: nowIso,
            updated_at: nowIso
          };
          tx.set(ref, updated, { merge: true });
          return updated;
        });
        return res.status(200).json({ ok: true, card: publicCardView(phone, result) });
      }

      return res.status(400).json({ error: "Operasi tidak dikenal." });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error("loyalty api error:", err);
    return res.status(code).json({ error: err.message || "Gagal memproses kartu stempel." });
  }
};
