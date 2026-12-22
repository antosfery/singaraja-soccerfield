const admin = require("firebase-admin");
const { getDb, setCors, pad2, rebuildManualBundle } = require("./_lib/firebase");

const API_BASE = "https://mybossolution.com/openapi/v2";
const SINGARAJA_FIELD_ID = "aDhYcTd6d0ZmSzlXRk91azYvZmpDZz09";
const ADMIN_EMAILS = ["antosfery@gmail.com"];
const KASIR_EMAILS = ["kasir@singarajasoccerfield.my.id"];

async function verifyStaffBearer(req) {
  const m = String(req.headers?.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) throw Object.assign(new Error("Token Admin/Kasir diperlukan."), { statusCode: 401 });
  getDb();
  const decoded = await admin.auth().verifyIdToken(m[1].trim());
  const email = String(decoded.email || "").toLowerCase();
  if (!ADMIN_EMAILS.includes(email) && !KASIR_EMAILS.includes(email)) {
    throw Object.assign(new Error("Khusus Admin atau Kasir."), { statusCode: 403 });
  }
  return decoded;
}

function addDaysStr(year, month, day, deltaDays) {
  const d = new Date(Date.UTC(year, month - 1, day) + deltaDays * 24 * 60 * 60 * 1000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

async function fetchHistoryV2(apiKey, startPeriod, endPeriod, perPage = 100) {
  const allRows = [];
  let page = 1;
  let totalPage = 1;
  while (page <= totalPage && page <= 5) {
    const params = new URLSearchParams({
      start_period: startPeriod,
      end_period: endPeriod,
      sport_field_id: SINGARAJA_FIELD_ID,
      page: String(page),
      results_per_page: String(perPage)
    });
    const resp = await fetch(`${API_BASE}/order/history?${params.toString()}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": "GoSportVercelSync/1.0",
        Accept: "application/json"
      }
    });
    if (resp.status === 404 && page === 1) return [];
    if (!resp.ok) break;
    const payload = await resp.json().catch(() => ({}));
    totalPage = parseInt(payload.total_page || "1", 10) || 1;
    const rows = Array.isArray(payload.data) ? payload.data : [];
    for (const item of rows) {
      if (!String(item.arena || "").toLowerCase().includes("singaraja")) continue;
      const dStr = String(item.date || "").trim();
      if (!dStr) continue;
      const tStr = normalizeHhmm(item.time || "00:00");
      allRows.push({
        slot_id: `${dStr}_${tStr}`,
        date: dStr,
        time: tStr,
        fullname: String(item.fullname || "").trim(),
        handphone: String(item.handphone || "").trim(),
        status_code: parseInt(item.status_code || "0", 10) || 0,
        status: String(item.status || "Selesai").trim(),
        is_using_dp: parseInt(item.is_using_dp || "0", 10) || 0,
        price: parseInt(item.price || "0", 10) || 0,
        dp: parseInt(item.dp || "0", 10) || 0,
        repayment: parseInt(item.repayment || "0", 10) || 0,
        pin_doorlock: String(item.pin_doorlock || "").trim(),
        booking_code: String(item.booking_code || "").trim(),
        source: "gosport_history"
      });
    }
    if (!rows.length) break;
    page += 1;
  }
  return allRows;
}

function getWitaNowParts() {
  const now = new Date();
  const witaMs = now.getTime() + 8 * 60 * 60 * 1000;
  const d = new Date(witaMs);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const second = d.getUTCSeconds();
  const dateStr = `${year}-${pad2(month)}-${pad2(day)}`;
  const isoWita = `${dateStr}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}+08:00`;
  return { year, month, day, hour, minute, second, dateStr, isoWita };
}

function addMonthsStr(year, month, day, monthsToAdd) {
  const mIdx = (month - 1) + monthsToAdd;
  const targetYear = year + Math.floor(mIdx / 12);
  const targetMonth = (mIdx % 12) + 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(day, maxDay);
  return `${targetYear}-${pad2(targetMonth)}-${pad2(targetDay)}`;
}

function normalizeHhmm(raw) {
  const s = String(raw || "00:00").trim();
  if (s.includes(":")) {
    const [h, m] = s.split(":");
    return `${pad2(parseInt(h, 10) || 0)}:${pad2(parseInt(m, 10) || 0)}`;
  }
  return `${pad2(parseInt(s, 10) || 0)}:00`;
}

function stableJson(obj) {
  if (!obj || typeof obj !== "object") return JSON.stringify(obj);
  const sorted = {};
  for (const k of Object.keys(obj).sort()) {
    sorted[k] = obj[k];
  }
  return JSON.stringify(sorted);
}

async function fetchUpcomingV2(apiKey, startPeriod, endPeriod, perPage = 100, statusCode = null) {
  const allRows = [];
  let page = 1;
  let totalPage = 1;

  while (page <= totalPage) {
    const paramsObj = {
      start_period: startPeriod,
      end_period: endPeriod,
      page: String(page),
      results_per_page: String(perPage)
    };
    if (statusCode !== null && statusCode !== undefined) {
      paramsObj.status_code = String(statusCode);
    }
    const params = new URLSearchParams(paramsObj);
    const url = `${API_BASE}/order/upcomming?${params.toString()}`;
    const resp = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": "GoSportVercelSync/1.0",
        Accept: "application/json"
      }
    });

    if (resp.status === 404 && page === 1) {
      return [];
    }
    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      throw new Error(`GoSport API HTTP ${resp.status}: ${body.slice(0, 300)}`);
    }

    const payload = await resp.json();
    totalPage = parseInt(payload.total_page || "1", 10) || 1;
    const rows = Array.isArray(payload.data) ? payload.data : [];
    allRows.push(...rows);
    if (!rows.length) break;
    page += 1;
  }

  const normalized = [];
  for (const item of allRows) {
    const dStr = String(item.date || "").trim();
    if (!dStr) continue;
    const tStr = normalizeHhmm(item.time || "00:00");
    const slotId = `${dStr}_${tStr}`;
    const sc = parseInt(item.status_code || (statusCode || "0"), 10) || 0;
    const stText = String(item.status || (sc === 1 ? "Menunggu Pembayaran" : "")).trim();
    normalized.push({
      slot_id: slotId,
      date: dStr,
      time: tStr,
      fullname: String(item.fullname || "").trim(),
      handphone: String(item.handphone || "").trim(),
      status_code: sc,
      status: stText,
      is_using_dp: parseInt(item.is_using_dp || "0", 10) || 0,
      price: parseInt(item.price || "0", 10) || 0,
      dp: parseInt(item.dp || "0", 10) || 0,
      repayment: parseInt(item.repayment || "0", 10) || 0,
      pin_doorlock: String(item.pin_doorlock || "").trim(),
      booking_code: String(item.booking_code || "").trim(),
      arena: String(item.arena || "SINGARAJA SOCCERFIELD").trim(),
      sport_field_name: String(item.sport_field_name || "Singaraja Soccerfield").trim(),
      category_sport_name: String(item.category_sport_name || "Mini Soccer").trim(),
      source: sc === 1 ? "gosport_upcoming_pending" : "gosport_openapi_v2"
    });
  }

  normalized.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return normalized;
}

function getYesterdayStr(nowWita) {
  const d = new Date(Date.UTC(nowWita.year, nowWita.month - 1, nowWita.day) - 24 * 60 * 60 * 1000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function isReservationExpired(resv) {
  const rawExp = String(resv?.payment_expired || "").trim();
  if (!rawExp) return false;
  // payment_expired dari GoSport berformat "YYYY-MM-DD HH:mm:ss" dalam WIB (UTC+7); timezone_offset biasanya 1 untuk WITA
  const m = rawExp.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return false;
  const [, yy, mm, dd, hh, mi, ss] = m;
  const expUtcMs = Date.UTC(Number(yy), Number(mm) - 1, Number(dd), Number(hh) - 7, Number(mi), Number(ss || 0));
  // Beri toleransi 2 menit sebelum dianggap expired
  return Date.now() > expUtcMs + 2 * 60 * 1000;
}

async function fetchPendingReservationsV2(apiKey, nowWita) {
  const startPeriod = nowWita.hour === 0 ? getYesterdayStr(nowWita) : nowWita.dateStr;
  const endPeriod = nowWita.dateStr;
  const params = new URLSearchParams({
    start_period: startPeriod,
    end_period: endPeriod,
    status_code: "1",
    page: "1",
    results_per_page: "50"
  });
  const resp = await fetch(`${API_BASE}/reservation?${params.toString()}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "User-Agent": "GoSportVercelSync/1.0",
      Accept: "application/json"
    }
  });
  if (resp.status === 404 || !resp.ok) return [];
  const payload = await resp.json().catch(() => ({}));
  const rows = Array.isArray(payload.data) ? payload.data : [];
  if (!rows.length) return [];

  const activePending = rows.filter((r) => {
    const sc = parseInt(r.status_code || "0", 10);
    if (sc !== 1) return false;
    if (isReservationExpired(r)) return false;
    return Boolean(r.payment_id);
  });
  if (!activePending.length) return [];

  const slots = [];
  const details = await Promise.all(
    activePending.slice(0, 20).map(async (r) => {
      try {
        const dResp = await fetch(`${API_BASE}/reservation/${encodeURIComponent(String(r.payment_id))}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "User-Agent": "GoSportVercelSync/1.0",
            Accept: "application/json"
          }
        });
        if (!dResp.ok) return null;
        const dJson = await dResp.json().catch(() => null);
        return dJson?.data || null;
      } catch {
        return null;
      }
    })
  );

  for (const det of details) {
    if (!det || !Array.isArray(det.detail_booking)) continue;
    for (const b of det.detail_booking) {
      const dStr = String(b.date || "").trim();
      if (!dStr) continue;
      const tStr = normalizeHhmm(b.time || "00:00");
      const slotId = `${dStr}_${tStr}`;
      slots.push({
        slot_id: slotId,
        date: dStr,
        time: tStr,
        fullname: String(det.fullname || "").trim(),
        handphone: String(det.handphone || "").trim(),
        status_code: 1,
        status: "Menunggu Pembayaran",
        is_using_dp: String(det.order_type_name || "").toUpperCase() === "DP" ? 1 : 0,
        price: parseInt(b.price || "0", 10) || 0,
        dp: parseInt(b.dp || "0", 10) || 0,
        repayment: parseInt(b.repayment || "0", 10) || 0,
        pin_doorlock: "",
        booking_code: String(det.payment_code || b.booking_code || "").trim(),
        payment_expired: String(det.payment_expired || "").trim(),
        arena: String(det.arena_name || "SINGARAJA SOCCERFIELD").trim(),
        sport_field_name: String(b.sport_field_name || "Singaraja Soccerfield").trim(),
        category_sport_name: String(b.category_sport_name || "Mini Soccer").trim(),
        source: "gosport_reservation_pending"
      });
    }
  }
  return slots;
}

function isAuthorized(req) {
  const secret = (process.env.SYNC_SECRET || "").trim();
  if (!secret) return true; // Jika SYNC_SECRET tidak di-set, izinkan (disarankan tetap di-set!)

  const qKey = String(req.query?.key || "").trim();
  if (qKey && qKey === secret) return true;

  const authHeader = String(req.headers?.authorization || "").trim();
  if (authHeader === `Bearer ${secret}`) return true;

  return false;
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // ADMIN & KASIR ONLY: Ambil data Riwayat (sudah lewat) dari GoSport /order/history + payment_orders DOKU
  if (String(req.query?.action || "").toLowerCase() === "history") {
    try {
      await verifyStaffBearer(req);
      const apiKey = (process.env.GOSPORT_API_KEY || "").trim();
      const days = Math.max(1, Math.min(90, parseInt(req.query?.days || "14", 10) || 14));
      const nowWita = getWitaNowParts();
      const endPeriod = nowWita.dateStr;
      const startPeriod = addDaysStr(nowWita.year, nowWita.month, nowWita.day, -days);

      const db = getDb();
      const [gosportHist, ordersSnap] = await Promise.all([
        apiKey ? fetchHistoryV2(apiKey, startPeriod, endPeriod).catch(() => []) : Promise.resolve([]),
        db.collection("payment_orders").orderBy("created_at", "desc").limit(120).get().catch(() => null)
      ]);

      const dokuOrders = [];
      if (ordersSnap && !ordersSnap.empty) {
        ordersSnap.forEach((doc) => {
          const o = doc.data() || {};
          if (o.date && o.date >= startPeriod) {
            dokuOrders.push({
              order_id: doc.id,
              status: o.status || "",
              payment_type: o.payment_type || "dp25",
              dp_percent: o.dp_percent || (o.payment_type === "dp50" ? 50 : 25),
              payment_method: o.payment_method || "va",
              doku_channel: o.doku_channel || "",
              nama: o.nama || "",
              no_hp: o.no_hp || "",
              date: o.date || "",
              slots: o.slots || [],
              pay_amount: o.pay_amount ?? o.dp_amount ?? 0,
              remaining_amount: o.remaining_amount || 0,
              total_amount: o.total_amount || 0,
              discount_amount: o.discount_amount || 0,
              promo_label: o.promo_label || "",
              created_at: o.created_at || ""
            });
          }
        });
      }

      return res.status(200).json({
        ok: true,
        period_start: startPeriod,
        period_end: endPeriod,
        gosport_history: gosportHist,
        doku_orders: dokuOrders
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({ error: err.message || "Gagal memuat riwayat." });
    }
  }

  if (!isAuthorized(req)) {
    return res.status(401).json({ error: "Unauthorized: SYNC_SECRET tidak valid." });
  }

  const apiKey = (process.env.GOSPORT_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({ error: "Env GOSPORT_API_KEY belum diatur di Vercel." });
  }

  try {
    const months = Math.max(1, Math.min(6, parseInt(process.env.GOSPORT_SYNC_MONTHS || "3", 10) || 3));
    const nowWita = getWitaNowParts();
    const startPeriod = nowWita.dateStr;
    const endPeriod = addMonthsStr(nowWita.year, nowWita.month, nowWita.day, months);
    const syncedAt = nowWita.isoWita;
    const dryRun = String(req.query?.dry || "") === "1";
    const forceBundle = String(req.query?.force || "") === "1";

    const [upcomingPaid, pendingUp, pendingResv] = await Promise.all([
      fetchUpcomingV2(apiKey, startPeriod, endPeriod),
      fetchUpcomingV2(apiKey, startPeriod, endPeriod, 100, 1).catch(() => []),
      fetchPendingReservationsV2(apiKey, nowWita).catch(() => [])
    ]);

    const newMap = {};
    // 1) Booking lunas / DP selalu menjadi prioritas utama
    for (const item of upcomingPaid) {
      newMap[item.slot_id] = item;
    }
    // 2) Tambahkan booking GoSport berstatus Menunggu Pembayaran (status_code=1) jika slot belum terisi DP/Lunas
    let pendingCount = 0;
    for (const item of [...pendingUp, ...pendingResv]) {
      if (!newMap[item.slot_id]) {
        newMap[item.slot_id] = item;
        pendingCount += 1;
      }
    }

    if (dryRun) {
      return res.status(200).json({
        ok: true,
        dry_run: true,
        synced_at: syncedAt,
        period_start: startPeriod,
        period_end: endPeriod,
        total_upcoming: upcomingPaid.length,
        total_pending: pendingCount
      });
    }

    const db = getDb();
    const colUp = db.collection("upcoming_bookings");
    const bundleRef = db.collection("meta").doc("upcoming_bundle");

    // 1) Diff-only sync: hanya 1 read untuk membaca bundle sebelumnya!
    const prevSnap = await bundleRef.get();
    const prevItems = prevSnap.exists && prevSnap.data()?.items ? prevSnap.data().items : {};

    // Pertahankan booking HARI INI yang jam mainnya baru saja lewat (hanya DP/Lunas, JANGAN pertahankan pending expired)
    // agar jadwal hari ini (misal 17:00-18:00) tetap tampil di web & rekap Admin sampai berganti hari!
    for (const [sid, oldItem] of Object.entries(prevItems)) {
      if (!newMap[sid] && oldItem && oldItem.date === startPeriod && Number(oldItem.status_code) !== 1) {
        const oldHour = parseInt(String(oldItem.time || "0").split(":")[0], 10);
        if (Number.isInteger(oldHour) && oldHour <= nowWita.hour) {
          newMap[sid] = oldItem;
        }
      }
    }
    const ops = [];
    let changedCount = 0;
    let deletedCount = 0;

    if (!prevSnap.exists || Object.keys(prevItems).length === 0) {
      const existingSnap = await colUp.select().get();
      const existingIds = new Set(existingSnap.docs.map((d) => d.id));
      for (const [sid, item] of Object.entries(newMap)) {
        if (!existingIds.has(sid)) {
          ops.push({ kind: "set", ref: colUp.doc(sid), data: { ...item, synced_at: syncedAt } });
          changedCount += 1;
        }
      }
      for (const sid of existingIds) {
        if (!newMap[sid]) {
          ops.push({ kind: "delete", ref: colUp.doc(sid) });
          deletedCount += 1;
        }
      }
    } else {
      for (const [sid, item] of Object.entries(newMap)) {
        if (stableJson(prevItems[sid]) !== stableJson(item)) {
          ops.push({ kind: "set", ref: colUp.doc(sid), data: { ...item, synced_at: syncedAt } });
          changedCount += 1;
        }
      }
      for (const sid of Object.keys(prevItems)) {
        if (!newMap[sid]) {
          ops.push({ kind: "delete", ref: colUp.doc(sid) });
          deletedCount += 1;
        }
      }
    }

    const totalMerged = Object.keys(newMap).length;
    const bundleChanged = forceBundle || !prevSnap.exists || changedCount > 0 || deletedCount > 0;
    if (bundleChanged) {
      ops.push({
        kind: "set",
        ref: bundleRef,
        data: {
          synced_at: syncedAt,
          period_start: startPeriod,
          period_end: endPeriod,
          total_upcoming: totalMerged,
          items: newMap
        }
      });
    }

    // Commit per 400 operasi (limit Firestore batch = 500)
    for (let i = 0; i < ops.length; i += 400) {
      const batch = db.batch();
      for (const op of ops.slice(i, i + 400)) {
        if (op.kind === "set") batch.set(op.ref, op.data);
        else batch.delete(op.ref);
      }
      await batch.commit();
    }

    // Pastikan meta/manual_bundle hanya direbuild saat forceBundle=1 (hemat 1.440 read Firestore/hari!)
    if (forceBundle) {
      try {
        await rebuildManualBundle(db);
      } catch (e) {
        console.warn("sync manual_bundle:", e.message);
      }
    }

    // Perbarui meta/sync_status (1 write per eksekusi -> sangat hemat)
    await db.collection("meta").doc("sync_status").set({
      last_sync_at: syncedAt,
      period_start: startPeriod,
      period_end: endPeriod,
      total_upcoming: upcomingPaid.length,
      total_pending: pendingCount,
      changed_docs: changedCount,
      deleted_stale: deletedCount,
      arena_name: "Singaraja Soccerfield",
      source: "gosport_openapi_v2_vercel"
    });

    return res.status(200).json({
      ok: true,
      synced_at: syncedAt,
      period_start: startPeriod,
      period_end: endPeriod,
      total_upcoming: upcomingPaid.length,
      total_pending: pendingCount,
      changed_written: changedCount,
      stale_deleted: deletedCount,
      bundle_updated: bundleChanged
    });
  } catch (err) {
    console.error("sync-gosport error:", err);
    return res.status(500).json({ error: err.message || "Gagal sync GoSport" });
  }
};
