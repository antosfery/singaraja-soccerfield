import { APP_CONFIG, firebaseConfig, isFirebaseConfigured } from "./firebase-config.js?v=20261222a";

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
  kasirUser: null,
  memberUser: null, // { uid, username, phone }
  activeView: "home", // "home" | "schedule" (jadwal baru muncul setelah klik "Cek Jadwal" atau Admin login)
  isLoading: true,
  loadError: null,
  upcomingMap: new Map(), // slot_id -> booking object
  manualMap: new Map(),   // slot_id -> closure object
  holdsMap: new Map(),    // slot_id -> active 10-min DOKU payment hold object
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
  // Daftar member, promo, club 1 tahun & loyalty
  adminMembers: [],
  adminVouchers: [],
  adminClubs: [],
  activeClubId: null,
  adminLoyaltyCards: [],
  adminPhotoSessions: [],
  privatePhotoToken: null,
  privatePhotoPollTimer: null,
  ppGalleryLoadedToken: null,
  ppGalleryNextPage: null,
  ppGalleryFiles: [],
  ppSelfieMatches: null, // null | Map<fileId, scorePct>
  ppLocalFaceCache: {},  // token -> Array<{ id, n, v }>
  firebaseBooted: false,
  scheduleListenersAttached: false,
  adminSyncListenerAttached: false,
  lutEditor: {
    sourceImg: null,
    fileName: "singaraja-soccerfield.jpg",
    preset: "original",
    exp: 0,
    con: 0,
    sat: 0,
    temp: 0,
    sharp: 0,
    vig: 0,
    crop: "orig",
    watermark: false,
    comparing: false,
    logoImg: null,
    rafId: null
  },
  appliedPromo: null, // { kind: "voucher" | "loyalty", code, label, type, value, maxDiscount, customBenefit, loyaltyPhone }
  checkedLoyaltyCard: null,
  adminUpTab: "upcoming", // "upcoming" | "history"
  adminUpFilter: "all",
  adminUpSearch: "",
  adminHistoryCache: null,
  adminUpShownRows: [],
  invoiceLogoImg: null,
  invoiceRows: [],
  invoiceMergeCandidates: [],
  invoiceSelectedMergeKeys: new Set()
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
  btnAdminUpcoming: document.getElementById("btnAdminUpcoming"),
  adminUpcomingBtnSub: document.getElementById("adminUpcomingBtnSub"),
  btnAdminMembers: document.getElementById("btnAdminMembers"),
  btnAdminVouchers: document.getElementById("btnAdminVouchers"),
  btnAdminClubs: document.getElementById("btnAdminClubs"),
  btnAdminLoyalty: document.getElementById("btnAdminLoyalty"),
  btnAdminPhotos: document.getElementById("btnAdminPhotos"),
  btnAdminLogoutAlt: document.getElementById("btnAdminLogoutAlt"),
  btnNavLoyalty: document.getElementById("btnNavLoyalty"),
  btnHomeOpenLoyalty: document.getElementById("btnHomeOpenLoyalty"),
  btnMemberOpenLoyalty: document.getElementById("btnMemberOpenLoyalty"),
  cartVoucherInput: document.getElementById("cartVoucherInput"),
  btnApplyVoucher: document.getElementById("btnApplyVoucher"),
  btnUseLoyaltyInCart: document.getElementById("btnUseLoyaltyInCart"),
  cartAppliedPromo: document.getElementById("cartAppliedPromo"),
  cartAppliedPromoText: document.getElementById("cartAppliedPromoText"),
  btnRemovePromo: document.getElementById("btnRemovePromo"),
  cartPromoError: document.getElementById("cartPromoError"),
  loyaltyModal: document.getElementById("loyaltyModal"),
  btnCloseLoyaltyModal: document.getElementById("btnCloseLoyaltyModal"),
  loyaltyCheckForm: document.getElementById("loyaltyCheckForm"),
  loyaltyPhoneInput: document.getElementById("loyaltyPhoneInput"),
  loyaltyPinInput: document.getElementById("loyaltyPinInput"),
  loyaltyCheckError: document.getElementById("loyaltyCheckError"),
  btnSubmitLoyaltyCheck: document.getElementById("btnSubmitLoyaltyCheck"),
  loyaltyCardResult: document.getElementById("loyaltyCardResult"),
  lcOwnerName: document.getElementById("lcOwnerName"),
  lcOwnerPhone: document.getElementById("lcOwnerPhone"),
  lcRewardBadge: document.getElementById("lcRewardBadge"),
  lcStampGrid: document.getElementById("lcStampGrid"),
  lcProgressText: document.getElementById("lcProgressText"),
  lcLifetimeText: document.getElementById("lcLifetimeText"),
  lcRewardReadyBox: document.getElementById("lcRewardReadyBox"),
  btnClaimLoyaltyDiscount: document.getElementById("btnClaimLoyaltyDiscount"),
  btnLoyaltyCheckAnother: document.getElementById("btnLoyaltyCheckAnother"),
  adminVouchersModal: document.getElementById("adminVouchersModal"),
  adminVouchersSummary: document.getElementById("adminVouchersSummary"),
  btnCloseAdminVouchers: document.getElementById("btnCloseAdminVouchers"),
  voucherCreateForm: document.getElementById("voucherCreateForm"),
  vCode: document.getElementById("vCode"),
  vTitle: document.getElementById("vTitle"),
  vType: document.getElementById("vType"),
  vValueWrap: document.getElementById("vValueWrap"),
  vValueLabel: document.getElementById("vValueLabel"),
  vValue: document.getElementById("vValue"),
  vCustomWrap: document.getElementById("vCustomWrap"),
  vCustomBenefit: document.getElementById("vCustomBenefit"),
  vMinSpend: document.getElementById("vMinSpend"),
  vValidUntil: document.getElementById("vValidUntil"),
  vMaxUses: document.getElementById("vMaxUses"),
  adminVouchersError: document.getElementById("adminVouchersError"),
  btnSaveVoucher: document.getElementById("btnSaveVoucher"),
  adminVouchersList: document.getElementById("adminVouchersList"),
  adminClubsModal: document.getElementById("adminClubsModal"),
  adminClubsSummary: document.getElementById("adminClubsSummary"),
  btnCloseAdminClubs: document.getElementById("btnCloseAdminClubs"),
  clubCreateForm: document.getElementById("clubCreateForm"),
  cName: document.getElementById("cName"),
  cPhone: document.getElementById("cPhone"),
  cDayOfWeek: document.getElementById("cDayOfWeek"),
  cStartHour: document.getElementById("cStartHour"),
  cDuration: document.getElementById("cDuration"),
  cStartDate: document.getElementById("cStartDate"),
  cWeeks: document.getElementById("cWeeks"),
  cGosportStatus: document.getElementById("cGosportStatus"),
  adminClubsError: document.getElementById("adminClubsError"),
  btnCreateClub: document.getElementById("btnCreateClub"),
  adminClubsList: document.getElementById("adminClubsList"),
  clubDatesPanel: document.getElementById("clubDatesPanel"),
  clubDatesTitle: document.getElementById("clubDatesTitle"),
  btnCloseClubDates: document.getElementById("btnCloseClubDates"),
  clubDatesList: document.getElementById("clubDatesList"),
  adminLoyaltyModal: document.getElementById("adminLoyaltyModal"),
  adminLoyaltySummary: document.getElementById("adminLoyaltySummary"),
  btnCloseAdminLoyalty: document.getElementById("btnCloseAdminLoyalty"),
  loyaltyCreateForm: document.getElementById("loyaltyCreateForm"),
  lPhone: document.getElementById("lPhone"),
  lName: document.getElementById("lName"),
  lPin: document.getElementById("lPin"),
  lTarget: document.getElementById("lTarget"),
  adminLoyaltyError: document.getElementById("adminLoyaltyError"),
  btnCreateLoyaltyCard: document.getElementById("btnCreateLoyaltyCard"),
  adminLoyaltySearch: document.getElementById("adminLoyaltySearch"),
  btnRefreshAdminLoyalty: document.getElementById("btnRefreshAdminLoyalty"),
  adminLoyaltyList: document.getElementById("adminLoyaltyList"),
  privatePhotoView: document.getElementById("privatePhotoView"),
  ppLoadingState: document.getElementById("ppLoadingState"),
  ppErrorState: document.getElementById("ppErrorState"),
  ppErrorMsg: document.getElementById("ppErrorMsg"),
  ppContentState: document.getElementById("ppContentState"),
  ppDate: document.getElementById("ppDate"),
  ppTime: document.getElementById("ppTime"),
  ppCustomer: document.getElementById("ppCustomer"),
  ppUploadingBox: document.getElementById("ppUploadingBox"),
  ppPercent: document.getElementById("ppPercent"),
  ppBarFill: document.getElementById("ppBarFill"),
  ppFileCount: document.getElementById("ppFileCount"),
  ppReadyBox: document.getElementById("ppReadyBox"),
  ppReadySub: document.getElementById("ppReadySub"),
  btnOpenPrivateDrive: document.getElementById("btnOpenPrivateDrive"),
  btnExitPrivatePhoto: document.getElementById("btnExitPrivatePhoto"),
  ppGallerySection: document.getElementById("ppGallerySection"),
  ppGallerySub: document.getElementById("ppGallerySub"),
  ppGalleryStatus: document.getElementById("ppGalleryStatus"),
  ppGalleryGrid: document.getElementById("ppGalleryGrid"),
  btnPpLoadMore: document.getElementById("btnPpLoadMore"),
  ppLocalPhotoInput: document.getElementById("ppLocalPhotoInput"),
  ppSelfieInput: document.getElementById("ppSelfieInput"),
  ppSelfieBar: document.getElementById("ppSelfieBar"),
  ppSelfieThumb: document.getElementById("ppSelfieThumb"),
  ppSelfieTitle: document.getElementById("ppSelfieTitle"),
  ppSelfieSub: document.getElementById("ppSelfieSub"),
  ppSelfieProgWrap: document.getElementById("ppSelfieProgWrap"),
  ppSelfieProgFill: document.getElementById("ppSelfieProgFill"),
  btnPpClearSelfie: document.getElementById("btnPpClearSelfie"),
  lutEditorModal: document.getElementById("lutEditorModal"),
  lutEditorTitle: document.getElementById("lutEditorTitle"),
  btnCloseLutEditor: document.getElementById("btnCloseLutEditor"),
  lutLoadingOverlay: document.getElementById("lutLoadingOverlay"),
  lutLoadingText: document.getElementById("lutLoadingText"),
  lutPreviewCanvas: document.getElementById("lutPreviewCanvas"),
  btnLutCompare: document.getElementById("btnLutCompare"),
  lutPresetStrip: document.getElementById("lutPresetStrip"),
  slLutExp: document.getElementById("slLutExp"),
  slLutCon: document.getElementById("slLutCon"),
  slLutSat: document.getElementById("slLutSat"),
  slLutTemp: document.getElementById("slLutTemp"),
  slLutSharp: document.getElementById("slLutSharp"),
  slLutVig: document.getElementById("slLutVig"),
  valLutExp: document.getElementById("valLutExp"),
  valLutCon: document.getElementById("valLutCon"),
  valLutSat: document.getElementById("valLutSat"),
  valLutTemp: document.getElementById("valLutTemp"),
  valLutSharp: document.getElementById("valLutSharp"),
  valLutVig: document.getElementById("valLutVig"),
  lutCropStrip: document.getElementById("lutCropStrip"),
  chkLutWatermark: document.getElementById("chkLutWatermark"),
  btnLutReset: document.getElementById("btnLutReset"),
  btnLutDownload: document.getElementById("btnLutDownload"),
  adminPhotosModal: document.getElementById("adminPhotosModal"),
  adminPhotosSummary: document.getElementById("adminPhotosSummary"),
  btnCloseAdminPhotos: document.getElementById("btnCloseAdminPhotos"),
  photoSessionCreateForm: document.getElementById("photoSessionCreateForm"),
  pDate: document.getElementById("pDate"),
  pTimeRange: document.getElementById("pTimeRange"),
  pCustomerName: document.getElementById("pCustomerName"),
  pCustomerPhone: document.getElementById("pCustomerPhone"),
  pDriveUrl: document.getElementById("pDriveUrl"),
  pTotalFiles: document.getElementById("pTotalFiles"),
  pInitStatus: document.getElementById("pInitStatus"),
  adminPhotosError: document.getElementById("adminPhotosError"),
  btnCreatePhotoSession: document.getElementById("btnCreatePhotoSession"),
  btnRefreshAdminPhotos: document.getElementById("btnRefreshAdminPhotos"),
  adminPhotosList: document.getElementById("adminPhotosList"),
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
  btnForgotPasswordWa: document.getElementById("btnForgotPasswordWa"),
  memberAvatar: document.getElementById("memberAvatar"),
  memberProfileName: document.getElementById("memberProfileName"),
  memberProfilePhone: document.getElementById("memberProfilePhone"),
  memberBadgePill: document.getElementById("memberBadgePill"),
  memberPerksList: document.getElementById("memberPerksList"),
  btnMemberOpenBookings: document.getElementById("btnMemberOpenBookings"),
  profileBookingCount: document.getElementById("profileBookingCount"),
  btnMemberGoSchedule: document.getElementById("btnMemberGoSchedule"),
  btnMemberToggleChangePw: document.getElementById("btnMemberToggleChangePw"),
  memberChangePwForm: document.getElementById("memberChangePwForm"),
  memberNewPw: document.getElementById("memberNewPw"),
  memberNewPwConfirm: document.getElementById("memberNewPwConfirm"),
  memberChangePwError: document.getElementById("memberChangePwError"),
  btnSaveMemberNewPw: document.getElementById("btnSaveMemberNewPw"),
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
  adminQuickMenu: document.getElementById("adminQuickMenu"),
  adminCmdEyebrow: document.getElementById("adminCmdEyebrow"),
  adminCmdTitle: document.getElementById("adminCmdTitle"),
  adminLogoutLabel: document.getElementById("adminLogoutLabel"),
  adminCmdGrid: document.getElementById("adminCmdGrid"),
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
  payTypeGrid: document.getElementById("payTypeGrid"),
  payTypeNotice: document.getElementById("payTypeNotice"),
  payMethodGrid: document.getElementById("payMethodGrid"),
  payMethodNotice: document.getElementById("payMethodNotice"),
  paySummaryBox: document.getElementById("paySummaryBox"),
  payMemberInfoCard: document.getElementById("payMemberInfoCard"),
  payManualContactFields: document.getElementById("payManualContactFields"),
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
  dokuLaunchBox: document.getElementById("dokuLaunchBox"),
  btnOpenDokuCheckout: document.getElementById("btnOpenDokuCheckout"),
  payQrBox: document.getElementById("payQrBox"),
  payQrImage: document.getElementById("payQrImage"),
  paySandboxTools: document.getElementById("paySandboxTools"),
  paySandboxNote: document.getElementById("paySandboxNote"),
  btnCopyQrUrl: document.getElementById("btnCopyQrUrl"),
  btnOpenMidtransSim: document.getElementById("btnOpenMidtransSim"),
  btnSimulatePaid: document.getElementById("btnSimulatePaid"),
  btnBackPayForm: document.getElementById("btnBackPayForm"),
  btnCheckPayStatus: document.getElementById("btnCheckPayStatus"),
  paymentStepSuccess: document.getElementById("paymentStepSuccess"),
  paySuccessTitle: document.getElementById("paySuccessTitle"),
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
  memberCheckoutBanner: document.getElementById("memberCheckoutBanner"),
  memberCheckoutSummary: document.getElementById("memberCheckoutSummary"),
  btnSwitchToRegister: document.getElementById("btnSwitchToRegister"),
  btnSwitchToLogin: document.getElementById("btnSwitchToLogin"),
  adminUpcomingModal: document.getElementById("adminUpcomingModal"),
  btnCloseAdminUpcomingModal: document.getElementById("btnCloseAdminUpcomingModal"),
  adminUpcomingSubtitle: document.getElementById("adminUpcomingSubtitle"),
  tabAdminUpcoming: document.getElementById("tabAdminUpcoming"),
  tabAdminHistory: document.getElementById("tabAdminHistory"),
  adminUpcomingKpis: document.getElementById("adminUpcomingKpis"),
  adminUpcomingSearch: document.getElementById("adminUpcomingSearch"),
  adminHistoryDays: document.getElementById("adminHistoryDays"),
  adminUpcomingFilters: document.getElementById("adminUpcomingFilters"),
  adminUpcomingStatusBar: document.getElementById("adminUpcomingStatusBar"),
  adminUpcomingTableBody: document.getElementById("adminUpcomingTableBody"),
  btnOpenBlankInvoice: document.getElementById("btnOpenBlankInvoice"),
  adminInvoiceModal: document.getElementById("adminInvoiceModal"),
  btnCloseInvoiceModal: document.getElementById("btnCloseInvoiceModal"),
  invNumber: document.getElementById("invNumber"),
  invStatus: document.getElementById("invStatus"),
  invRecipient: document.getElementById("invRecipient"),
  invPhone: document.getElementById("invPhone"),
  invTxDate: document.getElementById("invTxDate"),
  invMethod: document.getElementById("invMethod"),
  invMergeBox: document.getElementById("invMergeBox"),
  invMergeList: document.getElementById("invMergeList"),
  btnInvAddRow: document.getElementById("btnInvAddRow"),
  invRowsContainer: document.getElementById("invRowsContainer"),
  invExtraFee: document.getElementById("invExtraFee"),
  invDpAmount: document.getElementById("invDpAmount"),
  invServiceFee: document.getElementById("invServiceFee"),
  invNote: document.getElementById("invNote"),
  invTerms: document.getElementById("invTerms"),
  invVenuePhone: document.getElementById("invVenuePhone"),
  invVenueEmail: document.getElementById("invVenueEmail"),
  invVenueAddr: document.getElementById("invVenueAddr"),
  invPreviewCanvas: document.getElementById("invPreviewCanvas"),
  btnInvDownloadPdf: document.getElementById("btnInvDownloadPdf"),
  btnInvDownloadPng: document.getElementById("btnInvDownloadPng"),
  btnInvSharePdf: document.getElementById("btnInvSharePdf"),
  btnInvSendWa: document.getElementById("btnInvSendWa"),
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

function formatDateShort(dateStr) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!y || !m || !d) return String(dateStr || "");
  return `${d} ${BULAN_SHORT[m - 1] || m} ${y}`;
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

function isSlotHeld(sid) {
  const h = state.holdsMap.get(sid);
  if (!h) return null;
  if (Number(h.expires_at_ms || 0) > Date.now()) return h;
  return null;
}

function isUpcomingPending(b) {
  if (!b) return false;
  if (Number(b.status_code) === 1) return true;
  const st = String(b.status || "").toLowerCase();
  return st.includes("menunggu") || st.includes("pending");
}

function recomputeMemberPhones() {
  const counts = {};
  for (const b of state.upcomingMap.values()) {
    if (isUpcomingPending(b)) continue;
    const key = (b.handphone || b.user_id || b.fullname || "").trim().toLowerCase();
    if (!key) continue;
    counts[key] = (counts[key] || 0) + 1;
  }
  state.memberPhones = new Set(Object.entries(counts).filter(([, c]) => c >= 3).map(([k]) => k));
}

function getUpcomingPublicLabel(b) {
  if (isUpcomingPending(b)) return "Menunggu Bayar";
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
  if (state.activeView === "schedule" || state.activeView === "bookings") {
    ensureScheduleListeners();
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

async function ensureAppDataBooted() {
  if (state.firebaseBooted) return;
  state.firebaseBooted = true;
  if (state.useFirebase) {
    await initFirebaseMode();
  } else {
    await initPreviewMode();
  }
}

async function initApp() {
  el.arenaTitle.textContent = APP_CONFIG.arenaName.toUpperCase();
  el.fabWa.href = buildWaUrl(
    APP_CONFIG.bookingWaNumber,
    `Halo Admin ${APP_CONFIG.arenaName}, saya mau tanya jadwal booking lapangan.`
  );

  bindUIEvents();

  // Cek apakah dibuka via link privat foto (?foto=TOKEN)
  // HEMAT KUOTA 100%: JANGAN buka listener Firebase kalender saat pelanggan hanya membuka link foto!
  const fotoToken = new URLSearchParams(window.location.search).get("foto");
  if (fotoToken && fotoToken.trim()) {
    if (el.introSplash) el.introSplash.classList.add("is-done");
    openPrivatePhotoPage(fotoToken.trim());
    return;
  }

  runIntroSplash();
  await ensureAppDataBooted();

  // Jika pelanggan kembali dari halaman pembayaran DOKU (?paid_order=SSF-...)
  const paidOrderId = new URLSearchParams(window.location.search).get("paid_order");
  if (paidOrderId && paidOrderId.trim()) {
    handleReturnFromDoku(paidOrderId.trim());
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
        state.kasirUser = null;
        state.memberUser = null;
        ensureScheduleListeners();
        attachAdminSyncStatusListener();
      } else if (user && isKasirEmail(user.email)) {
        state.adminUser = null;
        state.kasirUser = { email: user.email || "Kasir" };
        state.memberUser = null;
        ensureScheduleListeners();
        attachAdminSyncStatusListener();
      } else if (user && isMemberEmail(user.email)) {
        state.adminUser = null;
        state.kasirUser = null;
        state.memberUser = parseMemberFromFirebaseUser(user);
        syncMemberProfileFromServer();
        ensureScheduleListeners();
      } else {
        state.adminUser = null;
        state.kasirUser = null;
        state.memberUser = null;
      }
      state.customerSelectedHours.clear();
      renderAll();
    });

    // Jika user langsung masuk ke tampilan jadwal/booking, pasang listener segera;
    // jika hanya di Beranda (atau Googlebot), tunggu sampai klik "Cek Jadwal" agar hemat read Firestore!
    if (state.activeView === "schedule" || state.activeView === "bookings") {
      ensureScheduleListeners();
    }
  } catch (err) {
    console.error("Firebase SDK init error:", err);
    if (state.upcomingMap.size === 0) {
      state.loadError = "Gagal menghubungkan ke Firebase: " + (err.message || err);
    }
    state.isLoading = false;
    renderAll();
  }
}

function attachAdminSyncStatusListener() {
  if (state.adminSyncListenerAttached || !state.db || !state.fbModules?.fs) return;
  state.adminSyncListenerAttached = true;
  const fsMod = state.fbModules.fs;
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
}

function ensureScheduleListeners() {
  if (state.scheduleListenersAttached || !state.useFirebase || !state.db || !state.fbModules?.fs) return;
  state.scheduleListenersAttached = true;
  const fsMod = state.fbModules.fs;

  // 1) Hemat 99% read: cukup 1 dokumen meta/upcoming_bundle untuk semua 230+ booking upcoming!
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

  // 2) Hemat 98% read: cukup 1 dokumen meta/manual_bundle untuk seluruh Closed & Club Membership 1 Tahun!
  let fallbackManualAttached = false;
  const attachFallbackManualCollection = () => {
    if (fallbackManualAttached) return;
    fallbackManualAttached = true;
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
  };

  fsMod.onSnapshot(
    fsMod.doc(state.db, "meta", "manual_bundle"),
    (docSnap) => {
      if (docSnap.exists() && docSnap.data()?.items) {
        const items = docSnap.data().items;
        state.manualMap.clear();
        for (const [sid, data] of Object.entries(items)) {
          state.manualMap.set(sid, data);
        }
        state.isLoading = false;
        saveLiveCache();
        renderAll();
      } else {
        attachFallbackManualCollection();
      }
    },
    (err) => {
      console.warn("onSnapshot manual_bundle:", err);
      attachFallbackManualCollection();
    }
  );

  // 3) Real-time Hold Pembayaran DOKU (10 menit) -> hanya 0-3 dokumen aktif, langsung kunci slot oranye "Menunggu Bayar" untuk pengunjung lain!
  fsMod.onSnapshot(
    fsMod.collection(state.db, "payment_holds"),
    (snap) => {
      state.holdsMap.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data() || {};
        if (Number(d.expires_at_ms || 0) > Date.now()) {
          state.holdsMap.set(docSnap.id, d);
        }
      });
      renderAll();
    },
    (err) => console.warn("onSnapshot payment_holds:", err)
  );
}

async function syncManualBundleOnServer() {
  try {
    const token = await getCurrentIdToken();
    await fetch(`${getVercelApiBase()}/api/club-memberships`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ op: "rebuild_manual_bundle" })
    });
  } catch (err) {
    console.warn("syncManualBundleOnServer:", err);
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
  if (isStaffLoggedIn()) {
    renderAdminStats();
    renderAdminCalendar();
  }
  renderSlotsForSelectedDay();
  renderCustomerBookingBar();
  renderMemberBookings();
}

function updateHeaderTransparency() {
  const isStaff = isStaffLoggedIn();
  const onHome = !isStaff && state.activeView === "home";
  const heroH = el.heroSection ? Math.max(240, el.heroSection.offsetHeight - 96) : 420;
  const overHero = onHome && window.scrollY < heroH;
  document.body.classList.toggle("header-over-hero", overHero);
}

