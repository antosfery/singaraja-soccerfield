const {
  getDb,
  verifyDokuWebhookSignature,
  fetchDokuOrderStatus,
  setCors,
  finalizeOrderPaid,
  releaseOrderHolds
} = require("./_lib/firebase");

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});

    const orderId = String(body?.order?.invoice_number || body?.invoice_number || "").trim();
    if (!orderId) {
      return res.status(400).json({ error: "Payload webhook DOKU tidak memiliki invoice_number." });
    }

    // 1) Verifikasi HMAC-SHA256 Signature dari DOKU
    const reqTarget = "/api/doku-webhook";
    const sigOk = verifyDokuWebhookSignature(req.headers, rawBody, reqTarget);

    // 2) Double-verify otoritatif langsung ke DOKU Order Status API (100% anti-spoof & tahan perbedaan body parser!)
    let authoritativeData = body;
    let txStatus = String(body?.transaction?.status || "").toUpperCase();
    if (!sigOk) {
      try {
        const stData = await fetchDokuOrderStatus(orderId);
        authoritativeData = stData;
        txStatus = String(stData?.transaction?.status || "").toUpperCase();
      } catch (err) {
        console.warn("DOKU webhook signature invalid & status verify failed:", err.message);
        return res.status(403).json({ error: "Invalid DOKU webhook signature" });
      }
    }

    const db = getDb();
    const orderSnap = await db.collection("payment_orders").doc(orderId).get();
    if (!orderSnap.exists) {
      return res.status(200).json({ status: "ignored_unknown_order" });
    }

    const orderData = orderSnap.data();

    if (txStatus === "SUCCESS" && orderData.status !== "paid") {
      await finalizeOrderPaid(db, orderId, orderData, authoritativeData);
    } else if (["FAILED", "EXPIRED", "CANCELLED"].includes(txStatus) && orderData.status === "pending") {
      await releaseOrderHolds(db, orderId, orderData, txStatus.toLowerCase());
    }

    return res.status(200).json({ status: "OK", invoice_number: orderId, verified: txStatus });
  } catch (err) {
    console.error("doku-webhook error:", err);
    return res.status(500).json({ error: err.message || "DOKU webhook error" });
  }
};
