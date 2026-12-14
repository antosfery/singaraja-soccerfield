import { APP_CONFIG, firebaseConfig, isFirebaseConfigured } from "./firebase-config.js?v=20261214i";

const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const HARI_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];
const BULAN_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const DEMO_STORAGE_KEY = "gosport_manual_closures_preview_v1";
const DEMO_ADMIN_KEY = "gosport_demo_admin_logged_in";
const LIVE_CACHE_KEY = "gosport_live_schedule_cache_v1";

const state = {
  useFirebase: isFirebaseConfigured(),
  db: null,
  auth: null,
  fbModules: null,
  adminUser: null,
  activeView: "home", // "home" | "schedule" (jadwal baru muncul setelah klik "Cek Jadwal" atau Admin login)
  isLoading: true,
  loadError: null,
  upcomingMap: new Map(), // slot_id -> booking object
  manualMap: new Map(),   // slot_id -> closure object
  memberPhones: new Set(), // handphone dengan >= 3 booking -> dianggap Member
  syncMeta: null,
  selectedDate: getTodayWitaStr(),
  viewYear: Number(getTodayWitaStr().slice(0, 4)),
  viewMonth: Number(getTodayWitaStr().slice(5, 7)) - 1,
  filter: "all",
  // Pilihan slot pelanggan pada tanggal terpilih (set of hour ints)
  customerSelectedHours: new Set(),
  // State modal admin
  modalMode: "create",
  modalDate: null,
  modalHour: null
};

const el = {
  arenaTitle: document.getElementById("arenaTitle"),
  headerSub: document.getElementById("headerSub"),
  syncSubtitle: document.getElementById("syncSubtitle"),
  modeBadge: document.getElementById("modeBadge"),
  previewBanner: document.getElementById("previewBanner"),
  btnDemoHint: document.getElementById("btnDemoHint"),
  btnExportCsv: document.getElementById("btnExportCsv"),
  btnAdminAuth: document.getElementById("btnAdminAuth"),
  btnAdminLogoutAlt: document.getElementById("btnAdminLogoutAlt"),
  adminStatsSection: document.getElementById("adminStatsSection"),
  adminSidebar: document.getElementById("adminSidebar"),
  adminFilterBar: document.getElementById("adminFilterBar"),
  introSplash: document.getElementById("introSplash"),
  homeView: document.getElementById("homeView"),
  scheduleView: document.getElementById("scheduleView"),
  scheduleBackBar: document.getElementById("scheduleBackBar"),
  btnBackHome: document.getElementById("btnBackHome"),
  btnBrandHome: document.getElementById("btnBrandHome"),
  btnDockAdmin: document.getElementById("btnDockAdmin"),
  dockAdminLabel: document.getElementById("dockAdminLabel"),
  publicTopNav: document.getElementById("publicTopNav"),
  galleryGrid: document.getElementById("galleryGrid"),
  lightboxModal: document.getElementById("lightboxModal"),
  lightboxImg: document.getElementById("lightboxImg"),
  lightboxCaption: document.getElementById("lightboxCaption"),
  btnCloseLightbox: document.getElementById("btnCloseLightbox"),
  mainLayout: document.getElementById("mainLayout"),
  statUpcoming: document.getElementById("statUpcoming"),
  statPeriod: document.getElementById("statPeriod"),
  statManual: document.getElementById("statManual"),
  statPendingGosport: document.getElementById("statPendingGosport"),
  statAvailable: document.getElementById("statAvailable"),
  statSelectedDateLabel: document.getElementById("statSelectedDateLabel"),
  statRole: document.getElementById("statRole"),
  quickDatePicker: document.getElementById("quickDatePicker"),
  quickDateStrip: document.getElementById("quickDateStrip"),
  btnPrevMonth: document.getElementById("btnPrevMonth"),
  btnNextMonth: document.getElementById("btnNextMonth"),
  btnToday: document.getElementById("btnToday"),
  monthLabel: document.getElementById("monthLabel"),
  calendarDays: document.getElementById("calendarDays"),
  searchInput: document.getElementById("searchInput"),
  searchResults: document.getElementById("searchResults"),
  selectedDayTitle: document.getElementById("selectedDayTitle"),
  selectedDaySummary: document.getElementById("selectedDaySummary"),
  filterPills: document.getElementById("filterPills"),
  slotsList: document.getElementById("slotsList"),
  bookingBar: document.getElementById("bookingBar"),
  bookingBarTitle: document.getElementById("bookingBarTitle"),
  bookingBarDetail: document.getElementById("bookingBarDetail"),
  btnClearSelection: document.getElementById("btnClearSelection"),
  btnBookingWa: document.getElementById("btnBookingWa"),
  fabWa: document.getElementById("fabWa"),
  closureModal: document.getElementById("closureModal"),
  closureModalTitle: document.getElementById("closureModalTitle"),
  closureForm: document.getElementById("closureForm"),
  modalSlotSummary: document.getElementById("modalSlotSummary"),
  durationRow: document.getElementById("durationRow"),
  inputDuration: document.getElementById("inputDuration"),
  inputPublicLabel: document.getElementById("inputPublicLabel"),
  conflictAlert: document.getElementById("conflictAlert"),
  inputNama: document.getElementById("inputNama"),
  inputWa: document.getElementById("inputWa"),
  inputKet: document.getElementById("inputKet"),
  inputGosportStatus: document.getElementById("inputGosportStatus"),
  btnDeleteClosure: document.getElementById("btnDeleteClosure"),
  btnSubmitClosure: document.getElementById("btnSubmitClosure"),
  btnCloseClosureModal: document.getElementById("btnCloseClosureModal"),
  btnCancelClosure: document.getElementById("btnCancelClosure"),
  authModal: document.getElementById("authModal"),
  authForm: document.getElementById("authForm"),
  authModeDesc: document.getElementById("authModeDesc"),
  authFirebaseFields: document.getElementById("authFirebaseFields"),
  authDemoFields: document.getElementById("authDemoFields"),
  authEmail: document.getElementById("authEmail"),
  authPassword: document.getElementById("authPassword"),
  authPin: document.getElementById("authPin"),
  authError: document.getElementById("authError"),
  btnCloseAuthModal: document.getElementById("btnCloseAuthModal"),
  btnCancelAuth: document.getElementById("btnCancelAuth"),
  toast: document.getElementById("toast")
};

