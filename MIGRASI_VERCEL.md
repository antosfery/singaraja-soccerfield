# Panduan Pindah Total ke Vercel (Web + Domain + Auto-Sync 5 Menit)

Semua file website, SEO Google, API Sync GoSport (`/api/sync-gosport`), dan API Midtrans (`/api/create-booking`, `/api/midtrans-webhook`, `/api/payment-status`) sudah siap dijalankan langsung dari **Vercel (Gratis / Hobby)**.

---

## Langkah 1: Deploy Repo ke Vercel (Gratis)
1. Buka **https://vercel.com** → login dengan akun **GitHub** (`antosfery`).
2. Klik **Add New... → Project**.
3. Pilih repository **`antosfery/singaraja-soccerfield`** → klik **Import**.
4. Framework Preset biarkan **Other** dan Root Directory biarkan **`./`**.
5. Buka bagian **Environment Variables**, lalu tambahkan 3 variabel wajib berikut:

   | Key | Value |
   | :--- | :--- |
   | `GOSPORT_API_KEY` | Token `Gosport*Prod*...` Anda (ada di file lokal `.env`) |
   | `FIREBASE_SERVICE_ACCOUNT_JSON` | Isi utuh **1 baris** dari file lokal `firebase-service-account.json` |
   | `SYNC_SECRET` | Kata sandi acak buatan Anda sendiri, contoh: `ssf-sync-2026-aman` |

   *(Opsional — bisa ditambahkan nanti saat mau tes Midtrans Sandbox: `MIDTRANS_SERVER_KEY` dan `MIDTRANS_IS_PRODUCTION=false`.)*

6. Klik **Deploy** → tunggu ~20 detik sampai muncul status **Ready** dan URL Vercel (misal `https://singaraja-soccerfield.vercel.app`).

---

## Langkah 2: Uji Endpoint Sync GoSport
Buka URL berikut di browser (ganti sesuai domain Vercel & `SYNC_SECRET` Anda):
```
https://<domain-vercel-anda>.vercel.app/api/sync-gosport?key=ssf-sync-2026-aman
```
Jika berhasil, browser akan menampilkan JSON seperti:
```json
{"ok":true,"synced_at":"2026-12-14T18:55:00+08:00","total_upcoming":233,"changed_written":0,"stale_deleted":0,"bundle_updated":false}
```

---

## Langkah 3: Pindahkan Domain `singarajasoccerfield.my.id` ke Vercel
1. Di Dashboard proyek Vercel Anda, buka **Settings → Domains**.
2. Ketik **`singarajasoccerfield.my.id`** → klik **Add** (Vercel juga otomatis menyarankan `www.singarajasoccerfield.my.id`).
3. Buka panel **DNS Management** tempat Anda membeli domain `singarajasoccerfield.my.id`:
   - **Hapus** 4 record `A` lama milik GitHub (`185.199.108.153` s.d. `185.199.111.153`).
   - **Tambahkan 1 record `A`** untuk root (`@`):
     - Type: `A` | Name: `@` | Value: **`76.76.21.21`**
   - **Ubah record `CNAME`** untuk `www`:
     - Type: `CNAME` | Name: `www` | Value: **`cname.vercel-dns.com`**
4. Tunggu 5–15 menit hingga di Vercel muncul centang hijau **Valid Configuration** & SSL HTTPS otomatis aktif.
5. *(Opsional)* Setelah domain aktif di Vercel, Anda boleh mematikan GitHub Pages di **GitHub Repo → Settings → Pages** agar tidak ada duplikasi, namun repo GitHub tetap dipakai untuk auto-deploy ke Vercel.

---

## Langkah 4: Pasang Auto-Sync Setiap 5 Menit (Gratis 24/7 via cron-job.org)
1. Buka **https://cron-job.org** → buat akun gratis & login.
2. Klik **CREATE CRONJOB**:
   - **Title:** `Sync GoSport Singaraja Soccerfield`
   - **URL:** `https://singarajasoccerfield.my.id/api/sync-gosport?key=<SYNC_SECRET_ANDA>`
   - **Execution schedule:** pilih **Every 5 minutes** (`*/5`).
3. Klik **CREATE** → klik **TEST RUN** untuk memastikan respons **HTTP 200 OK**.

Selesai! Website Anda kini berjalan penuh di Vercel dengan sync booking GoSport otomatis tepat waktu setiap **5 menit nonstop 24 jam**, dan sangat hemat kuota gratis Firebase Spark.
