const admin = require("firebase-admin");
const { getDb, setCors, pad2, getHourlyRate, rebuildManualBundle } = require("./_lib/firebase");

const MEMBER_DOMAIN = "member.singarajasoccerfield.my.id";

function getWitaNow() {
  const now = new Date();
  const wita = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const dateStr = `${wita.getUTCFullYear()}-${pad2(wita.getUTCMonth() + 1)}-${pad2(wita.getUTCDate())}`;
  return {
    dateStr,
    hour: wita.getUTCHours(),
    iso: `${dateStr}T${pad2(wita.getUTCHours())}:${pad2(wita.getUTCMinutes())}:${pad2(wita.getUTCSeconds())}+08:00`
  };
}

function parseDisplayName(raw, email) {
  let username = "";
  let phone = "";
  let displayName = "";
  if (raw) {
    try {
      const p = JSON.parse(raw);
      if (p && typeof p === "object") {
        username = String(p.u || "").trim();
        phone = String(p.p || "").trim();
        displayName = String(p.n || "").trim();
      }
    } catch {
      displayName = String(raw).trim();
    }
  }
  if (!username && email) {
    username = String(email).split("@")[0].replace(/^u_/, "");
  }
  return { username: username || "member", display_name: displayName || username || "member", phone };
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const authHeader = String(req.headers?.authorization || "");
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({ error: "Silakan login sebagai Member Special terlebih dahulu." });
    }

    const db = getDb();
    const decoded = await admin.auth().verifyIdToken(match[1].trim());
    const email = String(decoded.email || "").toLowerCase();
    if (!email.endsWith("@" + MEMBER_DOMAIN)) {
      return res.status(403).json({ error: "Khusus akun Member Special." });
    }

    const [authUser, memberSnap] = await Promise.all([
      admin.auth().getUser(decoded.uid),
      db.collection("members").doc(decoded.uid).get()
    ]);

    const memberData = memberSnap.exists ? (memberSnap.data() || {}) : {};
    if (memberData.member_type !== "special") {
      return res.status(403).json({ error: "Akun Anda belum berstatus Member Special. Hubungi Admin untuk aktivasi." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

    // Dukung format keranjang multi-tanggal `items: [{date, hour}]` maupun format lama `{date, hours}`
    let rawItems = [];
    if (Array.isArray(body.items) && body.items.length > 0) {
      rawItems = body.items;
    } else if (body.date && Array.isArray(body.hours)) {
      rawItems = body.hours.map((h) => ({ date: body.date, hour: h }));
    }

    const slotMap = new Map();
    for (const it of rawItems) {
      const d = String(it?.date || "").trim();
      const h = Number(it?.hour);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      if (!Number.isInteger(h) || h < 6 || h > 23) continue;
      const time = `${pad2(h)}:00`;
      const slot_id = `${d}_${time}`;
      if (!slotMap.has(slot_id)) {
        slotMap.set(slot_id, {
          slot_id,
          date: d,
          hour: h,
          time,
          price: getHourlyRate(h, d)
        });
      }
    }

    const slots = [...slotMap.values()].sort((a, b) => a.slot_id.localeCompare(b.slot_id));
    if (!slots.length || slots.length > 12) {
      return res.status(400).json({ error: "Pilih minimal 1 jadwal (maksimal 12 slot sekali booking)." });
    }

    // Tolak slot yang sudah lewat (WITA)
    const nowWita = getWitaNow();
    for (const s of slots) {
      if (s.date < nowWita.dateStr || (s.date === nowWita.dateStr && s.hour <= nowWita.hour)) {
        return res.status(400).json({ error: `Jadwal ${s.date} jam ${s.time} sudah lewat dan tidak dapat dibooking.` });
      }
    }

    const fromAuth = parseDisplayName(authUser.displayName, email);
    const memberName = String(memberData.display_name || fromAuth.display_name || fromAuth.username).trim();
    const memberPhone = String(memberData.phone || fromAuth.phone || "").trim();
    const memberUsername = String(memberData.username || fromAuth.username).trim();

    const totalAmount = slots.reduce((sum, s) => sum + s.price, 0);
    const discountAmount = Math.max(0, Math.min(totalAmount, Number(body.discount_amount || 0)));
    const finalTotal = Math.max(0, totalAmount - discountAmount);
    const promoNote = String(body.promo_note || "").trim();
    const nowMs = Date.now();
    const nowIso = nowWita.iso;

    // Transaksi ATOMIK anti-bentrok untuk SEMUA tanggal & jam di keranjang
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
          throw Object.assign(new Error(`Jadwal ${s.date} jam ${s.time} sudah dibooking pelanggan lain.`), { statusCode: 409 });
        }
        if (manSnap.exists) {
          throw Object.assign(new Error(`Jadwal ${s.date} jam ${s.time} sudah terisi / ditutup.`), { statusCode: 409 });
        }
        if (holdSnap.exists && Number((holdSnap.data() || {}).expires_at_ms || 0) > nowMs) {
          throw Object.assign(new Error(`Jadwal ${s.date} jam ${s.time} sedang dalam proses pembayaran pelanggan lain.`), { statusCode: 409 });
        }
      }

      for (const s of slots) {
        tx.set(db.collection("manual_closures").doc(s.slot_id), {
          slot_id: s.slot_id,
          date: s.date,
          time: s.time,
          public_label: "Booked",
          nama_booking: memberName,
          no_wa: memberPhone,
          keterangan: `Member Special (Tanpa DP) • @${memberUsername}${promoNote ? ` • ${promoNote}` : ""}`,
          aktivitas: "Singaraja Soccerfield - Mini Soccer",
          gosport_status: "pending_gosport",
          source: "member_special_instant",
          member_uid: decoded.uid,
          total_amount: s.price,
          discount_amount: discountAmount,
          final_total: finalTotal,
          updated_at: nowIso,
          updated_by: `member_special:${memberUsername}`
        });
      }
    });

    try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }

    return res.status(200).json({
      ok: true,
      booked_at: nowIso,
      member_name: memberName,
      member_phone: memberPhone,
      total_amount: totalAmount,
      discount_amount: discountAmount,
      final_total: finalTotal,
      promo_note: promoNote,
      slots
    });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error("special-booking error:", err);
    return res.status(code).json({ error: err.message || "Gagal memproses booking Member Special." });
  }
};