function getTodayWitaStr() {
  const now = new Date();
  const witaMs = now.getTime() + (now.getTimezoneOffset() + 8 * 60) * 60000;
  const d = new Date(witaMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function makeSlotId(dateStr, hourInt) {
  return `${dateStr}_${pad2(hourInt)}:00`;
}

function formatHourRange(hourInt) {
  const next = hourInt + 1 === 24 ? "00:00" : `${pad2(hourInt + 1)}:00`;
  return `${pad2(hourInt)}:00 - ${next}`;
}

function formatDateLong(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${HARI_ID[dt.getDay()]}, ${d} ${BULAN_ID[m - 1]} ${y}`;
}

function formatRp(num) {
  if (!num) return "";
  return "Rp " + Number(num).toLocaleString("id-ID");
}

function toWaNumber(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return "62" + digits;
}

function buildWaUrl(phone, text = "") {
  const num = toWaNumber(phone);
  if (!num) return "#";
  return text ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : `https://wa.me/${num}`;
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add("hidden"), 3400);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function recomputeMemberPhones() {
  const counts = {};
  for (const b of state.upcomingMap.values()) {
    const key = (b.handphone || b.user_id || b.fullname || "").trim().toLowerCase();
    if (!key) continue;
    counts[key] = (counts[key] || 0) + 1;
  }
  state.memberPhones = new Set(Object.entries(counts).filter(([, c]) => c >= 3).map(([k]) => k));
}

function getUpcomingPublicLabel(b) {
  const key = (b.handphone || b.user_id || b.fullname || "").trim().toLowerCase();
  if (b.public_label) return b.public_label;
  if (key && state.memberPhones.has(key)) return "Member";
  return "Booked";
}

function getManualPublicLabel(c) {
  if (c.public_label) return c.public_label;
  const ket = String(c.keterangan || "").toLowerCase();
  if (ket.includes("member")) return "Member";
  return "Closed";
}

// ============================================================================
// INISIALISASI DATA
// ============================================================================

function runIntroSplash() {
  if (!el.introSplash) return;
  setTimeout(() => {
    el.introSplash.classList.add("is-done");
  }, 1050);
}

function setActiveView(viewName, scrollToTop = true) {
  state.activeView = viewName === "schedule" ? "schedule" : "home";
  renderHeaderAndVisibility();
  renderCustomerBookingBar();
  if (state.activeView === "schedule") {
    renderQuickDateStrip();
    renderSlotsForSelectedDay();
  }
  if (scrollToTop) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

async function initApp() {
  el.arenaTitle.textContent = APP_CONFIG.arenaName.toUpperCase();
  el.fabWa.href = buildWaUrl(
    APP_CONFIG.bookingWaNumber,
    `Halo Admin ${APP_CONFIG.arenaName}, saya mau tanya jadwal booking lapangan.`
  );

  runIntroSplash();
  bindUIEvents();

  if (state.useFirebase) {
    await initFirebaseMode();
  } else {
    await initPreviewMode();
  }
}

function saveLiveCache() {
  try {
    localStorage.setItem(
      LIVE_CACHE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        syncMeta: state.syncMeta,
        upcoming: Object.fromEntries(state.upcomingMap.entries()),
        manual: Object.fromEntries(state.manualMap.entries())
      })
    );
  } catch {}
}

function restoreLiveCache() {
  try {
    const raw = localStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return false;
    const cached = JSON.parse(raw);
    if (!cached || !cached.upcoming) return false;
    state.upcomingMap.clear();
    for (const [k, v] of Object.entries(cached.upcoming)) state.upcomingMap.set(k, v);
    recomputeMemberPhones();
    state.manualMap.clear();
    for (const [k, v] of Object.entries(cached.manual || {})) state.manualMap.set(k, v);
    if (cached.syncMeta) state.syncMeta = cached.syncMeta;
    return state.upcomingMap.size > 0 || state.manualMap.size > 0;
  } catch {
    return false;
  }
}

async function loadPublicScheduleFallback() {
  try {
    const resp = await fetch("./data/public_schedule.json?v=20261214g", { cache: "no-store" });
    if (!resp.ok) return false;
    const pub = await resp.json();
    if (state.upcomingMap.size === 0 && pub.upcoming) {
      for (const [sid, val] of Object.entries(pub.upcoming)) state.upcomingMap.set(sid, val);
    }
    if (state.manualMap.size === 0 && pub.manual) {
      for (const [sid, val] of Object.entries(pub.manual)) state.manualMap.set(sid, val);
    }
    if (!state.syncMeta && pub.meta) state.syncMeta = pub.meta;
    state.isLoading = false;
    state.loadError = null;
    renderAll();
    return true;
  } catch {
    return false;
  }
}

async function initFirebaseMode() {
  el.modeBadge.textContent = "Firebase Live";
  el.modeBadge.className = "badge badge-live";

  // Tampilkan cache lokal seketika jika tersedia (0ms render), atau fallback jadwal publik tanpa PII
  const hadCache = restoreLiveCache();
  if (!hadCache) {
    await loadPublicScheduleFallback();
  } else {
    state.isLoading = false;
    renderAll();
  }

  try {
    const [appMod, fsMod, authMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js"),
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js")
    ]);

    const app = appMod.initializeApp(firebaseConfig);
    state.db = fsMod.initializeFirestore
      ? fsMod.initializeFirestore(app, { experimentalForceLongPolling: true })
      : fsMod.getFirestore(app);
    state.auth = authMod.getAuth(app);
    state.fbModules = { fs: fsMod, auth: authMod };

    authMod.onAuthStateChanged(state.auth, (user) => {
      state.adminUser = user ? { email: user.email || "Admin" } : null;
      state.customerSelectedHours.clear();
      renderAll();
    });

    // Hemat 99% read: cukup 1 dokumen meta/upcoming_bundle untuk semua 230+ booking upcoming!
    let fallbackUpcomingAttached = false;
    const attachFallbackUpcomingCollection = () => {
      if (fallbackUpcomingAttached) return;
      fallbackUpcomingAttached = true;
      fsMod.onSnapshot(
        fsMod.collection(state.db, "upcoming_bookings"),
        (snap) => {
          state.upcomingMap.clear();
          snap.forEach((docSnap) => state.upcomingMap.set(docSnap.id, docSnap.data()));
          recomputeMemberPhones();
          state.isLoading = false;
          state.loadError = null;
          saveLiveCache();
          renderAll();
        },
        (err) => {
          console.warn("onSnapshot upcoming_bookings:", err);
          if (state.upcomingMap.size === 0) {
            state.loadError = "Koneksi jadwal sibuk. Coba muat ulang sebentar lagi.";
            state.isLoading = false;
            renderAll();
          }
        }
      );
    };

    fsMod.onSnapshot(
      fsMod.doc(state.db, "meta", "upcoming_bundle"),
      (docSnap) => {
        if (docSnap.exists() && docSnap.data()?.items) {
          const items = docSnap.data().items;
          state.upcomingMap.clear();
          for (const [sid, data] of Object.entries(items)) {
            state.upcomingMap.set(sid, data);
          }
          recomputeMemberPhones();
          state.isLoading = false;
          state.loadError = null;
          saveLiveCache();
          renderAll();
        } else {
          attachFallbackUpcomingCollection();
        }
      },
      (err) => {
        console.warn("onSnapshot upcoming_bundle:", err);
        attachFallbackUpcomingCollection();
      }
    );

    fsMod.onSnapshot(
      fsMod.collection(state.db, "manual_closures"),
      (snap) => {
        state.manualMap.clear();
        snap.forEach((docSnap) => state.manualMap.set(docSnap.id, docSnap.data()));
        state.isLoading = false;
        saveLiveCache();
        renderAll();
      },
      (err) => {
        console.warn("onSnapshot manual_closures:", err);
        state.isLoading = false;
        renderAll();
      }
    );

    fsMod.onSnapshot(
      fsMod.doc(state.db, "meta", "sync_status"),
      (docSnap) => {
        if (docSnap.exists()) {
          state.syncMeta = docSnap.data();
          saveLiveCache();
          renderHeaderAndVisibility();
        }
      },
      (err) => console.warn("onSnapshot meta:", err)
    );
  } catch (err) {
    console.error("Firebase SDK init error:", err);
    if (state.upcomingMap.size === 0) {
      state.loadError = "Gagal menghubungkan ke Firebase: " + (err.message || err);
    }
    state.isLoading = false;
    renderAll();
  }
}

