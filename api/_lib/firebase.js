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

// ============================================================================
// DOKU CHECKOUT API v1 HELPERS (Production & Sandbox)
// ============================================================================

function isProductionDoku() {
  // Default true karena akun DOKU merchant sudah terverifikasi Live;
  // set DOKU_IS_PRODUCTION=false di Vercel jika ingin uji coba di Sandbox DOKU.
  return String(process.env.DOKU_IS_PRODUCTION ?? "true").toLowerCase() !== "false";
}

function getDokuBaseUrl() {
  return isProductionDoku()
    ? "https://api.doku.com"
    : "https://api-sandbox.doku.com";
}

function getDokuCredentials() {
  const clientId = (process.env.DOKU_CLIENT_ID || "").trim();
  const secretKey = (process.env.DOKU_SECRET_KEY || "").trim();
  if (!clientId || !secretKey) {
    throw new Error("DOKU_CLIENT_ID / DOKU_SECRET_KEY belum diatur di Environment Variables Vercel.");
  }
  return { clientId, secretKey };
}

function getDokuTimestamp() {
  // Format wajib DOKU: YYYY-MM-DDTHH:mm:ssZ (tanpa milidetik)
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function generateDokuRequestId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex");
}

function computeDokuDigest(rawBody) {
  return crypto.createHash("sha256").update(rawBody, "utf8").digest("base64");
}

function buildDokuPostHeaders(requestTarget, rawBody) {
  const { clientId, secretKey } = getDokuCredentials();
  const requestId = generateDokuRequestId();
  const timestamp = getDokuTimestamp();
  const digest = computeDokuDigest(rawBody);

  const componentSignature = [
    `Client-Id:${clientId}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${timestamp}`,
    `Request-Target:${requestTarget}`,
    `Digest:${digest}`
  ].join("\n");

  const hmac = crypto
    .createHmac("sha256", secretKey)
    .update(componentSignature, "utf8")
    .digest("base64");

  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    "Client-Id": clientId,
    "Request-Id": requestId,
    "Request-Timestamp": timestamp,
    Digest: digest,
    Signature: `HMACSHA256=${hmac}`
  };
}

function buildDokuGetHeaders(requestTarget) {
  const { clientId, secretKey } = getDokuCredentials();
  const requestId = generateDokuRequestId();
  const timestamp = getDokuTimestamp();

  const componentSignature = [
    `Client-Id:${clientId}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${timestamp}`,
    `Request-Target:${requestTarget}`
  ].join("\n");

  const hmac = crypto
    .createHmac("sha256", secretKey)
    .update(componentSignature, "utf8")
    .digest("base64");

  return {
    Accept: "application/json",
    "Client-Id": clientId,
    "Request-Id": requestId,
    "Request-Timestamp": timestamp,
    Signature: `HMACSHA256=${hmac}`
  };
}

