import { APP_CONFIG, firebaseConfig, isFirebaseConfigured } from "./firebase-config.js?v=20261214o";

const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const HARI_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];
const BULAN_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const DEMO_STORAGE_KEY = "gosport_manual_closures_preview_v1";
const DEMO_ADMIN_KEY = "gosport_demo_admin_logged_in";
const DEMO_MEMBERS_KEY = "gosport_demo_members_v1";
const DEMO_MEMBER_SESSION_KEY = "gosport_demo_member_session_v1";
const MEMBER_PHONE_MAP_KEY = "gosport_member_phone_map_v1";
const LIVE_CACHE_KEY = "gosport_live_schedule_cache_v3";

const state = {
  useFirebase: isFirebaseConfigured(),
  db: null,
  auth: null,
  fbModules: null,
  adminUser: null,
  memberUser: null, // { uid, username, phone }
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
  // Keranjang pilihan slot pelanggan lintas tanggal (Map: slot_id -> { slot_id, date, hour, time })
  bookingCart: new Map(),
  // Tetap simpan kompatibilitas untuk modal DP 50%
  customerSelectedHours: new Set(),
  // State modal admin
  modalMode: "create",
  modalDate: null,
  modalHour: null,
  // State modal pembayaran DP 50% (Midtrans Sandbox / Live)
  activePaymentOrder: null,
  payCountdownTimer: null,
  payPollTimer: null,
  // Daftar member (khusus Admin)
  adminMembers: []
};

const el = {
  arenaTitle: document.getElementById("arenaTitle"),
  headerSub: document.getElementById("headerSub"),
  syncSubtitle: document.getElementById("syncSubtitle"),
  modeBadge: document.getElementById("modeBadge"),
  previewBanner: document.getElementById("previewBanner"),
  btnDemoHint: document.getElementById("btnDemoHint"),
  btnExportCsv: document.getElementById("btnExportCsv"),
  btnHeaderCart: document.getElementById("btnHeaderCart"),
  headerCartCount: document.getElementById("headerCartCount"),
  btnAdminAuth: document.getElementById("btnAdminAuth"),
  btnAdminMembers: document.getElementById("btnAdminMembers"),
  btnAdminLogoutAlt: document.getElementById("btnAdminLogoutAlt"),
  adminMembersModal: document.getElementById("adminMembersModal"),
  adminMembersSummary: document.getElementById("adminMembersSummary"),
  btnCloseAdminMembers: document.getElementById("btnCloseAdminMembers"),
  adminMemberSearch: document.getElementById("adminMemberSearch"),
  btnRefreshAdminMembers: document.getElementById("btnRefreshAdminMembers"),
  adminMembersError: document.getElementById("adminMembersError"),
  adminMembersList: document.getElementById("adminMembersList"),
  memberModal: document.getElementById("memberModal"),
  memberModalTitle: document.getElementById("memberModalTitle"),
  btnCloseMemberModal: document.getElementById("btnCloseMemberModal"),
  memberAuthView: document.getElementById("memberAuthView"),
  memberProfileView: document.getElementById("memberProfileView"),
  tabMemberRegister: document.getElementById("tabMemberRegister"),
  tabMemberLogin: document.getElementById("tabMemberLogin"),
  memberRegisterForm: document.getElementById("memberRegisterForm"),
  regMemberPhone: document.getElementById("regMemberPhone"),
  regMemberUsername: document.getElementById("regMemberUsername"),
  regMemberPassword: document.getElementById("regMemberPassword"),
  regMemberPasswordConfirm: document.getElementById("regMemberPasswordConfirm"),
  memberRegError: document.getElementById("memberRegError"),
  btnSubmitMemberReg: document.getElementById("btnSubmitMemberReg"),
  memberLoginForm: document.getElementById("memberLoginForm"),
  loginMemberIdentifier: document.getElementById("loginMemberIdentifier"),
  loginMemberPassword: document.getElementById("loginMemberPassword"),
  memberLoginError: document.getElementById("memberLoginError"),
  btnSubmitMemberLogin: document.getElementById("btnSubmitMemberLogin"),
  memberAvatar: document.getElementById("memberAvatar"),
  memberProfileName: document.getElementById("memberProfileName"),
  memberProfilePhone: document.getElementById("memberProfilePhone"),
  memberBadgePill: document.getElementById("memberBadgePill"),
  memberPerksList: document.getElementById("memberPerksList"),
  btnMemberOpenBookings: document.getElementById("btnMemberOpenBookings"),
  profileBookingCount: document.getElementById("profileBookingCount"),
  btnMemberGoSchedule: document.getElementById("btnMemberGoSchedule"),
  btnMemberLogout: document.getElementById("btnMemberLogout"),
  navMemberBookings: document.getElementById("navMemberBookings"),
  navBookingCount: document.getElementById("navBookingCount"),
  memberBookingsView: document.getElementById("memberBookingsView"),
  btnBackFromBookings: document.getElementById("btnBackFromBookings"),
  memberBookingsSub: document.getElementById("memberBookingsSub"),
  mbStatTotal: document.getElementById("mbStatTotal"),
  mbStatPhone: document.getElementById("mbStatPhone"),
  btnMemberBookNew: document.getElementById("btnMemberBookNew"),
  memberBookingsList: document.getElementById("memberBookingsList"),
  mobileDockPill: document.getElementById("mobileDockPill"),
  btnDockBookings: document.getElementById("btnDockBookings"),
  dockBookingCount: document.getElementById("dockBookingCount"),
  heroSection: document.getElementById("heroSection"),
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
  btnPickDate: document.getElementById("btnPickDate"),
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
  btnBarOpenCart: document.getElementById("btnBarOpenCart"),
  bookingBarTitle: document.getElementById("bookingBarTitle"),
  bookingBarDetail: document.getElementById("bookingBarDetail"),
  btnClearSelection: document.getElementById("btnClearSelection"),
  btnOpenCartModal: document.getElementById("btnOpenCartModal"),
  btnProceedConfirm: document.getElementById("btnProceedConfirm"),
  btnSpecialBooking: document.getElementById("btnSpecialBooking"),
  btnBookingOnline: document.getElementById("btnBookingOnline"),
  btnBookingWa: document.getElementById("btnBookingWa"),
  cartModal: document.getElementById("cartModal"),
  cartStepTag: document.getElementById("cartStepTag"),
  cartModalTitle: document.getElementById("cartModalTitle"),
  btnCloseCartModal: document.getElementById("btnCloseCartModal"),
  cartStepList: document.getElementById("cartStepList"),
  cartItemsContainer: document.getElementById("cartItemsContainer"),
  cartTotalHours: document.getElementById("cartTotalHours"),
  cartTotalPrice: document.getElementById("cartTotalPrice"),
  btnCartClearAll: document.getElementById("btnCartClearAll"),
  btnCartAddMore: document.getElementById("btnCartAddMore"),
  btnCartGoConfirm: document.getElementById("btnCartGoConfirm"),
  cartStepConfirm: document.getElementById("cartStepConfirm"),
  confirmCustomerSub: document.getElementById("confirmCustomerSub"),
  confirmModePill: document.getElementById("confirmModePill"),
  confirmSlotsList: document.getElementById("confirmSlotsList"),
  confirmTotalCap: document.getElementById("confirmTotalCap"),
  confirmTotalNote: document.getElementById("confirmTotalNote"),
  confirmTotalAmount: document.getElementById("confirmTotalAmount"),
  confirmError: document.getElementById("confirmError"),
  btnConfirmSpecialBook: document.getElementById("btnConfirmSpecialBook"),
  btnConfirmOnlineDp: document.getElementById("btnConfirmOnlineDp"),
  btnConfirmWaBook: document.getElementById("btnConfirmWaBook"),
  btnConfirmBackCart: document.getElementById("btnConfirmBackCart"),
  cartStepSuccess: document.getElementById("cartStepSuccess"),
  cartSuccessDesc: document.getElementById("cartSuccessDesc"),
  cartSuccessDetails: document.getElementById("cartSuccessDetails"),
  btnCartSuccessBookings: document.getElementById("btnCartSuccessBookings"),
  btnCartSuccessClose: document.getElementById("btnCartSuccessClose"),
  paymentModal: document.getElementById("paymentModal"),
  btnClosePaymentModal: document.getElementById("btnClosePaymentModal"),
  paymentStepForm: document.getElementById("paymentStepForm"),
  paySummaryBox: document.getElementById("paySummaryBox"),
  payNama: document.getElementById("payNama"),
  payHp: document.getElementById("payHp"),
  payFormError: document.getElementById("payFormError"),
  btnCancelPayment: document.getElementById("btnCancelPayment"),
  btnCreatePayment: document.getElementById("btnCreatePayment"),
  paymentStepQris: document.getElementById("paymentStepQris"),
  payModeBadge: document.getElementById("payModeBadge"),
  payCountdown: document.getElementById("payCountdown"),
  payOrderId: document.getElementById("payOrderId"),
  payDpNominal: document.getElementById("payDpNominal"),
  payOrderDetail: document.getElementById("payOrderDetail"),
  payQrImage: document.getElementById("payQrImage"),
  paySandboxTools: document.getElementById("paySandboxTools"),
  paySandboxNote: document.getElementById("paySandboxNote"),
  btnCopyQrUrl: document.getElementById("btnCopyQrUrl"),
  btnOpenMidtransSim: document.getElementById("btnOpenMidtransSim"),
  btnSimulatePaid: document.getElementById("btnSimulatePaid"),
  btnBackPayForm: document.getElementById("btnBackPayForm"),
  btnCheckPayStatus: document.getElementById("btnCheckPayStatus"),
  paymentStepSuccess: document.getElementById("paymentStepSuccess"),
  paySuccessDesc: document.getElementById("paySuccessDesc"),
  payReceiptDetails: document.getElementById("payReceiptDetails"),
  btnDonePayment: document.getElementById("btnDonePayment"),
  btnSendReceiptWa: document.getElementById("btnSendReceiptWa"),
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
  toast: document.getElementById("toast")
};

function getNowWitaParts() {
  const now = new Date();
  const witaMs = now.getTime() + (now.getTimezoneOffset() + 8 * 60) * 60000;
  const d = new Date(witaMs);
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { dateStr, hour: d.getHours(), minute: d.getMinutes() };
}