async function initPreviewMode() {
  el.modeBadge.textContent = "Preview Lokal";
  el.modeBadge.className = "badge badge-preview";

  if (localStorage.getItem(DEMO_ADMIN_KEY) === "1") {
    state.adminUser = { email: "Admin (Preview)" };
  }

  try {
    const resp = await fetch("./data/live_snapshot.json", { cache: "no-store" });
    if (resp.ok) {
      const snap = await resp.json();
      state.syncMeta = snap.meta || null;
      state.upcomingMap.clear();
      for (const b of snap.upcoming_bookings || []) state.upcomingMap.set(b.slot_id, b);
      state.manualMap.clear();
      for (const c of snap.manual_closures || []) state.manualMap.set(c.slot_id, c);
      recomputeMemberPhones();
    }
  } catch (err) {
    console.warn("Tidak dapat membaca live_snapshot.json:", err);
  }

  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) || "{}");
    for (const [sid, val] of Object.entries(saved)) {
      if (val === null) state.manualMap.delete(sid);
      else if (!state.upcomingMap.has(sid)) state.manualMap.set(sid, val);
    }
  } catch {}

  state.isLoading = false;
  renderAll();
}

function savePreviewOverride(slotId, payloadOrNull) {
  const saved = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) || "{}");
  saved[slotId] = payloadOrNull;
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(saved));
}

// ============================================================================
// RENDER UI (MODE PUBLIK vs MODE ADMIN)
// ============================================================================

function renderAll() {
  renderHeaderAndVisibility();
  renderQuickDateStrip();
  if (state.adminUser) {
    renderAdminStats();
    renderAdminCalendar();
  }
  renderSlotsForSelectedDay();
  renderCustomerBookingBar();
}

function renderHeaderAndVisibility() {
  const isAdmin = Boolean(state.adminUser);
  const showSchedule = isAdmin || state.activeView === "schedule";

  document.body.classList.toggle("is-admin", isAdmin);
  if (el.homeView) el.homeView.classList.toggle("hidden", showSchedule);
  if (el.scheduleView) el.scheduleView.classList.toggle("hidden", !showSchedule);
  if (el.scheduleBackBar) el.scheduleBackBar.classList.toggle("hidden", isAdmin);

  el.adminStatsSection.classList.toggle("hidden", !isAdmin);
  el.adminSidebar.classList.toggle("hidden", !isAdmin);
  el.adminFilterBar.classList.toggle("hidden", !isAdmin);
  el.btnExportCsv.classList.toggle("hidden", !isAdmin);
  el.modeBadge.classList.toggle("hidden", !isAdmin);
  el.previewBanner.classList.toggle("hidden", !(isAdmin && !state.useFirebase));
  if (el.publicTopNav) el.publicTopNav.classList.toggle("hidden", isAdmin);

  el.mainLayout.classList.toggle("admin-layout", isAdmin);
  el.mainLayout.classList.toggle("public-layout", !isAdmin);

  el.btnAdminAuth.textContent = isAdmin ? "🔓 Keluar Admin" : "Masuk";
  el.btnAdminAuth.classList.toggle("active", isAdmin);
  if (el.dockAdminLabel) el.dockAdminLabel.textContent = isAdmin ? "Keluar" : "Admin";

  // Sinkronkan status aktif navigasi atas & bottom dock
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    const isCurrent = btn.dataset.nav === (showSchedule ? "schedule" : "home");
    btn.classList.toggle("is-active", isCurrent);
  });

  el.headerSub.textContent = isAdmin
    ? `Mode Admin (${state.adminUser.email})`
    : `${APP_CONFIG.sportName} • Singaraja, Bali`;

  if (state.syncMeta && state.syncMeta.last_sync_at) {
    const ts = state.syncMeta.last_sync_at.replace("T", " ").slice(0, 16);
    el.syncSubtitle.textContent = `Sync: ${ts} WITA`;
    el.statPeriod.textContent = `${state.syncMeta.period_start || ""} s.d. ${state.syncMeta.period_end || ""}`;
  } else {
    el.syncSubtitle.textContent = "Menunggu sync GoSport v2";
    el.statPeriod.textContent = "-";
  }
}

