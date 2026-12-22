// ============================================================================
// KONFIGURASI FIREBASE WEB APP
// ============================================================================
// Setelah membuat project di https://console.firebase.google.com/ :
// 1. Klik Project Settings -> Your apps -> Add app (Web </>)
// 2. Salin isi `firebaseConfig` di bawah ini dan ganti nilai placeholder-nya.
// 3. Aktifkan Firestore Database & Authentication (Email/Password) untuk Admin.
//
// Selama masih berisi "ISI_...", aplikasi otomatis berjalan dalam MODE PREVIEW
// menggunakan data live GoSport terakhir (`data/live_snapshot.json`) + localStorage.
// ============================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyBIUmUEJomSpLiKq9vPjnVLl12yXtSP2QQ",
  authDomain: "singaraja-soccerfield.firebaseapp.com",
  projectId: "singaraja-soccerfield",
  storageBucket: "singaraja-soccerfield.firebasestorage.app",
  messagingSenderId: "54142793683",
  appId: "1:54142793683:web:048b373c8b282abd01a126",
  measurementId: "G-H60G3T8KEV"
};

export const APP_CONFIG = {
  arenaName: "Singaraja Soccerfield",
  sportName: "Mini Soccer",
  adminEmails: ["antosfery@gmail.com"],
  kasirEmails: ["kasir@singarajasoccerfield.my.id"],
  memberEmailDomain: "member.singarajasoccerfield.my.id",
  bookingWaNumber: "085137770828",
  communityWaUrl: "https://chat.whatsapp.com/CiBOcKkIlF7IeExHaTKpie?s=sw&p=a&iam=2",
  mapsDirectionsUrl: "https://www.google.com/maps/search/?api=1&query=Singaraja+Soccerfield+Buleleng+Bali",
  addressText: "Singaraja, Kabupaten Buleleng, Bali",
  // Pembayaran DP 25% / Lunas Online via DOKU Checkout API v1 (Live Production).
  enableOnlinePayment: true,
  // Set true setelah status QRIS di Dashboard DOKU berubah dari "Updating" menjadi "ACTIVE".
  enableDokuQris: true,
  // Isi URL deployment Vercel Anda setelah deploy (misal "https://singaraja-soccerfield.vercel.app").
  // Kosongkan "" untuk menjalankan Mode Simulasi Sandbox langsung di browser (localhost).
  paymentApiBaseUrl: "",
  pricing: {
    weekday: { morning: 650000, midday: 600000, evening: 800000 }, // 06-09, 10-15, 16-23 (Senin-Jumat)
    weekend: { morning: 700000, midday: 600000, evening: 850000 }, // 06-09, 10-15, 16-23 (Sabtu-Minggu & Hari Libur)
    dpPercent: 25
  },
  openHour: 6,   // Jam buka tampilan kalender (06:00)
  closeHour: 23, // Slot terakhir yang ditampilkan (23:00 -> 23:00 - 00:00)
  timezoneLabel: "WITA (UTC+8)",
  demoAdminPin: "1234"
};

export function isFirebaseConfigured() {
  return (
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("ISI_") &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith("ISI_")
  );
}
