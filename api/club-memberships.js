const admin = require("firebase-admin");
const { getDb, setCors, pad2, rebuildManualBundle } = require("./_lib/firebase");

const ADMIN_EMAILS = ["antosfery@gmail.com"];
const HARI_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

async function verifyAdmin(req) {
  const m = String(req.headers?.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) throw Object.assign(new Error("Token Admin tidak ditemukan."), { statusCode: 401 });
  getDb();
  const decoded = await admin.auth().verifyIdToken(m[1].trim());
  if (!ADMIN_EMAILS.includes(String(decoded.email || "").toLowerCase())) {
    throw Object.assign(new Error("Khusus Admin."), { statusCode: 403 });
  }
  return decoded;
}

function generateWeeklyDates(startDateStr, targetDow, weeksCount) {
  const [y, m, d] = startDateStr.split("-").map(Number);
  const startDt = new Date(Date.UTC(y, m - 1, d));
  const diff = (targetDow - startDt.getUTCDay() + 7) % 7;
  startDt.setUTCDate(startDt.getUTCDate() + diff);

  const dates = [];
  for (let w = 0; w < weeksCount; w++) {
    const cur = new Date(startDt.getTime());
    cur.setUTCDate(startDt.getUTCDate() + w * 7);
    dates.push(
      `${cur.getUTCFullYear()}-${pad2(cur.getUTCMonth() + 1)}-${pad2(cur.getUTCDate())}`
    );
  }
  return dates;
}