function renderHeaderAndVisibility() {
  const isAdmin = Boolean(state.adminUser);
  const isKasir = Boolean(state.kasirUser) && !isAdmin;
  const isStaff = isAdmin || isKasir;
  const isMember = Boolean(state.memberUser) && !isStaff;
  if (!isMember && state.activeView === "bookings") {
    state.activeView = "home";
  }
  const showSchedule = isStaff || state.activeView === "schedule";
  const showBookings = !isStaff && isMember && state.activeView === "bookings";
  const showHome = !showSchedule && !showBookings;

  document.body.classList.toggle("is-admin", isStaff);
  document.body.classList.toggle("is-kasir", isKasir);
  document.body.classList.toggle("is-member", isMember);
  if (el.homeView) el.homeView.classList.toggle("hidden", !showHome);
  if (el.scheduleView) el.scheduleView.classList.toggle("hidden", !showSchedule);
  if (el.memberBookingsView) el.memberBookingsView.classList.toggle("hidden", !showBookings);
  if (el.scheduleBackBar) el.scheduleBackBar.classList.toggle("hidden", isStaff);

  if (el.navMemberBookings) el.navMemberBookings.classList.toggle("hidden", !isMember);
  if (el.btnDockBookings) el.btnDockBookings.classList.toggle("hidden", !isMember);
  if (el.mobileDockPill) el.mobileDockPill.classList.toggle("has-4-items", isMember);

  if (el.adminQuickMenu) el.adminQuickMenu.classList.toggle("hidden", !isStaff);
  if (el.adminCmdEyebrow) {
    el.adminCmdEyebrow.innerHTML = isKasir
      ? `<i class="admin-live-dot"></i> KASIR PANEL (MODE LIHAT)`
      : `<i class="admin-live-dot"></i> ADMIN COMMAND CENTER`;
  }
  if (el.adminCmdTitle) {
    el.adminCmdTitle.textContent = isKasir
      ? "Cek Jadwal Upcoming & Riwayat Booking"
      : "Kelola Lapangan & Pelanggan";
  }
  if (el.adminLogoutLabel) {
    el.adminLogoutLabel.textContent = isKasir ? "Keluar Kasir" : "Keluar Admin";
  }
  if (el.adminCmdGrid) el.adminCmdGrid.classList.toggle("is-kasir", isKasir);
  if (el.btnAdminMembers) el.btnAdminMembers.classList.toggle("hidden", !isAdmin);
  if (el.btnAdminVouchers) el.btnAdminVouchers.classList.toggle("hidden", !isAdmin);
  if (el.btnAdminClubs) el.btnAdminClubs.classList.toggle("hidden", !isAdmin);
  if (el.btnAdminLoyalty) el.btnAdminLoyalty.classList.toggle("hidden", !isAdmin);
  if (el.btnAdminPhotos) el.btnAdminPhotos.classList.toggle("hidden", !isAdmin);

  el.adminStatsSection.classList.toggle("hidden", !isStaff);
  el.adminSidebar.classList.toggle("hidden", !isStaff);
  el.adminFilterBar.classList.toggle("hidden", !isStaff);
  el.btnExportCsv.classList.toggle("hidden", !isAdmin);
  el.modeBadge.classList.toggle("hidden", !isStaff);
  el.previewBanner.classList.toggle("hidden", !(isAdmin && !state.useFirebase));
  if (el.publicTopNav) el.publicTopNav.classList.toggle("hidden", isStaff);

  el.mainLayout.classList.toggle("admin-layout", isStaff);
  el.mainLayout.classList.toggle("public-layout", !isStaff);

  // Satu tombol terpadu: Login (publik) | Nama/@username (Member) | Keluar Admin / Kasir
  const memberShortLabel = isMember
    ? (state.memberUser.display_name || `@${state.memberUser.username}`)
    : "";
  const isSpecial = isMember && state.memberUser.member_type === "special";
  el.btnAdminAuth.textContent = isAdmin
    ? "🔓 Keluar Admin"
    : isKasir
      ? "🔓 Keluar Kasir"
      : isMember
        ? `${isSpecial ? "⭐" : "👤"} ${memberShortLabel}`
        : "Login";
  el.btnAdminAuth.classList.toggle("is-logged-in", isStaff || isMember);
  el.btnAdminAuth.classList.toggle("active", isStaff);
  if (el.dockAdminLabel) {
    el.dockAdminLabel.textContent = isStaff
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
    : isKasir
      ? `Mode Kasir (${state.kasirUser.email})`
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
    const cCount = !isStaffLoggedIn() ? (cartByDate[dateStr] || 0) : 0;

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

  if (el.adminUpcomingBtnSub) {
    const todayStr = getTodayWitaStr();
    const rows = collectAdminUpcomingRows();
    const todayCount = rows.filter((r) => r.date === todayStr).length;
    el.adminUpcomingBtnSub.textContent = `${rows.length} aktif • ${todayCount} hari ini`;
  }
  if (el.adminUpcomingModal && !el.adminUpcomingModal.classList.contains("hidden") && state.adminUpTab === "upcoming") {
    renderAdminUpcomingTable();
  }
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
  const isStaff = isStaffLoggedIn();
  el.selectedDayTitle.textContent = formatDateLong(state.selectedDate);
  el.slotsList.className = isStaff ? "slots-grid-admin" : "slots-grid-public";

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
    const hold = isSlotHeld(sid);
    const rangeLabel = formatHourRange(h);

    if (!isStaff) {
      // ================================================================
      // MODE PUBLIK / PELANGGAN: Hijau (Tersedia), Oranye (Menunggu Bayar), Merah (Closed/Booked/Member)
      // ================================================================
      if (up) {
        busyCount++;
        state.bookingCart.delete(sid);
        state.customerSelectedHours.delete(h);
        const isPendingPay = isUpcomingPending(up);
        const pubStatus = getUpcomingPublicLabel(up);
        htmlParts.push(`
          <div class="tile-public ${isPendingPay ? "tile-pending" : "tile-busy"}" aria-disabled="true">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">${isPendingPay ? "⏳ " : ""}${escapeHtml(pubStatus)}</span>
          </div>
        `);
      } else if (man) {
        busyCount++;
        state.bookingCart.delete(sid);
        state.customerSelectedHours.delete(h);
        const pubStatus = getManualPublicLabel(man);
        htmlParts.push(`
          <div class="tile-public tile-busy" aria-disabled="true">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">${escapeHtml(pubStatus)}</span>
          </div>
        `);
      } else if (hold) {
        busyCount++;
        state.bookingCart.delete(sid);
        state.customerSelectedHours.delete(h);
        htmlParts.push(`
          <div class="tile-public tile-pending" aria-disabled="true">
            <span class="tile-time">${rangeLabel}</span>
            <span class="tile-status">⏳ Menunggu Bayar</span>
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
        const isPendingPay = isUpcomingPending(up);
        const pubStatus = getUpcomingPublicLabel(up);
        const waUrl = buildWaUrl(up.handphone);
        const isDp = String(up.status || "").toUpperCase() === "DP" || up.status_code === 2;
        htmlParts.push(`
          <div class="slot-admin ${isPendingPay ? "admin-pending" : "admin-busy"}">
            <div class="slot-top">
              <span class="slot-time">${rangeLabel}</span>
              <span class="slot-tag ${isPendingPay ? "tag-amber" : "tag-red"}">${isPendingPay ? "⏳ Menunggu Bayar • GoSport" : `${escapeHtml(pubStatus)} • ${escapeHtml(up.status || "GoSport")}`}</span>
            </div>
            <div class="slot-title">${escapeHtml(up.fullname || "Pelanggan GoSport")}</div>
            <div class="slot-meta">
              <span>${up.handphone ? `HP: ${escapeHtml(up.handphone)}` : "Tanpa No HP"}${up.pin_doorlock ? ` • PIN: <strong>${escapeHtml(up.pin_doorlock)}</strong>` : ""}</span>
              ${up.price ? `<span>Harga: ${formatRp(up.price)}${isDp && up.dp ? ` (DP ${formatRp(up.dp)})` : ""}</span>` : ""}
              ${isPendingPay ? `<span>Auto-lepas otomatis jika 15 menit tidak dibayar di GoSport</span>` : ""}
            </div>
            <div class="slot-actions">
              <div class="slot-actions-left">
                ${up.handphone ? `<a class="wa-link" href="${waUrl}" target="_blank" rel="noopener">💬 Chat WA</a>` : ""}
                <button type="button" class="slot-inv-btn" data-action="admin-invoice" data-source="upcoming" data-hour="${h}">🧾 Invoice</button>
              </div>
              <span class="muted">${isPendingPay ? "⏳ Pending GoSport" : "🔒 GoSport Live"}</span>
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
          <div class="slot-admin admin-closed"${isAdmin ? ` data-action="admin-edit" data-hour="${h}"` : ""}>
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
              <div class="slot-actions-left">
                ${man.no_wa ? `<a class="wa-link" href="${waUrl}" target="_blank" rel="noopener" onclick="event.stopPropagation()">💬 Chat WA</a>` : ""}
                <button type="button" class="slot-inv-btn" data-action="admin-invoice" data-source="manual" data-hour="${h}" onclick="event.stopPropagation()">🧾 Invoice</button>
              </div>
              <span class="muted">${isAdmin ? "✏️ Edit / Buka" : "🔒 Mode Kasir"}</span>
            </div>
          </div>
        `);
      } else if (hold) {
        busyCount++;
        if (state.filter !== "all" && state.filter !== "manual") continue;
        const leftMin = Math.max(1, Math.ceil((Number(hold.expires_at_ms || 0) - Date.now()) / 60000));
        const waUrl = buildWaUrl(hold.no_hp);
        htmlParts.push(`
          <div class="slot-admin admin-pending">
            <div class="slot-top">
              <span class="slot-time">${rangeLabel}</span>
              <span class="slot-tag tag-amber">⏳ Menunggu Bayar • DOKU (${leftMin} mnt)</span>
            </div>
            <div class="slot-title">${escapeHtml(hold.nama || "Checkout Online DOKU")}</div>
            <div class="slot-meta">
              <span>${hold.no_hp ? `WA: ${escapeHtml(hold.no_hp)}` : "WA: -"}</span>
              <span>Order: <strong>${escapeHtml(hold.order_id || "-")}</strong> • Auto-lepas jika tidak dibayar</span>
            </div>
            <div class="slot-actions">
              ${hold.no_hp ? `<a class="wa-link" href="${waUrl}" target="_blank" rel="noopener">💬 Chat WA</a>` : `<span></span>`}
              <span class="muted">⏳ Hold 10 Menit</span>
            </div>
          </div>
        `);
      } else {
        availCount++;
        if (state.filter !== "all" && state.filter !== "empty") continue;
        htmlParts.push(`
          <div class="slot-admin admin-available"${isAdmin ? ` data-action="admin-create" data-hour="${h}"` : ""}>
            <div class="slot-top">
              <span class="slot-time">${rangeLabel}</span>
              <span class="slot-tag tag-green">Tersedia</span>
            </div>
            <div class="slot-title">${isAdmin ? "+ Klik untuk Tutup Jadwal" : "Jam Kosong (Tersedia)"}</div>
            <div class="slot-meta">
              <span>${isAdmin ? "Otomatis cek anti-bentrok sebelum simpan" : "Tarif " + formatRp(getHourlyRegulerRate(h, state.selectedDate)) + " • Mode Lihat Kasir"}</span>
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

function getConfiguredDpPercent() {
  return Number(APP_CONFIG.pricing?.dpPercent || 25);
}

function calcSelectedPricing(hoursArr, dateStr = state.selectedDate) {
  const total = hoursArr.reduce((sum, h) => sum + getHourlyRegulerRate(h, dateStr), 0);
  const dpPct = getConfiguredDpPercent();
  const dp = Math.round((total * dpPct) / 100);
  return { total, dp, remaining: total - dp, dpPct };
}

function isOnlinePaymentEnabled() {
  if (APP_CONFIG.enableOnlinePayment === true) return true;
  try {
    const q = new URLSearchParams(window.location.search).get("testpay");
    if (q === "1") sessionStorage.setItem("ssf_testpay_mode", "1");
    if (q === "0") sessionStorage.removeItem("ssf_testpay_mode");
    if (sessionStorage.getItem("ssf_testpay_mode") === "1") return true;
  } catch {}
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
    if (isSlotPast(item.date, item.hour) || state.upcomingMap.has(sid) || state.manualMap.has(sid) || isSlotHeld(sid)) {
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
  const isStaff = isStaffLoggedIn();
  pruneBookingCart(false);
  const items = isStaff ? [] : getSortedCartItems();

  if (el.btnHeaderCart && el.headerCartCount) {
    el.btnHeaderCart.classList.toggle("hidden", isStaff || items.length === 0);
    el.headerCartCount.textContent = String(items.length);
  }

  if (isStaff || state.activeView !== "schedule" || items.length === 0) {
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
  const promoCalc = computeAppliedPromo(total);
  if (promoCalc.applied) {
    el.confirmTotalNote.textContent = promoCalc.noteText;
    el.confirmTotalAmount.innerHTML = promoCalc.discountAmount > 0
      ? `<span class="confirm-total-strike">${formatRp(total)}</span>${formatRp(promoCalc.finalTotal)}`
      : formatRp(total);
    el.cartAppliedPromoText.textContent = promoCalc.pillText;
    el.cartAppliedPromo.classList.remove("hidden");
  } else {
    el.confirmTotalNote.textContent = isSpec
      ? "Member Special: tanpa DP, semua slot langsung terkunci Booked!"
      : "Pesan WhatsApp otomatis berisi semua hari & jam di atas.";
    el.confirmTotalAmount.textContent = formatRp(total);
    el.cartAppliedPromo.classList.add("hidden");
  }
  el.cartPromoError.classList.add("hidden");
  el.confirmError.classList.add("hidden");

  el.btnConfirmSpecialBook.classList.toggle("hidden", !isSpec);
  el.btnConfirmOnlineDp.classList.toggle("hidden", !showOnlinePay || isSpec);
  if (el.btnConfirmOnlineDp) {
    const dpPct = getConfiguredDpPercent();
    el.btnConfirmOnlineDp.textContent = promoCalc.discountAmount > 0
      ? `💳 Bayar Lunas Online (${formatRp(promoCalc.finalTotal)})`
      : `💳 Bayar Online (DP ${dpPct}% / Lunas)`;
  }
  el.btnConfirmWaBook.textContent = isSpec
    ? "💬 Atau Booking via WhatsApp"
    : "💬 Konfirmasi & Kirim ke WhatsApp Admin";

  return true;
}

function requireMemberForCheckout(actionName = "confirm") {
  if (state.memberUser || state.adminUser) return true;
  pruneBookingCart(true);
  const slots = getPendingPaymentSlots();
  if (!slots.length) {
    showToast("Pilih minimal 1 jadwal hijau terlebih dahulu.");
    return false;
  }
  state.pendingCheckoutAction = actionName;
  closeCartModal();
  if (el.memberCheckoutSummary) {
    const subtotal = slots.reduce((sum, s) => sum + getHourlyRegulerRate(s.hour, s.date), 0);
    el.memberCheckoutSummary.textContent = `📅 ${formatSlotsCompact(slots)} • ${formatRp(subtotal)}`;
  }
  openMemberModal("login", true);
  return false;
}

function resumePendingCheckoutIfAny() {
  const act = state.pendingCheckoutAction;
  state.pendingCheckoutAction = null;
  if (!act || !state.memberUser) return false;

  closeMemberModal();
  setTimeout(() => {
    if (act === "online") {
      openPaymentModal();
    } else if (act === "wa") {
      handleCustomerBookingWa();
    } else {
      openCartModal("confirm");
    }
  }, 140);
  return true;
}

function openCartModal(stepName = "list") {
  if (stepName === "confirm" && !requireMemberForCheckout("confirm")) return;
  if (!renderCartModalBody()) return;
  showCartStep(stepName);
  el.cartModal.classList.remove("hidden");
}

function closeCartModal() {
  el.cartModal.classList.add("hidden");
}

function handleCustomerBookingWa() {
  if (!requireMemberForCheckout("wa")) return;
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

  const promoCalc = computeAppliedPromo(total);
  const promoLines = promoCalc.applied
    ? (promoCalc.discountAmount > 0
      ? `\n- Promo: ${promoCalc.waLabel} (-${formatRp(promoCalc.discountAmount)})\n- Total Bayar Akhir: ${formatRp(promoCalc.finalTotal)}`
      : `\n- Promo: ${promoCalc.waLabel}`)
    : "";

  const msg =
    `Halo Admin ${APP_CONFIG.arenaName}, saya mau booking lapangan:\n` +
    memberLine +
    `${scheduleLines}\n\n` +
    `Total: ${items.length} jam (${formatRp(total)})${promoLines}\n` +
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

function getSelectedPaymentMethod() {
  if (!APP_CONFIG.enableDokuQris) return "va";
  const checked = el.payMethodGrid?.querySelector('input[name="payMethod"]:checked');
  return checked?.value === "qris" ? "qris" : "va";
}

function getSelectedPaymentType(hasDiscount = false) {
  if (hasDiscount) return "full";
  const checked = el.payTypeGrid?.querySelector('input[name="payType"]:checked');
  return checked?.value === "full" ? "full" : `dp${getConfiguredDpPercent()}`;
}

function calcAdminFeeClient(payAmount, method = "va") {
  if (method === "qris") {
    return 0;
  }
  return 5000;
}

function getPendingPaymentSlots() {
  const cartItems = getSortedCartItems();
  if (cartItems.length) {
    return cartItems.map((i) => ({ date: i.date, hour: i.hour, slot_id: i.slotId }));
  }
  return [...state.customerSelectedHours]
    .sort((a, b) => a - b)
    .map((h) => ({ date: state.selectedDate, hour: h, slot_id: makeSlotId(state.selectedDate, h) }));
}

function formatSlotsCompact(slots) {
  const byDate = new Map();
  for (const s of slots || []) {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(Number(s.hour));
  }
  return [...byDate.entries()]
    .map(([d, hrs]) => `${formatDateShort(d)} (${hrs.sort((a, b) => a - b).map(formatHourRange).join(", ")})`)
    .join(" • ");
}

function syncPayTypeUI(hasDiscount) {
  if (!el.payTypeGrid) return;
  const dpPct = getConfiguredDpPercent();
  const dpKey = `dp${dpPct}`;
  const dpCard = el.payTypeGrid.querySelector(`[data-pay-type="${dpKey}"]`) || el.payTypeGrid.querySelector('[data-pay-type^="dp"]');
  const fullCard = el.payTypeGrid.querySelector('[data-pay-type="full"]');
  const fullRadio = el.payTypeGrid.querySelector('input[name="payType"][value="full"]');

  if (hasDiscount) {
    if (fullRadio) fullRadio.checked = true;
    if (dpCard) {
      dpCard.classList.remove("is-active");
      dpCard.classList.add("is-soon");
    }
    if (fullCard) fullCard.classList.add("is-active");
    if (el.payTypeNotice) {
      el.payTypeNotice.textContent = "🎟️ Transaksi dengan promo/diskon otomatis menggunakan pembayaran Lunas (100%).";
      el.payTypeNotice.classList.remove("hidden");
    }
  } else {
    if (dpCard) dpCard.classList.remove("is-soon");
    const chosen = getSelectedPaymentType(false);
    if (dpCard) dpCard.classList.toggle("is-active", chosen !== "full");
    if (fullCard) fullCard.classList.toggle("is-active", chosen === "full");
    if (el.payTypeNotice) {
      el.payTypeNotice.classList.add("hidden");
      el.payTypeNotice.textContent = "";
    }
  }
}

function renderPaySummaryBox() {
  const slots = getPendingPaymentSlots();
  if (!slots.length) return;
  const subtotal = slots.reduce((sum, s) => sum + getHourlyRegulerRate(s.hour, s.date), 0);
  const promoCalc = computeAppliedPromo(subtotal);
  const hasDiscount = promoCalc.discountAmount > 0;
  const finalTotal = promoCalc.finalTotal;

  syncPayTypeUI(hasDiscount);
  const dpPct = getConfiguredDpPercent();
  const payType = getSelectedPaymentType(hasDiscount);
  const payAmount = payType === "full" ? finalTotal : Math.round((finalTotal * dpPct) / 100);
  const remaining = Math.max(0, finalTotal - payAmount);
  const method = getSelectedPaymentMethod();
  const adminFee = calcAdminFeeClient(payAmount, method);
  const gross = payAmount + adminFee;
  const methodText = method === "qris" ? "QRIS" : "Virtual Account (Flat)";
  const feeDisplay = adminFee > 0 ? formatRp(adminFee) : "Rp 0 (GRATIS)";
  const typeRowLabel = payType === "full" ? "Bayar Lunas (100%)" : `DP ${dpPct}% Lapangan`;

  const promoRows = hasDiscount
    ? `
      <div class="pay-summary-row"><span>Harga Normal</span><span>${formatRp(subtotal)}</span></div>
      <div class="pay-summary-row" style="color:#059669;font-weight:700;"><span>Promo (${escapeHtml(promoCalc.waLabel)})</span><span>-${formatRp(promoCalc.discountAmount)}</span></div>
      <div class="pay-summary-row"><span>Total Setelah Diskon</span><strong>${formatRp(finalTotal)}</strong></div>
    `
    : `<div class="pay-summary-row"><span>Total Sewa Lapangan</span><strong>${formatRp(subtotal)}</strong></div>`;

  el.paySummaryBox.innerHTML = `
    <div class="pay-summary-row"><span>Jadwal (${slots.length} slot)</span><strong>${escapeHtml(formatSlotsCompact(slots))}</strong></div>
    ${promoRows}
    <div class="pay-summary-row"><span>Sisa Pelunasan di Lokasi</span><span>${remaining > 0 ? formatRp(remaining) : "Rp 0 (Lunas)"}</span></div>
    <div class="pay-summary-row"><span>${typeRowLabel}</span><strong>${formatRp(payAmount)}</strong></div>
    <div class="pay-summary-row"><span>Biaya Admin (${methodText})</span><strong${adminFee === 0 ? ' style="color:#059669;"' : ""}>${feeDisplay}</strong></div>
    <div class="pay-summary-row pay-summary-dp"><span>Total Bayar Sekarang</span><span>${formatRp(gross)}</span></div>
  `;

  if (el.btnCreatePayment) {
    const modePrefix = payType === "full" ? "Bayar Lunas" : `Bayar DP ${dpPct}%`;
    el.btnCreatePayment.textContent = method === "qris"
      ? `${modePrefix} ${formatRp(gross)} via QRIS ↗`
      : `${modePrefix} ${formatRp(gross)} via Virtual Account ↗`;
  }
}

function openPaymentModal() {
  if (!isOnlinePaymentEnabled()) return;
  if (!requireMemberForCheckout("online")) return;
  const slots = getPendingPaymentSlots();
  if (!slots.length) {
    showToast("Pilih minimal 1 slot hijau terlebih dahulu.");
    return;
  }

  for (const s of slots) {
    if (state.upcomingMap.has(s.slot_id) || state.manualMap.has(s.slot_id) || isSlotHeld(s.slot_id)) {
      state.bookingCart.delete(s.slot_id);
      state.customerSelectedHours.delete(s.hour);
      renderAll();
      showToast(`Jadwal ${formatDateShort(s.date)} ${formatHourRange(s.hour)} sedang menunggu pembayaran / sudah terisi. Silakan pilih jam lain.`);
      return;
    }
  }

  // Otomatis pakai Nama & No HP dari profil Member (tanpa perlu minta ketik ulang!)
  let hasAutoMemberContact = false;
  if (state.memberUser) {
    const memberName = (state.memberUser.display_name || state.memberUser.username || "").trim();
    const memberPhone = (state.memberUser.phone && state.memberUser.phone !== "-") ? String(state.memberUser.phone).trim() : "";
    if (memberName) el.payNama.value = memberName;
    if (memberPhone) el.payHp.value = memberPhone;
    if (memberName.length >= 2 && memberPhone.replace(/\D/g, "").length >= 8) {
      hasAutoMemberContact = true;
      if (el.payMemberInfoCard) {
        el.payMemberInfoCard.innerHTML = `
          <span>👤 <strong>${escapeHtml(memberName)}</strong> (@${escapeHtml(state.memberUser.username)})</span>
          <span>📱 <strong>${escapeHtml(memberPhone)}</strong></span>
        `;
        el.payMemberInfoCard.classList.remove("hidden");
      }
    }
  }
  if (!hasAutoMemberContact && el.payMemberInfoCard) {
    el.payMemberInfoCard.classList.add("hidden");
  }
  if (el.payManualContactFields) {
    el.payManualContactFields.classList.toggle("hidden", hasAutoMemberContact);
  }

  if (el.payMethodGrid) {
    if (!APP_CONFIG.enableDokuQris) {
      const vaRadio = el.payMethodGrid.querySelector('input[name="payMethod"][value="va"]');
      if (vaRadio) vaRadio.checked = true;
    }
    const chosenMethod = getSelectedPaymentMethod();
    el.payMethodGrid.querySelectorAll(".pay-method-card").forEach((card) => {
      card.classList.toggle("is-active", card.dataset.payMethod === chosenMethod);
    });
  }
  if (el.payMethodNotice) {
    el.payMethodNotice.classList.add("hidden");
    el.payMethodNotice.textContent = "";
  }
  renderPaySummaryBox();
  el.payFormError.classList.add("hidden");
  clearPaymentTimers();
  showPaymentStep("form");
  el.paymentModal.classList.remove("hidden");
  if (!hasAutoMemberContact && !el.payNama.value.trim()) el.payNama.focus();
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
  const slots = Array.isArray(order.slots) && order.slots.length
    ? order.slots
    : (order.hours || []).map((h) => ({ date: order.date, hour: h }));
  const jadwalSummary = formatSlotsCompact(slots);
  const methodLabel = order.payment_method === "qris" ? "DOKU QRIS" : "DOKU Virtual Account";
  const isFull = order.payment_type === "full" || Number(order.remaining_amount || 0) === 0;
  const dpPct = Number(order.dp_percent || (order.payment_type === "dp50" ? 50 : getConfiguredDpPercent()));
  const paidAmt = order.pay_amount ?? order.dp_amount ?? 0;

  if (el.paySuccessTitle) {
    el.paySuccessTitle.textContent = isFull ? "Pembayaran Lunas 100% Berhasil!" : `Pembayaran DP ${dpPct}% Berhasil!`;
  }

  el.payReceiptDetails.innerHTML = `
    <div><strong>Order ID:</strong> ${escapeHtml(order.order_id)}</div>
    <div><strong>Status:</strong> ${isFull ? "LUNAS 100%" : `DP ${dpPct}% Lunas`} (${escapeHtml(methodLabel)})</div>
    <div><strong>Nama:</strong> ${escapeHtml(order.nama || "-")}</div>
    <div><strong>No HP:</strong> ${escapeHtml(order.no_hp || "-")}</div>
    <div><strong>Jadwal:</strong> ${escapeHtml(jadwalSummary)}</div>
    ${order.promo_label ? `<div><strong>Promo:</strong> ${escapeHtml(order.promo_label)}${order.discount_amount ? ` (-${formatRp(order.discount_amount)})` : ""}</div>` : ""}
    <div><strong>${isFull ? "Total Lunas:" : `DP ${dpPct}% Lunas:`}</strong> ${formatRp(paidAmt)}${order.admin_fee ? ` (+ Admin ${formatRp(order.admin_fee)})` : ""}</div>
    <div><strong>Sisa di Lokasi:</strong> ${isFull ? "Rp 0 (Lunas)" : formatRp(order.remaining_amount)}</div>
  `;

  const waMsg =
    `Halo Admin ${APP_CONFIG.arenaName}, saya sudah bayar ${isFull ? "LUNAS 100%" : `DP ${dpPct}%`} online via ${methodLabel}:\n` +
    `- Order ID: ${order.order_id}\n` +
    `- Nama: ${order.nama || "-"}\n` +
    `- No HP: ${order.no_hp || "-"}\n` +
    `- Jadwal: ${jadwalSummary}\n` +
    (order.promo_label ? `- Promo: ${order.promo_label} (-${formatRp(order.discount_amount || 0)})\n` : "") +
    `- Dibayar: ${formatRp(paidAmt)} (${isFull ? "LUNAS" : `Sisa di lokasi ${formatRp(order.remaining_amount)}`})\n` +
    `Terima kasih!`;
  el.btnSendReceiptWa.href = buildWaUrl(APP_CONFIG.bookingWaNumber, waMsg);

  state.bookingCart.clear();
  state.customerSelectedHours.clear();
  state.appliedPromo = null;
  renderAll();
  showPaymentStep("success");
}

function getPaymentApiBase() {
  if (APP_CONFIG.paymentApiBaseUrl && APP_CONFIG.paymentApiBaseUrl.trim()) {
    return APP_CONFIG.paymentApiBaseUrl.trim().replace(/\/+$/, "");
  }
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") return "";
  return window.location.origin;
}

async function handleCreatePayment(ev) {
  ev.preventDefault();
  el.payFormError.classList.add("hidden");

  const nama = el.payNama.value.trim();
  const noHp = el.payHp.value.trim();
  const slots = getPendingPaymentSlots();
  const paymentMethod = getSelectedPaymentMethod();

  if (!slots.length) {
    el.payFormError.textContent = "Pilih minimal 1 jadwal terlebih dahulu.";
    el.payFormError.classList.remove("hidden");
    return;
  }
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

  const subtotal = slots.reduce((sum, s) => sum + getHourlyRegulerRate(s.hour, s.date), 0);
  const promoCalc = computeAppliedPromo(subtotal);
  const hasDiscount = promoCalc.discountAmount > 0;
  const finalTotal = promoCalc.finalTotal;
  const dpPct = getConfiguredDpPercent();
  const paymentType = getSelectedPaymentType(hasDiscount);
  const payAmount = paymentType === "full" ? finalTotal : Math.round((finalTotal * dpPct) / 100);
  const remaining = Math.max(0, finalTotal - payAmount);
  const adminFee = calcAdminFeeClient(payAmount, paymentMethod);
  const gross = payAmount + adminFee;
  const apiBase = getPaymentApiBase();

  const p = state.appliedPromo;
  const voucherCode = p && p.kind === "voucher" ? p.code : "";
  const loyaltyPhone = p && p.kind === "loyalty" ? p.loyaltyPhone : "";
  const loyaltyPin = p && p.kind === "loyalty" ? (p.loyaltyPin || "") : "";

  el.btnCreatePayment.disabled = true;
  el.btnCreatePayment.textContent = "Menghubungkan ke DOKU...";

  try {
    let order;
    if (apiBase) {
      // Koneksi LIVE ke Backend Vercel -> DOKU Checkout API v1
      const resp = await fetch(`${apiBase}/api/create-booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slots: slots.map((s) => ({ date: s.date, hour: s.hour })),
          nama,
          no_hp: noHp,
          payment_method: paymentMethod,
          payment_type: paymentType,
          voucher_code: voucherCode,
          loyalty_phone: loyaltyPhone,
          loyalty_pin: loyaltyPin
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || "Gagal membuat transaksi pembayaran DOKU.");

      order = {
        ...data,
        nama,
        no_hp: noHp,
        isDemoLocal: false
      };
    } else {
      // Mode Simulasi Lokal (localhost tanpa backend Vercel)
      const rand = Math.floor(1000 + Math.random() * 9000);
      const orderId = `SANDBOX-${slots[0].date.replace(/-/g, "")}-${pad2(slots[0].hour)}00-${rand}`;
      const expiresAtMs = Date.now() + 10 * 60 * 1000;
      const qrData = `SINGARAJA-SOCCERFIELD|DOKU-DEMO|${orderId}|GROSS:${gross}|${nama}`;
      order = {
        order_id: orderId,
        gateway: "doku",
        status: "pending",
        payment_method: paymentMethod,
        payment_type: paymentType,
        dp_percent: paymentType === "full" ? 100 : dpPct,
        date: slots[0].date,
        hours: slots.map((s) => s.hour),
        slots,
        nama,
        no_hp: noHp,
        subtotal_amount: subtotal,
        discount_amount: promoCalc.discountAmount,
        promo_label: promoCalc.waLabel,
        total_amount: finalTotal,
        dp_amount: payAmount,
        pay_amount: payAmount,
        admin_fee: adminFee,
        gross_amount: gross,
        remaining_amount: remaining,
        qr_url: `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(qrData)}`,
        payment_url: "",
        expires_at_ms: expiresAtMs,
        is_sandbox: true,
        isDemoLocal: true
      };
    }

    state.activePaymentOrder = order;
    const methodLabel = order.payment_method === "qris" ? "QRIS" : "Virtual Account";
    const orderDpPct = Number(order.dp_percent || (order.payment_type === "dp50" ? 50 : dpPct));
    const typeLabel = order.payment_type === "full" ? "Bayar Lunas" : `DP ${orderDpPct}%`;
    const paidNominal = order.pay_amount ?? order.dp_amount ?? payAmount;
    const feeVal = Number(order.admin_fee || 0);
    const feePart = feeVal > 0 ? ` + Admin ${formatRp(feeVal)}` : " • Gratis Admin";
    el.payOrderId.textContent = `Order: ${order.order_id}`;
    el.payDpNominal.textContent = formatRp(order.gross_amount || paidNominal);
    el.payOrderDetail.textContent =
      `${typeLabel} ${formatRp(paidNominal)}${feePart} (${methodLabel}) • ${formatSlotsCompact(order.slots || slots)}`;

    el.payModeBadge.textContent = order.is_sandbox
      ? "🧪 DOKU SANDBOX / UJI COBA"
      : `🔒 DOKU LIVE (${methodLabel.toUpperCase()})`;
    el.payModeBadge.className = order.is_sandbox ? "qris-sandbox-badge" : "qris-sandbox-badge qris-live-badge";

    if (order.payment_url) {
      if (el.dokuLaunchBox) el.dokuLaunchBox.classList.remove("hidden");
      if (el.btnOpenDokuCheckout) el.btnOpenDokuCheckout.href = order.payment_url;
      if (el.payQrBox) el.payQrBox.classList.add("hidden");
      // Buka halaman DOKU Checkout otomatis di tab baru (dan sediakan tombol besar bila pop-up diblokir HP)
      window.open(order.payment_url, "_blank", "noopener");
    } else {
      if (el.dokuLaunchBox) el.dokuLaunchBox.classList.add("hidden");
      if (el.payQrBox) el.payQrBox.classList.remove("hidden");
      el.payQrImage.src = order.qr_url || "";
    }

    if (order.is_sandbox) {
      el.paySandboxTools.classList.remove("hidden");
      if (order.isDemoLocal) {
        el.paySandboxNote.textContent =
          "Mode Simulasi Lokal (localhost). Klik tombol di bawah untuk mengetes alur sukses & penguncian slot:";
        el.btnSimulatePaid.classList.remove("hidden");
        el.btnCopyQrUrl.classList.add("hidden");
        el.btnOpenMidtransSim.classList.add("hidden");
      } else {
        el.paySandboxNote.textContent = "Mode DOKU Sandbox aktif. Selesaikan uji bayar di halaman DOKU di atas.";
        el.btnSimulatePaid.classList.add("hidden");
        el.btnCopyQrUrl.classList.add("hidden");
        el.btnOpenMidtransSim.classList.add("hidden");
      }
    } else {
      el.paySandboxTools.classList.add("hidden");
    }

    startPaymentCountdown(order.expires_at_ms);
    showPaymentStep("qris");

    if (!order.isDemoLocal) {
      clearInterval(state.payPollTimer);
      state.payPollTimer = setInterval(() => {
        if (document.hidden) return;
        const cur = state.activePaymentOrder;
        if (!cur || (cur.expires_at_ms && Date.now() > Number(cur.expires_at_ms) + 45000)) {
          clearInterval(state.payPollTimer);
          state.payPollTimer = null;
          return;
        }
        checkPaymentStatus(true);
      }, 8000);
    }
  } catch (err) {
    el.payFormError.textContent = err.message || "Gagal membuat pembayaran.";
    el.payFormError.classList.remove("hidden");
  } finally {
    el.btnCreatePayment.disabled = false;
    renderPaySummaryBox();
  }
}

async function handleReturnFromDoku(orderId) {
  const apiBase = getPaymentApiBase();
  if (!apiBase) return;
  try {
    const resp = await fetch(`${apiBase}/api/payment-status?order_id=${encodeURIComponent(orderId)}`, {
      cache: "no-store"
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data) return;

    state.activePaymentOrder = { ...data, isDemoLocal: false };
    el.paymentModal.classList.remove("hidden");
    if (data.status === "paid") {
      showPaymentSuccessView(data);
      showToast("✅ Pembayaran DOKU berhasil! Jadwal Anda sudah terkunci.");
    } else if (data.status === "pending") {
      el.payOrderId.textContent = `Order: ${data.order_id}`;
      el.payDpNominal.textContent = formatRp(data.gross_amount || data.dp_amount);
      el.payOrderDetail.textContent = `Menunggu konfirmasi DOKU • ${formatSlotsCompact(data.slots || [])}`;
      if (data.payment_url && el.dokuLaunchBox && el.btnOpenDokuCheckout) {
        el.dokuLaunchBox.classList.remove("hidden");
        el.btnOpenDokuCheckout.href = data.payment_url;
      }
      if (el.payQrBox) el.payQrBox.classList.add("hidden");
      startPaymentCountdown(data.expires_at_ms || Date.now() + 600000);
      showPaymentStep("qris");
      clearInterval(state.payPollTimer);
      state.payPollTimer = setInterval(() => {
        if (document.hidden) return;
        const cur = state.activePaymentOrder;
        if (!cur || (cur.expires_at_ms && Date.now() > Number(cur.expires_at_ms) + 45000)) {
          clearInterval(state.payPollTimer);
          state.payPollTimer = null;
          return;
        }
        checkPaymentStatus(true);
      }, 8000);
    }
    // Bersihkan query ?paid_order dari URL agar tidak terbuka ulang saat refresh
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, "", cleanUrl);
  } catch (e) {
    console.warn("handleReturnFromDoku:", e);
  }
}

async function checkPaymentStatus(silent = false) {
  const order = state.activePaymentOrder;
  if (!order) return;

  if (order.isDemoLocal) {
    if (!silent) showToast("Mode Simulasi Lokal: gunakan tombol 'Simulasikan Bayar Berhasil' untuk mengetes.");
    return;
  }

  const apiBase = getPaymentApiBase();
  try {
    const resp = await fetch(`${apiBase}/api/payment-status?order_id=${encodeURIComponent(order.order_id)}`, {
      cache: "no-store"
    });
    const data = await resp.json();
    if (data.status === "paid") {
      showPaymentSuccessView({ ...order, ...data });
    } else if (["expire", "expired", "cancel", "cancelled", "deny", "failed", "failure"].includes(data.status)) {
      clearPaymentTimers();
      showToast(`Pembayaran ${data.status}. Slot dibuka kembali.`);
      closePaymentModal();
    } else if (!silent) {
      showToast("Status masih menunggu pembayaran di DOKU (Pending).");
    }
  } catch (err) {
    if (!silent) showToast("Gagal cek status: " + (err.message || err));
  }
}

function handleSimulateSandboxPaid() {
  const order = state.activePaymentOrder;
  if (!order || !order.isDemoLocal) return;

  const nowIso = new Date().toISOString();
  const slots = order.slots || (order.hours || []).map((h) => ({ date: order.date, hour: h, slot_id: makeSlotId(order.date, h) }));
  for (const s of slots) {
    state.manualMap.set(s.slot_id, {
      slot_id: s.slot_id,
      date: s.date,
      time: `${pad2(s.hour)}:00`,
      public_label: "Booked",
      nama_booking: order.nama,
      no_wa: order.no_hp,
      keterangan: `Simulasi DP ${Number(order.dp_percent || getConfiguredDpPercent())}% DOKU (${formatRp(order.dp_amount)}) | Order ${order.order_id}`,
      gosport_status: "pending_gosport",
      updated_at: nowIso
    });
  }
  showPaymentSuccessView(order);
  showToast("Simulasi berhasil! Slot terkunci merah di kalender.");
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
      syncManualBundleOnServer();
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
      syncManualBundleOnServer();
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

function isKasirEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e) return false;
  const kasirs = (APP_CONFIG.kasirEmails || ["kasir@singarajasoccerfield.my.id"]).map((k) => k.toLowerCase());
  return kasirs.includes(e);
}

function isStaffLoggedIn() {
  return Boolean(state.adminUser || state.kasirUser);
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
    const subtotal = items.reduce((s, it) => s + it.price, 0);
    const promoCalc = computeAppliedPromo(subtotal);
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/special-booking`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        items: items.map((it) => ({ date: it.date, hour: it.hour })),
        discount_amount: promoCalc.discountAmount,
        promo_note: promoCalc.applied ? promoCalc.waLabel : ""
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
    state.appliedPromo = null;
    saveLiveCache();
    renderAll();

    el.cartSuccessDesc.textContent = `${(data.slots || []).length} jadwal Anda langsung terkunci Booked (Tanpa DP).`;
    el.cartSuccessDetails.innerHTML =
      `<div><strong>Pemesan:</strong> ${escapeHtml(data.member_name || state.memberUser.display_name)} (${escapeHtml(data.member_phone || state.memberUser.phone)})</div>` +
      bookedListHtml +
      (data.promo_note ? `<div><strong>Promo:</strong> ${escapeHtml(data.promo_note)}${data.discount_amount ? ` (-${formatRp(data.discount_amount)})` : ""}</div>` : "") +
      `<div style="margin-top:4px;"><strong>Total Akhir:</strong> ${formatRp(data.final_total ?? data.total_amount ?? 0)} (Tanpa DP)</div>`;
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
    const isCheckoutGate = Boolean(state.pendingCheckoutAction);
    el.memberModalTitle.textContent = isCheckoutGate
      ? "Masuk / Daftar Member untuk Booking"
      : "Login Singaraja Soccerfield";
    if (el.memberCheckoutBanner) {
      el.memberCheckoutBanner.classList.toggle("hidden", !isCheckoutGate);
    }
    if (el.btnSubmitMemberLogin) {
      el.btnSubmitMemberLogin.textContent = isCheckoutGate ? "Masuk & Lanjut Booking →" : "Login";
    }
    if (el.btnSubmitMemberReg) {
      el.btnSubmitMemberReg.textContent = isCheckoutGate ? "Daftar Cepat & Lanjut Booking →" : "Daftar Member Sekarang";
    }
    el.memberProfileView.classList.add("hidden");
    el.memberAuthView.classList.remove("hidden");
    switchMemberTab(defaultTab);
  }
}

function openMemberModal(defaultTab = "login", keepCheckoutContext = false) {
  if (!keepCheckoutContext) state.pendingCheckoutAction = null;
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
    showToast(`Selamat datang @${usernameLower}! Akun Member langsung aktif.`);
    if (!resumePendingCheckoutIfAny()) {
      renderMemberModalContent();
    }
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
    const lowerRawId = rawId.toLowerCase();
    const resolvedId = lowerRawId === "kasir"
      ? ((APP_CONFIG.kasirEmails && APP_CONFIG.kasirEmails[0]) || "kasir@singarajasoccerfield.my.id")
      : rawId;
    const looksLikeEmail = resolvedId.includes("@");

    // 1. Login pakai Email (Admin, Kasir, atau akun Firebase Email)
    if (looksLikeEmail) {
      if (!state.useFirebase) {
        if (isAdminEmail(resolvedId) && password === APP_CONFIG.demoAdminPin) {
          state.adminUser = { email: resolvedId };
          state.kasirUser = null;
          state.memberUser = null;
          localStorage.setItem(DEMO_ADMIN_KEY, "1");
          el.memberLoginForm.reset();
          closeMemberModal();
          renderAll();
          showToast("Login Admin berhasil — diarahkan ke Menu Admin.");
          return;
        }
        if (isKasirEmail(resolvedId) && password === APP_CONFIG.demoAdminPin) {
          state.adminUser = null;
          state.kasirUser = { email: resolvedId };
          state.memberUser = null;
          el.memberLoginForm.reset();
          closeMemberModal();
          renderAll();
          showToast("Login Kasir berhasil — Anda bisa cek Upcoming & Riwayat Booking.");
          return;
        }
        throw new Error("Email atau password salah.");
      }

      if (!state.fbModules?.auth || !state.auth) {
        throw new Error("Koneksi sedang memuat, coba 2 detik lagi.");
      }
      const { signInWithEmailAndPassword } = state.fbModules.auth;
      const cred = await signInWithEmailAndPassword(state.auth, resolvedId, password);

      // Cek rules role: Admin -> Menu Admin, Kasir -> Panel Kasir, Member -> Dashboard
      if (isAdminEmail(cred.user.email)) {
        state.adminUser = { email: cred.user.email };
        state.kasirUser = null;
        state.memberUser = null;
        state.customerSelectedHours.clear();
        el.memberLoginForm.reset();
        closeMemberModal();
        renderAll();
        showToast("Login Admin berhasil — diarahkan ke Menu Admin.");
        return;
      }

      if (isKasirEmail(cred.user.email)) {
        state.adminUser = null;
        state.kasirUser = { email: cred.user.email };
        state.memberUser = null;
        state.customerSelectedHours.clear();
        el.memberLoginForm.reset();
        closeMemberModal();
        renderAll();
        showToast("Login Kasir berhasil — klik 📋 Upcoming untuk melihat Upcoming & Riwayat.");
        return;
      }

      if (isMemberEmail(cred.user.email)) {
        state.adminUser = null;
        state.kasirUser = null;
        state.memberUser = parseMemberFromFirebaseUser(cred.user);
        el.memberLoginForm.reset();
        renderAll();
        showToast(`Berhasil login sebagai Member @${state.memberUser.username}.`);
        if (!resumePendingCheckoutIfAny()) {
          closeMemberModal();
        }
        return;
      }

      // Akun tidak termasuk role Admin, Kasir, maupun Member -> tolak dengan aman
      await state.fbModules.auth.signOut(state.auth).catch(() => {});
      throw new Error("Akun ini belum terdaftar sebagai Admin, Kasir, atau Member.");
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
    renderAll();
    showToast(`Berhasil login sebagai Member @${state.memberUser.username}.`);
    if (!resumePendingCheckoutIfAny()) {
      closeMemberModal();
    }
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
// ADMIN UPCOMING & RIWAYAT BOOKING (BERGAYA GOSPORT — GABUNGAN SEMUA SUMBER)
// ============================================================================

function getTomorrowWitaStr() {
  const { year, month, day } = getNowWitaParts();
  const dt = new Date(Date.UTC(year, month - 1, day + 1));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function getHariShort(dateStr) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!y || !m || !d) return "";
  return HARI_SHORT[new Date(y, m - 1, d).getDay()] || "";
}

function parseHourFromTime(timeStr, fallback = 0) {
  const h = parseInt(String(timeStr || "").split(":")[0], 10);
  return Number.isFinite(h) ? h : Number(fallback || 0);
}

function normalizeGosportRow(b, isHistory = false) {
  const dateStr = String(b.date || "").trim();
  const hour = parseHourFromTime(b.time, b.hour);
  const timeStr = `${pad2(hour)}:00`;
  const statusRaw = String(b.status || "").trim();
  const statusLower = statusRaw.toLowerCase();
  const dpNum = Number(b.dp || 0);
  const repNum = Number(b.repayment || 0);
  const totalEst = dpNum + repNum;

  let payCategory = "manual";
  let payClass = "up-pay-manual";
  let payLabel = statusRaw || "GoSport";
  let nominalText = "";
  let sisaText = "";

  if (Number(b.status_code) === 1 || /menunggu|pending/i.test(statusLower)) {
    payCategory = "pending";
    payClass = "up-pay-pending";
    payLabel = "⏳ Menunggu Bayar";
    if (totalEst > 0) nominalText = `Tagihan ${formatRp(totalEst)}`;
  } else if (/batal|cancel|expired|gagal/i.test(statusLower)) {
    payCategory = "cancelled";
    payClass = "up-pay-pending";
    payLabel = `✕ ${statusRaw || "Batal"}`;
    if (totalEst > 0) nominalText = formatRp(totalEst);
  } else if (/lunas|paid|selesai/i.test(statusLower) && repNum <= 0) {
    payCategory = "lunas";
    payClass = "up-pay-lunas";
    payLabel = isHistory && /selesai/i.test(statusLower) ? "✅ Selesai / Lunas" : "✅ LUNAS";
    if (totalEst > 0) nominalText = formatRp(totalEst);
  } else if (/dp|down/i.test(statusLower) || dpNum > 0 || repNum > 0) {
    payCategory = "dp";
    payClass = "up-pay-dp";
    payLabel = "🟡 DP (GoSport)";
    if (dpNum > 0) nominalText = `DP ${formatRp(dpNum)}`;
    if (repNum > 0) sisaText = `Sisa ${formatRp(repNum)}`;
  } else if (isHistory) {
    payCategory = "lunas";
    payClass = "up-pay-lunas";
    payLabel = `✅ ${statusRaw || "Selesai"}`;
  }

  const extraNote = [];
  if (b.booking_code) extraNote.push(`Kode: ${b.booking_code}`);
  if (b.payment_expired && payCategory === "pending") extraNote.push(`Exp: ${b.payment_expired}`);

  return {
    key: `gs_${dateStr}_${timeStr}_${b.booking_code || b.fullname || ""}`,
    slotId: b.slot_id || makeSlotId(dateStr, hour),
    date: dateStr,
    hour,
    time: timeStr,
    name: String(b.fullname || "Penyewa GoSport").trim(),
    phone: String(b.handphone || "").trim(),
    payCategory,
    payClass,
    payLabel,
    nominalText,
    sisaText,
    sourceKind: "gosport",
    sourceLabel: "GoSport",
    sourceClass: "up-src-gosport",
    noteText: extraNote.join(" • ") || statusRaw || "Via Aplikasi GoSport",
    orderId: String(b.booking_code || "").trim(),
    editableManual: false
  };
}

function normalizeManualRow(c) {
  const dateStr = String(c.date || "").trim();
  const hour = parseHourFromTime(c.time, c.hour);
  const timeStr = `${pad2(hour)}:00`;
  const ket = String(c.keterangan || "").trim();
  const src = String(c.source || "").toLowerCase();
  const orderId = String(c.payment_order_id || "").trim();
  const isDoku = src.includes("doku") || src.includes("online") || Boolean(orderId) || /doku|order\s+ssf-/i.test(ket);
  const isClub = src === "club_membership" || Boolean(c.club_id) || /\bclub\b/i.test(ket);
  const isSpecial = src === "member_special" || /special/i.test(ket);
  const payType = String(c.payment_type || "").toLowerCase();

  let payCategory = "manual";
  let payClass = "up-pay-manual";
  let payLabel = "📝 Non DP / Manual";

  if (payType === "full" || /lunas|bayar penuh|100%/i.test(ket)) {
    payCategory = "lunas";
    payClass = "up-pay-lunas";
    payLabel = isDoku ? "✅ LUNAS (DOKU)" : "✅ LUNAS";
  } else if (payType.startsWith("dp") || /\bdp\b|sudah dp|dp \d+%/i.test(ket)) {
    const dpPctMatch = ket.match(/dp\s*(\d+)%/i);
    const dpPct = Number(c.dp_percent || (dpPctMatch ? dpPctMatch[1] : (payType === "dp50" ? 50 : getConfiguredDpPercent())));
    payCategory = "dp";
    payClass = "up-pay-dp";
    payLabel = isDoku ? `🟡 DP ${dpPct}% (DOKU)` : "🟡 Sudah DP";
  } else if (isClub) {
    payCategory = "special";
    payClass = "up-pay-special";
    payLabel = "🏆 Club 1 Thn";
  } else if (isSpecial) {
    payCategory = "special";
    payClass = "up-pay-special";
    payLabel = "⭐ Member Special";
  }

  const paidAmt = Number(c.pay_amount || c.dp_amount || 0);
  const remAmt = Number(c.remaining_amount || 0);
  const rateEst = getHourlyRegulerRate(hour, dateStr);
  let nominalText = "";
  let sisaText = "";
  if (paidAmt > 0) {
    nominalText = payCategory === "lunas" ? `Bayar ${formatRp(paidAmt)}` : `DP ${formatRp(paidAmt)}`;
    if (remAmt > 0) sisaText = `Sisa ${formatRp(remAmt)}`;
  } else if (rateEst > 0) {
    nominalText = `Tarif ${formatRp(rateEst)}`;
  }

  const gsStatus = c.gosport_status === "synced_gosport"
    ? "Tutup GoSport ✓"
    : (c.gosport_status === "conflict_gosport" ? "⚠️ Bentrok GoSport" : "Antre Tutup GoSport");

  return {
    key: `mn_${dateStr}_${timeStr}`,
    slotId: c.slot_id || makeSlotId(dateStr, hour),
    date: dateStr,
    hour,
    time: timeStr,
    name: String(c.nama_booking || "Tutup Manual").trim(),
    phone: String(c.no_wa || "").trim(),
    payCategory,
    payClass,
    payLabel,
    nominalText,
    sisaText,
    sourceKind: isDoku ? "doku" : "manual",
    sourceLabel: isDoku ? "Web DOKU" : (isClub ? "Club Admin" : (isSpecial ? "Web Special" : "Manual Admin")),
    sourceClass: isDoku ? "up-src-doku" : "",
    noteText: [ket, orderId ? `Order: ${orderId}` : "", gsStatus].filter(Boolean).join(" • "),
    orderId,
    editableManual: true
  };
}

function collectAdminUpcomingRows() {
  const todayStr = getTodayWitaStr();
  const nowMs = Date.now();
  const rows = [];
  const seenSlots = new Set();

  for (const b of state.upcomingMap.values()) {
    if (!b || !b.date || b.date < todayStr) continue;
    const row = normalizeGosportRow(b, false);
    rows.push(row);
    seenSlots.add(row.slotId);
  }

  for (const c of state.manualMap.values()) {
    if (!c || !c.date || c.date < todayStr) continue;
    const row = normalizeManualRow(c);
    rows.push(row);
    seenSlots.add(row.slotId);
  }

  for (const [sid, h] of state.holdsMap.entries()) {
    if (!h || !h.date || h.date < todayStr) continue;
    if (Number(h.expires_at_ms || 0) <= nowMs) continue;
    if (seenSlots.has(sid)) continue;
    const hour = parseHourFromTime(h.time, h.hour);
    const leftSec = Math.max(0, Math.ceil((Number(h.expires_at_ms) - nowMs) / 1000));
    const mm = Math.floor(leftSec / 60);
    const ss = leftSec % 60;
    rows.push({
      key: `hold_${sid}`,
      slotId: sid,
      date: h.date,
      hour,
      time: `${pad2(hour)}:00`,
      name: String(h.nama || "Checkout DOKU").trim(),
      phone: String(h.no_hp || "").trim(),
      payCategory: "pending",
      payClass: "up-pay-pending",
      payLabel: "⏳ Menunggu Bayar (DOKU)",
      nominalText: `Sisa waktu ${mm}:${pad2(ss)}`,
      sisaText: h.gosport_hold_status === "held_in_gosport" ? "Terkunci sementara di GoSport ✓" : "Proses kunci GoSport...",
      sourceKind: "doku",
      sourceLabel: "Hold DOKU 10m",
      sourceClass: "up-src-doku",
      noteText: h.order_id ? `Order: ${h.order_id}` : "Sedang menunggu transfer VA",
      orderId: String(h.order_id || ""),
      editableManual: false
    });
  }

  rows.sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
  return rows;
}

async function loadAdminHistoryRows(days = 14, forceRefresh = false) {
  const numDays = Math.max(1, Math.min(90, parseInt(days, 10) || 14));
  if (
    !forceRefresh &&
    state.adminHistoryCache &&
    state.adminHistoryCache.days === numDays &&
    Date.now() - state.adminHistoryCache.fetchedAt < 60_000
  ) {
    renderAdminUpcomingTable();
    return;
  }

  if (el.adminUpcomingStatusBar) {
    el.adminUpcomingStatusBar.textContent = `⏳ Mengambil data riwayat ${numDays} hari terakhir dari GoSport & DOKU...`;
    el.adminUpcomingStatusBar.classList.remove("hidden");
  }
  if (el.adminUpcomingTableBody) {
    el.adminUpcomingTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;" class="muted">⏳ Memuat riwayat booking ${numDays} hari terakhir...</td></tr>`;
  }

  const nowWita = getNowWitaParts();
  const todayStr = nowWita.dateStr;
  let periodStart = "";
  let gosportHist = [];
  let dokuOrders = [];

  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(
      `${getVercelApiBase()}/api/sync-gosport?action=history&days=${numDays}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || `Gagal memuat riwayat (${resp.status})`);
    }
    periodStart = data.period_start || "";
    gosportHist = Array.isArray(data.gosport_history) ? data.gosport_history : [];
    dokuOrders = Array.isArray(data.doku_orders) ? data.doku_orders : [];
  } catch (err) {
    if (el.adminUpcomingStatusBar) {
      el.adminUpcomingStatusBar.textContent = `⚠️ Riwayat server sebagian gagal dimuat (${err.message}). Menampilkan data lokal.`;
      el.adminUpcomingStatusBar.classList.remove("hidden");
    }
  }

  if (!periodStart) {
    const dt = new Date(Date.UTC(nowWita.year, nowWita.month - 1, nowWita.day - numDays));
    periodStart = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  const rows = [];
  const dokuOrderSlotKeys = new Set();

  // 1) GoSport /order/history (Selesai & Batal)
  for (const b of gosportHist) {
    if (!b || !b.date) continue;
    rows.push(normalizeGosportRow(b, true));
  }

  // 2) Order DOKU dari Firestore payment_orders (paid / expired / failed / past pending)
  for (const o of dokuOrders) {
    const st = String(o.status || "").toLowerCase();
    const slots = Array.isArray(o.slots) && o.slots.length > 0
      ? o.slots
      : [{ date: o.date, hour: 0, time: "00:00", slot_id: `${o.date}_00:00` }];

    for (const s of slots) {
      const dStr = String(s.date || o.date || "").trim();
      const hr = parseHourFromTime(s.time, s.hour);
      const isPast = dStr < todayStr || (dStr === todayStr && hr < nowWita.hour);
      if (!isPast && st !== "expired" && st !== "failed" && st !== "cancelled") continue;

      const sid = s.slot_id || makeSlotId(dStr, hr);
      dokuOrderSlotKeys.add(`${o.order_id}_${sid}`);

      let payCategory = "lunas";
      let payClass = "up-pay-lunas";
      let payLabel = "✅ LUNAS (DOKU)";
      if (st === "expired" || st === "failed" || st === "cancelled") {
        payCategory = "cancelled";
        payClass = "up-pay-pending";
        payLabel = st === "expired" ? "✕ Kedaluwarsa" : "✕ Gagal / Batal";
      } else if (st === "pending") {
        payCategory = "pending";
        payClass = "up-pay-pending";
        payLabel = "⏳ Belum Dibayar";
      } else if (String(o.payment_type || "").startsWith("dp")) {
        const dpPct = Number(o.dp_percent || (o.payment_type === "dp50" ? 50 : getConfiguredDpPercent()));
        payCategory = "dp";
        payClass = "up-pay-dp";
        payLabel = `🟡 DP ${dpPct}% (DOKU)`;
      }

      const paidAmt = Number(o.pay_amount || 0);
      const remAmt = Number(o.remaining_amount || 0);
      rows.push({
        key: `dk_${o.order_id}_${sid}`,
        slotId: sid,
        date: dStr,
        hour: hr,
        time: `${pad2(hr)}:00`,
        name: String(o.nama || "Pelanggan DOKU").trim(),
        phone: String(o.no_hp || "").trim(),
        payCategory,
        payClass,
        payLabel,
        nominalText: paidAmt > 0 ? formatRp(paidAmt) : "",
        sisaText: st === "paid" && remAmt > 0 ? `Sisa ${formatRp(remAmt)}` : (o.promo_label ? `Promo: ${o.promo_label}` : ""),
        sourceKind: "doku",
        sourceLabel: `DOKU ${(o.doku_channel || o.payment_method || "VA").toUpperCase()}`,
        sourceClass: "up-src-doku",
        noteText: `Order: ${o.order_id}`,
        orderId: String(o.order_id || ""),
        editableManual: state.manualMap.has(sid)
      });
    }
  }

  // 3) Tutup Manual & Booking Web yang sudah lewat di manualMap (termasuk yang tidak lewat DOKU)
  for (const c of state.manualMap.values()) {
    if (!c || !c.date || c.date < periodStart) continue;
    const hr = parseHourFromTime(c.time, c.hour);
    const isPast = c.date < todayStr || (c.date === todayStr && hr < nowWita.hour);
    if (!isPast) continue;
    const sid = c.slot_id || makeSlotId(c.date, hr);
    if (c.payment_order_id && dokuOrderSlotKeys.has(`${c.payment_order_id}_${sid}`)) continue;
    rows.push(normalizeManualRow(c));
  }

  rows.sort((a, b) => b.date.localeCompare(a.date) || b.hour - a.hour);
  state.adminHistoryCache = {
    days: numDays,
    periodStart,
    periodEnd: todayStr,
    rows,
    fetchedAt: Date.now()
  };

  if (el.adminUpcomingStatusBar) {
    el.adminUpcomingStatusBar.textContent =
      `Periode ${formatDateShort(periodStart)} – ${formatDateShort(todayStr)} • ${rows.length} catatan riwayat (GoSport + DOKU + Manual).`;
    el.adminUpcomingStatusBar.classList.remove("hidden");
  }
  renderAdminUpcomingTable();
}

function renderAdminUpcomingTable() {
  if (!el.adminUpcomingTableBody || !el.adminUpcomingKpis) return;
  const isHistory = state.adminUpTab === "history";
  const todayStr = getTodayWitaStr();
  const tomorrowStr = getTomorrowWitaStr();
  const nowHour = getNowWitaParts().hour;

  const baseRows = isHistory
    ? (state.adminHistoryCache?.rows || [])
    : collectAdminUpcomingRows();

  // Hitung KPI
  if (!isHistory) {
    const kToday = baseRows.filter((r) => r.date === todayStr).length;
    const kLunas = baseRows.filter((r) => r.payCategory === "lunas").length;
    const kUnpaid = baseRows.filter((r) => r.payCategory === "dp" || r.payCategory === "manual" || r.payCategory === "special").length;
    const kPending = baseRows.filter((r) => r.payCategory === "pending").length;
    el.adminUpcomingKpis.innerHTML = `
      <div class="up-kpi"><span>Total Upcoming</span><strong>${baseRows.length}</strong></div>
      <div class="up-kpi kpi-blue"><span>Hari Ini</span><strong>${kToday}</strong></div>
      <div class="up-kpi kpi-green"><span>Lunas</span><strong>${kLunas}</strong></div>
      <div class="up-kpi kpi-amber"><span>DP / Belum Lunas</span><strong>${kUnpaid}</strong></div>
      <div class="up-kpi"><span>Menunggu Bayar</span><strong>${kPending}</strong></div>
    `;
  } else {
    const kLunas = baseRows.filter((r) => r.payCategory === "lunas").length;
    const kDp = baseRows.filter((r) => r.payCategory === "dp").length;
    const kCancel = baseRows.filter((r) => r.payCategory === "cancelled").length;
    const kDoku = baseRows.filter((r) => r.sourceKind === "doku").length;
    el.adminUpcomingKpis.innerHTML = `
      <div class="up-kpi"><span>Total Riwayat</span><strong>${baseRows.length}</strong></div>
      <div class="up-kpi kpi-green"><span>Selesai / Lunas</span><strong>${kLunas}</strong></div>
      <div class="up-kpi kpi-amber"><span>DP</span><strong>${kDp}</strong></div>
      <div class="up-kpi"><span>Batal / Expired</span><strong>${kCancel}</strong></div>
      <div class="up-kpi kpi-blue"><span>Online DOKU</span><strong>${kDoku}</strong></div>
    `;
  }

  // Terapkan filter & pencarian
  const q = (state.adminUpSearch || "").trim().toLowerCase();
  const f = state.adminUpFilter || "all";

  const filtered = baseRows.filter((r) => {
    if (f === "today" && r.date !== todayStr) return false;
    if (f === "tomorrow" && r.date !== tomorrowStr) return false;
    if (f === "paid" && r.payCategory !== "lunas") return false;
    if (f === "unpaid" && !["dp", "manual", "special", "pending"].includes(r.payCategory)) return false;
    if (f === "doku" && r.sourceKind !== "doku") return false;
    if (f === "gosport" && r.sourceKind !== "gosport") return false;
    if (q) {
      const hay = `${r.date} ${formatDateShort(r.date)} ${r.time} ${r.name} ${r.phone} ${r.payLabel} ${r.sourceLabel} ${r.noteText} ${r.orderId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (el.adminUpcomingSubtitle) {
    el.adminUpcomingSubtitle.textContent = isHistory
      ? `Menampilkan ${filtered.length} dari ${baseRows.length} data riwayat yang sudah lewat`
      : `Menampilkan ${filtered.length} dari ${baseRows.length} jadwal aktif (GoSport + DOKU + Manual)`;
  }

  if (filtered.length === 0) {
    el.adminUpcomingTableBody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center;padding:26px;" class="muted">
          Tidak ada data booking yang cocok dengan filter / pencarian ini.
        </td>
      </tr>
    `;
    return;
  }

  const maxShow = 250;
  const shown = filtered.slice(0, maxShow);
  state.adminUpShownRows = shown;
  el.adminUpcomingTableBody.innerHTML = shown.map((r, idx) => {
    const isTodayRow = r.date === todayStr;
    const isPassedToday = !isHistory && isTodayRow && r.hour < nowHour;
    const dayTag = isTodayRow
      ? `<span style="color:#0284c7;font-weight:800;">Hari Ini</span>`
      : (r.date === tomorrowStr ? `<span style="color:#059669;font-weight:800;">Besok</span>` : escapeHtml(getHariShort(r.date)));

    const waBtn = r.phone
      ? `<a class="up-mini-btn is-wa" href="${buildWaUrl(r.phone, `Halo ${r.name}, konfirmasi jadwal Singaraja Soccerfield tanggal ${formatDateLong(r.date)} jam ${formatHourRange(r.hour)} WITA.`)}" target="_blank" rel="noopener">💬 WA</a>`
      : "";

    const invBtn = r.payCategory !== "cancelled"
      ? `<button type="button" class="up-mini-btn" data-up-invoice="${idx}">🧾 Invoice</button>`
      : "";

    const editBtn = (r.editableManual && Boolean(state.adminUser))
      ? `<button type="button" class="up-mini-btn" data-up-edit="${escapeHtml(r.date)}|${r.hour}">✏️ Edit</button>`
      : "";

    return `
      <tr style="${isPassedToday ? "opacity:0.72;" : ""}">
        <td>
          <div class="up-date-main">${dayTag}, ${escapeHtml(formatDateShort(r.date))}</div>
          <div class="up-time-pill">${escapeHtml(formatHourRange(r.hour))} WITA${isPassedToday ? " • Lewat" : ""}</div>
        </td>
        <td>
          <div style="font-weight:800;color:#0f172a;">${escapeHtml(r.name)}</div>
          <div class="up-sub-text">${r.phone ? escapeHtml(r.phone) : `<span class="muted">Tanpa No HP</span>`}</div>
        </td>
        <td>
          <span class="up-pay-badge ${r.payClass}">${escapeHtml(r.payLabel)}</span>
          ${r.nominalText ? `<div class="up-sub-text" style="margin-top:4px;font-weight:700;color:#0f172a;">${escapeHtml(r.nominalText)}</div>` : ""}
          ${r.sisaText ? `<div class="up-sub-text" style="color:#b45309;font-weight:700;">${escapeHtml(r.sisaText)}</div>` : ""}
        </td>
        <td>
          <span class="up-src-tag ${r.sourceClass}">${escapeHtml(r.sourceLabel)}</span>
          <div class="up-sub-text" style="margin-top:4px;">${escapeHtml(r.noteText)}</div>
        </td>
        <td>
          <div class="up-actions-cell">
            ${waBtn}
            ${invBtn}
            <button type="button" class="up-mini-btn" data-up-jump="${escapeHtml(r.date)}">📅 Lihat</button>
            ${editBtn}
          </div>
        </td>
      </tr>
    `;
  }).join("") + (filtered.length > maxShow
    ? `<tr><td colspan="5" style="text-align:center;padding:12px;" class="muted">Menampilkan ${maxShow} baris pertama dari ${filtered.length} hasil. Gunakan pencarian untuk menyaring lebih spesifik.</td></tr>`
    : "");
}

function switchAdminUpcomingTab(tab) {
  state.adminUpTab = tab === "history" ? "history" : "upcoming";
  const isHistory = state.adminUpTab === "history";

  if (el.tabAdminUpcoming) el.tabAdminUpcoming.classList.toggle("is-active", !isHistory);
  if (el.tabAdminHistory) el.tabAdminHistory.classList.toggle("is-active", isHistory);
  if (el.adminHistoryDays) el.adminHistoryDays.classList.toggle("hidden", !isHistory);

  // Sembunyikan pill "Hari Ini" & "Besok" saat di tab Riwayat (reset ke "all" jika sedang terpilih)
  if (el.adminUpcomingFilters) {
    el.adminUpcomingFilters.querySelectorAll("[data-up-filter]").forEach((btn) => {
      const fVal = btn.dataset.upFilter;
      if (fVal === "today" || fVal === "tomorrow") {
        btn.classList.toggle("hidden", isHistory);
      }
    });
    if (isHistory && (state.adminUpFilter === "today" || state.adminUpFilter === "tomorrow")) {
      state.adminUpFilter = "all";
      el.adminUpcomingFilters.querySelectorAll("[data-up-filter]").forEach((b) => {
        b.classList.toggle("active", b.dataset.upFilter === "all");
      });
    }
  }

  if (isHistory) {
    const days = Number(el.adminHistoryDays?.value || 14);
    loadAdminHistoryRows(days, false);
  } else {
    if (el.adminUpcomingStatusBar) el.adminUpcomingStatusBar.classList.add("hidden");
    renderAdminUpcomingTable();
  }
}

function openAdminUpcomingModal() {
  if (!isStaffLoggedIn() || !el.adminUpcomingModal) return;
  state.adminUpSearch = "";
  if (el.adminUpcomingSearch) el.adminUpcomingSearch.value = "";
  el.adminUpcomingModal.classList.remove("hidden");
  switchAdminUpcomingTab("upcoming");
}

function closeAdminUpcomingModal() {
  if (el.adminUpcomingModal) el.adminUpcomingModal.classList.add("hidden");
}

// ============================================================================
// ADMIN & KASIR: GENERATOR INVOICE PDF + PENGIRIM WHATSAPP (#INV STYLE)
// ============================================================================

const INV_SEQ_KEY = "ssf_last_invoice_seq_v1";

function getNextInvoiceNumber() {
  let seq = 212;
  try {
    const raw = parseInt(localStorage.getItem(INV_SEQ_KEY) || "212", 10);
    if (Number.isFinite(raw) && raw >= 1) seq = raw;
  } catch {}
  const next = seq + 1;
  return `INV-${String(next).padStart(4, "0")}`;
}

function commitInvoiceNumberUsed(invNumStr) {
  const m = String(invNumStr || "").match(/(\d+)/);
  if (!m) return;
  try {
    localStorage.setItem(INV_SEQ_KEY, String(parseInt(m[1], 10)));
  } catch {}
}

function formatDateDmy(isoStr) {
  const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(isoStr || "");
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function formatPlainThousand(num) {
  return Number(num || 0).toLocaleString("id-ID");
}

function formatHourDotRange(startH, endHPlus1) {
  const endStr = endHPlus1 === 24 ? "24.00" : `${pad2(endHPlus1)}.00`;
  return `${pad2(startH)}.00-${endStr}`;
}

function ensureInvoiceLogoLoaded() {
  if (state.invoiceLogoImg) return;
  const img = new Image();
  img.onload = () => {
    state.invoiceLogoImg = img;
    if (el.adminInvoiceModal && !el.adminInvoiceModal.classList.contains("hidden")) {
      renderInvoiceCanvas();
    }
  };
  img.src = "./assets/logo-transparent.png?v=20261214l";
}

function collectAllStaffSlotsForInvoice() {
  const bySlot = new Map();

  for (const [sid, up] of state.upcomingMap.entries()) {
    if (!up || !up.date) continue;
    const hr = parseHourFromTime(up.time, up.hour);
    const name = String(up.fullname || "Pelanggan GoSport").trim();
    const phone = String(up.handphone || "").trim();
    const price = Number(up.price || 0) || getHourlyRegulerRate(hr, up.date);
    const stLower = String(up.status || "").toLowerCase();
    const isDp = Number(up.repayment || 0) > 0 || (Number(up.dp || 0) > 0 && /dp/i.test(stLower));
    const isPending = Number(up.status_code) === 1 || /menunggu|pending/i.test(stLower);
    bySlot.set(sid, {
      slot_id: sid,
      date: up.date,
      hour: hr,
      name,
      phone,
      phoneDigits: normalizePhoneDigits(phone),
      price,
      dpAmt: isDp ? Number(up.dp || 0) : 0,
      status: isPending ? "BELUM LUNAS" : (isDp ? "SUDAH DP" : "LUNAS"),
      method: "GOSPORT",
      note: "Sewa Lapangan Mini Soccer",
      groupKey: `gs|${up.date}|${normalizePhoneDigits(phone) || name.toLowerCase()}|${up.booking_code || ""}`
    });
  }

  for (const [sid, man] of state.manualMap.entries()) {
    if (!man || !man.date || bySlot.has(sid)) continue;
    const hr = parseHourFromTime(man.time, man.hour);
    const name = String(man.nama_booking || "Pelanggan").trim();
    const phone = String(man.no_wa || "").trim();
    const ket = String(man.keterangan || "").trim();
    const payType = String(man.payment_type || "").toLowerCase();
    const src = String(man.source || "").toLowerCase();
    const isDoku = src.includes("doku") || Boolean(man.payment_order_id) || /doku/i.test(ket);
    const rate = getHourlyRegulerRate(hr, man.date);
    const tot = Number(man.total_amount || 0);
    const price = tot > 0 && !man.payment_order_id ? tot : rate;

    let status = "BELUM LUNAS";
    if (payType === "full" || /lunas|bayar penuh|100%/i.test(ket)) status = "LUNAS";
    else if (payType === "dp25") status = "DP 25%";
    else if (payType === "dp50") status = "DP 50%";
    else if (/\bdp\b|sudah dp/i.test(ket)) status = "SUDAH DP";

    const method = isDoku
      ? String(man.payment_channel || "DOKU").toUpperCase()
      : (/bca/i.test(ket) ? "TRF BCA" : (/bri/i.test(ket) ? "TRF BRI" : (/qris/i.test(ket) ? "QRIS" : "TRF BCA")));

    bySlot.set(sid, {
      slot_id: sid,
      date: man.date,
      hour: hr,
      name,
      phone,
      phoneDigits: normalizePhoneDigits(phone),
      price,
      dpAmt: status !== "LUNAS" ? Number(man.pay_amount || man.dp_amount || 0) : 0,
      orderId: String(man.payment_order_id || "").trim(),
      status,
      method,
      note: ket && !/^doku|order/i.test(ket) ? ket : "Sewa Lapangan Mini Soccer",
      groupKey: `mn|${man.date}|${man.payment_order_id || normalizePhoneDigits(phone) || name.toLowerCase()}`
    });
  }

  // Kelompokkan jam berurutan di tanggal & penyewa sama agar 16:00 & 17:00 otomatis jadi "16.00-18.00"!
  const allSlots = [...bySlot.values()].sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
  const grouped = [];
  for (const s of allSlots) {
    const prev = grouped[grouped.length - 1];
    const samePerson = prev && (
      (s.phoneDigits && prev.phoneDigits && s.phoneDigits === prev.phoneDigits) ||
      (s.name.toLowerCase() === prev.name.toLowerCase())
    );
    if (prev && prev.date === s.date && prev.endHour === s.hour && samePerson && prev.orderId === s.orderId) {
      prev.endHour = s.hour + 1;
      prev.price += s.price;
      prev.slotIds.push(s.slot_id);
      if (s.dpAmt > prev.dpAmt && !prev.orderId) prev.dpAmt += s.dpAmt;
    } else {
      grouped.push({
        key: `${s.date}_${pad2(s.hour)}`,
        date: s.date,
        startHour: s.hour,
        endHour: s.hour + 1,
        slotIds: [s.slot_id],
        name: s.name,
        phone: s.phone,
        phoneDigits: s.phoneDigits,
        orderId: s.orderId || "",
        price: s.price,
        dpAmt: s.dpAmt,
        status: s.status,
        method: s.method,
        note: s.note
      });
    }
  }
  return grouped;
}

function renderInvoiceMergeBox() {
  if (!el.invMergeBox || !el.invMergeList) return;
  const cands = state.invoiceMergeCandidates || [];
  if (cands.length <= 1) {
    el.invMergeBox.classList.add("hidden");
    el.invMergeList.innerHTML = "";
    return;
  }
  el.invMergeBox.classList.remove("hidden");
  el.invMergeList.innerHTML = cands.map((g) => {
    const checked = state.invoiceSelectedMergeKeys.has(g.key) ? "checked" : "";
    const jamStr = formatHourDotRange(g.startHour, g.endHour);
    return `
      <label class="inv-merge-item">
        <input type="checkbox" data-inv-merge="${escapeHtml(g.key)}" ${checked} />
        <span><strong>${escapeHtml(formatDateDmy(g.date))}</strong> • ${escapeHtml(jamStr)} WITA • Rp ${formatPlainThousand(g.price)}</span>
      </label>
    `;
  }).join("");
}

function rebuildInvoiceRowsFromSelectedMerges() {
  const rows = [];
  for (const g of state.invoiceMergeCandidates) {
    if (!state.invoiceSelectedMergeKeys.has(g.key)) continue;
    rows.push({
      aktivitas: "Mini Soccer",
      produk: "Singaraja Soccerfield",
      tanggal: formatDateDmy(g.date),
      jam: formatHourDotRange(g.startHour, g.endHour),
      harga: Number(g.price || 0)
    });
  }
  state.invoiceRows = rows;
  renderInvoiceRowsEditor();
  renderInvoiceCanvas();
}

function renderInvoiceRowsEditor() {
  if (!el.invRowsContainer) return;
  el.invRowsContainer.innerHTML = state.invoiceRows.map((row, idx) => `
    <div class="inv-row-card" data-inv-row="${idx}">
      <input type="text" data-inv-field="aktivitas" value="${escapeHtml(row.aktivitas)}" placeholder="Mini Soccer" title="Aktivitas" />
      <input type="text" data-inv-field="produk" value="${escapeHtml(row.produk)}" placeholder="Singaraja Soccerfield" title="Produk" />
      <input type="text" data-inv-field="tanggal" value="${escapeHtml(row.tanggal)}" placeholder="DD-MM-YYYY" title="Tanggal" />
      <input type="text" data-inv-field="jam" value="${escapeHtml(row.jam)}" placeholder="16.00-18.00" title="Jam" />
      <input type="number" data-inv-field="harga" min="0" step="1000" value="${Number(row.harga || 0)}" placeholder="Harga" title="Harga (Rp)" />
      <button type="button" class="inv-row-del" data-inv-del="${idx}" title="Hapus baris">✕</button>
    </div>
  `).join("");
}

function openInvoiceEditorWithSeed(seed) {
  if (!isStaffLoggedIn() || !el.adminInvoiceModal) return;
  ensureInvoiceLogoLoaded();

  const todayDmy = formatDateDmy(getTodayWitaStr());
  if (el.invNumber) el.invNumber.value = getNextInvoiceNumber();
  if (el.invStatus) el.invStatus.value = seed.status || "LUNAS";
  if (el.invRecipient) el.invRecipient.value = seed.name || "";
  if (el.invPhone) el.invPhone.value = seed.phone || "";
  if (el.invTxDate) el.invTxDate.value = seed.txDate || todayDmy;
  if (el.invMethod) el.invMethod.value = seed.method || "TRF BCA";
  if (el.invExtraFee) el.invExtraFee.value = String(seed.extraFee || 0);
  if (el.invDpAmount) el.invDpAmount.value = String(seed.dpAmt || 0);
  if (el.invServiceFee) el.invServiceFee.value = String(seed.serviceFee || 0);
  if (el.invNote) el.invNote.value = seed.note || "Sewa Lapangan Mini Soccer";

  state.invoiceMergeCandidates = seed.mergeCandidates || [];
  state.invoiceSelectedMergeKeys = new Set(seed.selectedMergeKeys || []);
  state.invoiceRows = (seed.rows || []).map((r) => ({ ...r }));

  renderInvoiceMergeBox();
  renderInvoiceRowsEditor();

  if (el.btnInvSharePdf) {
    let canShareFiles = false;
    try {
      const dummy = new File([new Uint8Array([37, 80, 68, 70])], "test.pdf", { type: "application/pdf" });
      canShareFiles = Boolean(navigator.canShare && navigator.canShare({ files: [dummy] }));
    } catch {}
    el.btnInvSharePdf.classList.toggle("hidden", !canShareFiles);
  }

  el.adminInvoiceModal.classList.remove("hidden");
  renderInvoiceCanvas();
}

function openInvoiceModalForSlot(dateStr, hourInt) {
  const sid = makeSlotId(dateStr, hourInt);
  const grouped = collectAllStaffSlotsForInvoice();
  const target = grouped.find((g) => g.slotIds.includes(sid));
  if (!target) {
    openBlankInvoiceModal();
    return;
  }

  const sameCustomerGroups = grouped.filter((g) =>
    (target.phoneDigits && g.phoneDigits && target.phoneDigits === g.phoneDigits) ||
    (target.name && g.name.toLowerCase() === target.name.toLowerCase())
  );
  const initialSelected = target.orderId
    ? sameCustomerGroups.filter((g) => g.orderId === target.orderId).map((g) => g.key)
    : [target.key];

  const rows = sameCustomerGroups
    .filter((g) => initialSelected.includes(g.key))
    .map((g) => ({
      aktivitas: "Mini Soccer",
      produk: "Singaraja Soccerfield",
      tanggal: formatDateDmy(g.date),
      jam: formatHourDotRange(g.startHour, g.endHour),
      harga: Number(g.price || 0)
    }));

  openInvoiceEditorWithSeed({
    name: target.name,
    phone: target.phone,
    status: target.status,
    method: target.method,
    dpAmt: target.dpAmt,
    note: target.note,
    mergeCandidates: sameCustomerGroups,
    selectedMergeKeys: initialSelected,
    rows
  });
}

function openInvoiceModalFromUpcomingRow(row) {
  if (!row) return openBlankInvoiceModal();
  const grouped = collectAllStaffSlotsForInvoice();
  const target = grouped.find((g) => g.slotIds.includes(row.slotId));
  if (target) {
    openInvoiceModalForSlot(row.date, row.hour);
    return;
  }

  const rateEst = getHourlyRegulerRate(row.hour, row.date);
  let status = "BELUM LUNAS";
  if (row.payCategory === "lunas") status = "LUNAS";
  else if (row.payCategory === "dp") status = /25%/.test(row.payLabel) ? "DP 25%" : (/50%/.test(row.payLabel) ? "DP 50%" : "SUDAH DP");
  const numMatch = String(row.nominalText || "").replace(/\./g, "").match(/\d+/);
  const paidNum = numMatch ? parseInt(numMatch[0], 10) : 0;

  openInvoiceEditorWithSeed({
    name: row.name || "",
    phone: row.phone || "",
    status,
    method: row.sourceKind === "gosport" ? "GOSPORT" : (row.sourceKind === "doku" ? row.sourceLabel : "TRF BCA"),
    dpAmt: row.payCategory === "dp" ? paidNum : 0,
    note: "Sewa Lapangan Mini Soccer",
    mergeCandidates: [],
    selectedMergeKeys: [],
    rows: [{
      aktivitas: "Mini Soccer",
      produk: "Singaraja Soccerfield",
      tanggal: formatDateDmy(row.date),
      jam: formatHourDotRange(row.hour, row.hour + 1),
      harga: row.payCategory === "lunas" && paidNum > 0 ? paidNum : rateEst
    }]
  });
}

function openBlankInvoiceModal() {
  openInvoiceEditorWithSeed({
    name: "",
    phone: "",
    status: "LUNAS",
    method: "TRF BCA",
    dpAmt: 0,
    note: "Sewa Lapangan Mini Soccer",
    mergeCandidates: [],
    selectedMergeKeys: [],
    rows: [{
      aktivitas: "Mini Soccer",
      produk: "Singaraja Soccerfield",
      tanggal: formatDateDmy(state.selectedDate || getTodayWitaStr()),
      jam: "19.00-20.00",
      harga: getHourlyRegulerRate(19, state.selectedDate || getTodayWitaStr())
    }]
  });
}

function closeInvoiceModal() {
  if (el.adminInvoiceModal) el.adminInvoiceModal.classList.add("hidden");
}

function getInvoiceDataFromForm() {
  const rows = state.invoiceRows.length ? state.invoiceRows : [{
    aktivitas: "Mini Soccer",
    produk: "Singaraja Soccerfield",
    tanggal: formatDateDmy(getTodayWitaStr()),
    jam: "-",
    harga: 0
  }];
  const subTotal = rows.reduce((s, r) => s + Math.max(0, Number(r.harga || 0)), 0);
  const extraFee = Math.max(0, Number(el.invExtraFee?.value || 0));
  const dpAmt = Math.max(0, Number(el.invDpAmount?.value || 0));
  const serviceFee = Math.max(0, Number(el.invServiceFee?.value || 0));
  const status = String(el.invStatus?.value || "LUNAS");
  const totalPay = Math.max(0, subTotal + extraFee + serviceFee - (dpAmt > 0 && status !== "LUNAS" ? dpAmt : 0));

  return {
    invNumber: String(el.invNumber?.value || "INV-0213").trim().replace(/^#/, ""),
    status,
    recipient: String(el.invRecipient?.value || "Pelanggan").trim(),
    phone: String(el.invPhone?.value || "").trim(),
    txDate: String(el.invTxDate?.value || formatDateDmy(getTodayWitaStr())).trim(),
    method: String(el.invMethod?.value || "TRF BCA").trim(),
    venuePhone: String(el.invVenuePhone?.value || "087888444427").trim(),
    venueEmail: String(el.invVenueEmail?.value || "Singarajasoccerfield@gmail.com").trim(),
    venueAddr: String(el.invVenueAddr?.value || "Gg. Pulau Dewata, Pemaron, Kec. Buleleng, Kab. Buleleng, Bali").trim(),
    rows,
    subTotal,
    extraFee,
    dpAmt,
    serviceFee,
    totalPay,
    note: String(el.invNote?.value || "Sewa Lapangan Mini Soccer").trim(),
    terms: String(el.invTerms?.value || "").trim()
  };
}

function wrapCanvasTextLines(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width > maxWidth) {
      lines.push(cur);
      cur = words[i];
    } else {
      cur = test;
    }
  }
  lines.push(cur);
  return lines;
}

function renderInvoiceCanvas() {
  const canvas = el.invPreviewCanvas;
  if (!canvas) return;
  const d = getInvoiceDataFromForm();
  const W = 1240;
  const H = 1754;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // White A4 background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  const M = 84;
  const CW = W - M * 2;
  let y = 84;

  // --- HEADER LEFT ---
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 36px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Invoice #${d.invNumber}`, M, y);

  ctx.font = '800 19px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Singaraja Soccerfield", M, y + 54);

  ctx.fillStyle = "#475569";
  ctx.font = '500 16.5px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${d.venuePhone} • ${d.venueEmail}`, M, y + 84);
  ctx.fillText(d.venueAddr, M, y + 112);

  // --- HEADER RIGHT: RED LOGO BOX ---
  const logoSize = 152;
  const lx = W - M - logoSize;
  const ly = y - 8;
  ctx.fillStyle = "#DC2626";
  ctx.fillRect(lx, ly, logoSize, logoSize);
  if (state.invoiceLogoImg && state.invoiceLogoImg.complete && state.invoiceLogoImg.naturalWidth > 0) {
    ctx.drawImage(state.invoiceLogoImg, lx + 12, ly + 10, logoSize - 24, logoSize - 20);
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.font = '900 38px "Inter", Arial, sans-serif';
    ctx.fillText("SS", lx + logoSize / 2, ly + 36);
    ctx.font = '800 15px "Inter", Arial, sans-serif';
    ctx.fillText("SINGARAJA", lx + logoSize / 2, ly + 96);
    ctx.fillText("SOCCER FIELD", lx + logoSize / 2, ly + 116);
    ctx.textAlign = "left";
  }

  y += 174;

  // Thick horizontal divider
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(M, y);
  ctx.lineTo(W - M, y);
  ctx.stroke();

  y += 32;

  // --- RECIPIENT INFO BOX ---
  const boxH = 166;
  ctx.fillStyle = "#F8FAFC";
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(M, y, CW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#64748B";
  ctx.font = '700 15px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("INVOICE UNTUK:", M + 26, y + 22);

  ctx.fillStyle = "#0F172A";
  ctx.font = '800 26px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Yth. ${d.recipient}`, M + 26, y + 50);

  ctx.fillStyle = "#475569";
  ctx.font = '500 17px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Tanggal Transaksi : `, M + 26, y + 96);
  const lblW = ctx.measureText("Tanggal Transaksi : ").width;
  ctx.fillStyle = "#0F172A";
  ctx.font = '700 17px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(d.txDate, M + 26 + lblW, y + 96);

  ctx.fillStyle = "#475569";
  ctx.font = '500 17px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Pembayaran untuk : ", M + 26, y + 126);
  const payForW = ctx.measureText("Pembayaran untuk : ").width;
  ctx.fillStyle = "#0F172A";
  ctx.font = '700 17px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Singaraja Soccerfield", M + 26 + payForW, y + 126);

  // Status right-aligned
  const stColor = d.status === "LUNAS" ? "#059669" : (/DP/i.test(d.status) ? "#D97706" : "#DC2626");
  ctx.textAlign = "right";
  ctx.font = '700 17px "Inter", "Segoe UI", Arial, sans-serif';
  const stValW = ctx.measureText(d.status).width;
  ctx.fillStyle = stColor;
  ctx.fillText(d.status, W - M - 26, y + 96);
  ctx.fillStyle = "#475569";
  ctx.font = '500 17px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Status Pembayaran: ", W - M - 26 - stValW - 4, y + 96);
  ctx.textAlign = "left";

  y += boxH + 34;

  // --- TABLE HEADER ---
  const colX = {
    no: M + 10,
    akt: M + 74,
    prod: M + 262,
    tgl: M + 536,
    jam: M + 738,
    hrg: W - M - 10
  };
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();

  ctx.fillStyle = "#0F172A";
  ctx.font = '800 17.5px "Inter", "Segoe UI", Arial, sans-serif';
  const thY = y + 14;
  ctx.fillText("No", colX.no, thY);
  ctx.fillText("Aktivitas", colX.akt, thY);
  ctx.fillText("Produk", colX.prod, thY);
  ctx.fillText("Tanggal", colX.tgl, thY);
  ctx.fillText("Jam", colX.jam, thY);
  ctx.textAlign = "right";
  ctx.fillText("Harga", colX.hrg, thY);
  ctx.textAlign = "left";

  y += 48;
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();

  // --- TABLE ROWS ---
  const maxRows = Math.min(d.rows.length, 12);
  for (let i = 0; i < maxRows; i++) {
    const r = d.rows[i];
    const ry = y + 16;
    ctx.fillStyle = "#0F172A";
    ctx.font = '500 17px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText(String(i + 1), colX.no + 4, ry);
    ctx.font = '700 17px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText(String(r.aktivitas || "Mini Soccer").slice(0, 18), colX.akt, ry);
    ctx.font = '500 17px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText(String(r.produk || "Singaraja Soccerfield").slice(0, 26), colX.prod, ry);
    ctx.fillText(String(r.tanggal || "-"), colX.tgl, ry);
    ctx.fillText(String(r.jam || "-"), colX.jam, ry);
    ctx.textAlign = "right";
    ctx.font = '700 17px "Consolas", "Courier New", monospace';
    ctx.fillText(formatPlainThousand(r.harga), colX.hrg, ry);
    ctx.textAlign = "left";

    y += 50;
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();
  }

  y += 30;

  // --- NOTES & TERMS ---
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 16px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Keterangan Tambahan:", M, y);
  y += 26;
  ctx.fillStyle = "#334155";
  ctx.font = '500 16px "Inter", "Segoe UI", Arial, sans-serif';
  const noteLines = wrapCanvasTextLines(ctx, d.note || "-", CW);
  for (const nl of noteLines) {
    ctx.fillText(nl, M, y);
    y += 24;
  }

  y += 8;
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 16px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("**Syarat & Ketentuan:", M, y);
  y += 26;
  ctx.fillStyle = "#334155";
  ctx.font = '500 15.5px "Inter", "Segoe UI", Arial, sans-serif';
  const termLines = wrapCanvasTextLines(ctx, d.terms || "-", CW);
  for (const tl of termLines) {
    ctx.fillText(tl, M, y);
    y += 23;
  }

  y += 24;

  // --- RIGHT TOTALS BLOCK ---
  const totXLeft = W / 2 + 10;
  const totXRight = W - M - 4;
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(totXLeft, y); ctx.lineTo(W - M, y); ctx.stroke();
  y += 18;

  const drawSummaryRow = (label, valStr, isBold = false, valColor = "#0F172A") => {
    ctx.fillStyle = isBold ? "#0F172A" : "#475569";
    ctx.font = `${isBold ? 700 : 500} 18px "Inter", "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(label, totXLeft, y);
    ctx.fillStyle = valColor;
    ctx.font = `${isBold ? 800 : 600} 18px "Consolas", "Courier New", monospace`;
    ctx.textAlign = "right";
    ctx.fillText(valStr, totXRight, y);
    ctx.textAlign = "left";
    y += 40;
  };

  drawSummaryRow("Sub Total", `Rp ${formatPlainThousand(d.subTotal)}`, true);
  drawSummaryRow("Jasa Tambahan", d.extraFee > 0 ? `Rp ${formatPlainThousand(d.extraFee)}` : "0");
  drawSummaryRow("DP", d.dpAmt > 0 ? `Rp ${formatPlainThousand(d.dpAmt)}` : "0");
  drawSummaryRow("Biaya Layanan", d.serviceFee > 0 ? `Rp ${formatPlainThousand(d.serviceFee)}` : "0");

  ctx.fillStyle = "#475569";
  ctx.font = '500 18px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Metode Pembayaran", totXLeft, y);
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 18px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = "right";
  ctx.fillText(d.method || "-", totXRight, y);
  ctx.textAlign = "left";
  y += 38;

  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(totXLeft, y); ctx.lineTo(W - M, y); ctx.stroke();
  y += 20;

  const finalLabel = d.dpAmt > 0 && d.status !== "LUNAS" ? "Sisa Pembayaran" : "Total Pembayaran";
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 22px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(finalLabel, totXLeft, y);
  ctx.fillStyle = "#059669";
  ctx.font = '800 22px "Consolas", "Courier New", monospace';
  ctx.textAlign = "right";
  ctx.fillText(`Rp ${formatPlainThousand(d.totalPay)}`, totXRight, y);
  ctx.textAlign = "left";

  // --- DOTTED FOOTER ---
  const footY = Math.max(y + 84, H - 420);
  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, footY); ctx.lineTo(W - M, footY); ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#64748B";
  ctx.font = 'italic 16px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(
    "Catatan: Ini adalah tanda terima yang dihasilkan sistem dan tidak memerlukan tanda tangan fisik.",
    W / 2,
    footY + 26
  );
  ctx.textAlign = "left";
}

function buildPdfBlobFromJpegBytes(jpgBytes, imgW, imgH) {
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const pushStr = (s) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBin = (u8) => {
    chunks.push(u8);
    offset += u8.length;
  };

  const offsets = [0];
  pushStr("%PDF-1.4\n");
  pushBin(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

  const startObj = (id) => {
    offsets[id] = offset;
    pushStr(`${id} 0 obj\n`);
  };

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  startObj(3);
  pushStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n");

  startObj(4);
  pushStr(`<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`);
  pushBin(jpgBytes);
  pushStr("\nendstream\nendobj\n");

  const streamContent = "q\n595.28 0 0 841.89 0 0 cm\n/Im1 Do\nQ\n";
  startObj(5);
  pushStr(`<< /Length ${streamContent.length} >>\nstream\n${streamContent}endstream\nendobj\n`);

  const xrefOffset = offset;
  pushStr("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: "application/pdf" });
}

async function generateInvoicePdfBlobAndFilename() {
  renderInvoiceCanvas();
  const canvas = el.invPreviewCanvas;
  const jpgBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.93));
  const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
  const pdfBlob = buildPdfBlobFromJpegBytes(jpgBytes, canvas.width, canvas.height);
  const d = getInvoiceDataFromForm();
  commitInvoiceNumberUsed(d.invNumber);
  const safeName = String(d.recipient || "Pelanggan").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 30);
  const fileName = `Invoice_${d.invNumber}_${safeName}.pdf`;
  return { pdfBlob, fileName, data: d };
}

function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function handleDownloadInvoicePdf() {
  try {
    const { pdfBlob, fileName } = await generateInvoicePdfBlobAndFilename();
    triggerBlobDownload(pdfBlob, fileName);
    showToast(`📄 PDF ${fileName} berhasil diunduh!`);
  } catch (err) {
    showToast("Gagal membuat PDF: " + (err.message || err));
  }
}

async function handleDownloadInvoicePng() {
  try {
    renderInvoiceCanvas();
    const blob = await new Promise((resolve) => el.invPreviewCanvas.toBlob(resolve, "image/png"));
    const d = getInvoiceDataFromForm();
    commitInvoiceNumberUsed(d.invNumber);
    const safeName = String(d.recipient || "Pelanggan").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 30);
    const fileName = `Invoice_${d.invNumber}_${safeName}.png`;
    triggerBlobDownload(blob, fileName);
    showToast(`🖼️ Gambar ${fileName} berhasil diunduh!`);
  } catch (err) {
    showToast("Gagal mengunduh gambar: " + (err.message || err));
  }
}

async function handleShareInvoicePdf() {
  try {
    const { pdfBlob, fileName, data } = await generateInvoicePdfBlobAndFilename();
    const file = new File([pdfBlob], fileName, { type: "application/pdf" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `Invoice #${data.invNumber} - Singaraja Soccerfield`,
        text: `Invoice #${data.invNumber} untuk Yth. ${data.recipient} (${data.status})`,
        files: [file]
      });
      return;
    }
    triggerBlobDownload(pdfBlob, fileName);
    showToast("Browser tidak mendukung share file langsung — PDF diunduh.");
  } catch (err) {
    if (err && err.name === "AbortError") return;
    showToast("Gagal membagikan PDF: " + (err.message || err));
  }
}

async function handleSendInvoiceWa() {
  try {
    const { pdfBlob, fileName, data } = await generateInvoicePdfBlobAndFilename();
    // 1) Unduh PDF otomatis agar Admin langsung bisa melampirkan file PDF-nya di chat WA!
    triggerBlobDownload(pdfBlob, fileName);

    const rowLines = data.rows.map((r, i) =>
      `${i + 1}. ${r.tanggal} • ${r.jam} WITA — Rp ${formatPlainThousand(r.harga)}`
    ).join("\n");

    const finalLabel = data.dpAmt > 0 && data.status !== "LUNAS" ? "Sisa Pembayaran" : "Total Pembayaran";
    const waMsg =
      `Halo Yth. *${data.recipient}* ⚽\n` +
      `Berikut *Invoice #${data.invNumber}* dari *Singaraja Soccerfield*:\n\n` +
      `📅 Tanggal Transaksi: ${data.txDate}\n` +
      `💳 Status: *${data.status}* (${data.method})\n\n` +
      `*Rincian Jadwal:*\n${rowLines}\n\n` +
      `• Sub Total: Rp ${formatPlainThousand(data.subTotal)}\n` +
      (data.dpAmt > 0 ? `• DP Dibayar: Rp ${formatPlainThousand(data.dpAmt)}\n` : "") +
      `• *${finalLabel}: Rp ${formatPlainThousand(data.totalPay)}*\n\n` +
      `_(File PDF resmi telah disiapkan untuk dilampirkan)_\n` +
      `Harap hadir 15 menit sebelum kick-off. Terima kasih! 🙏`;

    const targetUrl = data.phone
      ? buildWaUrl(data.phone, waMsg)
      : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
    window.open(targetUrl, "_blank", "noopener");
    showToast("📄 PDF terunduh & chat WhatsApp dibuka — tinggal lampirkan/kirim!");
  } catch (err) {
    showToast("Gagal menyiapkan WhatsApp Invoice: " + (err.message || err));
  }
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
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-action="save-member">Simpan</button>
            <button type="button" class="btn btn-outline btn-sm" data-action="reset-member-pw" title="Reset password member ini">🔑 Reset PW</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

async function handleResetMemberPassword(cardEl, btnEl) {
  const uid = cardEl.dataset.memberUid;
  const displayName = cardEl.querySelector('[data-field="display_name"]')?.value?.trim() || "Member";
  const newPassword = prompt(`Masukkan password baru untuk "${displayName}" (minimal 6 karakter):`);
  if (!newPassword) return;
  if (newPassword.trim().length < 6) {
    showToast("Password baru minimal 6 karakter.");
    return;
  }

  btnEl.disabled = true;
  btnEl.textContent = "...";
  el.adminMembersError.classList.add("hidden");

  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/admin-members`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ op: "reset_password", uid, new_password: newPassword.trim() })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal reset password.");
    showToast(`🔑 Password "${displayName}" berhasil direset! Silakan kirimkan ke WA member.`);
  } catch (err) {
    el.adminMembersError.textContent = err.message || "Gagal reset password.";
    el.adminMembersError.classList.remove("hidden");
  } finally {
    btnEl.disabled = false;
    btnEl.textContent = "🔑 Reset PW";
  }
}

async function handleMemberChangePassword(ev) {
  ev.preventDefault();
  el.memberChangePwError.classList.add("hidden");
  const pw1 = el.memberNewPw.value;
  const pw2 = el.memberNewPwConfirm.value;
  if (pw1.length < 6) {
    el.memberChangePwError.textContent = "Password baru minimal 6 karakter.";
    el.memberChangePwError.classList.remove("hidden");
    return;
  }
  if (pw1 !== pw2) {
    el.memberChangePwError.textContent = "Password baru dan Ulangi Password tidak sama.";
    el.memberChangePwError.classList.remove("hidden");
    return;
  }
  el.btnSaveMemberNewPw.disabled = true;
  el.btnSaveMemberNewPw.textContent = "Menyimpan...";
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/member-profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ new_password: pw1 })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal mengganti password.");
    el.memberChangePwForm.reset();
    el.memberChangePwForm.classList.add("hidden");
    showToast("🔑 Password akun Anda berhasil diganti!");
  } catch (err) {
    el.memberChangePwError.textContent = err.message || "Gagal mengganti password.";
    el.memberChangePwError.classList.remove("hidden");
  } finally {
    el.btnSaveMemberNewPw.disabled = false;
    el.btnSaveMemberNewPw.textContent = "Simpan Password Baru";
  }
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
// PROMO / VOUCHER, CLUB MEMBERSHIP 1 TAHUN & KARTU STEMPEL LOYALTY
// ============================================================================

function computeAppliedPromo(subtotal) {
  const p = state.appliedPromo;
  if (!p) {
    return { applied: false, discountAmount: 0, finalTotal: subtotal, pillText: "", noteText: "", waLabel: "" };
  }
  let discountAmount = 0;
  let pillText = "";
  let waLabel = "";

  if (p.kind === "loyalty") {
    const pct = Number(p.discountPercent || 10);
    discountAmount = Math.round((subtotal * pct) / 100);
    pillText = `🏅 Kartu Stempel (${p.loyaltyPhone}) • Diskon ${pct}% (-${formatRp(discountAmount)})`;
    waLabel = `Reward Kartu Stempel Diskon ${pct}% (HP ${p.loyaltyPhone})`;
  } else if (p.type === "percent") {
    discountAmount = Math.round((subtotal * Number(p.value || 0)) / 100);
    if (Number(p.maxDiscount || 0) > 0 && discountAmount > Number(p.maxDiscount)) {
      discountAmount = Number(p.maxDiscount);
    }
    discountAmount = Math.min(subtotal, discountAmount);
    pillText = `🎟️ ${p.code} • Diskon ${p.value}% (-${formatRp(discountAmount)})`;
    waLabel = `Voucher ${p.code} (Diskon ${p.value}%)`;
  } else if (p.type === "fixed") {
    discountAmount = Math.min(subtotal, Number(p.value || 0));
    pillText = `🎟️ ${p.code} • Potongan ${formatRp(discountAmount)}`;
    waLabel = `Voucher ${p.code} (Potongan ${formatRp(discountAmount)})`;
  } else {
    pillText = `🎟️ ${p.code} • ${p.customBenefit || p.label}`;
    waLabel = `Voucher ${p.code} (${p.customBenefit || p.label})`;
  }

  const finalTotal = Math.max(0, subtotal - discountAmount);
  return {
    applied: true,
    discountAmount,
    finalTotal,
    pillText,
    noteText: discountAmount > 0 ? `Hemat ${formatRp(discountAmount)} dengan promo!` : `Benefit aktif: ${p.customBenefit || p.label}`,
    waLabel
  };
}

async function handleApplyCartVoucher() {
  el.cartPromoError.classList.add("hidden");
  const code = (el.cartVoucherInput.value || "").trim().toUpperCase();
  if (!code) {
    el.cartPromoError.textContent = "Masukkan kode promo / voucher terlebih dahulu.";
    el.cartPromoError.classList.remove("hidden");
    return;
  }
  const items = getSortedCartItems();
  const subtotal = items.reduce((s, it) => s + it.price, 0);

  el.btnApplyVoucher.disabled = true;
  el.btnApplyVoucher.textContent = "Cek...";
  try {
    const resp = await fetch(`${getVercelApiBase()}/api/vouchers?action=validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || "Kode voucher tidak valid.");
    }
    const v = data.voucher;
    state.appliedPromo = {
      kind: "voucher",
      code: v.code,
      label: v.title,
      type: v.type,
      value: v.value,
      customBenefit: v.custom_benefit || v.benefit_text || ""
    };
    el.cartVoucherInput.value = "";
    renderCartModalBody();
    showToast(`🎟️ Promo ${v.code} berhasil diterapkan!`);
  } catch (err) {
    el.cartPromoError.textContent = err.message || "Gagal memvalidasi voucher.";
    el.cartPromoError.classList.remove("hidden");
  } finally {
    el.btnApplyVoucher.disabled = false;
    el.btnApplyVoucher.textContent = "Pakai";
  }
}

// --- KARTU STEMPEL PELANGGAN (NO HP + PIN) ---
function openLoyaltyModal() {
  el.loyaltyCheckError.classList.add("hidden");
  el.loyaltyCheckForm.classList.remove("hidden");
  el.loyaltyCardResult.classList.add("hidden");
  if (state.memberUser && state.memberUser.phone && state.memberUser.phone !== "-") {
    el.loyaltyPhoneInput.value = state.memberUser.phone;
  }
  el.loyaltyPinInput.value = "";
  el.loyaltyModal.classList.remove("hidden");
}

function closeLoyaltyModal() {
  el.loyaltyModal.classList.add("hidden");
}

function renderCustomerLoyaltyCard(card) {
  state.checkedLoyaltyCard = card;
  el.loyaltyCheckForm.classList.add("hidden");
  el.loyaltyCardResult.classList.remove("hidden");

  el.lcOwnerName.textContent = card.name || "Pelanggan";
  el.lcOwnerPhone.textContent = `📱 ${card.phone}`;
  el.lcRewardBadge.textContent = `Reward Diskon ${card.reward_discount_percent || 10}%`;

  const target = Math.max(2, Number(card.target_stamps || 5));
  const filled = Math.min(target, Number(card.stamps || 0));
  const circles = [];
  for (let i = 1; i <= target; i++) {
    const isF = i <= filled;
    circles.push(`<div class="stamp-circle ${isF ? "is-filled" : ""}">${isF ? "⚽" : i}</div>`);
  }
  el.lcStampGrid.innerHTML = circles.join("");
  el.lcProgressText.textContent = `${filled} / ${target} Stempel`;
  el.lcLifetimeText.textContent = `Total: ${card.total_stamps_lifetime || filled} stempel`;

  const hasReward = Number(card.rewards_available || 0) > 0;
  if (hasReward) {
    el.lcRewardReadyBox.innerHTML = `🎁 Selamat! Anda memiliki <strong>${card.rewards_available}x Reward Diskon ${card.reward_discount_percent || 10}%</strong> yang siap dipakai saat booking.`;
    el.lcRewardReadyBox.classList.remove("hidden");
    el.btnClaimLoyaltyDiscount.classList.remove("hidden");
  } else {
    el.lcRewardReadyBox.classList.add("hidden");
    el.btnClaimLoyaltyDiscount.classList.add("hidden");
  }
}

async function handleCheckLoyaltySubmit(ev) {
  ev.preventDefault();
  el.loyaltyCheckError.classList.add("hidden");
  el.btnSubmitLoyaltyCheck.disabled = true;
  el.btnSubmitLoyaltyCheck.textContent = "Memeriksa...";
  try {
    const resp = await fetch(`${getVercelApiBase()}/api/loyalty?action=check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: el.loyaltyPhoneInput.value.trim(),
        pin: el.loyaltyPinInput.value.trim()
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || "Gagal membuka kartu stempel.");
    }
    renderCustomerLoyaltyCard(data.card);
  } catch (err) {
    el.loyaltyCheckError.textContent = err.message || "Gagal mengecek kartu stempel.";
    el.loyaltyCheckError.classList.remove("hidden");
  } finally {
    el.btnSubmitLoyaltyCheck.disabled = false;
    el.btnSubmitLoyaltyCheck.textContent = "Cek Kartu Stempel";
  }
}

function handleClaimLoyaltyToCart() {
  const card = state.checkedLoyaltyCard;
  if (!card || Number(card.rewards_available || 0) <= 0) return;
  state.appliedPromo = {
    kind: "loyalty",
    code: "LOYALTY10",
    label: `Diskon ${card.reward_discount_percent || 10}% Kartu Stempel`,
    discountPercent: card.reward_discount_percent || 10,
    loyaltyPhone: card.phone,
    loyaltyPin: (el.loyaltyPinInput?.value || "").trim()
  };
  closeLoyaltyModal();
  if (state.bookingCart.size > 0) {
    openCartModal("confirm");
    showToast(`🎁 Diskon ${card.reward_discount_percent || 10}% Kartu Stempel diterapkan di keranjang!`);
  } else {
    setActiveView("schedule");
    showToast(`🎁 Diskon ${card.reward_discount_percent || 10}% aktif! Silakan pilih jadwal Anda.`);
  }
}

// --- ADMIN: PROMO / VOUCHER ---
function syncVoucherTypeFields() {
  const t = el.vType.value;
  el.vValueWrap.classList.toggle("hidden", t === "custom");
  el.vCustomWrap.classList.toggle("hidden", t !== "custom");
  if (t === "percent") {
    el.vValueLabel.textContent = "Nilai Diskon (%) *";
    el.vValue.placeholder = "Contoh: 10";
  } else if (t === "fixed") {
    el.vValueLabel.textContent = "Potongan Harga (Rp) *";
    el.vValue.placeholder = "Contoh: 50000";
  }
}

function openAdminVouchersModal() {
  if (!state.adminUser) return;
  el.adminVouchersError.classList.add("hidden");
  syncVoucherTypeFields();
  el.adminVouchersModal.classList.remove("hidden");
  loadAdminVouchers();
}

async function loadAdminVouchers() {
  el.adminVouchersList.innerHTML = `<div class="loading-box">⏳ Memuat daftar promo...</div>`;
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/vouchers`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memuat voucher.");
    state.adminVouchers = data.vouchers || [];
    renderAdminVouchersList();
  } catch (err) {
    el.adminVouchersError.textContent = err.message;
    el.adminVouchersError.classList.remove("hidden");
    el.adminVouchersList.innerHTML = "";
  }
}

function renderAdminVouchersList() {
  el.adminVouchersSummary.textContent = `${state.adminVouchers.length} promo/voucher terdaftar`;
  if (!state.adminVouchers.length) {
    el.adminVouchersList.innerHTML = `<div class="loading-box">Belum ada promo/voucher. Buat di form atas.</div>`;
    return;
  }
  el.adminVouchersList.innerHTML = state.adminVouchers.map((v) => {
    const desc = v.type === "percent"
      ? `Diskon ${v.value}%`
      : v.type === "fixed"
        ? `Potongan ${formatRp(v.value)}`
        : (v.custom_benefit || "Promo Khusus");
    return `
      <div class="am-card ${v.active ? "is-special" : ""}" data-voucher-code="${escapeHtml(v.code)}">
        <div class="am-head">
          <div>
            <strong>🎟️ ${escapeHtml(v.code)}</strong> — ${escapeHtml(v.title || "")}
            <div class="muted">${escapeHtml(desc)}${v.min_spend ? ` • Min ${formatRp(v.min_spend)}` : ""}${v.valid_until ? ` • s.d. ${v.valid_until}` : ""}${v.max_uses ? ` • Pakai: ${v.used_count || 0}/${v.max_uses}` : ""}</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="btn btn-outline btn-sm" data-v-action="toggle" data-v-active="${v.active ? "0" : "1"}">${v.active ? "Nonaktifkan" : "Aktifkan"}</button>
            <button type="button" class="btn btn-danger btn-sm" data-v-action="delete">Hapus</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

async function handleSaveVoucher(ev) {
  ev.preventDefault();
  el.adminVouchersError.classList.add("hidden");
  el.btnSaveVoucher.disabled = true;
  el.btnSaveVoucher.textContent = "Menyimpan...";
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/vouchers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        op: "upsert",
        code: el.vCode.value.trim().toUpperCase(),
        title: el.vTitle.value.trim(),
        type: el.vType.value,
        value: Number(el.vValue.value || 0),
        custom_benefit: el.vCustomBenefit.value.trim(),
        min_spend: Number(el.vMinSpend.value || 0),
        valid_until: el.vValidUntil.value || "",
        max_uses: Number(el.vMaxUses.value || 0),
        active: true
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal menyimpan voucher.");
    el.voucherCreateForm.reset();
    syncVoucherTypeFields();
    await loadAdminVouchers();
    showToast(`🎟️ Voucher ${data.voucher.code} berhasil disimpan!`);
  } catch (err) {
    el.adminVouchersError.textContent = err.message;
    el.adminVouchersError.classList.remove("hidden");
  } finally {
    el.btnSaveVoucher.disabled = false;
    el.btnSaveVoucher.textContent = "+ Simpan Promo / Voucher";
  }
}

// --- ADMIN: CLUB MEMBERSHIP 1 TAHUN + HAPUS TANGGAL TERTENTU ---
function openAdminClubsModal() {
  if (!state.adminUser) return;
  el.adminClubsError.classList.add("hidden");
  el.clubDatesPanel.classList.add("hidden");
  if (!el.cStartDate.value) el.cStartDate.value = getTodayWitaStr();
  el.adminClubsModal.classList.remove("hidden");
  loadAdminClubs();
}

async function loadAdminClubs() {
  el.adminClubsList.innerHTML = `<div class="loading-box">⏳ Memuat daftar Club Membership...</div>`;
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/club-memberships`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memuat club.");
    state.adminClubs = data.clubs || [];
    renderAdminClubsList();
  } catch (err) {
    el.adminClubsError.textContent = err.message;
    el.adminClubsError.classList.remove("hidden");
    el.adminClubsList.innerHTML = "";
  }
}

function renderAdminClubsList() {
  el.adminClubsSummary.textContent = `${state.adminClubs.length} Club Membership aktif`;
  if (!state.adminClubs.length) {
    el.adminClubsList.innerHTML = `<div class="loading-box">Belum ada Club Membership 1 tahun. Buat kontrak baru di atas.</div>`;
    return;
  }
  el.adminClubsList.innerHTML = state.adminClubs.map((c) => {
    const endH = c.start_hour + Number(c.duration || 1);
    const jamText = `${pad2(c.start_hour)}:00 - ${endH === 24 ? "00:00" : pad2(endH) + ":00"}`;
    return `
      <div class="am-card is-special" data-club-id="${escapeHtml(c.id)}">
        <div class="am-head">
          <div>
            <strong>🏆 ${escapeHtml(c.club_name)}</strong> ${c.phone ? `<span class="muted">(${escapeHtml(c.phone)})</span>` : ""}
            <div class="muted">Setiap <strong>${escapeHtml(c.day_name || "")}</strong> • ${jamText} WITA • ${c.start_date} s.d. ${c.end_date} • <strong>${c.active_slots_count || 0} slot aktif</strong></div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-c-action="dates">📅 Kelola Tanggal</button>
            <button type="button" class="btn btn-danger btn-sm" data-c-action="delete">Hapus Kontrak</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

async function handleCreateClub(ev) {
  ev.preventDefault();
  el.adminClubsError.classList.add("hidden");
  el.btnCreateClub.disabled = true;
  el.btnCreateClub.textContent = "⏳ Mengunci jadwal 1 tahun...";
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/club-memberships`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        op: "create",
        club_name: el.cName.value.trim(),
        phone: el.cPhone.value.trim(),
        day_of_week: Number(el.cDayOfWeek.value),
        start_hour: Number(el.cStartHour.value),
        duration: Number(el.cDuration.value),
        start_date: el.cStartDate.value,
        weeks: Number(el.cWeeks.value),
        gosport_status: el.cGosportStatus.value
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal membuat Club Membership.");
    el.clubCreateForm.reset();
    el.cStartDate.value = getTodayWitaStr();
    await loadAdminClubs();
    const skippedCount = (data.skipped_slots || []).length;
    showToast(
      `🏆 Club "${data.club.club_name}" berhasil dikunci (${data.created_count} slot` +
      (skippedCount ? `, ${skippedCount} bentrok dilewati` : "") + `)!"`
    );
  } catch (err) {
    el.adminClubsError.textContent = err.message;
    el.adminClubsError.classList.remove("hidden");
  } finally {
    el.btnCreateClub.disabled = false;
    el.btnCreateClub.textContent = "🏆 Kunci Jadwal Club 1 Tahun";
  }
}

async function openClubDates(clubId) {
  state.activeClubId = clubId;
  el.clubDatesPanel.classList.remove("hidden");
  el.clubDatesList.innerHTML = `<div class="muted">Memuat semua tanggal...</div>`;
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/club-memberships?club_id=${encodeURIComponent(clubId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memuat tanggal club.");

    const byDate = new Map();
    for (const s of data.slots || []) {
      if (!byDate.has(s.date)) byDate.set(s.date, []);
      byDate.get(s.date).push(s.time);
    }
    el.clubDatesTitle.textContent = `📅 ${data.club.club_name} (${byDate.size} tanggal tersisa)`;
    if (!byDate.size) {
      el.clubDatesList.innerHTML = `<div class="muted">Tidak ada tanggal aktif tersisa.</div>`;
      return;
    }
    el.clubDatesList.innerHTML = [...byDate.entries()].map(([dStr, times]) => `
      <div class="club-date-pill">
        <div>
          <strong>${formatDateLong(dStr)}</strong>
          <div class="muted">${times.join(", ")}</div>
        </div>
        <button type="button" class="btn btn-danger btn-sm" data-remove-club-date="${dStr}">Hapus</button>
      </div>
    `).join("");
  } catch (err) {
    el.clubDatesList.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

// --- ADMIN: KARTU STEMPEL / LOYALTY ---
function openAdminLoyaltyModal() {
  if (!state.adminUser) return;
  el.adminLoyaltyError.classList.add("hidden");
  el.adminLoyaltyModal.classList.remove("hidden");
  loadAdminLoyaltyCards();
}

async function loadAdminLoyaltyCards() {
  el.adminLoyaltyList.innerHTML = `<div class="loading-box">⏳ Memuat kartu stempel...</div>`;
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/loyalty`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memuat kartu stempel.");
    state.adminLoyaltyCards = data.cards || [];
    renderAdminLoyaltyList();
  } catch (err) {
    el.adminLoyaltyError.textContent = err.message;
    el.adminLoyaltyError.classList.remove("hidden");
    el.adminLoyaltyList.innerHTML = "";
  }
}

function renderAdminLoyaltyList() {
  const q = (el.adminLoyaltySearch?.value || "").trim().toLowerCase();
  const total = state.adminLoyaltyCards.length;
  el.adminLoyaltySummary.textContent = `${total} Kartu Stempel terdaftar • Reward Diskon 10%`;
  const filtered = state.adminLoyaltyCards.filter((c) => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q));
  if (!filtered.length) {
    el.adminLoyaltyList.innerHTML = `<div class="loading-box">${total === 0 ? "Belum ada kartu stempel. Buat di form atas." : "Tidak ditemukan."}</div>`;
    return;
  }
  el.adminLoyaltyList.innerHTML = filtered.map((c) => `
    <div class="am-card ${c.rewards_available > 0 ? "is-special" : ""}" data-loyalty-phone="${escapeHtml(c.phone)}">
      <div class="am-head">
        <div>
          <strong>🏅 ${escapeHtml(c.name)}</strong> <span class="muted">(${escapeHtml(c.phone)})</span>
          <div class="muted">Stempel: <strong>${c.stamps} / ${c.target_stamps}</strong> • Reward Diskon ${c.reward_discount_percent || 10}% Siap: <strong>${c.rewards_available}x</strong> (Sudah dipakai: ${c.rewards_redeemed}x)</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" data-l-action="plus">+1 Stempel</button>
          <button type="button" class="btn btn-outline btn-sm" data-l-action="minus">-1</button>
          ${c.rewards_available > 0 ? `<button type="button" class="btn btn-special-book btn-sm" data-l-action="redeem">🎁 Redeem 10%</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" data-l-action="pin">Ubah PIN</button>
          <button type="button" class="btn btn-danger btn-sm" data-l-action="delete">Hapus</button>
        </div>
      </div>
    </div>
  `).join("");
}

async function handleCreateLoyaltyCard(ev) {
  ev.preventDefault();
  el.adminLoyaltyError.classList.add("hidden");
  el.btnCreateLoyaltyCard.disabled = true;
  el.btnCreateLoyaltyCard.textContent = "Menyimpan...";
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/loyalty`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        op: "create",
        phone: el.lPhone.value.trim(),
        name: el.lName.value.trim(),
        pin: el.lPin.value.trim(),
        target_stamps: Number(el.lTarget.value || 5),
        reward_discount_percent: 10
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal menyimpan kartu stempel.");
    el.loyaltyCreateForm.reset();
    el.lTarget.value = "5";
    await loadAdminLoyaltyCards();
    showToast(`🏅 Kartu Stempel "${data.card.name}" (${data.card.phone}) disimpan!`);
  } catch (err) {
    el.adminLoyaltyError.textContent = err.message;
    el.adminLoyaltyError.classList.remove("hidden");
  } finally {
    el.btnCreateLoyaltyCard.disabled = false;
    el.btnCreateLoyaltyCard.textContent = "+ Buat / Update Kartu Stempel";
  }
}

// ============================================================================
// TOMBOL LOGIN TERPADU, PENCARIAN & EXPORT CSV
// ============================================================================

async function handleAdminAuthClick() {
  // Jika belum login Admin / Kasir -> buka modal Login terpadu (atau Profil Member jika sudah login Member)
  if (!isStaffLoggedIn()) {
    openMemberModal("login");
    return;
  }

  // Jika sedang login Admin atau Kasir -> langsung keluar ke tampilan pelanggan seketika
  const wasKasir = Boolean(state.kasirUser) && !state.adminUser;
  state.adminUser = null;
  state.kasirUser = null;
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
    showToast(wasKasir ? "Berhasil keluar dari Mode Kasir." : "Berhasil keluar dari Mode Admin.");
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
// FOTO GOOGLE DRIVE PRIVAT (?foto=TOKEN & ADMIN MANAGER)
// ============================================================================

function buildPrivatePhotoUrl(token) {
  return `https://singarajasoccerfield.my.id/?foto=${encodeURIComponent(token)}`;
}

function stopPrivatePhotoPolling() {
  if (state.privatePhotoPollTimer) {
    clearInterval(state.privatePhotoPollTimer);
    state.privatePhotoPollTimer = null;
  }
}

function openPrivatePhotoPage(token) {
  if (!el.privatePhotoView) return;
  state.privatePhotoToken = token;
  state.ppGalleryLoadedToken = null;
  state.ppGalleryNextPage = null;
  state.ppGalleryFiles = [];
  state.ppSelfieMatches = null;
  const card = el.privatePhotoView.querySelector(".private-photo-card");
  if (card) card.classList.remove("has-gallery");
  if (el.ppGalleryGrid) el.ppGalleryGrid.innerHTML = "";
  if (el.ppSelfieBar) el.ppSelfieBar.classList.add("hidden");
  if (el.ppGalleryStatus) el.ppGalleryStatus.classList.add("hidden");
  if (el.btnPpLoadMore) el.btnPpLoadMore.classList.add("hidden");

  el.privatePhotoView.classList.remove("hidden");
  el.ppLoadingState.classList.remove("hidden");
  el.ppErrorState.classList.add("hidden");
  el.ppContentState.classList.add("hidden");
  document.body.style.overflow = "hidden";

  stopPrivatePhotoPolling();
  fetchPrivatePhotoSession(token, true);
  state.privatePhotoPollTimer = setInterval(() => {
    if (state.privatePhotoToken === token && !document.hidden) {
      fetchPrivatePhotoSession(token, false);
    }
  }, 7000);
}

function closePrivatePhotoPage() {
  stopPrivatePhotoPolling();
  closeLutEditor();
  state.privatePhotoToken = null;
  state.ppGalleryLoadedToken = null;
  state.ppSelfieMatches = null;
  if (el.privatePhotoView) el.privatePhotoView.classList.add("hidden");
  document.body.style.overflow = "";
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete("foto");
    window.history.replaceState({}, "", u.pathname + u.search + u.hash);
  } catch {}
  ensureAppDataBooted();
}

async function fetchPrivatePhotoSession(token, isInitial = false) {
  try {
    const resp = await fetch(`${getVercelApiBase()}/api/photo-sessions?token=${encodeURIComponent(token)}`, {
      cache: "no-store"
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok || !data.session) {
      if (isInitial || resp.status === 404 || resp.status === 400) {
        stopPrivatePhotoPolling();
        el.ppLoadingState.classList.add("hidden");
        el.ppContentState.classList.add("hidden");
        el.ppErrorState.classList.remove("hidden");
        el.ppErrorMsg.textContent = data.error || "Link foto tidak ditemukan atau sudah dihapus oleh Admin.";
      }
      return;
    }
    renderPrivatePhotoSession(data.session);
  } catch {
    if (isInitial) {
      el.ppLoadingState.classList.add("hidden");
      el.ppContentState.classList.add("hidden");
      el.ppErrorState.classList.remove("hidden");
      el.ppErrorMsg.textContent = "Koneksi sedang bermasalah. Coba muat ulang halaman ini sebentar lagi.";
    }
  }
}

function renderPrivatePhotoSession(s) {
  el.ppLoadingState.classList.add("hidden");
  el.ppErrorState.classList.add("hidden");
  el.ppContentState.classList.remove("hidden");

  el.ppDate.textContent = s.date ? formatDateLong(s.date) : "-";
  el.ppTime.textContent = `🕒 Jam Main: ${s.time_range || "-"} WITA`;
  if (s.customer_name) {
    el.ppCustomer.textContent = `Tim / Pemesan: ${s.customer_name}`;
    el.ppCustomer.classList.remove("hidden");
  } else {
    el.ppCustomer.classList.add("hidden");
  }

  const isReady = s.status === "ready" && Number(s.progress) >= 100 && Boolean(s.drive_url);
  if (isReady) {
    stopPrivatePhotoPolling();
    el.ppUploadingBox.classList.add("hidden");
    el.ppReadyBox.classList.remove("hidden");
    const countInfo = s.total_files > 0
      ? `Total ${s.total_files} file foto/video pertandingan Anda sudah 100% lengkap di Google Drive.`
      : "Seluruh foto pertandingan Anda sudah 100% lengkap di Google Drive.";
    el.ppReadySub.textContent = countInfo;
    el.btnOpenPrivateDrive.href = s.drive_url;
    if (state.ppGalleryLoadedToken !== s.token) {
      state.ppGalleryLoadedToken = s.token;
      loadPrivatePhotoGallery(s.token, false);
    }
  } else {
    const pct = Math.max(0, Math.min(99, Math.round(Number(s.progress || 0))));
    el.ppReadyBox.classList.add("hidden");
    el.ppUploadingBox.classList.remove("hidden");
    el.ppPercent.textContent = `${pct}%`;
    el.ppBarFill.style.width = `${Math.max(4, pct)}%`;
    if (s.note) {
      el.ppFileCount.textContent = s.note;
    } else if (s.total_files > 0 && s.uploaded_count > 0) {
      el.ppFileCount.textContent = `${s.uploaded_count} / ${s.total_files} file sedang terupload ke Google Drive...`;
    } else if (s.uploaded_count > 0) {
      el.ppFileCount.textContent = `${s.uploaded_count} file terdeteksi sedang diupload ke Google Drive...`;
    } else if (pct > 0) {
      el.ppFileCount.textContent = `Proses upload Google Drive berjalan (${pct}%)...`;
    } else {
      el.ppFileCount.textContent = "Fotografer sedang menyiapkan & mengupload foto ke Google Drive...";
    }
    el.btnOpenPrivateDrive.href = "#";
  }
}

async function loadPrivatePhotoGallery(token, append = false) {
  if (!el.ppGalleryGrid || !el.ppGalleryStatus) return;
  if (!append) {
    state.ppGalleryFiles = [];
    state.ppGalleryNextPage = null;
    el.ppGalleryGrid.innerHTML = "";
    el.ppGalleryStatus.textContent = "Memuat pratinjau foto dari folder Google Drive Anda...";
    el.ppGalleryStatus.classList.remove("hidden");
  } else if (el.btnPpLoadMore) {
    el.btnPpLoadMore.disabled = true;
    el.btnPpLoadMore.textContent = "Memuat foto...";
  }

  try {
    let url = `${getVercelApiBase()}/api/photo-sessions?token=${encodeURIComponent(token)}&action=list_files`;
    if (append && state.ppGalleryNextPage) {
      url += `&pageToken=${encodeURIComponent(state.ppGalleryNextPage)}`;
    }
    const resp = await fetch(url, { cache: "no-store" });
    const data = await resp.json().catch(() => ({}));

    if (!resp.ok || !data.ok) {
      if (data.needs_api_key) {
        el.ppGalleryStatus.textContent =
          "Galeri langsung dari Drive aktif begitu Google Drive API Key dipasang di Vercel. Sementara itu, klik 'Klik Untuk Membuka Semua Foto & Slomo' di atas atau tombol '📁 Foto HP' untuk langsung pakai Editor LUT!";
      } else {
        el.ppGalleryStatus.textContent = data.error || "Gagal memuat pratinjau folder Drive. Anda tetap bisa membuka folder langsung di tombol atas atau pilih '📁 Foto HP'.";
      }
      el.ppGalleryStatus.classList.remove("hidden");
      if (el.btnPpLoadMore) el.btnPpLoadMore.classList.add("hidden");
      return;
    }

    const newFiles = data.files || [];
    state.ppGalleryFiles = append ? state.ppGalleryFiles.concat(newFiles) : newFiles;
    state.ppGalleryNextPage = data.nextPageToken || null;

    const card = el.privatePhotoView?.querySelector(".private-photo-card");
    if (state.ppGalleryFiles.length > 0) {
      el.ppGalleryStatus.classList.add("hidden");
      if (card) card.classList.add("has-gallery");
      renderPrivatePhotoGallery();
    } else {
      el.ppGalleryStatus.textContent = "Belum ada file foto (JPG/PNG) di dalam folder ini. Klik 'Klik Untuk Membuka Semua Foto & Slomo' di atas untuk melihat seluruh isi folder (termasuk video slomo).";
      el.ppGalleryStatus.classList.remove("hidden");
    }

    if (el.btnPpLoadMore) {
      el.btnPpLoadMore.disabled = false;
      el.btnPpLoadMore.textContent = "Muat Foto Lainnya ↓";
      el.btnPpLoadMore.classList.toggle("hidden", !state.ppGalleryNextPage);
    }
  } catch {
    el.ppGalleryStatus.textContent = "Koneksi lambat saat memuat pratinjau. Gunakan tombol Google Drive di atas atau '📁 Foto HP'.";
    el.ppGalleryStatus.classList.remove("hidden");
  }
}

function renderPrivatePhotoGallery() {
  if (!el.ppGalleryGrid) return;
  const matches = state.ppSelfieMatches;
  let list = state.ppGalleryFiles;
  if (matches instanceof Map) {
    list = state.ppGalleryFiles
      .filter((f) => matches.has(f.id))
      .sort((a, b) => (matches.get(b.id) || 0) - (matches.get(a.id) || 0));
    if (el.btnPpLoadMore) el.btnPpLoadMore.classList.add("hidden");
    if (!list.length) {
      el.ppGalleryGrid.innerHTML = `<div class="pp-gallery-status" style="grid-column:1/-1;">Tidak ditemukan foto yang cocok dengan selfie ini. Coba foto wajah lebih terang &amp; menghadap depan, atau klik "✕ Semua".</div>`;
      return;
    }
  } else if (el.btnPpLoadMore) {
    el.btnPpLoadMore.classList.toggle("hidden", !state.ppGalleryNextPage);
  }

  el.ppGalleryGrid.innerHTML = list.map((f) => {
    const pct = matches instanceof Map ? matches.get(f.id) : null;
    return `
      <button type="button" class="pp-photo-tile" data-drive-file-id="${escapeHtml(f.id)}" data-drive-file-sig="${escapeHtml(f.sig || "")}" data-drive-file-name="${escapeHtml(f.name)}" title="Edit LUT: ${escapeHtml(f.name)}">
        <img src="${escapeHtml(f.thumb)}" alt="${escapeHtml(f.name)}" loading="lazy" referrerpolicy="no-referrer" />
        ${pct ? `<span class="pp-match-badge">✓ ${pct}%</span>` : ""}
        <span class="pp-photo-tile-badge">🎨 LUT</span>
      </button>
    `;
  }).join("");
}

// ============================================================================
// PENCARIAN FOTO WAJAH SELFIE AI (100% LOKAL DI BROWSER — 0 MB KUOTA VERCEL!)
// ============================================================================

const FACE_API_CDN = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/dist/face-api.js";
const FACE_API_MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model";
let _faceApiReadyPromise = null;

function ensureFaceApiLoaded() {
  if (_faceApiReadyPromise) return _faceApiReadyPromise;
  _faceApiReadyPromise = (async () => {
    if (!window.faceapi) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = FACE_API_CDN;
        s.async = true;
        s.onload = resolve;
        s.onerror = () => reject(new Error("Gagal memuat library AI Wajah dari CDN."));
        document.head.appendChild(s);
      });
    }
    const fa = window.faceapi;
    if (!fa) throw new Error("AI Pengenal Wajah tidak tersedia di browser ini.");
    await Promise.all([
      fa.nets.tinyFaceDetector.loadFromUri(FACE_API_MODEL_URL),
      fa.nets.faceLandmark68TinyNet.loadFromUri(FACE_API_MODEL_URL),
      fa.nets.faceRecognitionNet.loadFromUri(FACE_API_MODEL_URL)
    ]);
    return fa;
  })().catch((err) => {
    _faceApiReadyPromise = null;
    throw err;
  });
  return _faceApiReadyPromise;
}

function encodeDescriptorInt8(desc) {
  const bytes = new Uint8Array(128);
  for (let i = 0; i < 128; i++) {
    const q = Math.max(-127, Math.min(127, Math.round((desc[i] || 0) * 250)));
    bytes[i] = q & 0xff;
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodeDescriptorInt8(b64) {
  const bin = atob(b64);
  const out = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    const u = bin.charCodeAt(i);
    const s = u > 127 ? u - 256 : u;
    out[i] = s / 250;
  }
  return out;
}

function faceEuclideanDist(a, b) {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function loadCorsImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function clearCustomerSelfieFilter() {
  state.ppSelfieMatches = null;
  if (el.ppSelfieBar) el.ppSelfieBar.classList.add("hidden");
  renderPrivatePhotoGallery();
}

async function handleCustomerSelfieFile(file) {
  const token = state.privatePhotoToken;
  if (!file || !token) return;

  const selfieUrl = URL.createObjectURL(file);
  if (el.ppSelfieThumb) el.ppSelfieThumb.src = selfieUrl;
  if (el.ppSelfieBar) el.ppSelfieBar.classList.remove("hidden");
  if (el.ppSelfieTitle) el.ppSelfieTitle.textContent = "Menyiapkan AI Pengenal Wajah...";
  if (el.ppSelfieSub) el.ppSelfieSub.textContent = "Selfie diproses 100% lokal di HP Anda (tidak dikirim ke server).";
  if (el.ppSelfieProgWrap) el.ppSelfieProgWrap.classList.remove("hidden");
  if (el.ppSelfieProgFill) el.ppSelfieProgFill.style.width = "12%";

  try {
    const fa = await ensureFaceApiLoaded();
    if (el.ppSelfieTitle) el.ppSelfieTitle.textContent = "Mendeteksi wajah pada selfie Anda...";
    if (el.ppSelfieProgFill) el.ppSelfieProgFill.style.width = "30%";

    const selfieImg = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = selfieUrl;
    });

    const detOpts = new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 });
    const selfieDet = await fa.detectSingleFace(selfieImg, detOpts).withFaceLandmarks(true).withFaceDescriptor();
    if (!selfieDet || !selfieDet.descriptor) {
      throw new Error("Wajah tidak terdeteksi di foto selfie. Coba foto wajah lebih jelas & terang.");
    }
    const queryDesc = selfieDet.descriptor;

    // 1) Cek apakah sesi ini sudah memiliki Index Wajah instan (~60 KB, <0.05 detik!)
    if (el.ppSelfieTitle) el.ppSelfieTitle.textContent = "Mencocokkan wajah dengan foto sesi Anda...";
    if (el.ppSelfieProgFill) el.ppSelfieProgFill.style.width = "55%";

    let indexedFaces = state.ppLocalFaceCache[token] || null;
    if (!indexedFaces) {
      const idxResp = await fetch(`${getVercelApiBase()}/api/photo-sessions?token=${encodeURIComponent(token)}&action=face_index`);
      const idxData = await idxResp.json().catch(() => ({}));
      if (idxResp.ok && idxData.ok && idxData.indexed && Array.isArray(idxData.faces) && idxData.faces.length > 0) {
        indexedFaces = idxData.faces;
        state.ppLocalFaceCache[token] = indexedFaces;
      }
    }

    // Pastikan seluruh daftar file sesi (untuk menampilkan foto yg cocok di luar 36 foto pertama) sudah dimuat
    const allResp = await fetch(`${getVercelApiBase()}/api/photo-sessions?token=${encodeURIComponent(token)}&action=list_files&all=1`);
    const allData = await allResp.json().catch(() => ({}));
    if (allResp.ok && allData.ok && Array.isArray(allData.files) && allData.files.length > state.ppGalleryFiles.length) {
      state.ppGalleryFiles = allData.files;
      state.ppGalleryNextPage = allData.nextPageToken || null;
    }

    const THRESHOLD = 0.56;
    const matchMap = new Map();

    if (indexedFaces && indexedFaces.length > 0) {
      // SUPER INSTAN (< 30 ms): cocokkan 128 angka lokal!
      for (const item of indexedFaces) {
        if (!item.id || !item.v) continue;
        const vec = decodeDescriptorInt8(item.v);
        const dist = faceEuclideanDist(queryDesc, vec);
        if (dist <= THRESHOLD) {
          const scorePct = Math.max(60, Math.min(99, Math.round((1 - dist / 0.85) * 100)));
          if (!matchMap.has(item.id) || scorePct > matchMap.get(item.id)) {
            matchMap.set(item.id, scorePct);
          }
        }
      }
      if (el.ppSelfieProgFill) el.ppSelfieProgFill.style.width = "100%";
    } else {
      // Fallback otomatis jika Admin belum klik "Index Wajah": scan thumbnail lh3 langsung dari Google CDN (0 MB Vercel!)
      const scanFiles = state.ppGalleryFiles.slice(0, 180);
      const scannedCache = [];
      const scanOpts = new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.38 });
      state.ppSelfieMatches = matchMap;

      for (let i = 0; i < scanFiles.length; i++) {
        const f = scanFiles[i];
        const pct = Math.round(((i + 1) / Math.max(1, scanFiles.length)) * 100);
        if (el.ppSelfieTitle) el.ppSelfieTitle.textContent = `Memindai foto ${i + 1}/${scanFiles.length} (${matchMap.size} cocok)...`;
        if (el.ppSelfieProgFill) el.ppSelfieProgFill.style.width = `${pct}%`;
        try {
          const im = await loadCorsImage(`https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w480`);
          const dets = await fa.detectAllFaces(im, scanOpts).withFaceLandmarks(true).withFaceDescriptors();
          for (const det of dets) {
            scannedCache.push({ id: f.id, n: f.name, v: encodeDescriptorInt8(det.descriptor) });
            const dist = faceEuclideanDist(queryDesc, det.descriptor);
            if (dist <= THRESHOLD) {
              const scorePct = Math.max(60, Math.min(99, Math.round((1 - dist / 0.85) * 100)));
              if (!matchMap.has(f.id) || scorePct > matchMap.get(f.id)) {
                matchMap.set(f.id, scorePct);
                renderPrivatePhotoGallery();
              }
            }
          }
        } catch {}
      }
      if (scannedCache.length > 0) state.ppLocalFaceCache[token] = scannedCache;
    }

    state.ppSelfieMatches = matchMap;
    renderPrivatePhotoGallery();
    if (el.ppSelfieProgWrap) el.ppSelfieProgWrap.classList.add("hidden");
    if (el.ppSelfieTitle) {
      el.ppSelfieTitle.textContent = matchMap.size > 0
        ? `✨ Ditemukan ${matchMap.size} foto wajah Anda!`
        : "Belum ada foto wajah yang cocok.";
    }
    if (el.ppSelfieSub) {
      el.ppSelfieSub.textContent = matchMap.size > 0
        ? "Diurutkan dari yang paling mirip. Ketuk foto mana saja untuk edit LUT 4K!"
        : "Coba pakai selfie lain yang lebih terang atau klik '✕ Semua'.";
    }
  } catch (err) {
    if (el.ppSelfieProgWrap) el.ppSelfieProgWrap.classList.add("hidden");
    if (el.ppSelfieTitle) el.ppSelfieTitle.textContent = "Pencarian Wajah Gagal";
    if (el.ppSelfieSub) el.ppSelfieSub.textContent = err.message || "Gagal memproses foto selfie.";
  } finally {
    setTimeout(() => URL.revokeObjectURL(selfieUrl), 15000);
  }
}

async function runAdminFaceIndexing(tokenKey, btn) {
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "🧠 Memuat AI...";
  try {
    const fa = await ensureFaceApiLoaded();
    btn.textContent = "🧠 Ambil daftar foto...";
    const listResp = await fetch(`${getVercelApiBase()}/api/photo-sessions?token=${encodeURIComponent(tokenKey)}&action=list_files&all=1`, {
      cache: "no-store"
    });
    const listData = await listResp.json().catch(() => ({}));
    if (!listResp.ok || !listData.ok || !Array.isArray(listData.files)) {
      throw new Error(listData.error || "Gagal membaca daftar foto dari Google Drive.");
    }
    const files = listData.files;
    if (!files.length) throw new Error("Folder belum memiliki file foto.");

    const opts = new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.38 });
    const faces = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      btn.textContent = `🧠 Scan ${i + 1}/${files.length} (${faces.length} wajah)`;
      try {
        const im = await loadCorsImage(`https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w640`);
        const dets = await fa.detectAllFaces(im, opts).withFaceLandmarks(true).withFaceDescriptors();
        for (const det of dets) {
          faces.push({ id: f.id, n: f.name, v: encodeDescriptorInt8(det.descriptor) });
        }
      } catch {}
    }

    btn.textContent = "🧠 Menyimpan index...";
    const idToken = await getCurrentIdToken();
    const saveResp = await fetch(`${getVercelApiBase()}/api/photo-sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({
        op: "save_face_index",
        token: tokenKey,
        total_photos: files.length,
        faces
      })
    });
    const saveData = await saveResp.json().catch(() => ({}));
    if (!saveResp.ok || !saveData.ok) throw new Error(saveData.error || "Gagal menyimpan index wajah.");

    await loadAdminPhotoSessions();
    showToast(`✅ Selesai! ${saveData.total_faces} wajah dari ${files.length} foto terindeks — pelanggan kini bisa Cari Selfie < 1 detik!`);
  } catch (err) {
    showToast(err.message || "Gagal membuat index wajah.");
    btn.disabled = false;
    btn.textContent = origText;
  }
}

// ============================================================================
// STUDIO EDITOR FOTO LUT CLIENT-SIDE (RINGAN DI BROWSER — 0% BEBAN SERVER!)
// ============================================================================

const LUT_PRESET_DEFAULTS = {
  original:   { exp: 0, con: 0, sat: 0, temp: 0, sharp: 0, vig: 0 },
  sss3255:    { exp: 3, con: 8, sat: 4, temp: 0, sharp: 0, vig: 14 },
  skinbright: { exp: 5, con: 6, sat: 2, temp: -3, sharp: 6, vig: 8 },
  backlight:  { exp: 6, con: 8, sat: 4, temp: 2, sharp: 12, vig: 6 },
  champions:  { exp: 3, con: 14, sat: 8, temp: -10, sharp: 10, vig: 22 },
  premier:    { exp: 5, con: 10, sat: 10, temp: 2, sharp: 12, vig: 10 },
  derby:      { exp: -2, con: 20, sat: -4, temp: 4, sharp: 14, vig: 30 },
  emerald:    { exp: 3, con: 12, sat: 8, temp: -4, sharp: 8, vig: 16 },
  floodlight: { exp: 6, con: 14, sat: 6, temp: -14, sharp: 12, vig: 18 },
  retro90:    { exp: 4, con: 6, sat: -8, temp: 14, sharp: 0, vig: 20 },
  night:      { exp: 6, con: 14, sat: 10, temp: -6, sharp: 10, vig: 20 },
  sunset:     { exp: 5, con: 8, sat: 12, temp: 18, sharp: 0, vig: 14 },
  vivid:      { exp: 4, con: 12, sat: 22, temp: 3, sharp: 8, vig: 8 },
  cinema:     { exp: -2, con: 16, sat: -6, temp: 6, sharp: 6, vig: 24 },
  bw:         { exp: 4, con: 20, sat: -40, temp: 0, sharp: 14, vig: 18 }
};

function ensureLutLogoLoaded() {
  if (state.lutEditor.logoImg) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    state.lutEditor.logoImg = img;
    if (state.lutEditor.watermark && state.lutEditor.sourceImg) scheduleLutRender();
  };
  img.src = "./assets/logo-transparent.png";
}

function syncLutControlsToUi() {
  const le = state.lutEditor;
  if (el.slLutExp) { el.slLutExp.value = le.exp; el.valLutExp.textContent = le.exp; }
  if (el.slLutCon) { el.slLutCon.value = le.con; el.valLutCon.textContent = le.con; }
  if (el.slLutSat) { el.slLutSat.value = le.sat; el.valLutSat.textContent = le.sat; }
  if (el.slLutTemp) { el.slLutTemp.value = le.temp; el.valLutTemp.textContent = le.temp; }
  if (el.slLutSharp) { el.slLutSharp.value = le.sharp; el.valLutSharp.textContent = le.sharp; }
  if (el.slLutVig) { el.slLutVig.value = le.vig; el.valLutVig.textContent = le.vig; }
  if (el.chkLutWatermark) el.chkLutWatermark.checked = Boolean(le.watermark);
  if (el.lutPresetStrip) {
    el.lutPresetStrip.querySelectorAll("[data-lut]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.lut === le.preset);
    });
  }
  if (el.lutCropStrip) {
    el.lutCropStrip.querySelectorAll("[data-crop]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.crop === le.crop);
    });
  }
}

function resetLutControls(presetName = "original") {
  const def = LUT_PRESET_DEFAULTS[presetName] || LUT_PRESET_DEFAULTS.original;
  Object.assign(state.lutEditor, {
    preset: presetName,
    exp: def.exp,
    con: def.con,
    sat: def.sat,
    temp: def.temp,
    sharp: def.sharp,
    vig: def.vig
  });
  syncLutControlsToUi();
  scheduleLutRender();
}

function openLutEditorModalShell(titleText, loadingText) {
  if (!el.lutEditorModal) return;
  ensureLutLogoLoaded();
  el.lutEditorModal.classList.remove("hidden");
  el.lutEditorTitle.textContent = titleText || "Edit Warna & LUT Foto";
  el.lutLoadingText.textContent = loadingText || "Memuat foto HD...";
  el.lutLoadingOverlay.classList.remove("hidden");
  state.lutEditor.sourceImg = null;
  state.lutEditor.crop = "orig";
  state.lutEditor.watermark = false;
  resetLutControls("sss3255");
}

function closeLutEditor() {
  if (el.lutEditorModal) el.lutEditorModal.classList.add("hidden");
  state.lutEditor.sourceImg = null;
}

function openLutEditorFromDrive(fileId, fileSig, fileName) {
  const token = state.privatePhotoToken;
  if (!token || !fileId) return;
  state.lutEditor.fileName = fileName || "foto-singaraja.jpg";
  openLutEditorModalShell(`Edit LUT: ${state.lutEditor.fileName}`, "Mengambil foto Ultra-HD 4K dari Google Drive...");

  // HEMAT 100% BANDWIDTH VERCEL: ambil langsung dari CDN Google (lh3, CORS *) -> fallback proxy hanya jika gagal!
  const directUrl = `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w3840`;
  const fallbackUrl = `${getVercelApiBase()}/api/photo-sessions?token=${encodeURIComponent(token)}&action=proxy_image&fileId=${encodeURIComponent(fileId)}&sig=${encodeURIComponent(fileSig || "")}`;

  let triedFallback = false;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.referrerPolicy = "no-referrer";
  img.onload = () => {
    state.lutEditor.sourceImg = img;
    el.lutLoadingOverlay.classList.add("hidden");
    scheduleLutRender();
  };
  img.onerror = () => {
    if (!triedFallback) {
      triedFallback = true;
      img.src = fallbackUrl;
      return;
    }
    el.lutLoadingOverlay.classList.add("hidden");
    closeLutEditor();
    showToast("Gagal mengambil foto dari Drive. Coba refresh halaman dan ulangi.");
  };
  img.src = directUrl;
}

function openLutEditorFromLocalFile(file) {
  if (!file) return;
  state.lutEditor.fileName = file.name || "foto-singaraja.jpg";
  openLutEditorModalShell(`Edit LUT: ${state.lutEditor.fileName}`, "Memuat foto dari perangkat Anda...");
  const objUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(objUrl);
    state.lutEditor.sourceImg = img;
    el.lutLoadingOverlay.classList.add("hidden");
    scheduleLutRender();
  };
  img.onerror = () => {
    URL.revokeObjectURL(objUrl);
    el.lutLoadingOverlay.classList.add("hidden");
    closeLutEditor();
    showToast("File foto tidak bisa dibaca.");
  };
  img.src = objUrl;
}

function scheduleLutRender() {
  if (!state.lutEditor.sourceImg || !el.lutPreviewCanvas) return;
  if (state.lutEditor.rafId) cancelAnimationFrame(state.lutEditor.rafId);
  state.lutEditor.rafId = requestAnimationFrame(() => {
    state.lutEditor.rafId = null;
    renderLutToCanvas(el.lutPreviewCanvas, 960, state.lutEditor.comparing);
  });
}

function lutSmoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 + 1e-6)));
  return t * t * (3 - 2 * t);
}

function lutHueWindow(h, center, halfW, feather) {
  const d = Math.abs((((h - center + 180) % 360) + 360) % 360 - 180);
  return 1 - lutSmoothstep(halfW, halfW + feather, d);
}

function rgbToHsvPx(r, g, b) {
  const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
  const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
  const d = max - min;
  const s = max > 1e-6 ? d / max : 0;
  let h = 0;
  if (d > 1e-6) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, max];
}

function hsvToRgbPx(h, s, v) {
  const hh = ((h % 360) + 360) % 360 / 60;
  const i = Math.floor(hh) % 6;
  const f = hh - Math.floor(hh);
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  if (i === 0) return [v, t, p];
  if (i === 1) return [q, v, p];
  if (i === 2) return [p, v, t];
  if (i === 3) return [p, q, v];
  if (i === 4) return [t, p, v];
  return [v, p, q];
}

function computeCropRect(srcW, srcH, cropMode) {
  if (cropMode === "orig") return { sx: 0, sy: 0, sw: srcW, sh: srcH };
  const targetRatio = cropMode === "4:5" ? (4 / 5) : cropMode === "9:16" ? (9 / 16) : 1;
  const curRatio = srcW / srcH;
  if (curRatio > targetRatio) {
    const sw = Math.round(srcH * targetRatio);
    return { sx: Math.round((srcW - sw) / 2), sy: 0, sw, sh: srcH };
  }
  const sh = Math.round(srcW / targetRatio);
  return { sx: 0, sy: Math.round((srcH - sh) / 2), sw: srcW, sh };
}

function applySharpenCanvasData(data, w, h, strength01) {
  if (strength01 <= 0.01) return;
  const copy = new Uint8ClampedArray(data);
  const amt = strength01 * 0.45;
  for (let y = 1; y < h - 1; y++) {
    const rowOff = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = (rowOff + x) * 4;
      // Luminance-only 3x3 unsharp mask halus (threshold=8 agar kulit & background bebas grain/pecah!)
      const lC = 0.2126 * copy[idx] + 0.7152 * copy[idx + 1] + 0.0722 * copy[idx + 2];
      const idxT = idx - w * 4, idxB = idx + w * 4, idxL = idx - 4, idxR = idx + 4;
      const lAvg = (
        (0.2126 * copy[idxT] + 0.7152 * copy[idxT + 1] + 0.0722 * copy[idxT + 2]) +
        (0.2126 * copy[idxB] + 0.7152 * copy[idxB + 1] + 0.0722 * copy[idxB + 2]) +
        (0.2126 * copy[idxL] + 0.7152 * copy[idxL + 1] + 0.0722 * copy[idxL + 2]) +
        (0.2126 * copy[idxR] + 0.7152 * copy[idxR + 1] + 0.0722 * copy[idxR + 2])
      ) * 0.25;
      const diff = lC - lAvg;
      if (Math.abs(diff) > 8.0) {
        const delta = Math.max(-24, Math.min(24, diff * amt));
        data[idx]     = Math.max(0, Math.min(255, copy[idx] + delta));
        data[idx + 1] = Math.max(0, Math.min(255, copy[idx + 1] + delta));
        data[idx + 2] = Math.max(0, Math.min(255, copy[idx + 2] + delta));
      }
    }
  }
}

function renderLutToCanvas(canvas, maxLongSide, showOriginalOnly = false) {
  const le = state.lutEditor;
  const img = le.sourceImg;
  if (!img || !canvas) return;

  const { sx, sy, sw, sh } = computeCropRect(img.naturalWidth || img.width, img.naturalHeight || img.height, le.crop);
  const scale = Math.min(1, maxLongSide / Math.max(sw, sh));
  const outW = Math.max(16, Math.round(sw * scale));
  const outH = Math.max(16, Math.round(sh * scale));

  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  if (showOriginalOnly) return;

  const imgData = ctx.getImageData(0, 0, outW, outH);
  const d = imgData.data;

  const expMul = Math.pow(2, Number(le.exp || 0) / 36);
  const conFactor = 1 + Number(le.con || 0) / 60;
  const satFactor = Math.max(0, 1 + Number(le.sat || 0) / 45);
  const tempShift = Number(le.temp || 0) / 140;
  const preset = le.preset;
  const needHsv =
    preset === "sss3255" ||
    preset === "skinbright" ||
    preset === "backlight" ||
    preset === "vivid" ||
    preset === "sunset" ||
    preset === "champions" ||
    preset === "premier" ||
    preset === "derby" ||
    preset === "emerald";

  for (let i = 0; i < d.length; i += 4) {
    let r = (d[i] / 255) * expMul;
    let g = (d[i + 1] / 255) * expMul;
    let b = (d[i + 2] / 255) * expMul;

    // Suhu warna (Warmth)
    if (tempShift !== 0) {
      r += tempShift * 0.9;
      g += tempShift * 0.2;
      b -= tempShift * 0.95;
    }

    r = Math.max(0, Math.min(1, r));
    g = Math.max(0, Math.min(1, g));
    b = Math.max(0, Math.min(1, b));

    // Preset LUT Khusus Football / Mini Soccer
    if (needHsv) {
      let [h, s, v] = rgbToHsvPx(r, g, b);
      if (preset === "sss3255") {
        const skinM = lutHueWindow(h, 20, 14, 16) * lutSmoothstep(0.06, 0.22, s) * (1 - lutSmoothstep(0.48, 0.72, s)) * lutSmoothstep(0.10, 0.28, v);
        const greenH = lutHueWindow(h, 114, 42, 18);
        const notWhite = 1 - (lutSmoothstep(0.72, 0.88, v) * (1 - lutSmoothstep(0.12, 0.28, s)));
        const turfM = greenH * lutSmoothstep(0.08, 0.20, s) * lutSmoothstep(0.16, 0.34, v) * notWhite;

        const sd = (((25.5 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + skinM * sd * 0.24 + 360) % 360;
        s = s * (1 - 0.04 * skinM);
        v = Math.min(1, v + skinM * 0.07 * Math.max(0, (0.78 - v) / 0.78));

        const gd = (((105 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + turfM * gd * 0.70 + 360) % 360;
        s = s + turfM * (0.54 - s) * 0.56;
        v = Math.max(0, Math.min(1, v - turfM * 0.085 * lutSmoothstep(0.44, 0.88, v)));
      } else if (preset === "skinbright") {
        // Kulit Cerah: angkat kecerahan kulit jadi lebih putih bersih & sehat, kurangi kusam/kuning, rumput tetap segar!
        const skinM =
          lutHueWindow(h, 22, 18, 16) *
          lutSmoothstep(0.05, 0.18, s) *
          (1 - lutSmoothstep(0.55, 0.82, s)) *
          lutSmoothstep(0.08, 0.26, v);
        const turfM = lutHueWindow(h, 112, 42, 18) * lutSmoothstep(0.09, 0.22, s) * lutSmoothstep(0.14, 0.30, v);
        // Geser halus hue kulit ke peach-rosy bersih (anti kusam kekuningan) & kurangi saturasi kuning kulit
        const sd = (((18.5 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + skinM * sd * 0.28 + 360) % 360;
        s = s * (1 - 0.24 * skinM);
        // Angkat luminance kulit +16% secara lembut tanpa membuat highlight pecah
        v = Math.min(1, v + skinM * 0.165 * Math.max(0.15, (0.95 - v) / 0.95));
        // Angkat bayangan wajah gelap secara halus agar wajah makin bening
        const faceShadowLift = skinM * (1 - lutSmoothstep(0.18, 0.55, v)) * 0.075;
        v = Math.min(1, v + faceShadowLift);
        // Rumput tetap kaya warna hijau segar kontras dengan kulit cerah
        s = Math.min(1, s * (1 + turfM * 0.08));
      } else if (preset === "backlight") {
        // Cahaya Benderang Belakang + Wajah Terang Jelas: shadow recovery kuat + pencerah wajah + highlight berpendar!
        const skinM =
          lutHueWindow(h, 22, 18, 16) *
          lutSmoothstep(0.05, 0.18, s) *
          (1 - lutSmoothstep(0.56, 0.82, s)) *
          lutSmoothstep(0.06, 0.24, v);
        const sd = (((19.5 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + skinM * sd * 0.22 + 360) % 360;
        s = s * (1 - 0.16 * skinM);
        // Fill-light khusus wajah & shadow recovery agar subjek depan TIDAK gelap meski belakang bercahaya benderang
        const shadowFill = (1 - lutSmoothstep(0.06, 0.50, v)) * 0.095;
        const skinLift = skinM * 0.17 * Math.max(0.16, (0.94 - v) / 0.94);
        const brightBloom = lutSmoothstep(0.68, 0.96, v) * 0.065;
        v = Math.min(1, v + shadowFill + skinLift + brightBloom);
      } else if (preset === "champions") {
        // Champions Night: bayangan biru navy UEFA, rumput emerald pekat, jersey putih/terang bersinar!
        const turfM = lutHueWindow(h, 118, 40, 18) * lutSmoothstep(0.10, 0.24, s);
        const gd = (((132 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + turfM * gd * 0.55 + 360) % 360;
        s = s + turfM * (0.58 - s) * 0.45;
        v = Math.max(0, Math.min(1, v - turfM * 0.09 + (1 - turfM) * lutSmoothstep(0.65, 0.95, v) * 0.05));
      } else if (preset === "premier") {
        // Premier Crisp: broadcast TV Inggris — rumput segar kaya warna, kulit netral cerah, highlight jernih
        const turfM = lutHueWindow(h, 110, 40, 18) * lutSmoothstep(0.10, 0.22, s);
        const gd = (((108 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + turfM * gd * 0.45 + 360) % 360;
        s = Math.min(1, s * (1 + turfM * 0.14 + (1 - turfM) * 0.08));
        v = Math.min(1, v * 1.03);
      } else if (preset === "derby") {
        // Derby Dramatic: latar & rumput digelapkan dramatis, jersey merah/oranye/kuning/biru menyala tajam!
        const turfM = lutHueWindow(h, 114, 42, 18) * lutSmoothstep(0.08, 0.22, s);
        const kitPop = (lutHueWindow(h, 5, 22, 14) + lutHueWindow(h, 48, 18, 12) + lutHueWindow(h, 215, 24, 14)) * lutSmoothstep(0.28, 0.55, s);
        s = s * (1 - turfM * 0.26) + kitPop * 0.14;
        v = Math.max(0, Math.min(1, v - turfM * 0.12 + kitPop * 0.04));
      } else if (preset === "emerald") {
        // Emerald Turf: rumput stadion Eropa super hijau tua mewah (~124° emerald)
        const turfM = lutHueWindow(h, 112, 44, 18) * lutSmoothstep(0.08, 0.20, s) * lutSmoothstep(0.14, 0.30, v);
        const gd = (((124 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + turfM * gd * 0.78 + 360) % 360;
        s = s + turfM * (0.62 - s) * 0.55;
        v = Math.max(0, Math.min(1, v - turfM * 0.11));
      } else if (preset === "vivid") {
        s = Math.min(1, s * 1.18);
        v = Math.min(1, v * 1.03);
      } else if (preset === "sunset") {
        const warmShift = (((34 - h + 180) % 360) + 360) % 360 - 180;
        h = (h + warmShift * 0.12 + 360) % 360;
        s = Math.min(1, s * 1.10);
      }
      [r, g, b] = hsvToRgbPx(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, v)));
      if (preset === "champions") {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const shM = 1 - lutSmoothstep(0.04, 0.36, l);
        r = Math.max(0, r - shM * 0.045);
        g = Math.max(0, g - shM * 0.015);
        b = Math.min(1, b + shM * 0.06);
      }
    } else if (preset === "floodlight") {
      // Cold Floodlight: biru es stadion malam + sorotan lampu LED bersih tajam
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shM = 1 - lutSmoothstep(0.04, 0.38, l);
      const hiM = lutSmoothstep(0.55, 0.96, l);
      r = Math.max(0, Math.min(1, r - shM * 0.05 + hiM * 0.03));
      g = Math.max(0, Math.min(1, g - shM * 0.01 + hiM * 0.055));
      b = Math.max(0, Math.min(1, b + shM * 0.07 + hiM * 0.08));
    } else if (preset === "retro90") {
      // Retro 90s Pitch: film analog Kodak/Fuji — bayangan matte terangkat lembut, highlight emas klasik
      r = Math.min(1, 0.045 + r * 0.92 + 0.035);
      g = Math.min(1, 0.040 + g * 0.90 + 0.02);
      b = Math.min(1, 0.055 + b * 0.84 - 0.015);
    } else if (preset === "night") {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shM = 1 - lutSmoothstep(0.05, 0.35, l);
      const hiM = lutSmoothstep(0.55, 0.95, l);
      r = Math.max(0, Math.min(1, r - shM * 0.035 + hiM * 0.04));
      g = Math.max(0, Math.min(1, g - shM * 0.02 + hiM * 0.045));
      b = Math.max(0, Math.min(1, b + shM * 0.025 + hiM * 0.05));
    } else if (preset === "cinema") {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shM = 1 - lutSmoothstep(0.05, 0.42, l);
      const hiM = lutSmoothstep(0.50, 0.95, l);
      r = Math.max(0, Math.min(1, r - shM * 0.04 + hiM * 0.055));
      g = Math.max(0, Math.min(1, g + shM * 0.015 + hiM * 0.02));
      b = Math.max(0, Math.min(1, b + shM * 0.055 - hiM * 0.045));
    }

    // Kontras (S-Curve halus di sekitar midtone 0.5)
    if (conFactor !== 1) {
      r = (r - 0.5) * conFactor + 0.5;
      g = (g - 0.5) * conFactor + 0.5;
      b = (b - 0.5) * conFactor + 0.5;
    }

    // Saturasi / B&W
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (preset === "bw") {
      r = g = b = lum;
    } else if (satFactor !== 1) {
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    d[i]     = Math.max(0, Math.min(255, Math.round(r * 255)));
    d[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
    d[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
  }

  // Pertajam Luminance-only
  if (Number(le.sharp || 0) > 0) {
    applySharpenCanvasData(d, outW, outH, Number(le.sharp) / 100);
  }
  ctx.putImageData(imgData, 0, 0);

  // Efek Cahaya Benderang di Belakang Foto (Mode Screen optik: terang bercahaya di atas-belakang, wajah tetap tajam!)
  if (preset === "backlight") {
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    // 1) Cahaya benderang utama dari belakang atas-tengah (langit / sorot lampu stadion)
    const mainGlow = ctx.createRadialGradient(
      outW * 0.5, outH * 0.06, Math.min(outW, outH) * 0.02,
      outW * 0.5, outH * 0.16, Math.max(outW, outH) * 0.76
    );
    mainGlow.addColorStop(0, "rgba(255, 253, 246, 0.82)");
    mainGlow.addColorStop(0.28, "rgba(255, 246, 224, 0.48)");
    mainGlow.addColorStop(0.58, "rgba(186, 230, 255, 0.18)");
    mainGlow.addColorStop(1, "rgba(186, 230, 255, 0)");
    ctx.fillStyle = mainGlow;
    ctx.fillRect(0, 0, outW, outH);

    // 2) Sorot lampu stadion belakang kiri & kanan (rim backlight lembut)
    for (const [fx, fy, col] of [
      [outW * 0.14, outH * 0.10, "rgba(255, 248, 225, 0.44)"],
      [outW * 0.86, outH * 0.10, "rgba(215, 240, 255, 0.44)"]
    ]) {
      const sideGlow = ctx.createRadialGradient(fx, fy, 0, fx, fy, Math.max(outW, outH) * 0.46);
      sideGlow.addColorStop(0, col);
      sideGlow.addColorStop(0.45, "rgba(255, 255, 255, 0.12)");
      sideGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = sideGlow;
      ctx.fillRect(0, 0, outW, outH);
    }

    // 3) Berkas sinar diagonal tipis dari belakang (volumetric light rays)
    const rayGrad = ctx.createLinearGradient(outW * 0.5, 0, outW * 0.5, outH * 0.72);
    rayGrad.addColorStop(0, "rgba(255, 252, 240, 0.24)");
    rayGrad.addColorStop(0.55, "rgba(255, 250, 235, 0.08)");
    rayGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(outW * 0.34, 0);
    ctx.lineTo(outW * 0.66, 0);
    ctx.lineTo(outW * 0.94, outH * 0.72);
    ctx.lineTo(outW * 0.06, outH * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Vignette / Background Atas & Tepi Lebih Gelap
  const vigVal = Number(le.vig || 0);
  if (vigVal > 0) {
    const grad = ctx.createRadialGradient(
      outW * 0.5, outH * 0.56, Math.min(outW, outH) * 0.28,
      outW * 0.5, outH * 0.52, Math.max(outW, outH) * 0.78
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${(vigVal / 100) * 0.82})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Logo Watermark Singaraja Soccerfield (opsional)
  if (le.watermark && le.logoImg) {
    const targetW = Math.max(60, Math.round(outW * 0.145));
    const targetH = Math.round(le.logoImg.height * (targetW / le.logoImg.width));
    const margin = Math.max(10, Math.round(outH * 0.018));
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(le.logoImg, Math.round((outW - targetW) / 2), outH - targetH - margin, targetW, targetH);
    ctx.restore();
  }
}

async function downloadLutHd() {
  if (!state.lutEditor.sourceImg) return;
  const origLabel = el.btnLutDownload.innerHTML;
  el.btnLutDownload.disabled = true;
  el.btnLutDownload.innerHTML = "<span>Memproses HD...</span>";
  try {
    await new Promise((r) => setTimeout(r, 30));
    const exportCanvas = document.createElement("canvas");
    renderLutToCanvas(exportCanvas, 3840, false);
    const blob = await new Promise((resolve) => exportCanvas.toBlob(resolve, "image/jpeg", 0.96));
    if (!blob) throw new Error("Gagal membuat file JPEG.");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const baseName = String(state.lutEditor.fileName || "foto").replace(/\.[^.]+$/, "");
    a.href = url;
    a.download = `${baseName}_${state.lutEditor.preset}_SSF.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast("✅ Foto HD hasil LUT berhasil diunduh!");
  } catch (err) {
    showToast(err.message || "Gagal mengunduh foto.");
  } finally {
    el.btnLutDownload.disabled = false;
    el.btnLutDownload.innerHTML = origLabel;
  }
}

async function openAdminPhotosModal() {
  if (!state.adminUser || !el.adminPhotosModal) return;
  el.adminPhotosModal.classList.remove("hidden");
  el.adminPhotosError.classList.add("hidden");
  if (el.pDate && !el.pDate.value) el.pDate.value = getTodayWitaStr();
  await loadAdminPhotoSessions();
}

function extractHoursFromTimeRange(timeRange) {
  const s = String(timeRange || "");
  const matches = [...s.matchAll(/(\d{1,2})\s*[:.]\s*\d{2}/g)];
  const hrs = [];
  if (matches.length >= 2) {
    const hStart = parseInt(matches[0][1], 10);
    const hEnd = parseInt(matches[1][1], 10);
    if (Number.isInteger(hStart) && hStart >= 0 && hStart <= 23) {
      const endLim = Number.isInteger(hEnd) && hEnd > hStart && hEnd - hStart <= 6 ? hEnd - 1 : hStart;
      for (let h = hStart; h <= endLim; h++) hrs.push(h);
    }
  } else if (matches.length === 1) {
    const h0 = parseInt(matches[0][1], 10);
    if (Number.isInteger(h0) && h0 >= 0 && h0 <= 23) hrs.push(h0);
  } else {
    const m = s.match(/\b(\d{1,2})\b/);
    if (m) {
      const h0 = parseInt(m[1], 10);
      if (Number.isInteger(h0) && h0 >= 0 && h0 <= 23) hrs.push(h0);
    }
  }
  return hrs;
}

function findBookingContactForPhotoSession(dateStr, timeRange) {
  const dStr = String(dateStr || "").trim();
  const hrs = extractHoursFromTimeRange(timeRange);
  if (!dStr || !hrs.length) return null;

  for (const h of hrs) {
    const sid = makeSlotId(dStr, h);
    const up = state.upcomingMap.get(sid);
    if (up && (up.handphone || up.fullname)) {
      return { name: String(up.fullname || "").trim(), phone: String(up.handphone || "").trim(), source: "GoSport" };
    }
    const man = state.manualMap.get(sid);
    if (man && (man.no_wa || man.nama_booking)) {
      return { name: String(man.nama_booking || "").trim(), phone: String(man.no_wa || "").trim(), source: "Booking Web" };
    }
  }

  // Cek juga data riwayat GoSport/DOKU/Manual untuk pertandingan yang sudah lewat
  const histRows = state.adminHistoryCache?.rows || [];
  if (histRows.length) {
    for (const h of hrs) {
      const hit = histRows.find((r) => r.date === dStr && Number(r.hour) === h && r.payCategory !== "cancelled" && (r.phone || r.name));
      if (hit) {
        return { name: String(hit.name || "").trim(), phone: String(hit.phone || "").trim(), source: hit.sourceLabel || "Riwayat" };
      }
    }
  }
  return null;
}

function resolvePhotoSessionContact(session) {
  const directName = String(session?.customer_name || "").trim();
  const directPhone = String(session?.customer_phone || "").trim();
  if (directPhone) {
    return { name: directName, phone: directPhone, autoMatched: false, source: "" };
  }
  const found = findBookingContactForPhotoSession(session?.date, session?.time_range);
  return {
    name: directName || found?.name || "",
    phone: found?.phone || "",
    autoMatched: Boolean(found?.phone),
    source: found?.source || ""
  };
}

async function loadAdminPhotoSessions() {
  if (!el.adminPhotosList) return;
  el.adminPhotosList.innerHTML = `<div class="empty-state">Memuat daftar sesi foto Google Drive...</div>`;
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/photo-sessions`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memuat sesi foto.");
    state.adminPhotoSessions = data.sessions || [];
    const readyCount = state.adminPhotoSessions.filter((s) => s.status === "ready" && Number(s.progress) >= 100).length;
    el.adminPhotosSummary.textContent = `${state.adminPhotoSessions.length} sesi foto • ${readyCount} siap 100%`;
    renderAdminPhotoSessions();

    // Jika ada sesi foto yang belum ketemu nomor WA-nya (misal sesi kemarin/lewat), ambil riwayat booking 14 hari otomatis!
    const needsHistory = state.adminPhotoSessions.some((s) => !resolvePhotoSessionContact(s).phone);
    if (needsHistory && (!state.adminHistoryCache || Date.now() - state.adminHistoryCache.fetchedAt > 120_000)) {
      loadAdminHistoryRows(14, false).then(() => {
        if (el.adminPhotosModal && !el.adminPhotosModal.classList.contains("hidden")) {
          renderAdminPhotoSessions();
        }
      }).catch(() => {});
    }
  } catch (err) {
    el.adminPhotosList.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

async function handleCreatePhotoSession(ev) {
  ev.preventDefault();
  el.adminPhotosError.classList.add("hidden");
  const date = (el.pDate.value || "").trim();
  const time_range = (el.pTimeRange.value || "").trim();
  const customer_name = (el.pCustomerName.value || "").trim();
  const customer_phone = (el.pCustomerPhone.value || "").trim();
  const drive_url = (el.pDriveUrl.value || "").trim();
  const total_files = Number(el.pTotalFiles.value || 0);
  const initStatus = el.pInitStatus.value || "uploading";

  el.btnCreatePhotoSession.disabled = true;
  el.btnCreatePhotoSession.textContent = "Membuat Link...";
  try {
    const token = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/photo-sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        op: "create",
        date,
        time_range,
        customer_name,
        customer_phone,
        drive_url,
        total_files,
        status: initStatus,
        progress: initStatus === "ready" ? 100 : 0
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal membuat link foto.");

    const privateLink = buildPrivatePhotoUrl(data.session.token);
    try { await navigator.clipboard.writeText(privateLink); } catch {}
    el.pTimeRange.value = "";
    el.pCustomerName.value = "";
    el.pCustomerPhone.value = "";
    el.pDriveUrl.value = "";
    el.pTotalFiles.value = "";
    el.pInitStatus.value = "uploading";
    await loadAdminPhotoSessions();
    showToast("📸 Link foto berhasil dibuat & disalin ke clipboard!");
  } catch (err) {
    el.adminPhotosError.textContent = err.message;
    el.adminPhotosError.classList.remove("hidden");
  } finally {
    el.btnCreatePhotoSession.disabled = false;
    el.btnCreatePhotoSession.textContent = "📸 Buat Link Foto";
  }
}

function renderAdminPhotoSessions() {
  if (!el.adminPhotosList) return;
  if (!state.adminPhotoSessions.length) {
    el.adminPhotosList.innerHTML = `<div class="empty-state">Belum ada sesi foto. Sesi baru dari bot laptop otomatis muncul di sini.</div>`;
    return;
  }
  el.adminPhotosList.innerHTML = state.adminPhotoSessions.map((s) => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(s.progress || 0))));
    const isReady = s.status === "ready" && pct >= 100;
    const privUrl = buildPrivatePhotoUrl(s.token);
    const contact = resolvePhotoSessionContact(s);
    const fileTxt = s.total_files > 0 ? `${s.uploaded_count || 0}/${s.total_files} file` : (s.uploaded_count > 0 ? `${s.uploaded_count} file` : "");
    const contactLabel = contact.name
      ? `${contact.name}${contact.phone ? ` (${contact.phone})` : ""}${contact.autoMatched ? ` • Auto ${contact.source}` : ""}`
      : (contact.phone ? `${contact.phone}${contact.autoMatched ? ` • Auto ${contact.source}` : ""}` : "");
    const metaParts = [contactLabel, fileTxt].filter(Boolean);
    const waShortTarget = contact.phone
      ? (contact.name ? contact.name.split(/\s+/)[0].slice(0, 12) : contact.phone.slice(-4))
      : "";
    return `
      <div class="photo-session-card ${isReady ? "is-ready" : "is-uploading"}" data-photo-token="${escapeHtml(s.token)}">
        <div class="psc-head">
          <div class="psc-title-wrap">
            <strong class="psc-date">${escapeHtml(s.date ? formatDateLong(s.date) : "-")}</strong>
            <span class="psc-time">🕒 ${escapeHtml(s.time_range || "-")} WITA</span>
          </div>
          <span class="psc-status ${isReady ? "is-ready" : "is-uploading"}">
            ${isReady ? "✅ 100% Siap" : `⏳ ${pct}%`}
          </span>
        </div>

        <div class="psc-meta">
          ${metaParts.length ? `<span>${escapeHtml(metaParts.join(" • "))}</span>` : `<span>Sesi Lapangan (Belum ada No WA booking)</span>`}
          ${s.drive_url
            ? `<a href="${escapeHtml(s.drive_url)}" target="_blank" rel="noopener" class="psc-drive-link">Buka Drive ↗</a>`
            : `<span class="psc-drive-wait">Menunggu link Drive...</span>`}
        </div>

        <div class="psc-link-pill" title="${escapeHtml(privUrl)}">${escapeHtml(privUrl)}</div>

        <div class="psc-primary-btns">
          <button type="button" class="btn btn-outline btn-sm psc-btn-full" data-p-action="copy">📋 Salin Link</button>
          <button type="button" class="btn btn-wa btn-sm psc-btn-full" data-p-action="wa">${contact.phone ? `💬 Kirim WA → ${escapeHtml(waShortTarget)}` : "💬 Kirim WA"}</button>
        </div>

        <div class="psc-tools-grid">
          ${isReady
            ? `<button type="button" class="psc-tool-btn is-ai" data-p-action="indexfaces">${s.face_indexed_count > 0 ? `🧠 Wajah (${s.face_indexed_count})` : "🧠 Index Wajah AI"}</button>
               <button type="button" class="psc-tool-btn" data-p-action="preview">👁️ Buka Galeri</button>
               <button type="button" class="psc-tool-btn" data-p-action="setdrive">🔗 Ubah Drive</button>
               <button type="button" class="psc-tool-btn" data-p-action="lock">🔒 Kunci (0%)</button>`
            : `<button type="button" class="psc-tool-btn is-unlock" data-p-action="ready" style="grid-column:1/-1;">✅ Tandai 100% Siap (Buka Link)</button>
               <button type="button" class="psc-tool-btn" data-p-action="setdrive">🔗 ${s.drive_url ? "Ubah Drive" : "Isi Link Drive"}</button>
               <button type="button" class="psc-tool-btn" data-p-action="preview">👁️ Tes Buka</button>`}
          <button type="button" class="psc-tool-btn is-danger" data-p-action="delete" style="grid-column:1/-1;">🗑️ Hapus Sesi Ini</button>
        </div>
      </div>
    `;
  }).join("");
}

async function handleAdminPhotoAction(ev) {
  const btn = ev.target.closest("[data-p-action]");
  if (!btn) return;
  const card = btn.closest("[data-photo-token]");
  const tokenKey = card?.dataset.photoToken;
  if (!tokenKey) return;
  const session = state.adminPhotoSessions.find((x) => x.token === tokenKey);
  if (!session) return;

  const act = btn.dataset.pAction;
  const privUrl = buildPrivatePhotoUrl(tokenKey);

  if (act === "copy") {
    try {
      await navigator.clipboard.writeText(privUrl);
      showToast("Link privat berhasil disalin!");
    } catch {
      prompt("Salin link privat berikut:", privUrl);
    }
    return;
  }

  if (act === "preview") {
    el.adminPhotosModal.classList.add("hidden");
    openPrivatePhotoPage(tokenKey);
    return;
  }

  if (act === "indexfaces") {
    await runAdminFaceIndexing(tokenKey, btn);
    return;
  }

  if (act === "wa") {
    const contact = resolvePhotoSessionContact(session);
    const isReady = session.status === "ready" && Number(session.progress) >= 100;
    const namaLine = contact.name ? ` (${contact.name})` : "";
    const statusLine = isReady
      ? `Semua foto sudah 100% terupload dan langsung bisa dibuka sekarang!`
      : `Foto saat ini sedang proses upload ke Google Drive. Begitu mencapai 100%, tombol Google Drive pada link di bawah akan terbuka otomatis.`;
    const msg =
      `Halo${namaLine}! 📸\n` +
      `Berikut link foto pertandingan Anda di *${APP_CONFIG.arenaName}*:\n\n` +
      `📅 Tanggal: ${session.date ? formatDateLong(session.date) : "-"}\n` +
      `🕒 Jam Main: ${session.time_range || "-"} WITA\n\n` +
      `🔗 Link Foto:\n${privUrl}\n\n` +
      `${statusLine}\n` +
      `Terima kasih sudah bermain! ⚽`;
    const waUrl = contact.phone
      ? buildWaUrl(contact.phone, msg)
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    if (contact.phone) {
      showToast(`💬 Membuka WhatsApp langsung ke ${contact.name || contact.phone}...`);
    }
    window.open(waUrl, "_blank", "noopener");
    return;
  }

  let body = null;
  if (act === "delete") {
    if (!confirm(`Hapus link foto privat untuk ${session.date} (${session.time_range})?`)) return;
    body = { op: "delete", token: tokenKey };
  } else if (act === "setdrive") {
    const newUrl = prompt("Tempel Link Folder Google Drive (https://drive.google.com/...):", session.drive_url || "");
    if (!newUrl || !newUrl.trim()) return;
    body = { op: "update_progress", token: tokenKey, drive_url: newUrl.trim() };
  } else if (act === "ready") {
    let driveUrl = session.drive_url || "";
    if (!driveUrl) {
      const asked = prompt("Link Folder Google Drive belum terisi. Tempel link Drive dulu untuk membuka 100%:");
      if (!asked || !asked.trim()) return;
      driveUrl = asked.trim();
    }
    body = { op: "update_progress", token: tokenKey, progress: 100, status: "ready", drive_url: driveUrl };
  } else if (act === "lock") {
    body = { op: "update_progress", token: tokenKey, progress: 0, status: "uploading" };
  } else if (act === "pct") {
    const val = Number(btn.dataset.pVal || 0);
    body = { op: "update_progress", token: tokenKey, progress: val, status: "uploading" };
  }
  if (!body) return;

  btn.disabled = true;
  try {
    const idToken = await getCurrentIdToken();
    const resp = await fetch(`${getVercelApiBase()}/api/photo-sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memperbarui sesi foto.");
    await loadAdminPhotoSessions();
    showToast(
      act === "ready" ? "✅ Upload ditandai 100% — Link Drive pelanggan langsung terbuka!" :
      act === "lock" ? "🔒 Link kembali dikunci (0%)." :
      act === "delete" ? "Sesi foto dihapus." :
      `Progress diperbarui ke ${body.progress}%.`
    );
  } catch (err) {
    showToast(err.message);
    btn.disabled = false;
  }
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
      if (!state.adminUser) return;
      openClosureModal("create", state.selectedDate, hour);
    } else if (action === "admin-edit") {
      if (!state.adminUser) return;
      openClosureModal("edit", state.selectedDate, hour);
    } else if (action === "admin-invoice") {
      if (!isStaffLoggedIn()) return;
      openInvoiceModalForSlot(state.selectedDate, hour);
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
      closeCartModal();
      openPaymentModal();
    });
  }
  if (el.payTypeGrid) {
    el.payTypeGrid.addEventListener("change", () => {
      const slots = getPendingPaymentSlots();
      const subtotal = slots.reduce((sum, s) => sum + getHourlyRegulerRate(s.hour, s.date), 0);
      const promoCalc = computeAppliedPromo(subtotal);
      if (promoCalc.discountAmount > 0) {
        syncPayTypeUI(true);
        showToast("Transaksi dengan promo/diskon otomatis menggunakan Bayar Lunas (100%).");
      }
      renderPaySummaryBox();
    });
  }
  if (el.payMethodGrid) {
    el.payMethodGrid.addEventListener("change", () => {
      const rawChecked = el.payMethodGrid.querySelector('input[name="payMethod"]:checked')?.value || "va";
      if (rawChecked === "qris" && !APP_CONFIG.enableDokuQris) {
        const vaRadio = el.payMethodGrid.querySelector('input[name="payMethod"][value="va"]');
        if (vaRadio) vaRadio.checked = true;
        el.payMethodGrid.querySelectorAll(".pay-method-card").forEach((card) => {
          card.classList.toggle("is-active", card.dataset.payMethod === "va");
        });
        const msg = "⏳ Pembayaran QRIS sedang dalam proses aktivasi. Untuk sementara silakan gunakan Virtual Account (BRI, BNI, Permata, BSI, & Bank Lain).";
        if (el.payMethodNotice) {
          el.payMethodNotice.textContent = msg;
          el.payMethodNotice.classList.remove("hidden");
        }
        showToast("QRIS sedang dalam proses aktivasi — sementara gunakan Virtual Account.");
        renderPaySummaryBox();
        return;
      }
      if (el.payMethodNotice) {
        el.payMethodNotice.classList.add("hidden");
        el.payMethodNotice.textContent = "";
      }
      const chosen = getSelectedPaymentMethod();
      el.payMethodGrid.querySelectorAll(".pay-method-card").forEach((card) => {
        card.classList.toggle("is-active", card.dataset.payMethod === chosen);
      });
      renderPaySummaryBox();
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
  if (el.btnAdminUpcoming) el.btnAdminUpcoming.addEventListener("click", openAdminUpcomingModal);
  if (el.btnCloseAdminUpcomingModal) el.btnCloseAdminUpcomingModal.addEventListener("click", closeAdminUpcomingModal);
  if (el.adminUpcomingModal) {
    el.adminUpcomingModal.addEventListener("click", (ev) => {
      if (ev.target === el.adminUpcomingModal) closeAdminUpcomingModal();
    });
  }
  if (el.tabAdminUpcoming) el.tabAdminUpcoming.addEventListener("click", () => switchAdminUpcomingTab("upcoming"));
  if (el.tabAdminHistory) el.tabAdminHistory.addEventListener("click", () => switchAdminUpcomingTab("history"));
  if (el.adminHistoryDays) {
    el.adminHistoryDays.addEventListener("change", () => {
      loadAdminHistoryRows(Number(el.adminHistoryDays.value || 14), true);
    });
  }
  if (el.adminUpcomingSearch) {
    el.adminUpcomingSearch.addEventListener("input", () => {
      state.adminUpSearch = el.adminUpcomingSearch.value || "";
      renderAdminUpcomingTable();
    });
  }
  if (el.adminUpcomingFilters) {
    el.adminUpcomingFilters.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-up-filter]");
      if (!btn) return;
      state.adminUpFilter = btn.dataset.upFilter || "all";
      el.adminUpcomingFilters.querySelectorAll("[data-up-filter]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderAdminUpcomingTable();
    });
  }
  if (el.adminUpcomingTableBody) {
    el.adminUpcomingTableBody.addEventListener("click", (ev) => {
      const jumpBtn = ev.target.closest("[data-up-jump]");
      if (jumpBtn) {
        const dStr = jumpBtn.dataset.upJump;
        if (dStr) {
          selectDate(dStr);
          closeAdminUpcomingModal();
        }
        return;
      }
      const invBtn = ev.target.closest("[data-up-invoice]");
      if (invBtn) {
        const row = (state.adminUpShownRows || [])[Number(invBtn.dataset.upInvoice)];
        openInvoiceModalFromUpcomingRow(row);
        return;
      }
      const editBtn = ev.target.closest("[data-up-edit]");
      if (editBtn) {
        const [dStr, hStr] = String(editBtn.dataset.upEdit || "").split("|");
        if (dStr && hStr !== undefined) {
          closeAdminUpcomingModal();
          selectDate(dStr);
          openClosureModal("edit", dStr, Number(hStr));
        }
      }
    });
  }
  if (el.btnAdminMembers) el.btnAdminMembers.addEventListener("click", openAdminMembersModal);
  if (el.btnAdminVouchers) el.btnAdminVouchers.addEventListener("click", openAdminVouchersModal);
  if (el.btnAdminClubs) el.btnAdminClubs.addEventListener("click", openAdminClubsModal);
  if (el.btnAdminLoyalty) el.btnAdminLoyalty.addEventListener("click", openAdminLoyaltyModal);
  if (el.btnAdminPhotos) el.btnAdminPhotos.addEventListener("click", openAdminPhotosModal);

  // Generator & Pengirim Invoice PDF + WA
  if (el.btnOpenBlankInvoice) {
    el.btnOpenBlankInvoice.addEventListener("click", () => openBlankInvoiceModal());
  }
  if (el.btnCloseInvoiceModal) el.btnCloseInvoiceModal.addEventListener("click", closeInvoiceModal);
  if (el.adminInvoiceModal) {
    el.adminInvoiceModal.addEventListener("click", (ev) => {
      if (ev.target === el.adminInvoiceModal) closeInvoiceModal();
    });
  }
  [
    el.invNumber, el.invStatus, el.invRecipient, el.invPhone, el.invTxDate, el.invMethod,
    el.invExtraFee, el.invDpAmount, el.invServiceFee, el.invNote, el.invTerms,
    el.invVenuePhone, el.invVenueEmail, el.invVenueAddr
  ].forEach((inp) => {
    if (inp) inp.addEventListener("input", renderInvoiceCanvas);
    if (inp && inp.tagName === "SELECT") inp.addEventListener("change", renderInvoiceCanvas);
  });
  if (el.invMergeList) {
    el.invMergeList.addEventListener("change", (ev) => {
      const cb = ev.target.closest("[data-inv-merge]");
      if (!cb) return;
      const key = cb.dataset.invMerge;
      if (cb.checked) state.invoiceSelectedMergeKeys.add(key);
      else state.invoiceSelectedMergeKeys.delete(key);
      rebuildInvoiceRowsFromSelectedMerges();
    });
  }
  if (el.btnInvAddRow) {
    el.btnInvAddRow.addEventListener("click", () => {
      state.invoiceRows.push({
        aktivitas: "Mini Soccer",
        produk: "Singaraja Soccerfield",
        tanggal: formatDateDmy(state.selectedDate || getTodayWitaStr()),
        jam: "19.00-20.00",
        harga: getHourlyRegulerRate(19, state.selectedDate || getTodayWitaStr())
      });
      renderInvoiceRowsEditor();
      renderInvoiceCanvas();
    });
  }
  if (el.invRowsContainer) {
    el.invRowsContainer.addEventListener("input", (ev) => {
      const card = ev.target.closest("[data-inv-row]");
      if (!card) return;
      const idx = Number(card.dataset.invRow);
      const field = ev.target.dataset.invField;
      if (!state.invoiceRows[idx] || !field) return;
      state.invoiceRows[idx][field] = field === "harga" ? Number(ev.target.value || 0) : ev.target.value;
      renderInvoiceCanvas();
    });
    el.invRowsContainer.addEventListener("click", (ev) => {
      const delBtn = ev.target.closest("[data-inv-del]");
      if (!delBtn) return;
      const idx = Number(delBtn.dataset.invDel);
      if (state.invoiceRows.length <= 1) {
        showToast("Minimal harus ada 1 baris item invoice.");
        return;
      }
      state.invoiceRows.splice(idx, 1);
      renderInvoiceRowsEditor();
      renderInvoiceCanvas();
    });
  }
  if (el.btnInvDownloadPdf) el.btnInvDownloadPdf.addEventListener("click", handleDownloadInvoicePdf);
  if (el.btnInvDownloadPng) el.btnInvDownloadPng.addEventListener("click", handleDownloadInvoicePng);
  if (el.btnInvSharePdf) el.btnInvSharePdf.addEventListener("click", handleShareInvoicePdf);
  if (el.btnInvSendWa) el.btnInvSendWa.addEventListener("click", handleSendInvoiceWa);

  // Halaman Privat Foto (?foto=TOKEN), Galeri Drive & Studio LUT Editor events
  if (el.btnExitPrivatePhoto) el.btnExitPrivatePhoto.addEventListener("click", closePrivatePhotoPage);
  if (el.ppGalleryGrid) {
    el.ppGalleryGrid.addEventListener("click", (ev) => {
      const tile = ev.target.closest("[data-drive-file-id]");
      if (!tile) return;
      openLutEditorFromDrive(tile.dataset.driveFileId, tile.dataset.driveFileSig, tile.dataset.driveFileName);
    });
  }
  if (el.btnPpLoadMore) {
    el.btnPpLoadMore.addEventListener("click", () => {
      if (state.privatePhotoToken && state.ppGalleryNextPage) {
        loadPrivatePhotoGallery(state.privatePhotoToken, true);
      }
    });
  }
  if (el.ppLocalPhotoInput) {
    el.ppLocalPhotoInput.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (f) openLutEditorFromLocalFile(f);
      ev.target.value = "";
    });
  }
  if (el.ppSelfieInput) {
    el.ppSelfieInput.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (f) handleCustomerSelfieFile(f);
      ev.target.value = "";
    });
  }
  if (el.btnPpClearSelfie) {
    el.btnPpClearSelfie.addEventListener("click", clearCustomerSelfieFilter);
  }
  if (el.btnCloseLutEditor) el.btnCloseLutEditor.addEventListener("click", closeLutEditor);
  if (el.lutEditorModal) {
    el.lutEditorModal.addEventListener("click", (ev) => {
      if (ev.target === el.lutEditorModal) closeLutEditor();
    });
  }
  if (el.lutPresetStrip) {
    el.lutPresetStrip.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-lut]");
      if (!btn) return;
      resetLutControls(btn.dataset.lut);
    });
  }
  if (el.lutCropStrip) {
    el.lutCropStrip.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-crop]");
      if (!btn) return;
      state.lutEditor.crop = btn.dataset.crop;
      syncLutControlsToUi();
      scheduleLutRender();
    });
  }
  [
    [el.slLutExp, el.valLutExp, "exp"],
    [el.slLutCon, el.valLutCon, "con"],
    [el.slLutSat, el.valLutSat, "sat"],
    [el.slLutTemp, el.valLutTemp, "temp"],
    [el.slLutSharp, el.valLutSharp, "sharp"],
    [el.slLutVig, el.valLutVig, "vig"]
  ].forEach(([slider, valEl, key]) => {
    if (!slider) return;
    slider.addEventListener("input", () => {
      const v = Number(slider.value || 0);
      state.lutEditor[key] = v;
      if (valEl) valEl.textContent = v;
      scheduleLutRender();
    });
  });
  if (el.chkLutWatermark) {
    el.chkLutWatermark.addEventListener("change", () => {
      state.lutEditor.watermark = el.chkLutWatermark.checked;
      scheduleLutRender();
    });
  }
  if (el.btnLutCompare) {
    const startCmp = (e) => { e.preventDefault(); state.lutEditor.comparing = true; scheduleLutRender(); };
    const endCmp = () => { if (state.lutEditor.comparing) { state.lutEditor.comparing = false; scheduleLutRender(); } };
    el.btnLutCompare.addEventListener("mousedown", startCmp);
    el.btnLutCompare.addEventListener("touchstart", startCmp, { passive: false });
    window.addEventListener("mouseup", endCmp);
    window.addEventListener("touchend", endCmp);
    window.addEventListener("touchcancel", endCmp);
  }
  if (el.btnLutReset) el.btnLutReset.addEventListener("click", () => resetLutControls("original"));
  if (el.btnLutDownload) el.btnLutDownload.addEventListener("click", downloadLutHd);
  if (el.btnCloseAdminPhotos) el.btnCloseAdminPhotos.addEventListener("click", () => el.adminPhotosModal.classList.add("hidden"));
  if (el.adminPhotosModal) {
    el.adminPhotosModal.addEventListener("click", (ev) => {
      if (ev.target === el.adminPhotosModal) el.adminPhotosModal.classList.add("hidden");
    });
  }
  if (el.photoSessionCreateForm) el.photoSessionCreateForm.addEventListener("submit", handleCreatePhotoSession);
  const autoFillPhotoContact = () => {
    const dStr = (el.pDate?.value || "").trim();
    const tr = (el.pTimeRange?.value || "").trim();
    const found = findBookingContactForPhotoSession(dStr, tr);
    if (!found) return;
    if (el.pCustomerName && !el.pCustomerName.value.trim() && found.name) {
      el.pCustomerName.value = found.name;
    }
    if (el.pCustomerPhone && !el.pCustomerPhone.value.trim() && found.phone) {
      el.pCustomerPhone.value = found.phone;
    }
  };
  if (el.pDate) el.pDate.addEventListener("change", autoFillPhotoContact);
  if (el.pTimeRange) el.pTimeRange.addEventListener("change", autoFillPhotoContact);
  if (el.pTimeRange) el.pTimeRange.addEventListener("blur", autoFillPhotoContact);
  if (el.btnRefreshAdminPhotos) el.btnRefreshAdminPhotos.addEventListener("click", loadAdminPhotoSessions);
  if (el.adminPhotosList) el.adminPhotosList.addEventListener("click", handleAdminPhotoAction);

  // Promo & Loyalty di Keranjang & Pelanggan
  if (el.btnApplyVoucher) el.btnApplyVoucher.addEventListener("click", handleApplyCartVoucher);
  if (el.btnRemovePromo) {
    el.btnRemovePromo.addEventListener("click", () => {
      state.appliedPromo = null;
      renderCartModalBody();
      showToast("Promo dihapus dari keranjang.");
    });
  }
  if (el.btnUseLoyaltyInCart) {
    el.btnUseLoyaltyInCart.addEventListener("click", () => {
      closeCartModal();
      openLoyaltyModal();
    });
  }
  if (el.btnNavLoyalty) el.btnNavLoyalty.addEventListener("click", openLoyaltyModal);
  if (el.btnHomeOpenLoyalty) el.btnHomeOpenLoyalty.addEventListener("click", openLoyaltyModal);
  if (el.btnMemberOpenLoyalty) {
    el.btnMemberOpenLoyalty.addEventListener("click", () => {
      closeMemberModal();
      openLoyaltyModal();
    });
  }
  if (el.btnCloseLoyaltyModal) el.btnCloseLoyaltyModal.addEventListener("click", closeLoyaltyModal);
  if (el.loyaltyModal) {
    el.loyaltyModal.addEventListener("click", (ev) => { if (ev.target === el.loyaltyModal) closeLoyaltyModal(); });
  }
  if (el.loyaltyCheckForm) el.loyaltyCheckForm.addEventListener("submit", handleCheckLoyaltySubmit);
  if (el.btnClaimLoyaltyDiscount) el.btnClaimLoyaltyDiscount.addEventListener("click", handleClaimLoyaltyToCart);
  if (el.btnLoyaltyCheckAnother) el.btnLoyaltyCheckAnother.addEventListener("click", openLoyaltyModal);

  // Admin Vouchers events
  if (el.btnCloseAdminVouchers) el.btnCloseAdminVouchers.addEventListener("click", () => el.adminVouchersModal.classList.add("hidden"));
  if (el.adminVouchersModal) {
    el.adminVouchersModal.addEventListener("click", (ev) => { if (ev.target === el.adminVouchersModal) el.adminVouchersModal.classList.add("hidden"); });
  }
  if (el.vType) el.vType.addEventListener("change", syncVoucherTypeFields);
  if (el.voucherCreateForm) el.voucherCreateForm.addEventListener("submit", handleSaveVoucher);
  if (el.adminVouchersList) {
    el.adminVouchersList.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("[data-v-action]");
      if (!btn) return;
      const card = btn.closest("[data-voucher-code]");
      const code = card?.dataset.voucherCode;
      if (!code) return;
      const act = btn.dataset.vAction;
      if (act === "delete" && !confirm(`Hapus voucher ${code}?`)) return;
      try {
        const token = await getCurrentIdToken();
        const body = act === "delete" ? { op: "delete", code } : { op: "toggle", code, active: btn.dataset.vActive === "1" };
        const resp = await fetch(`${getVercelApiBase()}/api/vouchers`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body)
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memperbarui voucher.");
        await loadAdminVouchers();
        showToast(act === "delete" ? `Voucher ${code} dihapus.` : `Status voucher ${code} diperbarui.`);
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // Admin Club Membership 1 Tahun events
  if (el.btnCloseAdminClubs) el.btnCloseAdminClubs.addEventListener("click", () => el.adminClubsModal.classList.add("hidden"));
  if (el.adminClubsModal) {
    el.adminClubsModal.addEventListener("click", (ev) => { if (ev.target === el.adminClubsModal) el.adminClubsModal.classList.add("hidden"); });
  }
  if (el.clubCreateForm) el.clubCreateForm.addEventListener("submit", handleCreateClub);
  if (el.btnCloseClubDates) el.btnCloseClubDates.addEventListener("click", () => el.clubDatesPanel.classList.add("hidden"));
  if (el.adminClubsList) {
    el.adminClubsList.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("[data-c-action]");
      if (!btn) return;
      const clubId = btn.closest("[data-club-id]")?.dataset.clubId;
      if (!clubId) return;
      if (btn.dataset.cAction === "dates") {
        openClubDates(clubId);
      } else if (btn.dataset.cAction === "delete") {
        if (!confirm("Hapus seluruh kontrak Club ini beserta semua slot jadwal rutinnya?")) return;
        try {
          const token = await getCurrentIdToken();
          const resp = await fetch(`${getVercelApiBase()}/api/club-memberships`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ op: "delete_club", club_id: clubId })
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal menghapus club.");
          el.clubDatesPanel.classList.add("hidden");
          await loadAdminClubs();
          showToast(`Kontrak Club & ${data.removed_slots_count || 0} slot dihapus.`);
        } catch (err) {
          showToast(err.message);
        }
      }
    });
  }
  if (el.clubDatesList) {
    el.clubDatesList.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("[data-remove-club-date]");
      if (!btn || !state.activeClubId) return;
      const dateStr = btn.dataset.removeClubDate;
      if (!confirm(`Hapus jadwal Club khusus tanggal ${formatDateLong(dateStr)} saja? (Tanggal lain tetap aman)`)) return;
      btn.disabled = true;
      try {
        const token = await getCurrentIdToken();
        const resp = await fetch(`${getVercelApiBase()}/api/club-memberships`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ op: "remove_date", club_id: state.activeClubId, date: dateStr })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal menghapus tanggal.");
        await Promise.all([openClubDates(state.activeClubId), loadAdminClubs()]);
        showToast(`Tanggal ${formatDateLong(dateStr)} dibuka kembali!`);
      } catch (err) {
        showToast(err.message);
        btn.disabled = false;
      }
    });
  }

  // Admin Loyalty / Kartu Stempel events
  if (el.btnCloseAdminLoyalty) el.btnCloseAdminLoyalty.addEventListener("click", () => el.adminLoyaltyModal.classList.add("hidden"));
  if (el.adminLoyaltyModal) {
    el.adminLoyaltyModal.addEventListener("click", (ev) => { if (ev.target === el.adminLoyaltyModal) el.adminLoyaltyModal.classList.add("hidden"); });
  }
  if (el.loyaltyCreateForm) el.loyaltyCreateForm.addEventListener("submit", handleCreateLoyaltyCard);
  if (el.adminLoyaltySearch) el.adminLoyaltySearch.addEventListener("input", renderAdminLoyaltyList);
  if (el.btnRefreshAdminLoyalty) el.btnRefreshAdminLoyalty.addEventListener("click", loadAdminLoyaltyCards);
  if (el.adminLoyaltyList) {
    el.adminLoyaltyList.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("[data-l-action]");
      if (!btn) return;
      const phone = btn.closest("[data-loyalty-phone]")?.dataset.loyaltyPhone;
      if (!phone) return;
      const act = btn.dataset.lAction;
      let body = null;
      if (act === "plus") body = { op: "stamp", phone, delta: 1 };
      else if (act === "minus") body = { op: "stamp", phone, delta: -1 };
      else if (act === "redeem") {
        if (!confirm(`Tukar 1x Reward Diskon 10% untuk nomor ${phone}?`)) return;
        body = { op: "redeem", phone };
      } else if (act === "pin") {
        const newPin = prompt(`Masukkan PIN baru (4–6 digit angka) untuk ${phone}:`);
        if (!newPin) return;
        body = { op: "update_pin", phone, pin: newPin.trim() };
      } else if (act === "delete") {
        if (!confirm(`Hapus Kartu Stempel nomor ${phone}?`)) return;
        body = { op: "delete", phone };
      }
      if (!body) return;
      try {
        const token = await getCurrentIdToken();
        const resp = await fetch(`${getVercelApiBase()}/api/loyalty`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body)
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal memperbarui kartu stempel.");
        await loadAdminLoyaltyCards();
        showToast(
          act === "plus" ? `+1 Stempel ditambahkan (${data.card.stamps}/${data.card.target_stamps})!` :
          act === "redeem" ? `🎁 Reward Diskon 10% berhasil ditukar!` :
          act === "pin" ? `PIN kartu ${phone} diperbarui.` :
          act === "delete" ? `Kartu ${phone} dihapus.` : "Stempel dikurangi."
        );
      } catch (err) {
        showToast(err.message);
      }
    });
  }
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
      const btn = ev.target.closest("[data-action]");
      if (!btn) return;
      const card = btn.closest("[data-member-uid]");
      if (!card) return;
      if (btn.dataset.action === "save-member") handleSaveAdminMember(card, btn);
      else if (btn.dataset.action === "reset-member-pw") handleResetMemberPassword(card, btn);
    });
  }

  if (el.btnForgotPasswordWa) {
    el.btnForgotPasswordWa.addEventListener("click", () => {
      const typed = (el.loginMemberIdentifier?.value || "").trim();
      const info = typed ? ` (${typed})` : "";
      const msg =
        `Halo Admin ${APP_CONFIG.arenaName}, saya lupa password akun Member saya${info}.\n` +
        `Mohon bantu reset password akun saya. Terima kasih.`;
      window.open(buildWaUrl(APP_CONFIG.bookingWaNumber, msg), "_blank", "noopener");
    });
  }
  if (el.btnMemberToggleChangePw && el.memberChangePwForm) {
    el.btnMemberToggleChangePw.addEventListener("click", () => {
      el.memberChangePwForm.classList.toggle("hidden");
      el.memberChangePwError.classList.add("hidden");
    });
  }
  if (el.memberChangePwForm) {
    el.memberChangePwForm.addEventListener("submit", handleMemberChangePassword);
  }

  // Modal Login Terpadu (Member & Admin + Daftar Member)
  if (el.btnCloseMemberModal) {
    el.btnCloseMemberModal.addEventListener("click", () => {
      state.pendingCheckoutAction = null;
      closeMemberModal();
    });
  }
  if (el.memberModal) {
    el.memberModal.addEventListener("click", (ev) => {
      if (ev.target === el.memberModal) {
        state.pendingCheckoutAction = null;
        closeMemberModal();
      }
    });
  }
  if (el.tabMemberRegister) el.tabMemberRegister.addEventListener("click", () => switchMemberTab("register"));
  if (el.tabMemberLogin) el.tabMemberLogin.addEventListener("click", () => switchMemberTab("login"));
  if (el.btnSwitchToRegister) el.btnSwitchToRegister.addEventListener("click", () => switchMemberTab("register"));
  if (el.btnSwitchToLogin) el.btnSwitchToLogin.addEventListener("click", () => switchMemberTab("login"));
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
      if (isStaffLoggedIn()) return;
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
      if (!isStaffLoggedIn()) setActiveView("home");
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
  // Perbarui tampilan slot setiap 15 detik agar jam yang lewat / hold 10 menit expired langsung update
  setInterval(() => {
    let holdExpired = false;
    for (const [sid, h] of state.holdsMap.entries()) {
      if (Number(h.expires_at_ms || 0) <= Date.now()) {
        state.holdsMap.delete(sid);
        holdExpired = true;
      }
    }
    if (holdExpired || (!isStaffLoggedIn() && state.activeView === "schedule")) {
      renderSlotsForSelectedDay();
      renderCustomerBookingBar();
    }
  }, 15000);
}

initApp();