function renderQuickDateStrip() {
  el.quickDatePicker.value = state.selectedDate;
  const todayStr = getTodayWitaStr();
  const [ty, tm, td] = todayStr.split("-").map(Number);
  const baseDate = new Date(ty, tm - 1, td);

  const frag = document.createDocumentFragment();
  for (let i = 0; i < 14; i++) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() + i);
    const dateStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "date-chip" + (dateStr === state.selectedDate ? " active" : "");
    btn.innerHTML = `
      <span class="dc-day">${i === 0 ? "Hari Ini" : HARI_SHORT[d.getDay()]}</span>
      <span class="dc-num">${d.getDate()}</span>
      <span class="dc-mon">${BULAN_SHORT[d.getMonth()]}</span>
    `;
    btn.addEventListener("click", () => selectDate(dateStr));
    frag.appendChild(btn);
  }
  el.quickDateStrip.innerHTML = "";
  el.quickDateStrip.appendChild(frag);
}

function selectDate(dateStr) {
  if (state.selectedDate !== dateStr) {
    state.selectedDate = dateStr;
    state.customerSelectedHours.clear();
  }
  const [y, m] = dateStr.split("-").map(Number);
  state.viewYear = y;
  state.viewMonth = m - 1;
  renderAll();
}

function renderAdminStats() {
  el.statUpcoming.textContent = state.upcomingMap.size;
  el.statManual.textContent = state.manualMap.size;

  let pendingCount = 0;
  for (const c of state.manualMap.values()) {
    if (c.gosport_status === "pending_gosport") pendingCount++;
  }
  el.statPendingGosport.textContent =
    pendingCount > 0 ? `${pendingCount} belum ditutup di GoSport` : "Semua sudah tutup di GoSport";

  let avail = 0;
  for (let h = APP_CONFIG.openHour; h <= APP_CONFIG.closeHour; h++) {
    const sid = makeSlotId(state.selectedDate, h);
    if (!state.upcomingMap.has(sid) && !state.manualMap.has(sid)) avail++;
  }
  el.statAvailable.textContent = avail;
  el.statSelectedDateLabel.textContent = formatDateLong(state.selectedDate);
}