module.exports = async function handler(req, res) {
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    await verifyAdmin(req);
    const db = getDb();
    const clubCol = db.collection("club_memberships");
    const manCol = db.collection("manual_closures");
    const upCol = db.collection("upcoming_bookings");

    // GET: daftar semua Club Membership + jumlah slot aktifnya di manual_closures
    if (req.method === "GET") {
      const clubId = String(req.query?.club_id || "").trim();

      // Detail tanggal-tanggal aktif milik 1 club (supaya Admin bisa hapus 1 tanggal tertentu!)
      if (clubId) {
        const [clubSnap, slotsSnap] = await Promise.all([
          clubCol.doc(clubId).get(),
          manCol.where("club_membership_id", "==", clubId).get()
        ]);
        if (!clubSnap.exists) {
          return res.status(404).json({ error: "Club membership tidak ditemukan." });
        }
        const slots = [];
        slotsSnap.forEach((doc) => {
          const d = doc.data() || {};
          slots.push({
            slot_id: doc.id,
            date: d.date,
            time: d.time,
            gosport_status: d.gosport_status || "synced_gosport"
          });
        });
        slots.sort((a, b) => a.slot_id.localeCompare(b.slot_id));
        return res.status(200).json({ ok: true, club: { id: clubSnap.id, ...clubSnap.data() }, slots });
      }

      const [clubsSnap, manSnap] = await Promise.all([
        clubCol.get(),
        manCol.where("source", "==", "club_membership").get()
      ]);

      const countByClub = {};
      manSnap.forEach((doc) => {
        const cid = (doc.data() || {}).club_membership_id;
        if (cid) countByClub[cid] = (countByClub[cid] || 0) + 1;
      });

      const clubs = [];
      clubsSnap.forEach((doc) => {
        const d = doc.data() || {};
        clubs.push({
          id: doc.id,
          ...d,
          active_slots_count: countByClub[doc.id] || 0
        });
      });
      clubs.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
      return res.status(200).json({ ok: true, clubs });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const op = String(body.op || "create").toLowerCase();

      // 1) Hapus 1 tanggal tertentu (misal pelanggan request tidak main di tanggal tersebut)
      if (op === "remove_date") {
        const clubId = String(body.club_id || "").trim();
        const dateStr = String(body.date || "").trim();
        if (!clubId || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          return res.status(400).json({ error: "club_id dan date (YYYY-MM-DD) wajib diisi." });
        }
        const snap = await manCol
          .where("club_membership_id", "==", clubId)
          .where("date", "==", dateStr)
          .get();

        if (snap.empty) {
          return res.status(404).json({ error: `Tidak ada jadwal club pada tanggal ${dateStr}.` });
        }
        const batch = db.batch();
        const removedSlots = [];
        snap.forEach((doc) => {
          batch.delete(doc.ref);
          removedSlots.push(doc.id);
        });
        await batch.commit();
        try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }

        return res.status(200).json({ ok: true, removed_date: dateStr, removed_slots: removedSlots });
      }

      // 1b) Sinkronkan ulang meta/manual_bundle setelah Admin ubah manual_closures
      if (op === "rebuild_manual_bundle") {
        const total = await rebuildManualBundle(db);
        return res.status(200).json({ ok: true, total_manual: total });
      }

      // 2) Hapus seluruh kontrak Club Membership & seluruh slot masa depannya
      if (op === "delete_club") {
        const clubId = String(body.club_id || "").trim();
        if (!clubId) return res.status(400).json({ error: "club_id wajib diisi." });

        const snap = await manCol.where("club_membership_id", "==", clubId).get();
        const refs = [];
        snap.forEach((doc) => refs.push(doc.ref));

        for (let i = 0; i < refs.length; i += 400) {
          const batch = db.batch();
          for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
          await batch.commit();
        }
        await clubCol.doc(clubId).delete();
        try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }
        return res.status(200).json({ ok: true, deleted_club_id: clubId, removed_slots_count: refs.length });
      }

      // 3) Buat Club Membership baru & kunci jadwal penuh selama 1 tahun (52 minggu) ke depan!
      const clubName = String(body.club_name || "").trim();
      const phone = String(body.phone || "").trim();
      const dayOfWeek = Number(body.day_of_week);
      const startHour = Number(body.start_hour);
      const duration = Math.max(1, Math.min(4, Number(body.duration || 1)));
      const weeks = Math.max(4, Math.min(53, Number(body.weeks || 52)));
      const startDate = String(body.start_date || "").trim();
      const notes = String(body.notes || "Club Membership Tahunan").trim();
      const gosportStatus = body.gosport_status === "pending_gosport" ? "pending_gosport" : "synced_gosport";

      if (clubName.length < 2) {
        return res.status(400).json({ error: "Nama Club / Tim wajib diisi." });
      }
      if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
        return res.status(400).json({ error: "Pilih hari rutin (Minggu–Sabtu)." });
      }
      if (!Number.isInteger(startHour) || startHour < 6 || startHour + duration - 1 > 23) {
        return res.status(400).json({ error: "Jam mulai + durasi harus antara 06:00–23:00." });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        return res.status(400).json({ error: "Tanggal mulai tidak valid." });
      }

      const dates = generateWeeklyDates(startDate, dayOfWeek, weeks);
      const candidateSlots = [];
      for (const dStr of dates) {
        for (let i = 0; i < duration; i++) {
          const h = startHour + i;
          const timeStr = `${pad2(h)}:00`;
          candidateSlots.push({
            slot_id: `${dStr}_${timeStr}`,
            date: dStr,
            time: timeStr
          });
        }
      }

      // Cek anti-bentrok terhadap seluruh upcoming_bookings & manual_closures yg sudah ada
      const [upSnap, manSnap] = await Promise.all([
        upCol.select().get(),
        manCol.select().get()
      ]);
      const busyIds = new Set();
      upSnap.forEach((doc) => busyIds.add(doc.id));
      manSnap.forEach((doc) => busyIds.add(doc.id));

      const clubId = `club_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
      const nowIso = new Date().toISOString();
      const toCreate = [];
      const skipped = [];

      for (const s of candidateSlots) {
        if (busyIds.has(s.slot_id)) {
          skipped.push(s.slot_id);
        } else {
          toCreate.push(s);
        }
      }

      const endDate = dates[dates.length - 1];
      const clubDoc = {
        club_name: clubName,
        phone,
        day_of_week: dayOfWeek,
        day_name: HARI_NAMES[dayOfWeek],
        start_hour: startHour,
        duration,
        weeks,
        start_date: dates[0],
        end_date: endDate,
        notes,
        gosport_status: gosportStatus,
        created_slots_count: toCreate.length,
        skipped_slots_count: skipped.length,
        created_at: nowIso,
        updated_at: nowIso
      };

      await clubCol.doc(clubId).set(clubDoc);

      for (let i = 0; i < toCreate.length; i += 400) {
        const batch = db.batch();
        for (const s of toCreate.slice(i, i + 400)) {
          batch.set(manCol.doc(s.slot_id), {
            slot_id: s.slot_id,
            date: s.date,
            time: s.time,
            public_label: "Member",
            nama_booking: clubName,
            no_wa: phone,
            keterangan: `${notes} (${HARI_NAMES[dayOfWeek]} rutin)`,
            aktivitas: "Singaraja Soccerfield - Mini Soccer",
            gosport_status: gosportStatus,
            source: "club_membership",
            club_membership_id: clubId,
            updated_at: nowIso,
            updated_by: "admin_club"
          });
        }
        await batch.commit();
      }

      try { await rebuildManualBundle(db); } catch (e) { console.warn("rebuildManualBundle:", e.message); }

      return res.status(200).json({
        ok: true,
        club: { id: clubId, ...clubDoc, active_slots_count: toCreate.length },
        created_count: toCreate.length,
        skipped_slots: skipped
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error("club-memberships api error:", err);
    return res.status(code).json({ error: err.message || "Gagal memproses Club Membership." });
  }
};
