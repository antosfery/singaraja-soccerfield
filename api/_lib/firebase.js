const admin = require("firebase-admin");
const crypto = require("crypto");

function getDb() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) {
      throw new Error("Environment variable FIREBASE_SERVICE_ACCOUNT_JSON belum disetel di Vercel.");
    }
    const serviceAccount = JSON.parse(raw);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  }
  return admin.firestore();
}

function isProductionMidtrans() {
  return String(process.env.MIDTRANS_IS_PRODUCTION || "false").toLowerCase() === "true";
}

function getMidtransBaseUrl() {
  return isProductionMidtrans()
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";
}

function getMidtransAuthHeader() {
  const key = (process.env.MIDTRANS_SERVER_KEY || "").trim();
  if (!key) {
    throw new Error("Environment variable MIDTRANS_SERVER_KEY belum disetel di Vercel.");
  }
  return "Basic " + Buffer.from(key + ":").toString("base64");
}

function verifyMidtransSignature(orderId, statusCode, grossAmount, signatureKey) {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim();
  const expected = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");
  return expected === String(signatureKey || "").toLowerCase();
}

// Pricelist Resmi Singaraja Soccerfield (server-side authoritative)
// Senin-Jumat: 06-09 (650rb), 10-15 (600rb), 16-23 (800rb)
// Sabtu-Minggu / Libur: 06-09 (700rb), 10-15 (600rb), 16-23 (850rb)
const HOLIDAY_DATES = new Set([
  "2026-12-25", "2027-01-01", "2027-01-27", "2027-02-06",
  "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-26",
  "2027-05-01", "2027-05-06", "2027-05-17", "2027-05-20",
  "2027-06-01", "2027-06-06", "2027-08-17", "2027-12-25"
]);

function isWeekendDate(dateStr) {
  if (!dateStr) return false;
  if (HOLIDAY_DATES.has(String(dateStr))) return true;
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

function getHourlyRate(hourInt, dateStr) {
  const weekend = isWeekendDate(dateStr);
  if (hourInt <= 9) return weekend ? 700000 : 650000;
  if (hourInt <= 15) return 600000;
  return weekend ? 850000 : 800000;
}

function calculateBookingPricing(hours, dateStr) {
  const totalAmount = hours.reduce((sum, h) => sum + getHourlyRate(Number(h), dateStr), 0);
  const dpAmount = Math.round(totalAmount * 0.5);
  const remainingAmount = totalAmount - dpAmount;
  return { totalAmount, dpAmount, remainingAmount };
}

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatRp(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

async function rebuildManualBundle(db) {
  const snap = await db.collection("manual_closures").get();
  const items = {};
  snap.forEach((doc) => {
    items[doc.id] = doc.data() || {};
  });
  await db.collection("meta").doc("manual_bundle").set({
    updated_at: new Date().toISOString(),
    total_manual: Object.keys(items).length,
    items
  });
  return Object.keys(items).length;
}

async function finalizeOrderPaid(db, orderId, orderData, midtransPayload = {}) {
  const nowIso = new Date().toISOString();
  const slots = Array.isArray(orderData.slots) ? orderData.slots : [];
  const batch = db.batch();

  for (const s of slots) {
    const manRef = db.collection("manual_closures").doc(s.slot_id);
    batch.set(manRef, {
      slot_id: s.slot_id,
      date: s.date,
      time: s.time,
      public_label: "Booked",
      nama_booking: orderData.nama || "Pelanggan Online",
      no_wa: orderData.no_hp || "",
      keterangan: `DP 50% Midtrans (${formatRp(orderData.dp_amount)}) | Sisa ${formatRp(orderData.remaining_amount)} | Order ${orderId}`,
      aktivitas: "Singaraja Soccerfield - Mini Soccer",
      gosport_status: "pending_gosport",
      payment_status: "dp_paid",
      payment_order_id: orderId,
      dp_amount: orderData.dp_amount,
      total_amount: orderData.total_amount,
      updated_at: nowIso,
      updated_by: "midtrans_webhook"
    }, { merge: true });

    const holdRef = db.collection("payment_holds").doc(s.slot_id);
    batch.delete(holdRef);
  }

  batch.set(db.collection("payment_orders").doc(orderId), {
    status: "paid",
    paid_at: nowIso,
    midtrans_transaction_status: midtransPayload.transaction_status || "settlement",
    midtrans_transaction_id: midtransPayload.transaction_id || orderData.midtrans_transaction_id || "",
    updated_at: nowIso
  }, { merge: true });

  await batch.commit();
  try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }
}

async function releaseOrderHolds(db, orderId, orderData, newStatus) {
  const nowIso = new Date().toISOString();
  const slots = Array.isArray(orderData.slots) ? orderData.slots : [];
  const batch = db.batch();

  for (const s of slots) {
    const holdRef = db.collection("payment_holds").doc(s.slot_id);
    batch.delete(holdRef);
  }

  batch.set(db.collection("payment_orders").doc(orderId), {
    status: newStatus,
    updated_at: nowIso
  }, { merge: true });

  await batch.commit();
  try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }
}

module.exports = {
  getDb,
  isProductionMidtrans,
  getMidtransBaseUrl,
  getMidtransAuthHeader,
  verifyMidtransSignature,
  getHourlyRate,
  calculateBookingPricing,
  setCors,
  pad2,
  formatRp,
  finalizeOrderPaid,
  releaseOrderHolds,
  rebuildManualBundle
};
