const {
  getDb,
  isProductionDoku,
  getDokuBaseUrl,
  buildDokuPostHeaders,
  calculateAdminFee,
  calculateSlotsPricing,
  setCors,
  pad2
} = require("./_lib/firebase");

const DEFAULT_VA_CHANNELS = [
  "VIRTUAL_ACCOUNT_BCA",
  "VIRTUAL_ACCOUNT_BANK_MANDIRI",
  "VIRTUAL_ACCOUNT_BRI",
  "VIRTUAL_ACCOUNT_BNI",
  "VIRTUAL_ACCOUNT_BANK_PERMATA",
  "VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI",
  "VIRTUAL_ACCOUNT_BANK_CIMB",
  "VIRTUAL_ACCOUNT_BANK_DANAMON",
  "VIRTUAL_ACCOUNT_DOKU",
  "VIRTUAL_ACCOUNT_BTN",
  "VIRTUAL_ACCOUNT_BNC",
  "VIRTUAL_ACCOUNT_Sinarmas",
  "VIRTUAL_ACCOUNT_BSS",
  "VIRTUAL_ACCOUNT_BJB"
];

function getAllowedMethodTypes(paymentMethod) {
  if (paymentMethod === "qris") return ["QRIS"];
  const envChannels = (process.env.DOKU_VA_CHANNELS || "").trim();
  if (envChannels) {
    return envChannels.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return DEFAULT_VA_CHANNELS;
}

function normalizePhoneForDoku(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "62" + digits.slice(1);
  if (!digits.startsWith("62")) digits = "62" + digits;
  return digits.slice(0, 15);
}

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const nama = String(body.nama || "").trim();
    const noHp = String(body.no_hp || "").replace(/[^\d+]/g, "").trim();
    const paymentMethod = String(body.payment_method || "va").toLowerCase() === "qris" ? "qris" : "va";

    // Dukung multi-tanggal `slots: [{ date, hour }]` maupun format lama `{ date, hours: [...] }`
    let rawSlots = [];
    if (Array.isArray(body.slots) && body.slots.length) {
      rawSlots = body.slots.map((s) => ({
        date: String(s.date || "").trim(),
        hour: Number(s.hour)
      }));
    } else if (body.date && Array.isArray(body.hours)) {
      const d = String(body.date).trim();
      rawSlots = body.hours.map((h) => ({ date: d, hour: Number(h) }));
    }

    const slotMap = new Map();
    for (const s of rawSlots) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) continue;
      if (!Number.isInteger(s.hour) || s.hour < 6 || s.hour > 23) continue;
      const time = `${pad2(s.hour)}:00`;
      const slot_id = `${s.date}_${time}`;
      slotMap.set(slot_id, { date: s.date, hour: s.hour, time, slot_id });
    }
    const slots = [...slotMap.values()].sort((a, b) => a.slot_id.localeCompare(b.slot_id));

    if (!slots.length || slots.length > 8) {
      return res.status(400).json({ error: "Pilih minimal 1 jam (maksimal 8 jam per transaksi)." });
    }
    if (nama.length < 2) {
      return res.status(400).json({ error: "Nama / Nama Tim wajib diisi." });
    }
    if (noHp.replace(/\D/g, "").length < 8) {
      return res.status(400).json({ error: "Nomor HP/WA tidak valid." });
    }

    const db = getDb();
    const nowMs = Date.now();
    const expiryMinutes = 15;
    const expiresAtMs = nowMs + expiryMinutes * 60 * 1000;
    const expiresAtIso = new Date(expiresAtMs).toISOString();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const firstSlot = slots[0];
    const orderId = `SSF-${firstSlot.date.replace(/-/g, "")}-${pad2(firstSlot.hour)}00-${rand}`;

    const { totalAmount, dpAmount, remainingAmount } = calculateSlotsPricing(slots);
    const adminFee = calculateAdminFee(dpAmount, paymentMethod);
    const grossAmount = dpAmount + adminFee;

    // 1) Kunci slot secara ATOMIK (anti-bentrok terhadap GoSport Upcoming, Tutup Manual, & Hold pelanggan lain)
    await db.runTransaction(async (tx) => {
      for (const s of slots) {
        const upRef = db.collection("upcoming_bookings").doc(s.slot_id);
        const manRef = db.collection("manual_closures").doc(s.slot_id);
        const holdRef = db.collection("payment_holds").doc(s.slot_id);

        const [upSnap, manSnap, holdSnap] = await Promise.all([
          tx.get(upRef),
          tx.get(manRef),
          tx.get(holdRef)
        ]);

        if (upSnap.exists) {
          throw Object.assign(new Error(`Jadwal ${s.date} jam ${s.time} sudah dibooking (GoSport).`), { statusCode: 409 });
        }
        if (manSnap.exists) {
          throw Object.assign(new Error(`Jadwal ${s.date} jam ${s.time} sudah terisi / ditutup.`), { statusCode: 409 });
        }
        if (holdSnap.exists) {
          const holdData = holdSnap.data() || {};
          if (Number(holdData.expires_at_ms || 0) > nowMs) {
            throw Object.assign(
              new Error(`Jadwal ${s.date} jam ${s.time} sedang dalam proses pembayaran pelanggan lain. Coba lagi beberapa menit lagi.`),
              { statusCode: 409 }
            );
          }
        }
      }

      for (const s of slots) {
        tx.set(db.collection("payment_holds").doc(s.slot_id), {
          slot_id: s.slot_id,
          date: s.date,
          time: s.time,
          order_id: orderId,
          expires_at_ms: expiresAtMs,
          expires_at: expiresAtIso,
          created_at: new Date(nowMs).toISOString()
        });
      }
    });

    // 2) Buat transaksi di DOKU Checkout API v1 (POST /checkout/v1/payment)
    const siteOrigin = (process.env.PUBLIC_SITE_URL || "https://singarajasoccerfield.my.id").replace(/\/+$/, "");
    const methodLabel = paymentMethod === "qris" ? "QRIS" : "Virtual Account";
    const slotSummary = slots.map((s) => `${s.date} ${s.time}`).join(", ").slice(0, 70);
    const dokuPhone = normalizePhoneForDoku(noHp);
    const safeEmail = `${dokuPhone}@booking.singarajasoccerfield.my.id`;

    const buildPayload = (includeMethodFilter) => {
      const p = {
        order: {
          amount: grossAmount,
          invoice_number: orderId,
          currency: "IDR",
          callback_url: `${siteOrigin}/?paid_order=${encodeURIComponent(orderId)}`,
          callback_url_cancel: `${siteOrigin}/`,
          auto_redirect: true,
          disable_retry_payment: false,
          line_items: [
            {
              id: `DP50-${firstSlot.date}`,
              name: `DP 50% Mini Soccer (${slotSummary})`.slice(0, 95),
              quantity: 1,
              price: dpAmount
            },
            {
              id: `FEE-${paymentMethod.toUpperCase()}`,
              name: `Biaya Layanan Pembayaran (${methodLabel})`,
              quantity: 1,
              price: adminFee
            }
          ]
        },
        payment: {
          payment_due_date: expiryMinutes
        },
        customer: {
          id: `CUST-${dokuPhone}`,
          name: nama.slice(0, 50),
          phone: dokuPhone,
          email: safeEmail,
          country: "ID"
        }
      };
      if (includeMethodFilter) {
        p.payment.payment_method_types = getAllowedMethodTypes(paymentMethod);
      }
      return p;
    };

    const callDokuCheckout = async (includeMethodFilter) => {
      const target = "/checkout/v1/payment";
      const rawBody = JSON.stringify(buildPayload(includeMethodFilter));
      const resp = await fetch(`${getDokuBaseUrl()}${target}`, {
        method: "POST",
        headers: buildDokuPostHeaders(target, rawBody),
        body: rawBody
      });
      const json = await resp.json().catch(() => ({}));
      return { resp, json };
    };

    let { resp: dokuResp, json: dokuData } = await callDokuCheckout(true);
    // Fallback aman jika salah satu bank VA belum diaktifkan di Dashboard DOKU
    if (!dokuResp.ok && dokuResp.status >= 400 && dokuResp.status < 500) {
      const errStr = JSON.stringify(dokuData || "").toLowerCase();
      if (errStr.includes("payment_method") || errStr.includes("channel") || errStr.includes("not enabled") || errStr.includes("invalid")) {
        console.warn("DOKU method filter fallback triggered:", errStr.slice(0, 200));
        ({ resp: dokuResp, json: dokuData } = await callDokuCheckout(false));
      }
    }

    const paymentUrl = dokuData?.response?.payment?.url || dokuData?.payment?.url || "";
    if (!dokuResp.ok || !paymentUrl) {
      const cleanup = db.batch();
      for (const s of slots) cleanup.delete(db.collection("payment_holds").doc(s.slot_id));
      await cleanup.commit();
      const errMsg =
        dokuData?.error?.message ||
        dokuData?.message?.[0] ||
        dokuData?.message ||
        `Gagal membuat transaksi DOKU (HTTP ${dokuResp.status}).`;
      return res.status(502).json({
        error: typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg),
        doku_status: dokuResp.status
      });
    }

    // 3) Simpan order ke Firestore
    await db.collection("payment_orders").doc(orderId).set({
      order_id: orderId,
      gateway: "doku",
      status: "pending",
      payment_method: paymentMethod,
      date: firstSlot.date,
      hours: slots.map((s) => s.hour),
      slots,
      nama,
      no_hp: noHp,
      total_amount: totalAmount,
      dp_amount: dpAmount,
      admin_fee: adminFee,
      gross_amount: grossAmount,
      remaining_amount: remainingAmount,
      payment_url: paymentUrl,
      doku_token_id: dokuData?.response?.payment?.token_id || "",
      doku_is_sandbox: !isProductionDoku(),
      expires_at_ms: expiresAtMs,
      expires_at: expiresAtIso,
      created_at: new Date(nowMs).toISOString()
    });

    return res.status(200).json({
      order_id: orderId,
      gateway: "doku",
      status: "pending",
      payment_method: paymentMethod,
      date: firstSlot.date,
      hours: slots.map((s) => s.hour),
      slots,
      total_amount: totalAmount,
      dp_amount: dpAmount,
      admin_fee: adminFee,
      gross_amount: grossAmount,
      remaining_amount: remainingAmount,
      payment_url: paymentUrl,
      expires_at: expiresAtIso,
      expires_at_ms: expiresAtMs,
      is_sandbox: !isProductionDoku()
    });
  } catch (err) {
    console.error("create-booking DOKU error:", err);
    return res.status(err.statusCode || 500).json({
      error: err.message || "Terjadi kesalahan saat membuat transaksi DOKU."
    });
  }
};
