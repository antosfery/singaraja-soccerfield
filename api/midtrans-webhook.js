const {
  getDb,
  verifyMidtransSignature,
  setCors,
  finalizeOrderPaid,
  releaseOrderHolds
} = require("./_lib/firebase");

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const {
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
      transaction_status: txStatus,
      fraud_status: fraudStatus
    } = body;

    if (!orderId || !signatureKey) {
      return res.status(400).json({ error: "Payload webhook tidak lengkap." });
    }

    if (!verifyMidtransSignature(orderId, statusCode, grossAmount, signatureKey)) {
      return res.status(403).json({ error: "Invalid Midtrans signature_key" });
    }

    const db = getDb();
    const orderSnap = await db.collection("payment_orders").doc(orderId).get();
    if (!orderSnap.exists) {
      return res.status(200).json({ status: "ignored_unknown_order" });
    }

    const orderData = orderSnap.data();
    const isPaid =
      txStatus === "settlement" ||
      (txStatus === "capture" && (!fraudStatus || fraudStatus === "accept"));
    const isFailed = ["expire", "cancel", "deny", "failure"].includes(txStatus);

    if (isPaid && orderData.status !== "paid") {
      await finalizeOrderPaid(db, orderId, orderData, body);
    } else if (isFailed && orderData.status === "pending") {
      await releaseOrderHolds(db, orderId, orderData, txStatus);
    }

    return res.status(200).json({ status: "OK" });
  } catch (err) {
    console.error("midtrans-webhook error:", err);
    return res.status(500).json({ error: err.message || "Webhook error" });
  }
};
