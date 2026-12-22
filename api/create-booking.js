const crypto = require("crypto");
const {
  getDb,
  isProductionDoku,
  getDokuBaseUrl,
  buildDokuPostHeaders,
  calculateAdminFee,
  calculateSlotsPricing,
  DEFAULT_DP_PERCENT,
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

function normalizePhoneLocal(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("62")) return "0" + d.slice(2);
  if (d.startsWith("8")) return "0" + d;
  return d;
}

function hashLoyaltyPin(phone, pin) {
  return crypto.createHash("sha256").update(`ssf-loyalty:${phone}:${String(pin).trim()}`).digest("hex");
}

function getWitaNowParts() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const dateStr = `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
  return { dateStr, hour: now.getUTCHours() };
}

function getTodayWitaStr() {
  return getWitaNowParts().dateStr;
}

async function resolveServerPromo(db, subtotal, body) {
  const voucherCode = String(body.voucher_code || "").trim().toUpperCase().replace(/\s+/g, "");
  const loyaltyPhone = normalizePhoneLocal(body.loyalty_phone || "");
  const loyaltyPin = String(body.loyalty_pin || "").trim();

  if (voucherCode) {
    const snap = await db.collection("vouchers").doc(voucherCode).get();
    if (!snap.exists) {
      throw Object.assign(new Error(`Kode promo "${voucherCode}" tidak ditemukan.`), { statusCode: 400 });
    }
    const v = snap.data() || {};
    if (!v.active) {
      throw Object.assign(new Error(`Voucher "${voucherCode}" sedang tidak aktif.`), { statusCode: 400 });
    }
    const today = getTodayWitaStr();
    if (v.valid_until && v.valid_until < today) {
      throw Object.assign(new Error(`Voucher "${voucherCode}" sudah kedaluwarsa.`), { statusCode: 400 });
    }
    if (Number(v.max_uses || 0) > 0 && Number(v.used_count || 0) >= Number(v.max_uses)) {
      throw Object.assign(new Error(`Kuota voucher "${voucherCode}" sudah habis.`), { statusCode: 400 });
    }
    if (Number(v.min_spend || 0) > 0 && subtotal < Number(v.min_spend)) {
      throw Object.assign(new Error(`Minimal transaksi voucher ini Rp ${Number(v.min_spend).toLocaleString("id-ID")}.`), { statusCode: 400 });
    }

    let discountAmount = 0;
    let promoLabel = `Voucher ${voucherCode}`;
    if (v.type === "percent") {
      const pct = Math.max(0, Math.min(100, Number(v.value || 0)));
      discountAmount = Math.round((subtotal * pct) / 100);
      if (Number(v.max_discount || 0) > 0 && discountAmount > Number(v.max_discount)) {
        discountAmount = Number(v.max_discount);
      }
      discountAmount = Math.min(subtotal, discountAmount);
      promoLabel = `${voucherCode} (Diskon ${pct}%)`;
    } else if (v.type === "fixed") {
      discountAmount = Math.min(subtotal, Math.max(0, Number(v.value || 0)));
      promoLabel = `${voucherCode} (Potongan Rp ${discountAmount.toLocaleString("id-ID")})`;
    } else {
      promoLabel = `${voucherCode} (${v.custom_benefit || v.title || "Promo"})`;
    }

    return { discountAmount, promoLabel, voucherCode, loyaltyPhone: "" };
  }

  if (loyaltyPhone && loyaltyPin) {
    const snap = await db.collection("loyalty_cards").doc(loyaltyPhone).get();
    if (!snap.exists) {
      throw Object.assign(new Error("Kartu Stempel tidak ditemukan."), { statusCode: 400 });
    }
    const card = snap.data() || {};
    if (card.pin_hash !== hashLoyaltyPin(loyaltyPhone, loyaltyPin)) {
      throw Object.assign(new Error("PIN Kartu Stempel tidak cocok."), { statusCode: 400 });
    }
    if (Number(card.rewards_available || 0) < 1) {
      throw Object.assign(new Error("Reward diskon Kartu Stempel belum tersedia."), { statusCode: 400 });
    }
    const pct = Math.max(0, Math.min(100, Number(card.reward_discount_percent || 10)));
    const discountAmount = Math.min(subtotal, Math.round((subtotal * pct) / 100));
    return {
      discountAmount,
      promoLabel: `Kartu Stempel Diskon ${pct}%`,
      voucherCode: "",
      loyaltyPhone
    };
  }

  return { discountAmount: 0, promoLabel: "", voucherCode: "", loyaltyPhone: "" };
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
    const requestedType = String(body.payment_type || `dp${DEFAULT_DP_PERCENT}`).toLowerCase() === "full" ? "full" : `dp${DEFAULT_DP_PERCENT}`;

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
    const witaNow = getWitaNowParts();
    for (const s of slots) {
      if (s.date < witaNow.dateStr || (s.date === witaNow.dateStr && s.hour <= witaNow.hour)) {
        return res.status(400).json({
          error: `Jadwal ${s.date} jam ${s.time} sudah lewat. Silakan pilih jam lain yang tersedia.`
        });
      }
    }
    if (nama.length < 2) {
      return res.status(400).json({ error: "Nama / Nama Tim wajib diisi." });
    }
    if (noHp.replace(/\D/g, "").length < 8) {
      return res.status(400).json({ error: "Nomor HP/WA tidak valid." });
    }

    const db = getDb();
    const { totalAmount: subtotalAmount } = calculateSlotsPricing(slots);

    // Validasi diskon / voucher / kartu stempel secara otoritatif di server
    const promo = await resolveServerPromo(db, subtotalAmount, body);
    const finalTotalAmount = Math.max(0, subtotalAmount - promo.discountAmount);

    // ATURAN: Jika memakai diskon/potongan harga -> WAJIB otomatis Bayar Lunas 100%!
    const paymentType = promo.discountAmount > 0 ? "full" : requestedType;
    const dpPercent = paymentType === "full" ? 100 : DEFAULT_DP_PERCENT;
    const payAmount = paymentType === "full" ? finalTotalAmount : Math.round((finalTotalAmount * dpPercent) / 100);
    const remainingAmount = Math.max(0, finalTotalAmount - payAmount);

    if (payAmount < 1000) {
      return res.status(400).json({
        error: "Nominal pembayaran setelah diskon kurang dari Rp 1.000. Silakan konfirmasi via WhatsApp Admin."
      });
    }

    const adminFee = calculateAdminFee(payAmount, paymentMethod);
    const grossAmount = payAmount + adminFee;
    if (paymentMethod === "va" && grossAmount < 10000) {
      return res.status(400).json({
        error: `Minimal pembayaran Virtual Account DOKU adalah Rp 10.000 (total saat ini Rp ${grossAmount.toLocaleString("id-ID")}).`
      });
    }

    const nowMs = Date.now();
    const expiryMinutes = 10; // Batas bayar DOKU maksimal 10 menit agar slot cepat kembali jika batal
    const expiresAtMs = nowMs + expiryMinutes * 60 * 1000;
    const expiresAtIso = new Date(expiresAtMs).toISOString();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const firstSlot = slots[0];
    const orderId = `SSF-${firstSlot.date.replace(/-/g, "")}-${pad2(firstSlot.hour)}00-${rand}`;

    // Anti-spam: batasi maksimal 2 order pending aktif per nomor HP agar tidak bisa mengunci slot iseng
    const phoneKey = normalizePhoneLocal(noHp);
    const activePhoneHolds = await db
      .collection("payment_holds")
      .where("no_hp_key", "==", phoneKey)
      .get()
      .catch(() => null);
    if (activePhoneHolds && !activePhoneHolds.empty) {
      const activeOrders = new Set();
      activePhoneHolds.forEach((doc) => {
        const hd = doc.data() || {};
        if (Number(hd.expires_at_ms || 0) > nowMs && hd.order_id) {
          activeOrders.add(hd.order_id);
        }
      });
      if (activeOrders.size >= 2) {
        return res.status(429).json({
          error: "Anda masih memiliki 2 transaksi menunggu pembayaran. Selesaikan dulu atau tunggu 10 menit sebelum membuat pesanan baru."
        });
      }
    }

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
          if (
            holdData.gosport_hold_status === "pending_hold_release" ||
            holdData.gosport_hold_status === "held_in_gosport"
          ) {
            throw Object.assign(
              new Error(`Jadwal ${s.date} jam ${s.time} sedang dibuka kembali dari transaksi sebelumnya. Coba lagi 30 detik lagi.`),
              { statusCode: 409 }
            );
          }
        }
      }

      for (const s of slots) {
        tx.set(db.collection("payment_holds").doc(s.slot_id), {
          slot_id: s.slot_id,
          date: s.date,
          hour: s.hour,
          time: s.time,
          order_id: orderId,
          nama,
          no_hp: noHp,
          no_hp_key: phoneKey,
          aktivitas: "Singaraja Soccerfield - Mini Soccer",
          gosport_hold_status: "pending_hold_close",
          expires_at_ms: expiresAtMs,
          expires_at: expiresAtIso,
          created_at: new Date(nowMs).toISOString()
        });
      }
    });

function sanitizeDokuText(raw, maxLen = 95) {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9 .\-/+,=_:'@%()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

    // 2) Buat transaksi di DOKU Checkout API v1 (POST /checkout/v1/payment)
    const siteOrigin = (process.env.PUBLIC_SITE_URL || "https://singarajasoccerfield.my.id").replace(/\/+$/, "");
    const methodLabel = paymentMethod === "qris" ? "QRIS" : "Virtual Account";
    const typeLabel = paymentType === "full" ? "Bayar Lunas" : `DP ${dpPercent}%`;
    const slotSummary = slots.map((s) => `${s.date} ${s.time}`).join(", ").slice(0, 58);
    const promoShort = promo.voucherCode ? ` - Promo ${promo.voucherCode}` : (promo.loyaltyPhone ? " - Kartu Stempel" : "");
    const dokuPhone = normalizePhoneForDoku(noHp);
    const safeEmail = `${dokuPhone}@booking.singarajasoccerfield.my.id`;

    const buildPayload = (includeMethodFilter) => {
      const lineItems = [
        {
          id: `${paymentType === "full" ? "LUNAS" : `DP${dpPercent}`}-${firstSlot.date}`,
          name: sanitizeDokuText(`${typeLabel} Mini Soccer (${slotSummary})${promoShort}`, 95),
          quantity: 1,
          price: payAmount
        }
      ];
      if (adminFee > 0) {
        lineItems.push({
          id: `FEE-${paymentMethod.toUpperCase()}`,
          name: sanitizeDokuText(`Biaya Layanan Pembayaran (${methodLabel})`, 95),
          quantity: 1,
          price: adminFee
        });
      }
      const p = {
        order: {
          amount: grossAmount,
          invoice_number: orderId,
          currency: "IDR",
          callback_url: `${siteOrigin}/?paid_order=${encodeURIComponent(orderId)}`,
          callback_url_cancel: `${siteOrigin}/`,
          auto_redirect: true,
          disable_retry_payment: false,
          line_items: lineItems
        },
        payment: {
          payment_due_date: expiryMinutes
        },
        customer: {
          id: `CUST-${dokuPhone}`,
          name: sanitizeDokuText(nama, 50) || "Pelanggan",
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
      payment_type: paymentType,
      dp_percent: dpPercent,
      date: firstSlot.date,
      hours: slots.map((s) => s.hour),
      slots,
      nama,
      no_hp: noHp,
      subtotal_amount: subtotalAmount,
      discount_amount: promo.discountAmount,
      promo_label: promo.promoLabel,
      voucher_code: promo.voucherCode,
      loyalty_phone: promo.loyaltyPhone,
      total_amount: finalTotalAmount,
      dp_amount: payAmount,
      pay_amount: payAmount,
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
      payment_type: paymentType,
      dp_percent: dpPercent,
      date: firstSlot.date,
      hours: slots.map((s) => s.hour),
      slots,
      subtotal_amount: subtotalAmount,
      discount_amount: promo.discountAmount,
      promo_label: promo.promoLabel,
      total_amount: finalTotalAmount,
      dp_amount: payAmount,
      pay_amount: payAmount,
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