function getTodayWitaStr() {
  return getNowWitaParts().dateStr;
}

function isSlotPast(dateStr, hourInt) {
  const nowWita = getNowWitaParts();
  if (dateStr < nowWita.dateStr) return true;
  if (dateStr === nowWita.dateStr && Number(hourInt) <= nowWita.hour) return true;
  return false;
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
  if (viewName === "bookings") {
    if (!state.memberUser || state.adminUser) {
      openMemberModal("login");
      return;
    }
    state.activeView = "bookings";
  } else {
    state.activeView = viewName === "schedule" ? "schedule" : "home";
  }
  renderHeaderAndVisibility();
  renderCustomerBookingBar();
  if (state.activeView === "schedule") {
    renderQuickDateStrip();
    renderSlotsForSelectedDay();
  } else if (state.activeView === "bookings") {
    renderMemberBookings();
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
    const resp = await fetch(`./data/public_schedule.json?t=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) return false;
    const pub = await resp.json();
    if (pub.upcoming) {
      for (const [sid, val] of Object.entries(pub.upcoming)) {
        if (!state.upcomingMap.has(sid)) state.upcomingMap.set(sid, val);
      }
      recomputeMemberPhones();
    }
    if (pub.manual) {
      for (const [sid, val] of Object.entries(pub.manual)) {
        if (!state.manualMap.has(sid)) state.manualMap.set(sid, val);
      }
    }
    if (!state.syncMeta && pub.meta) state.syncMeta = pub.meta;
    state.isLoading = false;
    state.loadError = null;
    saveLiveCache();
    renderAll();
    return true;
  } catch {
    return false;
  }
}

async function initFirebaseMode() {
  el.modeBadge.textContent = "Firebase Live";
  el.modeBadge.className = "badge badge-live";

  // Tampilkan cache lokal seketika jika tersedia (0ms render), lalu pastikan data cadangan terbaru ikut tergabung
  restoreLiveCache();
  await loadPublicScheduleFallback();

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
      if (user && isAdminEmail(user.email)) {
        state.adminUser = { email: user.email || "Admin" };
        state.memberUser = null;
      } else if (user && isMemberEmail(user.email)) {
        state.adminUser = null;
        state.memberUser = parseMemberFromFirebaseUser(user);
        syncMemberProfileFromServer();
      } else {
        state.adminUser = null;
        state.memberUser = null;
      }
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
        if (snap.empty && snap.metadata?.fromCache) return;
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
  } else {
    try {
      const savedMember = JSON.parse(localStorage.getItem(DEMO_MEMBER_SESSION_KEY) || "null");
      if (savedMember && savedMember.username) state.memberUser = savedMember;
    } catch {}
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
  renderMemberBookings();
}

function updateHeaderTransparency() {
  const isAdmin = Boolean(state.adminUser);
  const onHome = !isAdmin && state.activeView === "home";
  const heroH = el.heroSection ? Math.max(240, el.heroSection.offsetHeight - 96) : 420;
  const overHero = onHome && window.scrollY < heroH;
  document.body.classList.toggle("header-over-hero", overHero);
}

function renderHeaderAndVisibility() {
  const isAdmin = Boolean(state.adminUser);
  const isMember = Boolean(state.memberUser) && !isAdmin;
  if (!isMember && state.activeView === "bookings") {
    state.activeView = "home";
  }
  const showSchedule = isAdmin || state.activeView === "schedule";
  const showBookings = !isAdmin && isMember && state.activeView === "bookings";
  const showHome = !showSchedule && !showBookings;

  document.body.classList.toggle("is-admin", isAdmin);
  document.body.classList.toggle("is-member", isMember);
  if (el.homeView) el.homeView.classList.toggle("hidden", !showHome);
  if (el.scheduleView) el.scheduleView.classList.toggle("hidden", !showSchedule);
  if (el.memberBookingsView) el.memberBookingsView.classList.toggle("hidden", !showBookings);
  if (el.scheduleBackBar) el.scheduleBackBar.classList.toggle("hidden", isAdmin);

  if (el.navMemberBookings) el.navMemberBookings.classList.toggle("hidden", !isMember);
  if (el.btnDockBookings) el.btnDockBookings.classList.toggle("hidden", !isMember);
  if (el.mobileDockPill) el.mobileDockPill.classList.toggle("has-4-items", isMember);

  el.adminStatsSection.classList.toggle("hidden", !isAdmin);
  el.adminSidebar.classList.toggle("hidden", !isAdmin);
  el.adminFilterBar.classList.toggle("hidden", !isAdmin);
  el.btnExportCsv.classList.toggle("hidden", !isAdmin);
  el.modeBadge.classList.toggle("hidden", !isAdmin);
  el.previewBanner.classList.toggle("hidden", !(isAdmin && !state.useFirebase));
  if (el.publicTopNav) el.publicTopNav.classList.toggle("hidden", isAdmin);

  el.mainLayout.classList.toggle("admin-layout", isAdmin);
  el.mainLayout.classList.toggle("public-layout", !isAdmin);

  // Satu tombol terpadu: Login (publik) | Nama/@username (Member) | Keluar Admin (Admin)
  const memberShortLabel = isMember
    ? (state.memberUser.display_name || `@${state.memberUser.username}`)
    : "";
  const isSpecial = isMember && state.memberUser.member_type === "special";
  el.btnAdminAuth.textContent = isAdmin
    ? "🔓 Keluar Admin"
    : isMember
      ? `${isSpecial ? "⭐" : "👤"} ${memberShortLabel}`
      : "Login";
  el.btnAdminAuth.classList.toggle("is-logged-in", isAdmin || isMember);
  el.btnAdminAuth.classList.toggle("active", isAdmin);
  if (el.dockAdminLabel) {
    el.dockAdminLabel.textContent = isAdmin
      ? "Keluar"
      : isMember
        ? memberShortLabel.slice(0, 9)
        : "Login";
  }
  if (el.btnDockAdmin) {
    el.btnDockAdmin.classList.toggle("is-active", false);
  }

  // Sinkronkan status aktif navigasi atas & bottom dock
  const activeNavKey = showBookings ? "bookings" : showSchedule ? "schedule" : "home";
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    const isCurrent = btn.dataset.nav === activeNavKey;
    btn.classList.toggle("is-active", isCurrent);
  });

  el.headerSub.textContent = isAdmin
    ? `Mode Admin (${state.adminUser.email})`
    : isMember
      ? `Member: @${state.memberUser.username}`
      : `${APP_CONFIG.sportName} • Singaraja, Bali`;

  updateHeaderTransparency();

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

  // Hitung jumlah jadwal di keranjang per tanggal
  const cartByDate = {};
  for (const item of state.bookingCart.values()) {
    cartByDate[item.date] = (cartByDate[item.date] || 0) + 1;
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < 14; i++) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() + i);
    const dateStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const cCount = !state.adminUser ? (cartByDate[dateStr] || 0) : 0;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "date-chip" + (dateStr === state.selectedDate ? " active" : "");
    btn.innerHTML = `
      ${cCount > 0 ? `<span class="date-chip-cart-dot">${cCount}</span>` : ""}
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
    // Keranjang (state.bookingCart) TIDAK dihapus saat ganti tanggal agar bisa pilih multi-tanggal!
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
      } else if (isSlotPast(state.selectedDate, h)) {
        state.bookingCart.delete(sid);
        state.customerSelectedHours.delete(h);
        htmlParts.push(`
          <div class="tile-public tile-past" aria-disabled="true">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">Lewat</span>
          </div>
        `);
      } else {
        availCount++;
        const isSelected = state.bookingCart.has(sid);
        const slotRate = getHourlyRegulerRate(h, state.selectedDate);
        const priceText = `Rp. ${Number(slotRate).toLocaleString("id-ID")}`;
        htmlParts.push(`
          <button type="button" class="tile-public tile-available ${isSelected ? "tile-selected" : ""}" data-action="customer-toggle" data-hour="${h}">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">${isSelected ? "🛒 Di Keranjang" : "Tersedia"}</span>
            <span class="tile-price">${priceText}</span>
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

const HOLIDAY_DATES = new Set([
  "2026-12-25", // Hari Raya Natal
  "2027-01-01", // Tahun Baru Masehi
  "2027-01-27", // Isra Mikraj
  "2027-02-06", // Tahun Baru Imlek
  "2027-03-09", // Hari Suci Nyepi
  "2027-03-10", // Idul Fitri
  "2027-03-11", // Idul Fitri
  "2027-03-26", // Wafat Yesus Kristus
  "2027-05-01", // Hari Buruh
  "2027-05-06", // Kenaikan Yesus Kristus
  "2027-05-17", // Idul Adha
  "2027-05-20", // Hari Raya Waisak
  "2027-06-01", // Hari Lahir Pancasila
  "2027-06-06", // Tahun Baru Islam
  "2027-08-17", // Hari Kemerdekaan RI
  "2027-12-25"  // Hari Raya Natal
]);

function isWeekendDate(dateStr) {
  if (!dateStr) return false;
  if (HOLIDAY_DATES.has(dateStr)) return true;
  const [y, m, d] = dateStr.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6; // Minggu = 0, Sabtu = 6
}

function getHourlyRegulerRate(hourInt, dateStr = state.selectedDate) {
  const p = APP_CONFIG.pricing || {};
  const rates = isWeekendDate(dateStr)
    ? (p.weekend || { morning: 700000, midday: 600000, evening: 850000 })
    : (p.weekday || { morning: 650000, midday: 600000, evening: 800000 });
  if (hourInt <= 9) return rates.morning;
  if (hourInt <= 15) return rates.midday;
  return rates.evening;
}

function calcSelectedPricing(hoursArr, dateStr = state.selectedDate) {
  const total = hoursArr.reduce((sum, h) => sum + getHourlyRegulerRate(h, dateStr), 0);
  const dpPct = (APP_CONFIG.pricing && APP_CONFIG.pricing.dpPercent) || 50;
  const dp = Math.round((total * dpPct) / 100);
  return { total, dp, remaining: total - dp, dpPct };
}

function isOnlinePaymentEnabled() {
  if (APP_CONFIG.enableOnlinePayment === true) return true;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

function isMemberSpecial() {
  return !state.adminUser && Boolean(state.memberUser) && state.memberUser.member_type === "special";
}

function getSortedCartItems() {
  return [...state.bookingCart.values()]
    .map((item) => ({
      ...item,
      price: getHourlyRegulerRate(item.hour, item.date)
    }))
    .sort((a, b) => a.slot_id.localeCompare(b.slot_id));
}

function pruneBookingCart(notify = false) {
  const removed = [];
  for (const [sid, item] of state.bookingCart.entries()) {
    if (isSlotPast(item.date, item.hour) || state.upcomingMap.has(sid) || state.manualMap.has(sid)) {
      state.bookingCart.delete(sid);
      removed.push(`${item.date} ${formatHourRange(item.hour)}`);
    }
  }
  if (notify && removed.length) {
    showToast(`Jadwal berikut sudah terisi/lewat dan dihapus dari keranjang: ${removed[0]}`);
  }
  return removed;
}

function formatShortDateLabel(dateStr) {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${d} ${BULAN_SHORT[m - 1]}`;
}

function renderCustomerBookingBar() {
  const isAdmin = Boolean(state.adminUser);
  pruneBookingCart(false);
  const items = isAdmin ? [] : getSortedCartItems();

  if (el.btnHeaderCart && el.headerCartCount) {
    el.btnHeaderCart.classList.toggle("hidden", isAdmin || items.length === 0);
    el.headerCartCount.textContent = String(items.length);
  }

  if (isAdmin || state.activeView !== "schedule" || items.length === 0) {
    el.bookingBar.classList.add("hidden");
    document.body.classList.remove("has-booking-bar");
    return;
  }

  const total = items.reduce((sum, it) => sum + it.price, 0);
  const grouped = new Map();
  for (const it of items) {
    if (!grouped.has(it.date)) grouped.set(it.date, []);
    grouped.get(it.date).push(`${pad2(it.hour)}:00`);
  }
  const previewParts = [...grouped.entries()].map(([d, hrs]) => `${formatShortDateLabel(d)} (${hrs.join(", ")})`);
  const isSpec = isMemberSpecial();

  el.bookingBarTitle.textContent = `🛒 ${items.length} Jadwal di Keranjang • ${formatRp(total)}`;
  el.bookingBarDetail.textContent = previewParts.join(" • ");
  if (el.btnProceedConfirm) {
    el.btnProceedConfirm.textContent = isSpec ? "⚡ Booking →" : "Booking →";
  }
  el.bookingBar.classList.remove("hidden");
  document.body.classList.add("has-booking-bar");
}

function showCartStep(stepName) {
  el.cartStepList.classList.toggle("hidden", stepName !== "list");
  el.cartStepConfirm.classList.toggle("hidden", stepName !== "confirm");
  el.cartStepSuccess.classList.toggle("hidden", stepName !== "success");

  if (stepName === "list") {
    el.cartStepTag.textContent = "KERANJANG BOOKING";
    el.cartModalTitle.textContent = "🛒 Jadwal di Keranjang Anda";
  } else if (stepName === "confirm") {
    el.cartStepTag.textContent = "KONFIRMASI BOOKING";
    el.cartModalTitle.textContent = "✨ Cek Ulang Jadwal Pilihan Anda";
  } else {
    el.cartStepTag.textContent = "BOOKING BERHASIL";
    el.cartModalTitle.textContent = "✅ Jadwal Anda Terkunci";
  }
}

function renderCartModalBody() {
  pruneBookingCart(true);
  const items = getSortedCartItems();
  if (!items.length) {
    closeCartModal();
    renderAll();
    showToast("Keranjang booking kosong.");
    return false;
  }

  const total = items.reduce((sum, it) => sum + it.price, 0);

  // Group per tanggal
  const byDate = new Map();
  for (const it of items) {
    if (!byDate.has(it.date)) byDate.set(it.date, []);
    byDate.get(it.date).push(it);
  }

  // Step 1: Daftar Keranjang
  el.cartItemsContainer.innerHTML = [...byDate.entries()].map(([dStr, list]) => `
    <div class="cart-date-group">
      <div class="cart-date-heading">
        <span>📅 ${formatDateLong(dStr)}</span>
        <span class="muted">${list.length} jam</span>
      </div>
      ${list.map((it) => `
        <div class="cart-slot-row">
          <span class="cart-slot-time">🕒 ${formatHourRange(it.hour)} WITA</span>
          <div class="cart-slot-right">
            <span class="cart-slot-price">Rp. ${Number(it.price).toLocaleString("id-ID")}</span>
            <button type="button" class="cart-remove-btn" data-remove-cart="${escapeHtml(it.slot_id)}" title="Hapus dari keranjang">✕</button>
          </div>
        </div>
      `).join("")}
    </div>
  `).join("");

  el.cartTotalHours.textContent = `${items.length} Jam (${byDate.size} hari)`;
  el.cartTotalPrice.textContent = formatRp(total);

  // Step 2: Match-Ticket Confirmation Card
  const isSpec = isMemberSpecial();
  const showOnlinePay = isOnlinePaymentEnabled() && byDate.size === 1;
  const memberName = state.memberUser
    ? (state.memberUser.display_name || `@${state.memberUser.username}`)
    : "";

  el.confirmCustomerSub.textContent = state.memberUser
    ? `${memberName} • ${state.memberUser.phone || "-"}`
    : "Review hari & jam sebelum melanjutkan booking";
  el.confirmModePill.textContent = isSpec ? "⭐ Member Special • Tanpa DP" : "💬 Booking WhatsApp";
  el.confirmModePill.classList.toggle("is-special", isSpec);

  el.confirmSlotsList.innerHTML = items.map((it, idx) => `
    <div class="confirm-slot-item">
      <div>
        <div class="confirm-slot-day">${idx + 1}. ${formatDateLong(it.date)}</div>
        <div class="confirm-slot-hour">🕒 ${formatHourRange(it.hour)} WITA</div>
      </div>
      <div class="confirm-slot-price">Rp. ${Number(it.price).toLocaleString("id-ID")}</div>
    </div>
  `).join("");

  el.confirmTotalCap.textContent = `Total ${items.length} Jam (${byDate.size} Hari)`;
  el.confirmTotalNote.textContent = isSpec
    ? "Member Special: tanpa DP, semua slot langsung terkunci Booked!"
    : "Pesan WhatsApp otomatis berisi semua hari & jam di atas.";
  el.confirmTotalAmount.textContent = formatRp(total);
  el.confirmError.classList.add("hidden");

  el.btnConfirmSpecialBook.classList.toggle("hidden", !isSpec);
  el.btnConfirmOnlineDp.classList.toggle("hidden", !showOnlinePay || isSpec);
  el.btnConfirmWaBook.textContent = isSpec
    ? "💬 Atau Booking via WhatsApp"
    : "💬 Konfirmasi & Kirim ke WhatsApp Admin";

  return true;
}

function openCartModal(stepName = "list") {
  if (!renderCartModalBody()) return;
  showCartStep(stepName);
  el.cartModal.classList.remove("hidden");
}

function closeCartModal() {
  el.cartModal.classList.add("hidden");
}

function handleCustomerBookingWa() {
  pruneBookingCart(true);
  const items = getSortedCartItems();
  if (!items.length) {
    showToast("Pilih minimal 1 jadwal terlebih dahulu.");
    return;
  }

  const byDate = new Map();
  for (const it of items) {
    if (!byDate.has(it.date)) byDate.set(it.date, []);
    byDate.get(it.date).push(it);
  }
  const total = items.reduce((sum, it) => sum + it.price, 0);

  const memberLine = state.memberUser
    ? `- Member: ${state.memberUser.display_name || state.memberUser.username} (@${state.memberUser.username} / ${state.memberUser.phone})\n`
    : "";

  const scheduleLines = [...byDate.entries()].map(([dStr, list], idx) => {
    const jamStr = list.map((it) => formatHourRange(it.hour)).join(", ");
    const subTotal = list.reduce((s, it) => s + it.price, 0);
    return `${idx + 1}. ${formatDateLong(dStr)}\n   Jam: ${jamStr} (${list.length} jam • ${formatRp(subTotal)})`;
  }).join("\n");

  const msg =
    `Halo Admin ${APP_CONFIG.arenaName}, saya mau booking lapangan:\n` +
    memberLine +
    `${scheduleLines}\n\n` +
    `Total: ${items.length} jam (${formatRp(total)})\n` +
    `Mohon konfirmasi ketersediaan & pembayarannya. Terima kasih.`;

  const waUrl = buildWaUrl(APP_CONFIG.bookingWaNumber, msg);
  closeCartModal();
  window.open(waUrl, "_blank", "noopener");
}

// ============================================================================
// BOOKING ONLINE & PEMBAYARAN DP 50% (MIDTRANS SANDBOX / PRODUCTION)
// ============================================================================

function clearPaymentTimers() {
  if (state.payCountdownTimer) {
    clearInterval(state.payCountdownTimer);
    state.payCountdownTimer = null;
  }
  if (state.payPollTimer) {
    clearInterval(state.payPollTimer);
    state.payPollTimer = null;
  }
}

function showPaymentStep(stepName) {
  el.paymentStepForm.classList.toggle("hidden", stepName !== "form");
  el.paymentStepQris.classList.toggle("hidden", stepName !== "qris");
  el.paymentStepSuccess.classList.toggle("hidden", stepName !== "success");
}

function openPaymentModal() {
  if (!isOnlinePaymentEnabled()) return;
  const sortedHours = [...state.customerSelectedHours].sort((a, b) => a - b);
  if (!sortedHours.length) {
    showToast("Pilih minimal 1 slot hijau terlebih dahulu.");
    return;
  }

  for (const h of sortedHours) {
    const sid = makeSlotId(state.selectedDate, h);
    if (state.upcomingMap.has(sid) || state.manualMap.has(sid)) {
      state.customerSelectedHours.delete(h);
      renderAll();
      showToast(`Jam ${formatHourRange(h)} baru saja terisi. Silakan pilih jam lain.`);
      return;
    }
  }

  const { total, dp, remaining } = calcSelectedPricing(sortedHours);
  const jamList = sortedHours.map(formatHourRange).join(", ");
  el.paySummaryBox.innerHTML = `
    <div class="pay-summary-row"><span>Tanggal</span><strong>${formatDateLong(state.selectedDate)}</strong></div>
    <div class="pay-summary-row"><span>Jam (${sortedHours.length} slot)</span><strong>${jamList}</strong></div>
    <div class="pay-summary-row"><span>Total Sewa</span><strong>${formatRp(total)}</strong></div>
    <div class="pay-summary-row"><span>Sisa Pelunasan di Lokasi</span><span>${formatRp(remaining)}</span></div>
    <div class="pay-summary-row pay-summary-dp"><span>DP 50% Bayar Sekarang</span><span>${formatRp(dp)}</span></div>
  `;

  el.payFormError.classList.add("hidden");
  clearPaymentTimers();
  showPaymentStep("form");
  el.paymentModal.classList.remove("hidden");
  el.payNama.focus();
}

function closePaymentModal() {
  clearPaymentTimers();
  el.paymentModal.classList.add("hidden");
}

function startPaymentCountdown(expiresAtMs) {
  clearInterval(state.payCountdownTimer);
  const updateTimer = () => {
    const leftSec = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
    const mm = pad2(Math.floor(leftSec / 60));
    const ss = pad2(leftSec % 60);
    el.payCountdown.textContent = leftSec > 0 ? `⏳ ${mm}:${ss}` : "⏰ Kedaluwarsa";
    if (leftSec <= 0) clearInterval(state.payCountdownTimer);
  };
  updateTimer();
  state.payCountdownTimer = setInterval(updateTimer, 1000);
}

function showPaymentSuccessView(order) {
  clearPaymentTimers();
  const jamList = (order.hours || []).map(formatHourRange).join(", ");
  el.payReceiptDetails.innerHTML = `
    <div><strong>Order ID:</strong> ${escapeHtml(order.order_id)}</div>
    <div><strong>Nama:</strong> ${escapeHtml(order.nama)}</div>
    <div><strong>No HP:</strong> ${escapeHtml(order.no_hp)}</div>
    <div><strong>Tanggal:</strong> ${formatDateLong(order.date)}</div>
    <div><strong>Jam:</strong> ${jamList}</div>
    <div><strong>DP 50% Lunas:</strong> ${formatRp(order.dp_amount)}</div>
    <div><strong>Sisa di Lokasi:</strong> ${formatRp(order.remaining_amount)}</div>
  `;

  const waMsg =
    `Halo Admin ${APP_CONFIG.arenaName}, saya sudah bayar DP 50% online:\n` +
    `- Order ID: ${order.order_id}\n` +
    `- Nama: ${order.nama}\n` +
    `- No HP: ${order.no_hp}\n` +
    `- Tanggal: ${formatDateLong(order.date)}\n` +
    `- Jam: ${jamList}\n` +
    `- DP 50%: ${formatRp(order.dp_amount)} (Sisa ${formatRp(order.remaining_amount)})\n` +
    `Terima kasih!`;
  el.btnSendReceiptWa.href = buildWaUrl(APP_CONFIG.bookingWaNumber, waMsg);

  state.customerSelectedHours.clear();
  renderAll();
  showPaymentStep("success");
}

async function handleCreatePayment(ev) {
  ev.preventDefault();
  el.payFormError.classList.add("hidden");

  const nama = el.payNama.value.trim();
  const noHp = el.payHp.value.trim();
  const sortedHours = [...state.customerSelectedHours].sort((a, b) => a - b);

  if (nama.length < 2) {
    el.payFormError.textContent = "Nama / Nama Tim wajib diisi.";
    el.payFormError.classList.remove("hidden");
    return;
  }
  if (noHp.replace(/\D/g, "").length < 8) {
    el.payFormError.textContent = "Nomor HP / WhatsApp tidak valid.";
    el.payFormError.classList.remove("hidden");
    return;
  }

  const { total, dp, remaining } = calcSelectedPricing(sortedHours);
  const apiBase = String(APP_CONFIG.paymentApiBaseUrl || "").replace(/\/+$/, "");

  el.btnCreatePayment.disabled = true;
  el.btnCreatePayment.textContent = "Membuat QRIS...";

  try {
    let order;
    if (apiBase) {
      // Koneksi LIVE ke Backend Vercel -> Midtrans Core API (Sandbox / Production)
      const resp = await fetch(`${apiBase}/api/create-booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: state.selectedDate,
          hours: sortedHours,
          nama,
          no_hp: noHp
        })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Gagal membuat transaksi pembayaran.");

      order = {
        ...data,
        nama,
        no_hp: noHp,
        isDemoLocal: false
      };
    } else {
      // Mode Simulasi Sandbox Langsung di Browser (sebelum URL Vercel disetel di firebase-config.js)
      const rand = Math.floor(1000 + Math.random() * 9000);
      const orderId = `SANDBOX-${state.selectedDate.replace(/-/g, "")}-${pad2(sortedHours[0])}00-${rand}`;
      const expiresAtMs = Date.now() + 15 * 60 * 1000;
      const qrData = `SINGARAJA-SOCCERFIELD|SANDBOX|${orderId}|DP50:${dp}|${nama}`;
      order = {
        order_id: orderId,
        status: "pending",
        date: state.selectedDate,
        hours: sortedHours,
        nama,
        no_hp: noHp,
        total_amount: total,
        dp_amount: dp,
        remaining_amount: remaining,
        qr_url: `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(qrData)}`,
        expires_at_ms: expiresAtMs,
        is_sandbox: true,
        isDemoLocal: true
      };
    }

    state.activePaymentOrder = order;
    el.payOrderId.textContent = `Order: ${order.order_id}`;
    el.payDpNominal.textContent = formatRp(order.dp_amount);
    el.payOrderDetail.textContent = `${formatDateLong(order.date)} • ${order.hours.map(formatHourRange).join(", ")}`;
    el.payQrImage.src = order.qr_url || "";

    el.payModeBadge.textContent = order.is_sandbox ? "🧪 SANDBOX / UJI COBA" : "🔒 QRIS LIVE (MIDTRANS)";
    el.payModeBadge.className = order.is_sandbox ? "qris-sandbox-badge" : "qris-sandbox-badge qris-live-badge";

    if (order.is_sandbox) {
      el.paySandboxTools.classList.remove("hidden");
      if (order.isDemoLocal) {
        el.paySandboxNote.textContent =
          "Mode Simulasi Sandbox aktif (backend Vercel belum disambungkan). Klik tombol di bawah untuk menguji alur pembayaran sukses & penguncian slot:";
        el.btnSimulatePaid.classList.remove("hidden");
        el.btnCopyQrUrl.classList.add("hidden");
        el.btnOpenMidtransSim.classList.add("hidden");
      } else {
        el.paySandboxNote.textContent =
          "Mode Midtrans Sandbox aktif. Salin Link QR lalu tempel di Simulator Midtrans QRIS untuk menguji pembayaran otomatis via webhook:";
        el.btnSimulatePaid.classList.add("hidden");
        el.btnCopyQrUrl.classList.remove("hidden");
        el.btnOpenMidtransSim.classList.remove("hidden");
      }
    } else {
      el.paySandboxTools.classList.add("hidden");
    }

    startPaymentCountdown(order.expires_at_ms);
    showPaymentStep("qris");

    // Polling status otomatis setiap 5 detik jika terhubung ke backend Vercel
    if (!order.isDemoLocal) {
      state.payPollTimer = setInterval(() => checkPaymentStatus(true), 5000);
    }
  } catch (err) {
    el.payFormError.textContent = err.message || "Gagal membuat pembayaran.";
    el.payFormError.classList.remove("hidden");
  } finally {
    el.btnCreatePayment.disabled = false;
    el.btnCreatePayment.textContent = "Lanjut Bayar DP 50% (QRIS) ↗";
  }
}

async function checkPaymentStatus(silent = false) {
  const order = state.activePaymentOrder;
  if (!order) return;

  if (order.isDemoLocal) {
    if (!silent) showToast("Mode Simulasi Sandbox: gunakan tombol 'Simulasikan Bayar Berhasil' untuk mengetes.");
    return;
  }

  const apiBase = String(APP_CONFIG.paymentApiBaseUrl || "").replace(/\/+$/, "");
  try {
    const resp = await fetch(`${apiBase}/api/payment-status?order_id=${encodeURIComponent(order.order_id)}`, {
      cache: "no-store"
    });
    const data = await resp.json();
    if (data.status === "paid") {
      showPaymentSuccessView(order);
    } else if (["expire", "cancel", "deny", "failure"].includes(data.status)) {
      clearPaymentTimers();
      showToast(`Pembayaran ${data.status}. Slot dibuka kembali.`);
      closePaymentModal();
    } else if (!silent) {
      showToast("Status masih menunggu pembayaran (Pending).");
    }
  } catch (err) {
    if (!silent) showToast("Gagal cek status: " + (err.message || err));
  }
}

function handleSimulateSandboxPaid() {
  const order = state.activePaymentOrder;
  if (!order || !order.isDemoLocal) return;

  // Kunci slot di tampilan lokal (simulasi sandbox)
  const nowIso = new Date().toISOString();
  for (const h of order.hours) {
    const sid = makeSlotId(order.date, h);
    state.manualMap.set(sid, {
      slot_id: sid,
      date: order.date,
      time: `${pad2(h)}:00`,
      public_label: "Booked",
      nama_booking: order.nama,
      no_wa: order.no_hp,
      keterangan: `Simulasi DP 50% (${formatRp(order.dp_amount)}) | Order ${order.order_id}`,
      gosport_status: "pending_gosport",
      updated_at: nowIso
    });
  }
  showPaymentSuccessView(order);
  showToast("Simulasi Sandbox berhasil! Slot terkunci merah di kalender.");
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
// MEMBER AUTH (DAFTAR CEPAT: NO HP, USERNAME, PASSWORD, ULANGI PASSWORD)
// ============================================================================

function getMemberDomain() {
  return (APP_CONFIG.memberEmailDomain || "member.singarajasoccerfield.my.id").toLowerCase();
}

function isAdminEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e || e.endsWith("@" + getMemberDomain())) return false;
  const admins = (APP_CONFIG.adminEmails || ["antosfery@gmail.com"]).map((a) => a.toLowerCase());
  return admins.includes(e);
}

function isMemberEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  return e.endsWith("@" + getMemberDomain());
}

function normalizePhoneDigits(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("62")) return "0" + d.slice(2);
  if (d.startsWith("8")) return "0" + d;
  return d;
}

function normalizeUsername(raw) {
  return String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
}

function memberSynthEmail(usernameLower) {
  return `u_${usernameLower}@${getMemberDomain()}`;
}

function getVercelApiBase() {
  if (APP_CONFIG.paymentApiBaseUrl && APP_CONFIG.paymentApiBaseUrl.trim()) {
    return APP_CONFIG.paymentApiBaseUrl.trim().replace(/\/+$/, "");
  }
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return "https://singaraja-soccerfield.vercel.app";
  }
  return "";
}

async function getCurrentIdToken() {
  if (!state.useFirebase || !state.auth || !state.auth.currentUser) {
    throw new Error("Sesi login tidak ditemukan. Silakan login ulang.");
  }
  return state.auth.currentUser.getIdToken();
}

function parseMemberFromFirebaseUser(user) {
  let username = "";
  let phone = "";
  let displayName = "";
  if (user.displayName) {
    try {
      const parsed = JSON.parse(user.displayName);
      if (parsed && parsed.u) {
        username = String(parsed.u);
        phone = String(parsed.p || "");
        displayName = String(parsed.n || "");
      }
    } catch {
      displayName = String(user.displayName);
    }
  }
  if (!username && user.email) {
    username = user.email.split("@")[0].replace(/^u_/, "");
  }
  return {
    uid: user.uid,
    username: username || "member",
    display_name: displayName || username || "member",
    phone: phone || "-",
    member_type: "regular"
  };
}

async function syncMemberProfileFromServer() {
  if (!state.useFirebase || !state.auth?.currentUser || !state.memberUser) return;
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/member-profile`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!resp.ok) return;
    const data = await resp.json();
    if (data?.ok && data.profile && state.memberUser) {
      state.memberUser = {
        ...state.memberUser,
        username: data.profile.username || state.memberUser.username,
        display_name: data.profile.display_name || state.memberUser.display_name,
        phone: data.profile.phone || state.memberUser.phone,
        member_type: data.profile.member_type === "special" ? "special" : "regular"
      };
      renderAll();
      if (!el.memberModal.classList.contains("hidden")) {
        renderMemberModalContent();
      }
    }
  } catch (err) {
    console.warn("syncMemberProfileFromServer:", err);
  }
}

async function handleSpecialInstantBooking() {
  if (!isMemberSpecial()) {
    showToast("Fitur Booking Langsung Tanpa DP khusus akun Member Special.");
    return;
  }
  pruneBookingCart(true);
  const items = getSortedCartItems();
  if (!items.length) {
    closeCartModal();
    return;
  }

  el.confirmError.classList.add("hidden");
  el.btnConfirmSpecialBook.disabled = true;
  el.btnConfirmSpecialBook.textContent = "⏳ Mengunci semua jadwal...";

  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/special-booking`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        items: items.map((it) => ({ date: it.date, hour: it.hour }))
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || `Gagal booking (${resp.status})`);
    }

    // Perbarui UI lokal seketika sambil menunggu onSnapshot Firestore
    for (const s of data.slots || []) {
      state.manualMap.set(s.slot_id, {
        slot_id: s.slot_id,
        date: s.date,
        time: s.time,
        public_label: "Booked",
        nama_booking: data.member_name || state.memberUser.display_name,
        no_wa: data.member_phone || state.memberUser.phone,
        keterangan: `Member Special (Tanpa DP) • @${state.memberUser.username}`,
        gosport_status: "pending_gosport",
        total_amount: s.price || 0
      });
    }

    const bookedListHtml = (data.slots || []).map((s, idx) =>
      `<div><strong>${idx + 1}. ${formatDateLong(s.date)}</strong> — ${formatHourRange(s.hour)} WITA (${formatRp(s.price)})</div>`
    ).join("");

    state.bookingCart.clear();
    state.customerSelectedHours.clear();
    saveLiveCache();
    renderAll();

    el.cartSuccessDesc.textContent = `${(data.slots || []).length} jadwal Anda langsung terkunci Booked (Tanpa DP).`;
    el.cartSuccessDetails.innerHTML =
      `<div><strong>Pemesan:</strong> ${escapeHtml(data.member_name || state.memberUser.display_name)} (${escapeHtml(data.member_phone || state.memberUser.phone)})</div>` +
      bookedListHtml +
      `<div style="margin-top:4px;"><strong>Total Estimasi:</strong> ${formatRp(data.total_amount || 0)} (Tanpa DP)</div>`;
    showCartStep("success");
    showToast(`✅ ${(data.slots || []).length} jadwal Member Special berhasil dikunci!`);
  } catch (err) {
    el.confirmError.textContent = err.message || "Gagal memproses booking.";
    el.confirmError.classList.remove("hidden");
  } finally {
    el.btnConfirmSpecialBook.disabled = false;
    el.btnConfirmSpecialBook.textContent = "⚡ Konfirmasi & Kunci Jadwal (Tanpa DP)";
  }
}

function saveLocalPhoneMap(phoneDigits, usernameLower) {
  if (!phoneDigits || !usernameLower) return;
  try {
    const map = JSON.parse(localStorage.getItem(MEMBER_PHONE_MAP_KEY) || "{}");
    map[phoneDigits] = usernameLower;
    localStorage.setItem(MEMBER_PHONE_MAP_KEY, JSON.stringify(map));
  } catch {}
}

function lookupLocalPhoneMap(phoneDigits) {
  try {
    const map = JSON.parse(localStorage.getItem(MEMBER_PHONE_MAP_KEY) || "{}");
    return map[phoneDigits] || null;
  } catch {
    return null;
  }
}

function switchMemberTab(tab) {
  const isReg = tab !== "login";
  el.tabMemberRegister.classList.toggle("is-active", isReg);
  el.tabMemberLogin.classList.toggle("is-active", !isReg);
  el.memberRegisterForm.classList.toggle("hidden", !isReg);
  el.memberLoginForm.classList.toggle("hidden", isReg);
  el.memberRegError.classList.add("hidden");
  el.memberLoginError.classList.add("hidden");
}

function renderMemberModalContent(defaultTab = "login") {
  if (state.memberUser) {
    const isSpecial = state.memberUser.member_type === "special";
    const shownName = state.memberUser.display_name || state.memberUser.username;
    el.memberModalTitle.textContent = "Akun Member Anda";
    el.memberAuthView.classList.add("hidden");
    el.memberProfileView.classList.remove("hidden");
    el.memberAvatar.textContent = (shownName || "M").slice(0, 1).toUpperCase();
    el.memberProfileName.textContent = shownName !== state.memberUser.username
      ? `${shownName} (@${state.memberUser.username})`
      : `@${state.memberUser.username}`;
    el.memberProfilePhone.textContent = `📱 ${state.memberUser.phone || "-"}`;

    if (el.memberBadgePill) {
      el.memberBadgePill.textContent = isSpecial ? "⭐ Member Special • Tanpa DP" : "★ Member Aktif";
      el.memberBadgePill.classList.toggle("is-special", isSpecial);
    }
    if (el.memberPerksList) {
      el.memberPerksList.innerHTML = isSpecial
        ? `
          <li><strong>⚡ Booking Langsung Tanpa DP:</strong> pilih slot hijau lalu klik <em>Booking Langsung</em> — jadwal otomatis langsung terkunci di aplikasi tanpa ribet.</li>
          <li>Lihat seluruh riwayat &amp; status jadwal Anda langsung di menu <strong>Booking Saya</strong>.</li>
        `
        : `
          <li>Booking lapangan jadi lebih cepat, praktis, dan tanpa ribet.</li>
          <li>Username &amp; No HP otomatis terisi saat memesan jadwal tanpa perlu ketik ulang.</li>
        `;
    }
  } else {
    el.memberModalTitle.textContent = "Login Singaraja Soccerfield";
    el.memberProfileView.classList.add("hidden");
    el.memberAuthView.classList.remove("hidden");
    switchMemberTab(defaultTab);
  }
}

function openMemberModal(defaultTab = "login") {
  renderMemberModalContent(defaultTab);
  el.memberModal.classList.remove("hidden");
}

function closeMemberModal() {
  el.memberModal.classList.add("hidden");
}

async function handleMemberRegister(ev) {
  ev.preventDefault();
  el.memberRegError.classList.add("hidden");

  const phoneRaw = el.regMemberPhone.value.trim();
  const phoneDigits = normalizePhoneDigits(phoneRaw);
  const usernameRaw = el.regMemberUsername.value.trim();
  const usernameLower = normalizeUsername(usernameRaw);
  const password = el.regMemberPassword.value;
  const confirm = el.regMemberPasswordConfirm.value;

  if (phoneDigits.length < 9 || phoneDigits.length > 15) {
    el.memberRegError.textContent = "Masukkan No HP / WhatsApp yang valid (9–15 digit).";
    el.memberRegError.classList.remove("hidden");
    return;
  }
  if (!/^[a-z0-9._-]{3,24}$/.test(usernameLower)) {
    el.memberRegError.textContent = "Username 3–24 karakter, hanya huruf, angka, titik (.), garis bawah (_), atau strip (-).";
    el.memberRegError.classList.remove("hidden");
    return;
  }
  if (password.length < 6) {
    el.memberRegError.textContent = "Password minimal 6 karakter.";
    el.memberRegError.classList.remove("hidden");
    return;
  }
  if (password !== confirm) {
    el.memberRegError.textContent = "Password dan Ulangi Password tidak sama.";
    el.memberRegError.classList.remove("hidden");
    return;
  }

  el.btnSubmitMemberReg.disabled = true;
  el.btnSubmitMemberReg.textContent = "Mendaftarkan...";

  try {
    if (state.useFirebase) {
      if (!state.fbModules?.auth || !state.auth) {
        throw new Error("Koneksi sedang memuat, coba 2 detik lagi.");
      }
      const { createUserWithEmailAndPassword, updateProfile } = state.fbModules.auth;
      const synthEmail = memberSynthEmail(usernameLower);
      const cred = await createUserWithEmailAndPassword(state.auth, synthEmail, password);

      // Simpan username + no HP langsung di profil Firebase Auth (instan, tidak kena limit kuota Firestore!)
      if (typeof updateProfile === "function") {
        await updateProfile(cred.user, {
          displayName: JSON.stringify({ u: usernameLower, p: phoneDigits })
        });
      }

      saveLocalPhoneMap(phoneDigits, usernameLower);

      // Best-effort simpan ke Firestore untuk database Member Admin (tidak menghambat pendaftaran jika Firestore sedang sibuk)
      try {
        const { doc, setDoc } = state.fbModules.fs;
        const nowIso = new Date().toISOString();
        await Promise.all([
          setDoc(doc(state.db, "members", cred.user.uid), {
            uid: cred.user.uid,
            username: usernameLower,
            phone: phoneDigits,
            role: "member",
            created_at: nowIso
          }),
          setDoc(doc(state.db, "member_phone_lookup", phoneDigits), {
            username: usernameLower,
            updated_at: nowIso
          })
        ]);
      } catch (fsErr) {
        console.warn("Simpan profil member ke Firestore ditunda:", fsErr);
      }

      state.memberUser = { uid: cred.user.uid, username: usernameLower, phone: phoneDigits };
    } else {
      const members = JSON.parse(localStorage.getItem(DEMO_MEMBERS_KEY) || "{}");
      if (members[usernameLower]) {
        throw new Error("Username sudah terdaftar. Silakan pilih username lain.");
      }
      members[usernameLower] = { username: usernameLower, phone: phoneDigits, password };
      localStorage.setItem(DEMO_MEMBERS_KEY, JSON.stringify(members));
      saveLocalPhoneMap(phoneDigits, usernameLower);
      state.memberUser = { uid: "demo_" + usernameLower, username: usernameLower, phone: phoneDigits };
      localStorage.setItem(DEMO_MEMBER_SESSION_KEY, JSON.stringify(state.memberUser));
    }

    el.memberRegisterForm.reset();
    renderAll();
    renderMemberModalContent();
    showToast(`Selamat datang @${usernameLower}! Akun Member langsung aktif.`);
  } catch (err) {
    let msg = err.message || "Gagal mendaftar.";
    if (err.code === "auth/email-already-in-use") {
      msg = "Username sudah dipakai member lain. Silakan pilih username lain atau masuk di tab Masuk Member.";
    } else if (err.code === "auth/weak-password") {
      msg = "Password terlalu lemah (minimal 6 karakter).";
    } else if (err.code === "auth/network-request-failed") {
      msg = "Koneksi internet terputus. Silakan coba lagi.";
    }
    el.memberRegError.textContent = msg;
    el.memberRegError.classList.remove("hidden");
  } finally {
    el.btnSubmitMemberReg.disabled = false;
    el.btnSubmitMemberReg.textContent = "Daftar Member Sekarang";
  }
}

async function handleMemberLogin(ev) {
  ev.preventDefault();
  el.memberLoginError.classList.add("hidden");

  const rawId = el.loginMemberIdentifier.value.trim();
  const password = el.loginMemberPassword.value;
  if (!rawId || !password) {
    el.memberLoginError.textContent = "Isi Username / No HP / Email dan Password.";
    el.memberLoginError.classList.remove("hidden");
    return;
  }

  el.btnSubmitMemberLogin.disabled = true;
  el.btnSubmitMemberLogin.textContent = "Memeriksa...";

  try {
    const looksLikeEmail = rawId.includes("@");

    // 1. Login pakai Email (Admin atau akun Firebase Email)
    if (looksLikeEmail) {
      if (!state.useFirebase) {
        if (isAdminEmail(rawId) && password === APP_CONFIG.demoAdminPin) {
          state.adminUser = { email: rawId };
          state.memberUser = null;
          localStorage.setItem(DEMO_ADMIN_KEY, "1");
          el.memberLoginForm.reset();
          closeMemberModal();
          renderAll();
          showToast("Login Admin berhasil — diarahkan ke Menu Admin.");
          return;
        }
        throw new Error("Email atau password salah.");
      }

      if (!state.fbModules?.auth || !state.auth) {
        throw new Error("Koneksi sedang memuat, coba 2 detik lagi.");
      }
      const { signInWithEmailAndPassword } = state.fbModules.auth;
      const cred = await signInWithEmailAndPassword(state.auth, rawId, password);

      // Cek rules role: Admin -> Menu Admin, Member -> tetap di Dashboard
      if (isAdminEmail(cred.user.email)) {
        state.adminUser = { email: cred.user.email };
        state.memberUser = null;
        state.customerSelectedHours.clear();
        el.memberLoginForm.reset();
        closeMemberModal();
        renderAll();
        showToast("Login Admin berhasil — diarahkan ke Menu Admin.");
        return;
      }

      if (isMemberEmail(cred.user.email)) {
        state.adminUser = null;
        state.memberUser = parseMemberFromFirebaseUser(cred.user);
        el.memberLoginForm.reset();
        closeMemberModal();
        renderAll();
        showToast(`Berhasil login sebagai Member @${state.memberUser.username}.`);
        return;
      }

      // Akun tidak termasuk role Admin maupun Member -> tolak dengan aman
      await state.fbModules.auth.signOut(state.auth).catch(() => {});
      throw new Error("Akun ini belum terdaftar sebagai Admin atau Member.");
    }

    // 2. Mode Preview Admin cepat ("admin" + PIN)
    if (!state.useFirebase && rawId.toLowerCase() === "admin" && password === APP_CONFIG.demoAdminPin) {
      state.adminUser = { email: "Admin (Preview)" };
      state.memberUser = null;
      localStorage.setItem(DEMO_ADMIN_KEY, "1");
      el.memberLoginForm.reset();
      closeMemberModal();
      renderAll();
      showToast("Login Admin berhasil — diarahkan ke Menu Admin.");
      return;
    }

    // 3. Login Member memakai Username atau No HP -> tetap di Dashboard publik
    let usernameLower = normalizeUsername(rawId);
    const digitsOnly = rawId.replace(/[\s\-+()]/g, "");
    const looksLikePhone = /^\d{9,15}$/.test(digitsOnly);

    if (looksLikePhone) {
      const phoneDigits = normalizePhoneDigits(digitsOnly);
      let mapped = lookupLocalPhoneMap(phoneDigits);
      if (!mapped && state.useFirebase && state.db && state.fbModules?.fs) {
        try {
          const { doc, getDoc } = state.fbModules.fs;
          const snap = await getDoc(doc(state.db, "member_phone_lookup", phoneDigits));
          if (snap.exists() && snap.data()?.username) {
            mapped = snap.data().username;
            saveLocalPhoneMap(phoneDigits, mapped);
          }
        } catch (lookupErr) {
          console.warn("Phone lookup fallback:", lookupErr);
        }
      }
      if (!mapped) {
        throw new Error("No HP belum ditemukan di perangkat ini. Coba login menggunakan Username Anda.");
      }
      usernameLower = mapped;
    }

    if (state.useFirebase) {
      if (!state.fbModules?.auth || !state.auth) {
        throw new Error("Koneksi sedang memuat, coba 2 detik lagi.");
      }
      const { signInWithEmailAndPassword } = state.fbModules.auth;
      const cred = await signInWithEmailAndPassword(state.auth, memberSynthEmail(usernameLower), password);
      state.adminUser = null;
      state.memberUser = parseMemberFromFirebaseUser(cred.user);
      if (state.memberUser.phone && state.memberUser.phone !== "-") {
        saveLocalPhoneMap(state.memberUser.phone, state.memberUser.username);
      }
      await syncMemberProfileFromServer();
    } else {
      const members = JSON.parse(localStorage.getItem(DEMO_MEMBERS_KEY) || "{}");
      const m = members[usernameLower];
      if (!m || m.password !== password) {
        throw new Error("Username / No HP atau Password salah.");
      }
      state.adminUser = null;
      state.memberUser = { uid: "demo_" + usernameLower, username: m.username, phone: m.phone };
      localStorage.setItem(DEMO_MEMBER_SESSION_KEY, JSON.stringify(state.memberUser));
    }

    el.memberLoginForm.reset();
    closeMemberModal();
    renderAll();
    showToast(`Berhasil login sebagai Member @${state.memberUser.username}.`);
  } catch (err) {
    let msg = err.message || "Gagal login.";
    if (
      err.code === "auth/invalid-credential" ||
      err.code === "auth/wrong-password" ||
      err.code === "auth/user-not-found"
    ) {
      msg = "Username / No HP / Email atau Password salah.";
    }
    el.memberLoginError.textContent = msg;
    el.memberLoginError.classList.remove("hidden");
  } finally {
    el.btnSubmitMemberLogin.disabled = false;
    el.btnSubmitMemberLogin.textContent = "Login";
  }
}

function getMemberBookings() {
  if (!state.memberUser || state.adminUser) return [];
  const myPhone = normalizePhoneDigits(state.memberUser.phone);
  if (!myPhone) return [];

  const matched = [];
  const seenSlots = new Set();

  for (const b of state.upcomingMap.values()) {
    const bPhone = normalizePhoneDigits(b.handphone);
    if (bPhone && bPhone === myPhone) {
      const hourInt = parseInt(String(b.time || "0").split(":")[0], 10) || 0;
      seenSlots.add(b.slot_id);
      matched.push({
        slot_id: b.slot_id,
        date: b.date,
        time: b.time,
        hour: hourInt,
        nama: b.fullname || state.memberUser.username,
        status: b.status || "Booked",
        status_code: b.status_code || 0,
        price: Number(b.price || 0),
        dp: Number(b.dp || 0),
        repayment: Number(b.repayment || 0),
        pin_doorlock: b.pin_doorlock || "",
        booking_code: b.booking_code || "",
        source: "gosport",
        keterangan: "",
        isPast: isSlotPast(b.date, hourInt)
      });
    }
  }

  for (const c of state.manualMap.values()) {
    if (seenSlots.has(c.slot_id)) continue;
    const cPhone = normalizePhoneDigits(c.no_wa);
    if (cPhone && cPhone === myPhone) {
      const hourInt = parseInt(String(c.time || "0").split(":")[0], 10) || 0;
      seenSlots.add(c.slot_id);
      const ketLower = String(c.keterangan || "").toLowerCase();
      let st = "Booked";
      if (ketLower.includes("lunas")) st = "Lunas";
      else if (ketLower.includes("dp") && !ketLower.includes("non dp")) st = "DP";
      matched.push({
        slot_id: c.slot_id,
        date: c.date,
        time: c.time,
        hour: hourInt,
        nama: c.nama_booking || state.memberUser.username,
        status: st,
        status_code: 0,
        price: Number(c.total_amount || getHourlyRegulerRate(hourInt, c.date)),
        dp: Number(c.dp_amount || 0),
        repayment: 0,
        pin_doorlock: "",
        booking_code: c.payment_order_id || "",
        source: "manual",
        keterangan: c.keterangan || "",
        isPast: isSlotPast(c.date, hourInt)
      });
    }
  }

  matched.sort((a, b) => {
    if (a.isPast !== b.isPast) return a.isPast ? 1 : -1;
    return (a.date + a.time).localeCompare(b.date + b.time);
  });
  return matched;
}

function renderMemberBookings() {
  const isMember = Boolean(state.memberUser) && !state.adminUser;
  const items = isMember ? getMemberBookings() : [];
  const activeItems = items.filter((i) => !i.isPast);
  const count = activeItems.length;

  if (el.navBookingCount) {
    el.navBookingCount.textContent = String(count);
    el.navBookingCount.classList.toggle("hidden", !isMember || count === 0);
  }
  if (el.dockBookingCount) {
    el.dockBookingCount.textContent = String(count);
    el.dockBookingCount.classList.toggle("hidden", !isMember || count === 0);
  }
  if (el.profileBookingCount) {
    el.profileBookingCount.textContent = count > 0 ? `(${count})` : "";
  }

  if (!isMember || !el.memberBookingsList) return;

  if (el.memberBookingsSub) {
    el.memberBookingsSub.textContent = `Akun @${state.memberUser.username} • Menampilkan jadwal terdaftar atas No HP ${state.memberUser.phone}`;
  }
  if (el.mbStatTotal) el.mbStatTotal.textContent = `${count} Jam`;
  if (el.mbStatPhone) el.mbStatPhone.textContent = state.memberUser.phone || "-";

  if (!items.length) {
    el.memberBookingsList.innerHTML = `
      <div class="mb-empty-card">
        <div class="mb-empty-icon">📅</div>
        <h3>Belum Ada Jadwal Booking Aktif</h3>
        <p>Belum ditemukan booking atas nomor HP <strong>${escapeHtml(state.memberUser.phone)}</strong>. Pastikan nomor HP akun Member sama dengan nomor yang digunakan saat memesan lapangan.</p>
        <button type="button" class="btn-lime btn-lime-sm" data-open-schedule>
          <span>Cek Jadwal &amp; Booking Sekarang</span>
        </button>
      </div>
    `;
    el.memberBookingsList.querySelectorAll("[data-open-schedule]").forEach((b) => {
      b.addEventListener("click", () => setActiveView("schedule"));
    });
    return;
  }

  el.memberBookingsList.innerHTML = items.map((item) => {
    const rangeLabel = formatHourRange(item.hour);
    const statusUpper = String(item.status || "").toUpperCase();
    let pillClass = "mb-status-booked";
    let pillText = item.status || "Booked";
    if (item.isPast) {
      pillClass = "mb-status-past";
      pillText = "Selesai / Lewat";
    } else if (statusUpper.includes("LUNAS") || statusUpper === "PAID" || statusUpper === "FULL") {
      pillClass = "mb-status-lunas";
      pillText = "✓ Lunas";
    } else if (statusUpper === "DP" || item.status_code === 2) {
      pillClass = "mb-status-dp";
      pillText = "DP Terbayar";
    }

    const waText =
      `Halo Admin ${APP_CONFIG.arenaName}, saya Member @${state.memberUser.username} (${state.memberUser.phone}) ingin konfirmasi booking saya:\n` +
      `- Tanggal: ${formatDateLong(item.date)}\n` +
      `- Jam: ${rangeLabel}\n` +
      (item.booking_code ? `- Kode: ${item.booking_code}\n` : "") +
      `Terima kasih.`;
    const waHref = buildWaUrl(APP_CONFIG.bookingWaNumber, waText);

    const metaBits = [
      `<span>👤 <strong>${escapeHtml(item.nama)}</strong></span>`,
      item.price ? `<span>💰 Tarif: <strong>${formatRp(item.price)}</strong></span>` : "",
      item.dp ? `<span>DP: ${formatRp(item.dp)}${item.repayment ? ` • Sisa: ${formatRp(item.repayment)}` : ""}</span>` : "",
      item.booking_code ? `<span>Kode: <code>${escapeHtml(item.booking_code)}</code></span>` : "",
      item.keterangan ? `<span>Catatan: ${escapeHtml(item.keterangan)}</span>` : ""
    ].filter(Boolean).join("");

    return `
      <article class="mb-card ${item.isPast ? "mb-card-past" : ""}">
        <div class="mb-card-head">
          <div>
            <div class="mb-card-date">${formatDateLong(item.date)}</div>
            <div class="mb-card-time">🕒 ${rangeLabel} WITA</div>
          </div>
          <span class="mb-status-pill ${pillClass}">${escapeHtml(pillText)}</span>
        </div>
        <div class="mb-card-meta">${metaBits}</div>
        ${item.pin_doorlock ? `
          <div class="mb-pin-box">
            <span>🔑 PIN Akses Pintu Lapangan</span>
            <span class="mb-pin-code">${escapeHtml(item.pin_doorlock)}</span>
          </div>
        ` : ""}
        <div class="mb-card-footer">
          <span class="muted">Singaraja Soccerfield • Mini Soccer</span>
          <a class="wa-link" href="${waHref}" target="_blank" rel="noopener">💬 Hubungi Admin WA</a>
        </div>
      </article>
    `;
  }).join("");
}

async function handleMemberLogout() {
  state.memberUser = null;
  localStorage.removeItem(DEMO_MEMBER_SESSION_KEY);
  closeMemberModal();
  renderAll();

  try {
    if (state.useFirebase && state.auth) {
      const signOutPromise = state.fbModules?.auth?.signOut
        ? state.fbModules.auth.signOut(state.auth)
        : Promise.resolve();
      await Promise.race([signOutPromise, new Promise((r) => setTimeout(r, 3000))]);
    }
  } catch {}
  showToast("Berhasil keluar dari akun Member.");
}

// ============================================================================
// KELOLA MEMBER (KHUSUS ADMIN: LIHAT, UBAH NAMA & JENIS MEMBER SPECIAL)
// ============================================================================

function openAdminMembersModal() {
  if (!state.adminUser) return;
  el.adminMembersError.classList.add("hidden");
  el.adminMemberSearch.value = "";
  el.adminMembersModal.classList.remove("hidden");
  loadAdminMembers();
}

function closeAdminMembersModal() {
  el.adminMembersModal.classList.add("hidden");
}

async function loadAdminMembers() {
  el.adminMembersError.classList.add("hidden");
  el.adminMembersSummary.textContent = "Memuat daftar member...";
  el.adminMembersList.innerHTML = `<div class="loading-box">⏳ Mengambil data seluruh member...</div>`;

  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/admin-members`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || `Gagal memuat member (${resp.status})`);
    }
    state.adminMembers = Array.isArray(data.members) ? data.members : [];
    renderAdminMembersList();
  } catch (err) {
    el.adminMembersSummary.textContent = "Gagal memuat member";
    el.adminMembersError.textContent = err.message || "Gagal mengambil daftar member.";
    el.adminMembersError.classList.remove("hidden");
    el.adminMembersList.innerHTML = "";
  }
}

