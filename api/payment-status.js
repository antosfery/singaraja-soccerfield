const {
  getDb,
  fetchDokuOrderStatus,
  setCors,
  finalizeOrderPaid,
  releaseOrderHolds
} = require("./_lib/firebase");

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const orderId = String(req.query.order_id || "").trim();
    if (!orderId) return res.status(400).json({ error: "order_id wajib diisi." });

    const db = getDb();
    const orderSnap = await db.collection("payment_orders").doc(orderId).get();
    if (!orderSnap.exists) return res.status(404).json({ error: "Order tidak ditemukan." });

    let orderData = orderSnap.data();

    // Jika masih pending, cek langsung ke DOKU Order Status API (fallback bila webhook terlambat)
    if (orderData.status === "pending") {
      try {
        const stData = await fetchDokuOrderStatus(orderId);
        const txStatus = String(stData?.transaction?.status || "").toUpperCase();
        if (txStatus === "SUCCESS") {
          await finalizeOrderPaid(db, orderId, orderData, stData);
          orderData = { ...orderData, status: "paid" };
        } else if (["FAILED", "EXPIRED", "CANCELLED"].includes(txStatus)) {
          await releaseOrderHolds(db, orderId, orderData, txStatus.toLowerCase());
          orderData = { ...orderData, status: txStatus.toLowerCase() };
        }
      } catch (e) {
        console.warn("DOKU status poll skipped:", e.message);
        // Lepas hold jika memang sudah lewat batas waktu + 1 menit
        if (orderData.expires_at_ms && Date.now() > Number(orderData.expires_at_ms) + 60000) {
          await releaseOrderHolds(db, orderId, orderData, "expired");
          orderData = { ...orderData, status: "expired" };
        }
      }
    }

    return res.status(200).json({
      order_id: orderId,
      gateway: orderData.gateway || "doku",
      status: orderData.status,
      payment_method: orderData.payment_method || "va",
      payment_type: orderData.payment_type || "dp25",
      dp_percent: orderData.dp_percent || (orderData.payment_type === "dp50" ? 50 : 25),
      nama: orderData.nama || "",
      no_hp: orderData.no_hp || "",
      date: orderData.date,
      hours: orderData.hours || [],
      slots: orderData.slots || [],
      subtotal_amount: orderData.subtotal_amount || orderData.total_amount,
      discount_amount: orderData.discount_amount || 0,
      promo_label: orderData.promo_label || "",
      dp_amount: orderData.pay_amount ?? orderData.dp_amount,
      pay_amount: orderData.pay_amount ?? orderData.dp_amount,
      admin_fee: orderData.admin_fee || 0,
      gross_amount: orderData.gross_amount || orderData.dp_amount,
      total_amount: orderData.total_amount,
      remaining_amount: orderData.remaining_amount,
      payment_url: orderData.payment_url || "",
      expires_at_ms: orderData.expires_at_ms,
      is_sandbox: Boolean(orderData.doku_is_sandbox)
    });
  } catch (err) {
    console.error("payment-status DOKU error:", err);
    return res.status(500).json({ error: err.message || "Gagal cek status pembayaran." });
  }
};
