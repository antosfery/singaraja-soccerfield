const {
  getDb,
  isProductionMidtrans,
  getMidtransBaseUrl,
  getMidtransAuthHeader,
  calculateBookingPricing,
  setCors,
  pad2
} = require("./_lib/firebase");

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const dateStr = String(body.date || "").trim();
    const hoursRaw = Array.isArray(body.hours) ? body.hours : [];
    const nama = String(body.nama || "").trim();
    const noHp = String(body.no_hp || "").replace(/[^\d+]/g, "").trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ error: "Format tanggal tidak valid (YYYY-MM-DD)." });
    }
    const hours = [...new Set(hoursRaw.map(Number).filter((h) => Number.isInteger(h) && h >= 6 && h <= 23))].sort((a, b) => a - b);
    if (!hours.length || hours.length > 6) {
      return res.status(400).json({ error: "Pilih minimal 1 jam (maksimal 6 jam)." });
    }
    if (nama.length < 2) {
      return res.status(400).json({ error: "Nama pemesan wajib diisi." });
    }
    if (noHp.length < 8) {
      return res.status(400).json({ error: "Nomor HP/WA tidak valid." });
    }

    const db = getDb();
    const nowMs = Date.now();
    const expiryMinutes = 15;
    const expiresAtMs = nowMs + expiryMinutes * 60 * 1000;
    const expiresAtIso = new Date(expiresAtMs).toISOString();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const orderId = `SSF-${dateStr.replace(/-/g, "")}-${pad2(hours[0])}00-${rand}`;

    const slots = hours.map((h) => ({
      date: dateStr,
      hour: h,
      time: `${pad2(h)}:00`,
      slot_id: `${dateStr}_${pad2(h)}:00`
    }));

    const { totalAmount, dpAmount, remainingAmount } = calculateBookingPricing(hours, dateStr);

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
          throw Object.assign(new Error(`Jam ${s.time} sudah dibooking (GoSport).`), { statusCode: 409 });
        }
        if (manSnap.exists) {
          throw Object.assign(new Error(`Jam ${s.time} sudah terisi / ditutup.`), { statusCode: 409 });
        }
        if (holdSnap.exists) {
          const holdData = holdSnap.data() || {};
          if (Number(holdData.expires_at_ms || 0) > nowMs) {
            throw Object.assign(
              new Error(`Jam ${s.time} sedang dalam proses pembayaran pelanggan lain. Coba lagi beberapa menit lagi.`),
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

    // 2) Buat transaksi QRIS Dinamis (acquirer GoPay) di Midtrans Core API
    const midtransPayload = {
      payment_type: "qris",
      transaction_details: {
        order_id: orderId,
        gross_amount: dpAmount
      },
      item_details: [
        {
          id: `DP50-${dateStr}`,
          price: dpAmount,
          quantity: 1,
          name: `DP 50% Mini Soccer ${dateStr} (${hours.map((h) => pad2(h) + ":00").join(",")})`.slice(0, 50)
        }
      ],
      customer_details: {
        first_name: nama.slice(0, 50),
        phone: noHp
      },
      qris: {
        acquirer: "gopay"
      },
      custom_expiry: {
        expiry_duration: expiryMinutes,
        unit: "minute"
      }
    };

    const chargeResp = await fetch(`${getMidtransBaseUrl()}/v2/charge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: getMidtransAuthHeader()
      },
      body: JSON.stringify(midtransPayload)
    });

    const chargeData = await chargeResp.json();
    if (!chargeResp.ok || !["200", "201"].includes(String(chargeData.status_code))) {
      // Batalkan hold jika Midtrans gagal agar slot tidak terkunci sia-sia
      const cleanup = db.batch();
      for (const s of slots) cleanup.delete(db.collection("payment_holds").doc(s.slot_id));
      await cleanup.commit();
      return res.status(502).json({
        error: chargeData.status_message || "Gagal membuat QRIS di Midtrans.",
        midtrans_code: chargeData.status_code
      });
    }

    const qrAction = (chargeData.actions || []).find((a) => a.name === "generate-qr-code");
    const qrUrl = qrAction ? qrAction.url : "";
    const qrString = chargeData.qr_string || "";

    // 3) Simpan order ke Firestore
    await db.collection("payment_orders").doc(orderId).set({
      order_id: orderId,
      status: "pending",
      date: dateStr,
      hours,
      slots,
      nama,
      no_hp: noHp,
      total_amount: totalAmount,
      dp_amount: dpAmount,
      remaining_amount: remainingAmount,
      qr_url: qrUrl,
      qr_string: qrString,
      midtrans_transaction_id: chargeData.transaction_id || "",
      midtrans_is_sandbox: !isProductionMidtrans(),
      expires_at_ms: expiresAtMs,
      expires_at: expiresAtIso,
      created_at: new Date(nowMs).toISOString()
    });

    return res.status(200).json({
      order_id: orderId,
      status: "pending",
      date: dateStr,
      hours,
      total_amount: totalAmount,
      dp_amount: dpAmount,
      remaining_amount: remainingAmount,
      qr_url: qrUrl,
      qr_string: qrString,
      expires_at: expiresAtIso,
      expires_at_ms: expiresAtMs,
      is_sandbox: !isProductionMidtrans()
    });
  } catch (err) {
    console.error("create-booking error:", err);
    return res.status(err.statusCode || 500).json({
      error: err.message || "Terjadi kesalahan saat membuat booking."
    });
  }
};