function renderAdminMembersList() {
  const q = (el.adminMemberSearch?.value || "").trim().toLowerCase();
  const total = state.adminMembers.length;
  const specialCount = state.adminMembers.filter((m) => m.member_type === "special").length;
  el.adminMembersSummary.textContent = `${total} member terdaftar • ${specialCount} Member Special (Tanpa DP)`;

  const filtered = state.adminMembers.filter((m) => {
    if (!q) return true;
    return `${m.display_name} ${m.username} ${m.phone} ${m.member_type}`.toLowerCase().includes(q);
  });

  if (!filtered.length) {
    el.adminMembersList.innerHTML = `<div class="loading-box">${total === 0 ? "Belum ada member yang mendaftar." : `Tidak ada member cocok dengan "${escapeHtml(q)}".`}</div>`;
    return;
  }

  el.adminMembersList.innerHTML = filtered.map((m) => {
    const isSpec = m.member_type === "special";
    return `
      <div class="am-card ${isSpec ? "is-special" : ""}" data-member-uid="${escapeHtml(m.uid)}">
        <div class="am-head">
          <span class="am-user-id">@${escapeHtml(m.username)}</span>
          <span class="am-tier-pill ${isSpec ? "is-special" : ""}">
            ${isSpec ? "⭐ Member Special (Tanpa DP)" : "Member Reguler"}
          </span>
        </div>
        <div class="am-fields">
          <div class="am-field">
            <label>Nama Member</label>
            <input type="text" data-field="display_name" value="${escapeHtml(m.display_name || m.username)}" placeholder="Nama lengkap / tim" />
          </div>
          <div class="am-field">
            <label>No HP / WA</label>
            <input type="tel" data-field="phone" value="${escapeHtml(m.phone || "")}" placeholder="08..." />
          </div>
          <div class="am-field">
            <label>Jenis Member</label>
            <select data-field="member_type">
              <option value="regular" ${!isSpec ? "selected" : ""}>Member Reguler</option>
              <option value="special" ${isSpec ? "selected" : ""}>⭐ Member Special (Tanpa DP)</option>
            </select>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-action="save-member">Simpan</button>
        </div>
      </div>
    `;
  }).join("");
}

