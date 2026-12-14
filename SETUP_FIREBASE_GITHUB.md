# Panduan Setup Firebase + GitHub Pages — Kalender Singaraja Soccerfield

Aplikasi ini dirancang **100% gratis** di **GitHub Pages + Firebase Spark Plan + GitHub Actions**, dengan sinkronisasi *live* otomatis dari **GoSport OpenAPI v2** (`GET /order/upcomming`) dan proteksi anti-bentrok ganda (client transaction + Firestore Security Rules).

---

## Langkah 1 — Buat Project Firebase (Gratis, ~2 Menit)
1. Buka https://console.firebase.google.com/ -> klik **Add project** (misal nama: `singaraja-soccerfield`).
2. **Aktifkan Firestore Database:**
   - Menu **Build -> Firestore Database -> Create database** -> pilih lokasi terdekat (misal `asia-southeast2 (Jakarta)` atau `asia-southeast1 (Singapore)`), pilih **Start in production mode**.
   - Buka tab **Rules**, salin seluruh isi file `firestore.rules` dari folder ini, lalu klik **Publish**.
3. **Aktifkan Login Admin (Authentication):**
   - Menu **Build -> Authentication -> Get started -> Email/Password -> Enable**.
   - Buka tab **Users -> Add user** -> masukkan email & password Admin Anda (akun inilah yang dipakai login di web kalender untuk klik tutup jadwal).
4. **Ambil Config Web App (`firebaseConfig`):**
   - Klik ikon **Gear (Project settings) -> General -> Your apps -> ikon Web (`</>`) -> Register app**.
   - Salin nilai `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` ke file **`firebase-config.js`**.
5. **Ambil Service Account untuk Sinkronisasi Otomatis GoSport v2 -> Firebase:**
   - Di **Project settings -> Service accounts -> Generate new private key**.
   - Simpan file JSON-nya di folder ini dengan nama `firebase-service-account.json` *(sudah masuk `.gitignore`, tidak akan ter-upload ke GitHub)*.

---

## Langkah 2 — Sinkronisasi Awal Data Live GoSport + Catatan Tutup Anda
Jalankan 1 kali di PC (PowerShell) di dalam folder `gosport-calendar-web`:

```powershell
py -m pip install -r requirements.txt
py scripts\sync_gosport_to_firebase.py --push-firebase --seed-tutup
```

Perintah di atas langsung:
- Menarik seluruh **Booking Upcoming** 3 bulan ke depan secara *live* dari GoSport OpenAPI v2 -> masuk koleksi `upcoming_bookings` di Firebase.
- Mengimpor seluruh jadwal **Arena Tutup Ongoing** beserta catatan nama Anda (**Pak Eka**, **Pak Darmawan**, **BPD**, dll.) -> masuk koleksi `manual_closures` di Firebase.

---

## Langkah 3 — Upload ke GitHub & Aktifkan GitHub Pages + Auto-Sync 15 Menit
1. Buat repository baru di GitHub (misal `singaraja-soccerfield-calendar`).
2. Push folder `gosport-calendar-web` ke GitHub *(file `.env` dan `firebase-service-account.json` otomatis diabaikan oleh `.gitignore`)*:
   ```powershell
   cd C:\Users\Juni\Documents\pjok\gosport-calendar-web
   git init
   git add .
   git commit -m "Initial GoSport calendar web app"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/singaraja-soccerfield-calendar.git
   git push -u origin main
   ```
3. **Aktifkan GitHub Pages:**
   - Di repo GitHub -> **Settings -> Pages -> Source: Deploy from a branch -> Branch: `main` / `/ (root)` -> Save**.
   - Dalam 1–2 menit web kalender aktif di `https://USERNAME_ANDA.github.io/singaraja-soccerfield-calendar/`.
4. **Tambahkan 2 Secret untuk Auto-Sync GoSport v2 Setiap 15 Menit (Aman & Gratis):**
   - Di repo GitHub -> **Settings -> Secrets and variables -> Actions -> New repository secret**:
     1. `GOSPORT_API_KEY` -> isi dengan API key GoSport OpenAPI v2 Anda (`Gosport*Prod*...`).
     2. `FIREBASE_SERVICE_ACCOUNT_JSON` -> tempel seluruh isi file `firebase-service-account.json`.
   - Buka tab **Actions -> Sync GoSport Upcoming to Firebase -> Run workflow** untuk tes langsung.

---

## Cara Kerja Anti-Bentrok
- **Setiap 15 menit** (otomatis via GitHub Actions), seluruh **Booking Upcoming** terbaru dari GoSport OpenAPI v2 disinkronkan ke koleksi `upcoming_bookings/{YYYY-MM-DD_HH:00}`.
- Saat Admin klik slot kosong di kalender untuk menutup jadwal:
  1. Web app memeriksa bentrok langsung pada tampilan modal (termasuk durasi multi-jam).
  2. Saat klik **Simpan & Tutup Jadwal**, Firebase menjalankan **`runTransaction`** (mengecek `upcoming_bookings` + `manual_closures` secara atomik).
  3. **`firestore.rules`** di server Firebase juga menolak keras pembuatan tutup jika `upcoming_bookings/{slotId}` sudah ada.