function verifyDokuWebhookSignature(headers, rawBody, requestTarget) {
  try {
    const { clientId, secretKey } = getDokuCredentials();
    const h = {};
    for (const [k, v] of Object.entries(headers || {})) {
      h[String(k).toLowerCase()] = String(v || "").trim();
    }
    const inClientId = h["client-id"] || "";
    const inReqId = h["request-id"] || "";
    const inTimestamp = h["request-timestamp"] || h["response-timestamp"] || "";
    const inSignature = h["signature"] || "";
    if (!inClientId || !inReqId || !inTimestamp || !inSignature) return false;
    if (inClientId !== clientId) return false;

    const digest = computeDokuDigest(rawBody);
    const tsHeaderName = h["response-timestamp"] ? "Response-Timestamp" : "Request-Timestamp";
    const candidates = [
      [
        `Client-Id:${inClientId}`,
        `Request-Id:${inReqId}`,
        `${tsHeaderName}:${inTimestamp}`,
        `Request-Target:${requestTarget}`,
        `Digest:${digest}`
      ].join("\n"),
      [
        `Client-Id:${inClientId}`,
        `Request-Id:${inReqId}`,
        `Request-Timestamp:${inTimestamp}`,
        `Request-Target:${requestTarget}`,
        `Digest:${digest}`
      ].join("\n")
    ];

    for (const comp of candidates) {
      const expected = "HMACSHA256=" + crypto.createHmac("sha256", secretKey).update(comp, "utf8").digest("base64");
      const a = Buffer.from(expected, "utf8");
      const b = Buffer.from(inSignature, "utf8");
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function fetchDokuOrderStatus(invoiceNumber) {
  const target = `/orders/v1/status/${encodeURIComponent(String(invoiceNumber))}`;
  const resp = await fetch(`${getDokuBaseUrl()}${target}`, {
    method: "GET",
    headers: buildDokuGetHeaders(target)
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => "");
    throw new Error(`DOKU Status HTTP ${resp.status}: ${txt.slice(0, 200)}`);
  }
  return await resp.json();
}

// Biaya layanan:
// - Virtual Account: flat Rp 5.000 (dibebankan ke pelanggan)
// - QRIS: Rp 0 / GRATIS untuk pelanggan (MDR ditanggung pengelola lapangan)
function calculateAdminFee(dpAmount, paymentMethod = "va") {
  const m = String(paymentMethod || "va").toLowerCase();
  if (m === "qris") {
    return 0;
  }
  return 5000;
}

// ============================================================================
// PRICELIST RESMI SINGARAJA SOCCERFIELD (SERVER-SIDE AUTHORITATIVE)
// ============================================================================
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

const DEFAULT_DP_PERCENT = 25;

function calculateBookingPricing(hours, dateStr, dpPercent = DEFAULT_DP_PERCENT) {
  const totalAmount = hours.reduce((sum, h) => sum + getHourlyRate(Number(h), dateStr), 0);
  const dpAmount = Math.round((totalAmount * dpPercent) / 100);
  const remainingAmount = totalAmount - dpAmount;
  return { totalAmount, dpAmount, remainingAmount, dpPercent };
}

function calculateSlotsPricing(slots, dpPercent = DEFAULT_DP_PERCENT) {
  const totalAmount = slots.reduce((sum, s) => sum + getHourlyRate(Number(s.hour), s.date), 0);
  const dpAmount = Math.round((totalAmount * dpPercent) / 100);
  const remainingAmount = totalAmount - dpAmount;
  return { totalAmount, dpAmount, remainingAmount, dpPercent };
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

async function finalizeOrderPaid(db, orderId, orderData, gatewayPayload = {}) {
  const nowIso = new Date().toISOString();
  const slots = Array.isArray(orderData.slots) ? orderData.slots : [];

  // Baca payment_holds terlebih dahulu untuk cek apakah slot sudah keburu ditutup sementara di GoSport CMS!
  const holdSnaps = await Promise.all(
    slots.map((s) => db.collection("payment_holds").doc(s.slot_id).get().catch(() => null))
  );

  const batch = db.batch();

  const channelLabel =
    gatewayPayload?.channel?.id ||
    gatewayPayload?.channel?.name ||
    (orderData.payment_method === "qris" ? "DOKU QRIS" : "DOKU Virtual Account");

  const isFull = orderData.payment_type === "full" || Number(orderData.remaining_amount || 0) === 0;
  const dpPct = Number(orderData.dp_percent || (orderData.payment_type === "dp50" ? 50 : DEFAULT_DP_PERCENT));
  const payAmt = Number(orderData.pay_amount ?? orderData.dp_amount ?? 0);
  const remAmt = Number(orderData.remaining_amount || 0);
  const promoNote = orderData.promo_label
    ? ` | Promo: ${orderData.promo_label} (-${formatRp(orderData.discount_amount || 0)})`
    : "";
  const ketText = isFull
    ? `LUNAS ${channelLabel} (${formatRp(payAmt)})${promoNote} | Order ${orderId}`
    : `DP ${dpPct}% ${channelLabel} (${formatRp(payAmt)}) | Sisa ${formatRp(remAmt)}${promoNote} | Order ${orderId}`;

  slots.forEach((s, idx) => {
    const hSnap = holdSnaps[idx];
    const hData = hSnap && hSnap.exists ? (hSnap.data() || {}) : null;
    const alreadyClosedInGosport =
      Boolean(hData) &&
      hData.order_id === orderId &&
      hData.gosport_hold_status === "held_in_gosport";

    const manRef = db.collection("manual_closures").doc(s.slot_id);
    batch.set(manRef, {
      slot_id: s.slot_id,
      date: s.date,
      time: s.time,
      public_label: "Booked",
      nama_booking: orderData.nama || "Pelanggan Online",
      no_wa: orderData.no_hp || "",
      keterangan: ketText,
      aktivitas: "Singaraja Soccerfield - Mini Soccer",
      gosport_status: alreadyClosedInGosport ? "synced_gosport" : "pending_gosport",
      ...(alreadyClosedInGosport ? {
        gosport_synced_at: nowIso,
        gosport_sync_note: "Sudah ditutup di GoSport CMS sejak awal checkout DOKU",
        gosport_row_key: hData.gosport_row_key || ""
      } : {}),
      payment_status: isFull ? "full_paid" : "dp_paid",
      payment_type: isFull ? "full" : (orderData.payment_type || `dp${DEFAULT_DP_PERCENT}`),
      dp_percent: isFull ? 100 : dpPct,
      payment_gateway: "doku",
      payment_channel: channelLabel,
      payment_order_id: orderId,
      dp_amount: payAmt,
      pay_amount: payAmt,
      remaining_amount: remAmt,
      discount_amount: Number(orderData.discount_amount || 0),
      promo_label: orderData.promo_label || "",
      admin_fee: orderData.admin_fee || 0,
      gross_amount: orderData.gross_amount || payAmt,
      total_amount: orderData.total_amount,
      updated_at: nowIso,
      updated_by: "doku_webhook"
    }, { merge: true });

    const holdRef = db.collection("payment_holds").doc(s.slot_id);
    batch.delete(holdRef);
  });

  batch.set(db.collection("payment_orders").doc(orderId), {
    status: "paid",
    paid_at: nowIso,
    doku_transaction_status: gatewayPayload?.transaction?.status || "SUCCESS",
    doku_channel: channelLabel,
    updated_at: nowIso
  }, { merge: true });

  // Catat pemakaian voucher / reward kartu stempel (1x saat lunas)
  if (orderData.voucher_code && !orderData.promo_redeemed) {
    const vRef = db.collection("vouchers").doc(String(orderData.voucher_code).toUpperCase());
    batch.set(vRef, {
      used_count: admin.firestore.FieldValue.increment(1),
      updated_at: nowIso
    }, { merge: true });
    batch.set(db.collection("payment_orders").doc(orderId), { promo_redeemed: true }, { merge: true });
  } else if (orderData.loyalty_phone && !orderData.promo_redeemed) {
    const lRef = db.collection("loyalty_cards").doc(String(orderData.loyalty_phone));
    batch.set(lRef, {
      rewards_available: admin.firestore.FieldValue.increment(-1),
      rewards_redeemed: admin.firestore.FieldValue.increment(1),
      updated_at: nowIso
    }, { merge: true });
    batch.set(db.collection("payment_orders").doc(orderId), { promo_redeemed: true }, { merge: true });
  }

  await batch.commit();
  try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }
}

async function releaseOrderHolds(db, orderId, orderData, newStatus) {
  const nowIso = new Date().toISOString();
  const slots = Array.isArray(orderData.slots) ? orderData.slots : [];
  const holdSnaps = await Promise.all(
    slots.map((s) => db.collection("payment_holds").doc(s.slot_id).get().catch(() => null))
  );
  const batch = db.batch();

  slots.forEach((s, idx) => {
    const holdRef = db.collection("payment_holds").doc(s.slot_id);
    const hSnap = holdSnaps[idx];
    const hData = hSnap && hSnap.exists ? (hSnap.data() || {}) : null;
    if (hData && hData.order_id === orderId && hData.gosport_hold_status === "held_in_gosport" && hData.gosport_row_key) {
      // Tandai agar worker laptop menghapus KHUSUS baris hold ini (exact gosport_row_key) di GoSport CMS!
      batch.set(holdRef, {
        expires_at_ms: 0,
        gosport_hold_status: "pending_hold_release",
        release_reason: newStatus,
        updated_at: nowIso
      }, { merge: true });
    } else {
      batch.delete(holdRef);
    }
  });

  batch.set(db.collection("payment_orders").doc(orderId), {
    status: newStatus,
    updated_at: nowIso
  }, { merge: true });

  await batch.commit();
}

module.exports = {
  getDb,
  isProductionDoku,
  getDokuBaseUrl,
  getDokuCredentials,
  buildDokuPostHeaders,
  buildDokuGetHeaders,
  verifyDokuWebhookSignature,
  fetchDokuOrderStatus,
  calculateAdminFee,
  getHourlyRate,
  calculateBookingPricing,
  calculateSlotsPricing,
  setCors,
  pad2,
  formatRp,
  DEFAULT_DP_PERCENT,
  finalizeOrderPaid,
  releaseOrderHolds,
  rebuildManualBundle
};
