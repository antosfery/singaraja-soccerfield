const admin = require("firebase-admin");
const { getDb, setCors } = require("./_lib/firebase");

const ADMIN_EMAILS = ["antosfery@gmail.com"];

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

function getTodayWitaStr() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const y = now.getUTCFullYear();
  const mo = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

function computeVoucherDiscount(v, subtotal) {
  const sub = Math.max(0, Number(subtotal || 0));
  if (v.type === "percent") {
    const pct = Math.max(0, Math.min(100, Number(v.value || 0)));
    let disc = Math.round((sub * pct) / 100);
    const maxDisc = Number(v.max_discount || 0);
    if (maxDisc > 0 && disc > maxDisc) disc = maxDisc;
    return { discountAmount: Math.min(sub, disc), benefitText: `Diskon ${pct}%` };
  }
  if (v.type === "fixed") {
    const amt = Math.max(0, Number(v.value || 0));
    return {
      discountAmount: Math.min(sub, amt),
      benefitText: `Potongan Rp ${amt.toLocaleString("id-ID")}`
    };
  }
  return {
    discountAmount: 0,
    benefitText: String(v.custom_benefit || v.title || "Promo Khusus").trim()
  };
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const db = getDb();
    const col = db.collection("vouchers");
    const action = String(req.query?.action || "").trim().toLowerCase();

    // PUBLIC: Validasi & hitung diskon voucher di keranjang
    if (req.method === "POST" && action === "validate") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const code = String(body.code || "").trim().toUpperCase().replace(/\s+/g, "");
      const subtotal = Number(body.subtotal || 0);
      if (!code) return res.status(400).json({ error: "Masukkan kode promo / voucher." });

      const snap = await col.doc(code).get();
      if (!snap.exists) {
        return res.status(404).json({ error: `Kode voucher "${code}" tidak ditemukan.` });
      }
      const v = snap.data() || {};
      if (!v.active) {
        return res.status(400).json({ error: `Voucher "${code}" sedang tidak aktif.` });
      }
      const today = getTodayWitaStr();
      if (v.valid_until && v.valid_until < today) {
        return res.status(400).json({ error: `Voucher "${code}" sudah kedaluwarsa (${v.valid_until}).` });
      }
      if (Number(v.max_uses || 0) > 0 && Number(v.used_count || 0) >= Number(v.max_uses)) {
        return res.status(400).json({ error: `Kuota voucher "${code}" sudah habis.` });
      }
      if (Number(v.min_spend || 0) > 0 && subtotal < Number(v.min_spend)) {
        return res.status(400).json({
          error: `Minimal transaksi untuk voucher ini adalah Rp ${Number(v.min_spend).toLocaleString("id-ID")}.`
        });
      }

      const { discountAmount, benefitText } = computeVoucherDiscount(v, subtotal);
      return res.status(200).json({
        ok: true,
        voucher: {
          code: v.code,
          title: v.title || v.code,
          type: v.type,
          value: Number(v.value || 0),
          custom_benefit: v.custom_benefit || "",
          discount_amount: discountAmount,
          benefit_text: benefitText,
          final_total: Math.max(0, subtotal - discountAmount)
        }
      });
    }

    // PUBLIC: Daftar promo aktif ringkas (opsional ditampilkan di web)
    if (req.method === "GET" && action === "public") {
      const snap = await col.where("active", "==", true).get();
      const today = getTodayWitaStr();
      const items = [];
      snap.forEach((doc) => {
        const v = doc.data() || {};
        if (v.valid_until && v.valid_until < today) return;
        if (Number(v.max_uses || 0) > 0 && Number(v.used_count || 0) >= Number(v.max_uses)) return;
        items.push({
          code: v.code,
          title: v.title,
          type: v.type,
          value: Number(v.value || 0),
          custom_benefit: v.custom_benefit || "",
          min_spend: Number(v.min_spend || 0),
          valid_until: v.valid_until || ""
        });
      });
      return res.status(200).json({ ok: true, vouchers: items });
    }

    // ADMIN ONLY di bawah ini
    await verifyAdmin(req);

    if (req.method === "GET") {
      const snap = await col.get();
      const vouchers = [];
      snap.forEach((doc) => vouchers.push({ id: doc.id, ...doc.data() }));
      vouchers.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
      return res.status(200).json({ ok: true, vouchers });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const op = String(body.op || "upsert").toLowerCase();

      if (op === "delete") {
        const code = String(body.code || "").trim().toUpperCase();
        if (!code) return res.status(400).json({ error: "Kode voucher wajib diisi." });
        await col.doc(code).delete();
        return res.status(200).json({ ok: true, deleted: code });
      }

      if (op === "toggle") {
        const code = String(body.code || "").trim().toUpperCase();
        if (!code) return res.status(400).json({ error: "Kode voucher wajib diisi." });
        await col.doc(code).set({ active: Boolean(body.active), updated_at: new Date().toISOString() }, { merge: true });
        return res.status(200).json({ ok: true, code, active: Boolean(body.active) });
      }

      const code = String(body.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      const title = String(body.title || "").trim();
      const type = ["percent", "fixed", "custom"].includes(body.type) ? body.type : "percent";
      const value = Math.max(0, Number(body.value || 0));
      const maxDiscount = Math.max(0, Number(body.max_discount || 0));
      const minSpend = Math.max(0, Number(body.min_spend || 0));
      const maxUses = Math.max(0, Number(body.max_uses || 0));
      const validUntil = String(body.valid_until || "").trim();
      const customBenefit = String(body.custom_benefit || "").trim();

      if (code.length < 3 || code.length > 24) {
        return res.status(400).json({ error: "Kode voucher 3–24 karakter (huruf/angka tanpa spasi)." });
      }
      if (type === "percent" && (value <= 0 || value > 100)) {
        return res.status(400).json({ error: "Nilai diskon persen harus antara 1–100%." });
      }
      if (type === "fixed" && value <= 0) {
        return res.status(400).json({ error: "Nominal potongan harga harus lebih dari Rp 0." });
      }
      if (type === "custom" && !customBenefit) {
        return res.status(400).json({ error: "Isi keterangan promo lainnya (misal: Gratis 1 Dus Air Mineral)." });
      }

      const nowIso = new Date().toISOString();
      const existing = await col.doc(code).get();
      const payload = {
        code,
        title: title || code,
        type,
        value,
        max_discount: maxDiscount,
        min_spend: minSpend,
        max_uses: maxUses,
        valid_until: /^\d{4}-\d{2}-\d{2}$/.test(validUntil) ? validUntil : "",
        custom_benefit: customBenefit,
        active: body.active !== false,
        used_count: existing.exists ? Number((existing.data() || {}).used_count || 0) : 0,
        created_at: existing.exists ? (existing.data().created_at || nowIso) : nowIso,
        updated_at: nowIso
      };

      await col.doc(code).set(payload, { merge: true });
      return res.status(200).json({ ok: true, voucher: payload });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error("vouchers api error:", err);
    return res.status(code).json({ error: err.message || "Gagal memproses voucher." });
  }
};