function renderAdminCalendar() {
  el.monthLabel.textContent = `${BULAN_ID[state.viewMonth]} ${state.viewYear}`;

  const busyCount = {};
  for (const b of state.upcomingMap.values()) busyCount[b.date] = (busyCount[b.date] || 0) + 1;
  for (const c of state.manualMap.values()) busyCount[c.date] = (busyCount[c.date] || 0) + 1;

  const firstDay = new Date(state.viewYear, state.viewMonth, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
  const prevMonthDays = new Date(state.viewYear, state.viewMonth, 0).getDate();
  const todayStr = getTodayWitaStr();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const frag = document.createDocumentFragment();
  for (let i = 0; i < totalCells; i++) {
    let y = state.viewYear;
    let m = state.viewMonth;
    let d;
    let otherMonth = false;

    if (i < startOffset) {
      d = prevMonthDays - startOffset + i + 1;
      m -= 1;
      if (m < 0) { m = 11; y -= 1; }
      otherMonth = true;
    } else if (i >= startOffset + daysInMonth) {
      d = i - (startOffset + daysInMonth) + 1;
      m += 1;
      if (m > 11) { m = 0; y += 1; }
      otherMonth = true;
    } else {
      d = i - startOffset + 1;
    }

    const dateStr = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-cell";
    if (otherMonth) btn.classList.add("other-month");
    if (dateStr === todayStr) btn.classList.add("today");
    if (dateStr === state.selectedDate) btn.classList.add("selected");

    const cnt = busyCount[dateStr] || 0;
    btn.innerHTML = `
      <span class="day-num">${d}</span>
      <span class="day-badges">${cnt ? `<span class="mini-pill">${cnt}</span>` : ""}</span>
    `;
    btn.addEventListener("click", () => selectDate(dateStr));
    frag.appendChild(btn);
  }
  el.calendarDays.innerHTML = "";
  el.calendarDays.appendChild(frag);
}

function renderSlotsForSelectedDay() {
  const isAdmin = Boolean(state.adminUser);
  el.selectedDayTitle.textContent = formatDateLong(state.selectedDate);
  el.slotsList.className = isAdmin ? "slots-grid-admin" : "slots-grid-public";

  if (state.isLoading) {
    el.selectedDaySummary.textContent = "Memuat jadwal terbaru...";
    el.slotsList.innerHTML = `<div class="loading-box">⏳ Memuat jadwal terbaru dari database...</div>`;
    return;
  }

  if (state.loadError && state.upcomingMap.size === 0 && state.manualMap.size === 0) {
    el.selectedDaySummary.textContent = "Gagal memuat jadwal";
    el.slotsList.innerHTML = `<div class="loading-box">⚠️ ${escapeHtml(state.loadError)}<br/><br/>Coba muat ulang halaman.</div>`;
    return;
  }

  let availCount = 0;
  let busyCount = 0;
  const htmlParts = [];

  for (let h = APP_CONFIG.openHour; h <= APP_CONFIG.closeHour; h++) {
    const sid = makeSlotId(state.selectedDate, h);
    const up = state.upcomingMap.get(sid);
    const man = state.manualMap.get(sid);
    const rangeLabel = formatHourRange(h);

    if (!isAdmin) {
      // ================================================================
      // MODE PUBLIK / PELANGGAN: Hanya Hijau (Tersedia) & Merah (Closed/Booked/Member)
      // ================================================================
      if (up) {
        busyCount++;
        const pubStatus = getUpcomingPublicLabel(up);
        htmlParts.push(`
          <div class="tile-public tile-busy" aria-disabled="true">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">${escapeHtml(pubStatus)}</span>
          </div>
        `);
      } else if (man) {
        busyCount++;
        const pubStatus = getManualPublicLabel(man);
        htmlParts.push(`
          <div class="tile-public tile-busy" aria-disabled="true">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">${escapeHtml(pubStatus)}</span>
          </div>
        `);
      } else {
        availCount++;
        const isSelected = state.customerSelectedHours.has(h);
        htmlParts.push(`
          <button type="button" class="tile-public tile-available ${isSelected ? "tile-selected" : ""}" data-action="customer-toggle" data-hour="${h}">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">${isSelected ? "✓ Dipilih" : "Tersedia"}</span>
          </button>
        `);
      }
    } else {
      // ================================================================
      // MODE ADMIN: Detail Lengkap + Aksi Tutup/Edit Anti-Bentrok
      // ================================================================
      if (up) {
        busyCount++;
        if (state.filter !== "all" && state.filter !== "upcoming") continue;
        const pubStatus = getUpcomingPublicLabel(up);
        const waUrl = buildWaUrl(up.handphone);
        const isDp = String(up.status || "").toUpperCase() === "DP" || up.status_code === 2;
        htmlParts.push(`
          <div class="slot-admin admin-busy">
            <div class="slot-top">
              <span class="slot-time">${rangeLabel}</span>
              <span class="slot-tag tag-red">${escapeHtml(pubStatus)} • ${escapeHtml(up.status || "GoSport")}</span>
            </div>
            <div class="slot-title">${escapeHtml(up.fullname || "Pelanggan GoSport")}</div>
            <div class="slot-meta">
              <span>${up.handphone ? `HP: ${escapeHtml(up.handphone)}` : "Tanpa No HP"}${up.pin_doorlock ? ` • PIN: <strong>${escapeHtml(up.pin_doorlock)}</strong>` : ""}</span>
              ${up.price ? `<span>Harga: ${formatRp(up.price)}${isDp && up.dp ? ` (DP ${formatRp(up.dp)})` : ""}</span>` : ""}
            </div>
            <div class="slot-actions">
              ${up.handphone ? `<a class="wa-link" href="${waUrl}" target="_blank" rel="noopener">💬 Chat WA</a>` : `<span></span>`}
              <span class="muted">🔒 GoSport Live</span>
            </div>
          </div>
        `);
      } else if (man) {
        busyCount++;
        if (state.filter !== "all" && state.filter !== "manual") continue;
        const pubStatus = getManualPublicLabel(man);
        const waUrl = buildWaUrl(man.no_wa);
        const isPending = man.gosport_status === "pending_gosport";
        htmlParts.push(`
          <div class="slot-admin admin-closed" data-action="admin-edit" data-hour="${h}">
            <div class="slot-top">
              <span class="slot-time">${rangeLabel}</span>
              <span class="slot-tag ${isPending ? "tag-red-outline" : "tag-red"}">
                ${escapeHtml(pubStatus)}${isPending ? " • Belum di GoSport" : ""}
              </span>
            </div>
            <div class="slot-title">${escapeHtml(man.nama_booking || "Closed (Belum ada nama)")}</div>
            <div class="slot-meta">
              <span>${man.no_wa ? `WA: ${escapeHtml(man.no_wa)}` : "WA: -"}</span>
              ${man.keterangan ? `<span>Ket: <strong>${escapeHtml(man.keterangan)}</strong></span>` : ""}
            </div>
            <div class="slot-actions">
              ${man.no_wa ? `<a class="wa-link" href="${waUrl}" target="_blank" rel="noopener" onclick="event.stopPropagation()">💬 Chat WA</a>` : `<span></span>`}
              <span class="muted">✏️ Edit / Buka</span>
            </div>
          </div>
        `);
      } else {
        availCount++;
        if (state.filter !== "all" && state.filter !== "empty") continue;
        htmlParts.push(`
          <div class="slot-admin admin-available" data-action="admin-create" data-hour="${h}">
            <div class="slot-top">
              <span class="slot-time">${rangeLabel}</span>
              <span class="slot-tag tag-green">Tersedia</span>
            </div>
            <div class="slot-title">+ Klik untuk Tutup Jadwal</div>
            <div class="slot-meta">
              <span>Otomatis cek anti-bentrok sebelum simpan</span>
            </div>
          </div>
        `);
      }
    }
  }

  el.selectedDaySummary.textContent = `${availCount} jam tersedia • ${busyCount} jam terisi / tutup`;
  el.slotsList.innerHTML = htmlParts.length
    ? htmlParts.join("")
    : `<p class="muted">Tidak ada slot untuk filter ini.</p>`;
}

function renderCustomerBookingBar() {
  const isAdmin = Boolean(state.adminUser);
  if (isAdmin || state.activeView !== "schedule" || state.customerSelectedHours.size === 0) {
    el.bookingBar.classList.add("hidden");
    document.body.classList.remove("has-booking-bar");
    return;
  }

  const sortedHours = [...state.customerSelectedHours].sort((a, b) => a - b);
  const rangesText = sortedHours.map(formatHourRange).join(", ");
  el.bookingBarTitle.textContent = `${sortedHours.length} Jam Dipilih (${formatDateLong(state.selectedDate)})`;
  el.bookingBarDetail.textContent = `Jam: ${rangesText}`;
  el.bookingBar.classList.remove("hidden");
  document.body.classList.add("has-booking-bar");
}

function handleCustomerBookingWa() {
  const sortedHours = [...state.customerSelectedHours].sort((a, b) => a - b);
  if (!sortedHours.length) return;

  // Pastikan slot yang dipilih tidak mendadak bentrok saat realtime update masuk
  for (const h of sortedHours) {
    const sid = makeSlotId(state.selectedDate, h);
    if (state.upcomingMap.has(sid) || state.manualMap.has(sid)) {
      state.customerSelectedHours.delete(h);
      renderAll();
      showToast(`Jam ${formatHourRange(h)} baru saja terisi. Silakan pilih jam lain.`);
      return;
    }
  }

  const tanggalText = formatDateLong(state.selectedDate);
  const jamList = sortedHours.map(formatHourRange).join(", ");
  const msg =
    `Halo Admin ${APP_CONFIG.arenaName}, saya mau booking lapangan:\n` +
    `- Tanggal: ${tanggalText}\n` +
    `- Jam: ${jamList} (${sortedHours.length} jam)\n\n` +
    `Mohon konfirmasi ketersediaan & pembayarannya. Terima kasih.`;

  const waUrl = buildWaUrl(APP_CONFIG.bookingWaNumber, msg);
  window.open(waUrl, "_blank", "noopener");
}

// ============================================================================
// ADMIN: TUTUP JADWAL & CEK ANTI-BENTROK ATOMIK
// ============================================================================

function getTargetSlotsForModal(dateStr, startHour, durationHours) {
  const slots = [];
  for (let i = 0; i < durationHours; i++) {
    const h = startHour + i;
    if (h > 24) break;
    slots.push({ date: dateStr, hour: h, slotId: makeSlotId(dateStr, h) });
  }
  return slots;
}

function checkModalConflicts() {
  if (state.modalMode === "edit") {
    el.conflictAlert.classList.add("hidden");
    el.btnSubmitClosure.disabled = false;
    return [];
  }

  const dur = Number(el.inputDuration.value || 1);
  const targets = getTargetSlotsForModal(state.modalDate, state.modalHour, dur);
  const conflicts = [];

  for (const t of targets) {
    const up = state.upcomingMap.get(t.slotId);
    if (up) {
      conflicts.push(`Jam ${formatHourRange(t.hour)} BENTROK dengan Booking Upcoming (${up.fullname || "GoSport"}, ${up.status})`);
    }
    const man = state.manualMap.get(t.slotId);
    if (man) {
      conflicts.push(`Jam ${formatHourRange(t.hour)} SUDAH DITUTUP (${man.nama_booking || "Closed"})`);
    }
  }

  el.modalSlotSummary.innerHTML = `
    <strong>${formatDateLong(state.modalDate)}</strong><br/>
    Slot: <strong>${targets.map((t) => formatHourRange(t.hour)).join(", ")}</strong> (${targets.length} jam)
  `;

  if (conflicts.length > 0) {
    el.conflictAlert.innerHTML = `<strong>Tidak bisa disimpan (Bentrok):</strong><br/>• ${conflicts.join("<br/>• ")}`;
    el.conflictAlert.classList.remove("hidden");
    el.btnSubmitClosure.disabled = true;
  } else {
    el.conflictAlert.classList.add("hidden");
    el.btnSubmitClosure.disabled = false;
  }
  return conflicts;
}

function openClosureModal(mode, dateStr, hourInt) {
  state.modalMode = mode;
  state.modalDate = dateStr;
  state.modalHour = hourInt;

  if (mode === "create") {
    el.closureModalTitle.textContent = "Tutup Jadwal (Admin)";
    el.durationRow.classList.remove("hidden");
    el.inputDuration.value = "1";
    el.inputPublicLabel.value = "Closed";
    el.inputNama.value = "";
    el.inputWa.value = "";
    el.inputKet.value = "";
    el.inputGosportStatus.value = "pending_gosport";
    el.btnDeleteClosure.classList.add("hidden");
    el.btnSubmitClosure.textContent = "Simpan & Tutup";
  } else {
    const sid = makeSlotId(dateStr, hourInt);
    const existing = state.manualMap.get(sid) || {};
    el.closureModalTitle.textContent = "Edit / Buka Kembali Jadwal";
    el.durationRow.classList.add("hidden");
    el.modalSlotSummary.innerHTML = `
      <strong>${formatDateLong(dateStr)}</strong><br/>
      Slot: <strong>${formatHourRange(hourInt)}</strong>
    `;
    el.inputPublicLabel.value = getManualPublicLabel(existing);
    el.inputNama.value = existing.nama_booking || "";
    el.inputWa.value = existing.no_wa || "";
    el.inputKet.value = existing.keterangan || "";
    el.inputGosportStatus.value = existing.gosport_status || "synced_gosport";
    el.btnDeleteClosure.classList.remove("hidden");
    el.btnSubmitClosure.textContent = "Simpan Perubahan";
  }

  checkModalConflicts();
  el.closureModal.classList.remove("hidden");
  el.inputNama.focus();
}

function closeClosureModal() {
  el.closureModal.classList.add("hidden");
}

async function handleSubmitClosure(ev) {
  ev.preventDefault();
  const nama = el.inputNama.value.trim();
  const wa = el.inputWa.value.trim();
  const ket = el.inputKet.value.trim();
  const publicLabel = el.inputPublicLabel.value;
  const gsStatus = el.inputGosportStatus.value;

  if (!nama) {
    showToast("Nama booking wajib diisi.");
    return;
  }

  const dur = state.modalMode === "create" ? Number(el.inputDuration.value || 1) : 1;
  const targets = getTargetSlotsForModal(state.modalDate, state.modalHour, dur);

  if (state.modalMode === "create" && checkModalConflicts().length > 0) return;

  const nowIso = new Date().toISOString();
  el.btnSubmitClosure.disabled = true;

  try {
    if (state.useFirebase) {
      const { doc, runTransaction } = state.fbModules.fs;
      await runTransaction(state.db, async (tx) => {
        for (const t of targets) {
          const upRef = doc(state.db, "upcoming_bookings", t.slotId);
          const manRef = doc(state.db, "manual_closures", t.slotId);
          const [upSnap, manSnap] = await Promise.all([tx.get(upRef), tx.get(manRef)]);

          if (upSnap.exists()) {
            const b = upSnap.data();
            throw new Error(`Bentrok Booking Upcoming ${t.date} ${pad2(t.hour)}:00 (${b.fullname || "GoSport"})`);
          }
          if (state.modalMode === "create" && manSnap.exists()) {
            const m = manSnap.data();
            throw new Error(`Slot ${t.date} ${pad2(t.hour)}:00 sudah ditutup (${m.nama_booking || "Admin"})`);
          }
        }

        for (const t of targets) {
          const manRef = doc(state.db, "manual_closures", t.slotId);
          tx.set(manRef, {
            slot_id: t.slotId,
            date: t.date,
            time: `${pad2(t.hour)}:00`,
            public_label: publicLabel,
            nama_booking: nama,
            no_wa: wa,
            keterangan: ket,
            aktivitas: `${APP_CONFIG.arenaName} - ${APP_CONFIG.sportName}`,
            gosport_status: gsStatus,
            updated_at: nowIso,
            updated_by: state.adminUser?.email || "admin"
          }, { merge: true });
        }
      });
    } else {
      for (const t of targets) {
        if (state.upcomingMap.has(t.slotId)) throw new Error(`Bentrok Booking Upcoming pada ${t.date} ${pad2(t.hour)}:00`);
        if (state.modalMode === "create" && state.manualMap.has(t.slotId)) throw new Error(`Slot ${t.date} ${pad2(t.hour)}:00 sudah ditutup.`);
      }
      for (const t of targets) {
        const record = {
          slot_id: t.slotId,
          date: t.date,
          time: `${pad2(t.hour)}:00`,
          public_label: publicLabel,
          nama_booking: nama,
          no_wa: wa,
          keterangan: ket,
          aktivitas: `${APP_CONFIG.arenaName} - ${APP_CONFIG.sportName}`,
          gosport_status: gsStatus,
          updated_at: nowIso,
          updated_by: state.adminUser?.email || "admin_preview"
        };
        state.manualMap.set(t.slotId, record);
        savePreviewOverride(t.slotId, record);
      }
      renderAll();
    }

    closeClosureModal();
    showToast(
      state.modalMode === "create"
        ? `Berhasil menutup ${targets.length} slot (${publicLabel}) atas nama ${nama}.`
        : `Catatan jadwal ${nama} diperbarui.`
    );
  } catch (err) {
    console.error(err);
    el.conflictAlert.textContent = err.message || "Gagal menyimpan penutupan.";
    el.conflictAlert.classList.remove("hidden");
  } finally {
    el.btnSubmitClosure.disabled = false;
  }
}

async function handleDeleteClosure() {
  const sid = makeSlotId(state.modalDate, state.modalHour);
  if (!confirm(`Buka kembali slot ${state.modalDate} jam ${formatHourRange(state.modalHour)}?`)) return;

  try {
    if (state.useFirebase) {
      const { doc, deleteDoc } = state.fbModules.fs;
      await deleteDoc(doc(state.db, "manual_closures", sid));
    } else {
      state.manualMap.delete(sid);
      savePreviewOverride(sid, null);
      renderAll();
    }
    closeClosureModal();
    showToast(`Slot ${state.modalDate} ${formatHourRange(state.modalHour)} dibuka kembali.`);
  } catch (err) {
    showToast("Gagal menghapus: " + err.message);
  }
}

// ============================================================================
// LOGIN ADMIN, PENCARIAN & EXPORT CSV
// ============================================================================

function openAuthModal() {
  el.authError.classList.add("hidden");
  if (state.useFirebase) {
    el.authModeDesc.textContent = "Login Admin Firebase untuk melihat detail pelanggan dan menutup jadwal.";
    el.authFirebaseFields.classList.remove("hidden");
    el.authDemoFields.classList.add("hidden");
  } else {
    el.authModeDesc.textContent = "Masukkan PIN Admin untuk melihat detail booking dan mengelola jadwal tutup.";
    el.authFirebaseFields.classList.add("hidden");
    el.authDemoFields.classList.remove("hidden");
    el.authPin.value = "";
  }
  el.authModal.classList.remove("hidden");
}

function closeAuthModal() {
  el.authModal.classList.add("hidden");
}

async function handleAuthSubmit(ev) {
  ev.preventDefault();
  el.authError.classList.add("hidden");

  if (state.useFirebase) {
    if (!state.fbModules?.auth || !state.auth) {
      el.authError.textContent = "Firebase Auth masih memuat, silakan coba 2 detik lagi.";
      el.authError.classList.remove("hidden");
      return;
    }
    try {
      const { signInWithEmailAndPassword } = state.fbModules.auth;
      await signInWithEmailAndPassword(state.auth, el.authEmail.value.trim(), el.authPassword.value);
      closeAuthModal();
      showToast("Login Admin berhasil.");
    } catch (err) {
      el.authError.textContent = "Email atau password salah: " + err.message;
      el.authError.classList.remove("hidden");
    }
  } else {
    if (el.authPin.value.trim() === APP_CONFIG.demoAdminPin) {
      state.adminUser = { email: "Admin (Preview)" };
      state.customerSelectedHours.clear();
      localStorage.setItem(DEMO_ADMIN_KEY, "1");
      closeAuthModal();
      renderAll();
      showToast("Mode Admin aktif — detail booking & tombol tutup jadwal ditampilkan.");
    } else {
      el.authError.textContent = "PIN Admin salah. Silakan coba lagi.";
      el.authError.classList.remove("hidden");
    }
  }
}

async function handleAdminAuthClick() {
  if (!state.adminUser) {
    openAuthModal();
    return;
  }

  // Langsung kembalikan UI ke tampilan pelanggan seketika
  state.adminUser = null;
  state.customerSelectedHours.clear();
  renderAll();

  try {
    if (state.useFirebase && state.auth) {
      const signOutPromise = state.fbModules?.auth?.signOut
        ? state.fbModules.auth.signOut(state.auth)
        : typeof state.auth.signOut === "function"
          ? state.auth.signOut()
          : Promise.resolve();
      await Promise.race([
        signOutPromise,
        new Promise((resolve) => setTimeout(resolve, 3500))
      ]);
    } else {
      localStorage.removeItem(DEMO_ADMIN_KEY);
    }
    showToast("Berhasil keluar dari Mode Admin.");
  } catch (err) {
    console.error("Logout error:", err);
    showToast("Keluar dari Mode Admin.");
  }
}

function handleSearchInput() {
  const q = el.searchInput.value.trim().toLowerCase();
  if (q.length < 2) {
    el.searchResults.classList.add("hidden");
    return;
  }

  const hits = [];
  for (const b of state.upcomingMap.values()) {
    const hay = `${b.fullname} ${b.handphone} ${b.status} ${b.date}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({ date: b.date, time: b.time, label: `[${getUpcomingPublicLabel(b)} • ${b.status}] ${b.fullname} (${b.handphone || "-"})` });
    }
  }
  for (const c of state.manualMap.values()) {
    const hay = `${c.nama_booking} ${c.no_wa} ${c.keterangan} ${c.date}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({ date: c.date, time: c.time, label: `[${getManualPublicLabel(c)}] ${c.nama_booking || "-"} ${c.keterangan ? "• " + c.keterangan : ""}` });
    }
  }
  hits.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  el.searchResults.innerHTML = hits.length
    ? hits.slice(0, 25).map((h) => `
        <button type="button" class="search-item" data-date="${h.date}">
          <strong>${h.date} ${h.time}</strong> — ${escapeHtml(h.label)}
        </button>
      `).join("")
    : `<div class="search-item muted">Tidak ditemukan "${escapeHtml(q)}"</div>`;

  el.searchResults.classList.remove("hidden");
}