async function handleSaveAdminMember(cardEl, btnEl) {
  const uid = cardEl.dataset.memberUid;
  const displayName = cardEl.querySelector('[data-field="display_name"]').value.trim();
  const phone = cardEl.querySelector('[data-field="phone"]').value.trim();
  const memberType = cardEl.querySelector('[data-field="member_type"]').value;

  if (displayName.length < 2) {
    showToast("Nama member minimal 2 karakter.");
    return;
  }

  btnEl.disabled = true;
  btnEl.textContent = "Menyimpan...";
  el.adminMembersError.classList.add("hidden");

  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/admin-members`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        uid,
        display_name: displayName,
        phone,
        member_type: memberType
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || `Gagal menyimpan (${resp.status})`);
    }

    const idx = state.adminMembers.findIndex((m) => m.uid === uid);
    if (idx >= 0 && data.member) {
      state.adminMembers[idx] = { ...state.adminMembers[idx], ...data.member };
    }
    renderAdminMembersList();
    showToast(`Data member "${displayName}" diperbarui (${memberType === "special" ? "Member Special" : "Reguler"}).`);
  } catch (err) {
    el.adminMembersError.textContent = err.message || "Gagal menyimpan perubahan member.";
    el.adminMembersError.classList.remove("hidden");
    btnEl.disabled = false;
    btnEl.textContent = "Simpan";
  }
}

// ============================================================================
// TOMBOL LOGIN TERPADU, PENCARIAN & EXPORT CSV
// ============================================================================

async function handleAdminAuthClick() {
  // Jika belum login Admin -> buka modal Login terpadu (atau Profil Member jika sudah login Member)
  if (!state.adminUser) {
    openMemberModal("login");
    return;
  }

  // Jika sedang login Admin -> langsung keluar ke tampilan pelanggan seketika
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
  const openNativeDatePicker = () => {
    if (!el.quickDatePicker) return;
    try {
      if (typeof el.quickDatePicker.showPicker === "function") {
        el.quickDatePicker.showPicker();
        return;
      }
    } catch {}
    el.quickDatePicker.focus();
    el.quickDatePicker.click();
  };
  if (el.btnPickDate) el.btnPickDate.addEventListener("click", openNativeDatePicker);
  el.quickDatePicker.addEventListener("click", () => {
    try {
      if (typeof el.quickDatePicker.showPicker === "function") el.quickDatePicker.showPicker();
    } catch {}
  });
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
      const sid = makeSlotId(state.selectedDate, hour);
      if (isSlotPast(state.selectedDate, hour)) {
        state.bookingCart.delete(sid);
        renderSlotsForSelectedDay();
        renderCustomerBookingBar();
        return;
      }
      if (state.bookingCart.has(sid)) {
        state.bookingCart.delete(sid);
      } else {
        if (state.bookingCart.size >= 12) {
          showToast("Maksimal 12 jadwal dalam 1 keranjang booking.");
          return;
        }
        state.bookingCart.set(sid, {
          slot_id: sid,
          date: state.selectedDate,
          hour,
          time: `${pad2(hour)}:00`
        });
      }
      renderQuickDateStrip();
      renderSlotsForSelectedDay();
      renderCustomerBookingBar();
    } else if (action === "admin-create") {
      openClosureModal("create", state.selectedDate, hour);
    } else if (action === "admin-edit") {
      openClosureModal("edit", state.selectedDate, hour);
    }
  });

  el.btnClearSelection.addEventListener("click", () => {
    state.bookingCart.clear();
    state.customerSelectedHours.clear();
    renderQuickDateStrip();
    renderSlotsForSelectedDay();
    renderCustomerBookingBar();
  });

  // Keranjang Booking Multi-Tanggal & Pop-Up Konfirmasi
  if (el.btnHeaderCart) el.btnHeaderCart.addEventListener("click", () => openCartModal("list"));
  if (el.btnBarOpenCart) el.btnBarOpenCart.addEventListener("click", () => openCartModal("list"));
  if (el.btnOpenCartModal) el.btnOpenCartModal.addEventListener("click", () => openCartModal("list"));
  if (el.btnProceedConfirm) el.btnProceedConfirm.addEventListener("click", () => openCartModal("confirm"));
  if (el.btnCloseCartModal) el.btnCloseCartModal.addEventListener("click", closeCartModal);
  if (el.cartModal) {
    el.cartModal.addEventListener("click", (ev) => {
      if (ev.target === el.cartModal) closeCartModal();
    });
  }
  if (el.cartItemsContainer) {
    el.cartItemsContainer.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-remove-cart]");
      if (!btn) return;
      state.bookingCart.delete(btn.dataset.removeCart);
      renderQuickDateStrip();
      renderSlotsForSelectedDay();
      renderCustomerBookingBar();
      renderCartModalBody();
    });
  }
  if (el.btnCartClearAll) {
    el.btnCartClearAll.addEventListener("click", () => {
      state.bookingCart.clear();
      closeCartModal();
      renderQuickDateStrip();
      renderSlotsForSelectedDay();
      renderCustomerBookingBar();
      showToast("Keranjang booking dikosongkan.");
    });
  }
  if (el.btnCartAddMore) {
    el.btnCartAddMore.addEventListener("click", () => {
      closeCartModal();
      if (state.activeView !== "schedule") setActiveView("schedule");
      showToast("Pilih tanggal lain di atas untuk menambah jadwal ke keranjang.");
    });
  }
  if (el.btnCartGoConfirm) el.btnCartGoConfirm.addEventListener("click", () => openCartModal("confirm"));
  if (el.btnConfirmBackCart) el.btnConfirmBackCart.addEventListener("click", () => showCartStep("list"));
  if (el.btnConfirmSpecialBook) el.btnConfirmSpecialBook.addEventListener("click", handleSpecialInstantBooking);
  if (el.btnConfirmWaBook) el.btnConfirmWaBook.addEventListener("click", handleCustomerBookingWa);
  if (el.btnConfirmOnlineDp) {
    el.btnConfirmOnlineDp.addEventListener("click", () => {
      const items = getSortedCartItems();
      if (!items.length) return;
      state.selectedDate = items[0].date;
      state.customerSelectedHours = new Set(items.filter((i) => i.date === state.selectedDate).map((i) => i.hour));
      closeCartModal();
      openPaymentModal();
    });
  }
  if (el.btnCartSuccessBookings) {
    el.btnCartSuccessBookings.addEventListener("click", () => {
      closeCartModal();
      setActiveView("bookings");
    });
  }
  if (el.btnCartSuccessClose) el.btnCartSuccessClose.addEventListener("click", closeCartModal);

  el.btnBookingWa.addEventListener("click", handleCustomerBookingWa);
  if (el.btnSpecialBooking) el.btnSpecialBooking.addEventListener("click", handleSpecialInstantBooking);
  if (el.btnBookingOnline) el.btnBookingOnline.addEventListener("click", openPaymentModal);
  if (el.btnClosePaymentModal) el.btnClosePaymentModal.addEventListener("click", closePaymentModal);
  if (el.btnCancelPayment) el.btnCancelPayment.addEventListener("click", closePaymentModal);
  if (el.btnBackPayForm) el.btnBackPayForm.addEventListener("click", closePaymentModal);
  if (el.btnDonePayment) el.btnDonePayment.addEventListener("click", closePaymentModal);
  if (el.paymentStepForm) el.paymentStepForm.addEventListener("submit", handleCreatePayment);
  if (el.btnCheckPayStatus) el.btnCheckPayStatus.addEventListener("click", () => checkPaymentStatus(false));
  if (el.btnSimulatePaid) el.btnSimulatePaid.addEventListener("click", handleSimulateSandboxPaid);
  if (el.btnCopyQrUrl) {
    el.btnCopyQrUrl.addEventListener("click", async () => {
      const url = state.activePaymentOrder?.qr_url;
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link QR disalin! Tempel di Simulator Midtrans QRIS.");
      } catch {
        prompt("Salin Link QR berikut:", url);
      }
    });
  }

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
  if (el.btnAdminMembers) el.btnAdminMembers.addEventListener("click", openAdminMembersModal);
  if (el.btnCloseAdminMembers) el.btnCloseAdminMembers.addEventListener("click", closeAdminMembersModal);
  if (el.adminMembersModal) {
    el.adminMembersModal.addEventListener("click", (ev) => {
      if (ev.target === el.adminMembersModal) closeAdminMembersModal();
    });
  }
  if (el.btnRefreshAdminMembers) el.btnRefreshAdminMembers.addEventListener("click", loadAdminMembers);
  if (el.adminMemberSearch) el.adminMemberSearch.addEventListener("input", renderAdminMembersList);
  if (el.adminMembersList) {
    el.adminMembersList.addEventListener("click", (ev) => {
      const btn = ev.target.closest('[data-action="save-member"]');
      if (!btn) return;
      const card = btn.closest("[data-member-uid]");
      if (card) handleSaveAdminMember(card, btn);
    });
  }

  // Modal Login Terpadu (Member & Admin + Daftar Member)
  if (el.btnCloseMemberModal) el.btnCloseMemberModal.addEventListener("click", closeMemberModal);
  if (el.memberModal) {
    el.memberModal.addEventListener("click", (ev) => {
      if (ev.target === el.memberModal) closeMemberModal();
    });
  }
  if (el.tabMemberRegister) el.tabMemberRegister.addEventListener("click", () => switchMemberTab("register"));
  if (el.tabMemberLogin) el.tabMemberLogin.addEventListener("click", () => switchMemberTab("login"));
  if (el.memberRegisterForm) el.memberRegisterForm.addEventListener("submit", handleMemberRegister);
  if (el.memberLoginForm) el.memberLoginForm.addEventListener("submit", handleMemberLogin);
  if (el.btnMemberLogout) el.btnMemberLogout.addEventListener("click", handleMemberLogout);
  if (el.btnMemberOpenBookings) {
    el.btnMemberOpenBookings.addEventListener("click", () => {
      closeMemberModal();
      setActiveView("bookings");
    });
  }
  if (el.btnBackFromBookings) {
    el.btnBackFromBookings.addEventListener("click", () => setActiveView("home"));
  }
  if (el.btnMemberBookNew) {
    el.btnMemberBookNew.addEventListener("click", () => setActiveView("schedule"));
  }
  if (el.btnMemberGoSchedule) {
    el.btnMemberGoSchedule.addEventListener("click", () => {
      closeMemberModal();
      setActiveView("schedule");
    });
  }

  // Header transparan adaptif saat scroll
  window.addEventListener("scroll", updateHeaderTransparency, { passive: true });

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
  // Perbarui tampilan slot setiap 60 detik agar jam yang baru lewat otomatis berubah abu-abu
  setInterval(() => {
    if (!state.adminUser && state.activeView === "schedule") {
      renderSlotsForSelectedDay();
      renderCustomerBookingBar();
    }
  }, 60000);
}

initApp();
