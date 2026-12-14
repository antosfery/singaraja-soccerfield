const {
  getDb,
  getMidtransBaseUrl,
  getMidtransAuthHeader,
  setCors,
  finalizeOrderPaid,
  releaseOrderHolds
} = require("./_lib/firebase");

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const orderId = String(req.query.order_id || "").trim();
    if (!orderId) return res.status(400).json({ error: "order_id wajib diisi." });

    const db = getDb();
    const orderSnap = await db.collection("payment_orders").doc(orderId).get();
    if (!orderSnap.exists) return res.status(404).json({ error: "Order tidak ditemukan." });

    let orderData = orderSnap.data();

    // Jika masih pending, cek langsung ke Midtrans status API (fallback bila webhook terlambat)
    if (orderData.status === "pending") {
      try {
        const stResp = await fetch(`${getMidtransBaseUrl()}/v2/${encodeURIComponent(orderId)}/status`, {
          headers: {
            Accept: "application/json",
            Authorization: getMidtransAuthHeader()
          }
        });
        if (stResp.ok) {
          const stData = await stResp.json();
          const txStatus = stData.transaction_status;
          if (txStatus === "settlement" || txStatus === "capture") {
            await finalizeOrderPaid(db, orderId, orderData, stData);
            orderData = { ...orderData, status: "paid" };
          } else if (["expire", "cancel", "deny", "failure"].includes(txStatus)) {
            await releaseOrderHolds(db, orderId, orderData, txStatus);
            orderData = { ...orderData, status: txStatus };
          }
        }
      } catch (e) {
        console.warn("Midtrans status poll skipped:", e.message);
      }
    }

    return res.status(200).json({
      order_id: orderId,
      status: orderData.status,
      date: orderData.date,
      hours: orderData.hours,
      dp_amount: orderData.dp_amount,
      total_amount: orderData.total_amount,
      remaining_amount: orderData.remaining_amount,
      expires_at_ms: orderData.expires_at_ms,
      is_sandbox: Boolean(orderData.midtrans_is_sandbox)
    });
  } catch (err) {
    console.error("payment-status error:", err);
    return res.status(500).json({ error: err.message || "Gagal cek status." });
  }
};