function exportCsv() {
  const rows = [["Tanggal", "Jam", "Label Publik", "Sumber", "Nama", "No HP / WA", "Status", "Keterangan"]];
  const combined = [];

  for (const b of state.upcomingMap.values()) {
    combined.push([
      b.date, b.time, getUpcomingPublicLabel(b), "GoSport", b.fullname || "", b.handphone || "", b.status || "",
      b.pin_doorlock ? `PIN: ${b.pin_doorlock}` : ""
    ]);
  }
  for (const c of state.manualMap.values()) {
    combined.push([
      c.date, c.time, getManualPublicLabel(c), "Tutup Manual", c.nama_booking || "", c.no_wa || "",
      c.gosport_status === "pending_gosport" ? "Belum Tutup GoSport" : "Sudah Tutup GoSport",
      c.keterangan || ""
    ]);
  }
  combined.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
  rows.push(...combined);

  const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Rekap_Kalender_Gosport_${getTodayWitaStr()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ============================================================================
// EVENTS
// ============================================================================

function bindUIEvents() {
  el.quickDatePicker.addEventListener("change", (ev) => {
    if (ev.target.value) selectDate(ev.target.value);
  });

  el.btnPrevMonth.addEventListener("click", () => {
    state.viewMonth -= 1;
    if (state.viewMonth < 0) { state.viewMonth = 11; state.viewYear -= 1; }
    renderAdminCalendar();
  });

  el.btnNextMonth.addEventListener("click", () => {
    state.viewMonth += 1;
    if (state.viewMonth > 11) { state.viewMonth = 0; state.viewYear += 1; }
    renderAdminCalendar();
  });

  el.btnToday.addEventListener("click", () => selectDate(getTodayWitaStr()));

  el.filterPills.addEventListener("click", (ev) => {
    const btn = ev.target.closest(".pill");
    if (!btn) return;
    state.filter = btn.dataset.filter;
    el.filterPills.querySelectorAll(".pill").forEach((p) => p.classList.toggle("active", p === btn));
    renderSlotsForSelectedDay();
  });

  el.slotsList.addEventListener("click", (ev) => {
    const target = ev.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const hour = Number(target.dataset.hour);

    if (action === "customer-toggle") {
      if (state.customerSelectedHours.has(hour)) {
        state.customerSelectedHours.delete(hour);
      } else {
        state.customerSelectedHours.add(hour);
      }
      renderSlotsForSelectedDay();
      renderCustomerBookingBar();
    } else if (action === "admin-create") {
      openClosureModal("create", state.selectedDate, hour);
    } else if (action === "admin-edit") {
      openClosureModal("edit", state.selectedDate, hour);
    }
  });

  el.btnClearSelection.addEventListener("click", () => {
    state.customerSelectedHours.clear();
    renderSlotsForSelectedDay();
    renderCustomerBookingBar();
  });

  el.btnBookingWa.addEventListener("click", handleCustomerBookingWa);

  el.inputDuration.addEventListener("change", checkModalConflicts);
  el.closureForm.addEventListener("submit", handleSubmitClosure);
  el.btnDeleteClosure.addEventListener("click", handleDeleteClosure);
  el.btnCloseClosureModal.addEventListener("click", closeClosureModal);
  el.btnCancelClosure.addEventListener("click", closeClosureModal);

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => { el.inputKet.value = chip.dataset.ket; });
  });

  el.btnAdminAuth.addEventListener("click", handleAdminAuthClick);
  if (el.btnAdminLogoutAlt) {
    el.btnAdminLogoutAlt.addEventListener("click", handleAdminAuthClick);
  }
  el.authForm.addEventListener("submit", handleAuthSubmit);
  el.btnCloseAuthModal.addEventListener("click", closeAuthModal);
  el.btnCancelAuth.addEventListener("click", closeAuthModal);

  el.searchInput.addEventListener("input", handleSearchInput);
  el.searchResults.addEventListener("click", (ev) => {
    const item = ev.target.closest(".search-item[data-date]");
    if (!item) return;
    el.searchResults.classList.add("hidden");
    selectDate(item.dataset.date);
  });

  el.btnExportCsv.addEventListener("click", exportCsv);
  el.btnDemoHint.addEventListener("click", () => {
    alert("Buka file SETUP_FIREBASE_GITHUB.md di folder project untuk menghubungkan Firebase & upload ke GitHub Pages.");
  });

  // Navigasi Beranda <-> Tampilan Jadwal (muncul setelah klik Cek Jadwal)
  document.querySelectorAll("[data-open-schedule]").forEach((node) => {
    node.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-zoom]")) return;
      setActiveView("schedule");
    });
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.adminUser) return;
      setActiveView(btn.dataset.nav);
    });
  });

  document.querySelectorAll("[data-home-jump]").forEach((link) => {
    link.addEventListener("click", (ev) => {
      if (state.activeView !== "home") {
        ev.preventDefault();
        setActiveView("home", false);
        const sel = link.getAttribute("data-home-jump");
        setTimeout(() => {
          const target = document.querySelector(sel);
          if (target) target.scrollIntoView({ behavior: "smooth" });
        }, 60);
      }
    });
  });

  if (el.btnBackHome) {
    el.btnBackHome.addEventListener("click", () => setActiveView("home"));
  }
  if (el.btnBrandHome) {
    el.btnBrandHome.addEventListener("click", () => {
      if (!state.adminUser) setActiveView("home");
    });
  }
  if (el.btnDockAdmin) {
    el.btnDockAdmin.addEventListener("click", handleAdminAuthClick);
  }

  // Lightbox zoom untuk foto galeri lapangan
  if (el.galleryGrid && el.lightboxModal) {
    el.galleryGrid.addEventListener("click", (ev) => {
      const zoomBtn = ev.target.closest("[data-zoom]");
      if (!zoomBtn) return;
      ev.stopPropagation();
      el.lightboxImg.src = zoomBtn.dataset.zoom || "";
      el.lightboxImg.alt = zoomBtn.dataset.caption || "Foto Singaraja Soccerfield";
      el.lightboxCaption.textContent = zoomBtn.dataset.caption || "";
      el.lightboxModal.classList.remove("hidden");
    });
    const closeLb = () => el.lightboxModal.classList.add("hidden");
    el.btnCloseLightbox.addEventListener("click", closeLb);
    el.lightboxModal.addEventListener("click", (ev) => {
      if (ev.target === el.lightboxModal) closeLb();
    });
  }
}

initApp();
