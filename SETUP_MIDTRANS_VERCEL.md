# Panduan Setup Payment Gateway Midtrans (Sandbox -> Production) + Vercel

Integrasi pembayaran **DP 50% via QRIS (GoPay)** sudah siap di folder ini (`api/create-booking.js`, `api/midtrans-webhook.js`, `api/payment-status.js`) dengan:
- Penguncian slot sementara (**15 menit hold**) agar tidak bentrok saat pelanggan membayar,
- Verifikasi tanda tangan **SHA-512 Midtrans Webhook**,
- Otomatis mengubah slot menjadi **Merah (`Booked`)** di Firebase begitu pembayaran `settlement`,
- Otomatis membuka kembali slot menjadi **Hijau (`Tersedia`)** jika 15 menit kedaluwarsa (`expire`).

---

## Langkah 1 — Buat Akun Midtrans & Ambil Sandbox Server Key (Gratis)
1. Daftar/login di **https://dashboard.midtrans.com/**.
2. Di pojok kiri atas dashboard Midtrans, pastikan mode aktif adalah **Sandbox** (untuk uji coba tanpa uang sungguhan).
3. Masuk menu **Settings -> Access Keys**, lalu salin **`Server Key`** Sandbox (awalan `SB-Mid-server-...`).

---

## Langkah 2 — Deploy Backend API Gratis ke Vercel (~2 Menit)
1. Buka **https://vercel.com/** -> **Continue with GitHub** (login pakai akun **`antosfery`**).
2. Klik **Add New -> Project** -> pilih repository **`antosfery/singaraja-soccerfield`** -> klik **Import**.
3. Di bagian **Environment Variables**, tambahkan **3 variabel** ini:
   - `MIDTRANS_SERVER_KEY` = `SB-Mid-server-...` *(Server Key Sandbox dari Langkah 1)*
   - `MIDTRANS_IS_PRODUCTION` = `false` *(ubah jadi `true` saat nanti pindah ke Production)*
   - `FIREBASE_SERVICE_ACCOUNT_JSON` = *(salin seluruh isi file `firebase-service-account.json` Anda)*
4. Klik **Deploy** -> setelah selesai, Anda akan mendapat URL Vercel, misal:
   `https://singaraja-soccerfield.vercel.app`

---

## Langkah 3 — Sambungkan Webhook Midtrans & URL API di Website
1. **Di Midtrans Sandbox Dashboard -> Settings -> Configuration:**
   - Isi **Payment Notification URL** dengan:
     `https://singaraja-soccerfield.vercel.app/api/midtrans-webhook`
   - Klik **Update**.
2. **Di Firebase Console -> Firestore -> Rules:**
   - Salin & **Publish** isi terbaru [firestore.rules](firestore.rules) (agar koleksi `payment_holds` & `payment_orders` aktif).
3. **Di file `firebase-config.js`:**
   - Ubah `paymentApiBaseUrl: ""` menjadi:
     `paymentApiBaseUrl: "https://singaraja-soccerfield.vercel.app"`
   - Push ke GitHub (`main`).

---

## Langkah 4 — Cara Uji Coba di Mode Sandbox (Tanpa Uang Sungguhan)
1. Buka **https://singarajasoccerfield.my.id** -> klik **Cek Jadwal** -> pilih 1 slot hijau -> klik **`💳 Booking (DP 50%)`**.
2. Isi **Nama** dan **No HP** -> klik **Lanjut Bayar DP 50% (QRIS)** -> QRIS Sandbox muncul dengan nominal DP 50%.
3. Klik tombol **📋 Salin Link QR** lalu buka **🌐 Simulator Midtrans QRIS** (`https://simulator.sandbox.midtrans.com/qris/index`), tempel link QR -> klik **Scan QR -> Pay**.
4. Dalam 2–5 detik, website otomatis menerima status **`Paid`**, menampilkan struk berhasil, dan slot langsung terkunci **Merah (`Booked`)** di Firebase!

---

## Pindah ke Production (Uang Sungguhan Masuk Rekening)
Setelah akun Midtrans Anda diverifikasi (*Live/Production*):
1. Ubah di Vercel **Settings -> Environment Variables**:
   - `MIDTRANS_SERVER_KEY` -> ganti dengan `Mid-server-...` (Production Key)
   - `MIDTRANS_IS_PRODUCTION` -> ubah jadi `true`
   - Redeploy 1 kali di Vercel.
2. Isi **Payment Notification URL** di Midtrans **Production** Dashboard -> `https://singaraja-soccerfield.vercel.app/api/midtrans-webhook`.
