#!/usr/bin/env python3
"""
SINGARAJA SOCCERFIELD — Google Drive Desktop Photo Sync Watcher
===============================================================
Dijalankan di laptop lapangan bersama Google Drive for Desktop.
- Membuat atau menyambungkan link privat foto per jam main:
  https://singarajasoccerfield.my.id/?foto=ssf_xxxxxxxx
- Memantau folder lokal Google Drive Desktop secara real-time & mengirim
  progress upload (0% - 95%) ke Firebase sehingga loading bar di HP pelanggan
  bergerak otomatis.
- Begitu ikon Google Drive Desktop menunjukkan centang hijau (100% terupload),
  cukup tekan ENTER di terminal ini -> tombol Google Drive di HP pelanggan
  langsung terbuka otomatis dalam <= 5 detik!
"""

import os
import sys
import time
import secrets
import subprocess
from datetime import datetime, timezone, timedelta
from pathlib import Path

try:
    import msvcrt
except ImportError:
    msvcrt = None

import firebase_admin
from firebase_admin import credentials, firestore

WITA = timezone(timedelta(hours=8))
BASE_DIR = Path(__file__).resolve().parent.parent
SERVICE_ACCOUNT_PATH = BASE_DIR / "firebase-service-account.json"
PUBLIC_BASE_URL = "https://singarajasoccerfield.my.id"

MEDIA_EXTS = {
    ".jpg", ".jpeg", ".png", ".heic", ".webp",
    ".mp4", ".mov", ".m4v", ".avi",
    ".cr2", ".cr3", ".nef", ".arw", ".dng", ".raf"
}


def now_wita():
    return datetime.now(WITA)


def today_wita_str():
    return now_wita().strftime("%Y-%m-%d")


def copy_to_clipboard(text: str) -> bool:
    try:
        if os.name == "nt":
            p = subprocess.Popen(["clip"], stdin=subprocess.PIPE, shell=False)
            p.communicate(input=text.encode("utf-16le"))
            return p.returncode == 0
    except Exception:
        pass
    return False


def init_firestore():
    if not SERVICE_ACCOUNT_PATH.exists():
        print(f"[ERROR] File service account tidak ditemukan di:\n  {SERVICE_ACCOUNT_PATH}")
        sys.exit(1)
    if not firebase_admin._apps:
        cred = credentials.Certificate(str(SERVICE_ACCOUNT_PATH))
        firebase_admin.initialize_app(cred)
    return firestore.client()


def scan_media_folder(folder_path: Path):
    """Hitung jumlah file foto/video & total ukuran byte dalam folder (rekursif)."""
    count = 0
    total_bytes = 0
    if not folder_path.exists():
        return 0, 0
    for root, dirs, files in os.walk(folder_path):
        # Abaikan folder sistem tersembunyi
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for fn in files:
            if fn.startswith(".") or fn.lower() in {"thumbs.db", "desktop.ini"}:
                continue
            ext = Path(fn).suffix.lower()
            if ext in MEDIA_EXTS:
                full = Path(root) / fn
                try:
                    st = full.stat()
                    if st.st_size > 0:
                        count += 1
                        total_bytes += st.st_size
                except OSError:
                    pass
    return count, total_bytes


def clean_path_input(raw: str) -> Path:
    cleaned = raw.strip().strip('"').strip("'")
    return Path(cleaned).expanduser()


def prompt_create_new_session(db):
    print("\n--- BUAT LINK FOTO PRIVAT BARU ---")
    default_date = today_wita_str()
    date_str = input(f"Tanggal main [Enter = {default_date}]: ").strip() or default_date
    time_range = input("Jam main (contoh: 20:00 - 21:00): ").strip()
    while not time_range:
        time_range = input("Jam main wajib diisi (contoh: 20:00 - 21:00): ").strip()
    customer_name = input("Nama Tim / Pemesan (opsional, Enter jika kosong): ").strip()
    customer_phone = input("No WA Pelanggan (opsional, Enter jika kosong): ").strip()
    drive_url = input("Link Folder Google Drive (https://drive.google.com/...): ").strip()
    while not drive_url.lower().startswith("http"):
        drive_url = input("Link Drive wajib diawali https://... : ").strip()
    target_raw = input("Perkiraan jumlah total foto (opsional, Enter = otomatis): ").strip()
    total_files = int(target_raw) if target_raw.isdigit() else 0

    token = "ssf_" + secrets.token_hex(8)
    now_iso = datetime.now(timezone.utc).isoformat()
    payload = {
        "token": token,
        "date": date_str,
        "time_range": time_range,
        "customer_name": customer_name,
        "customer_phone": customer_phone,
        "drive_url": drive_url,
        "status": "uploading",
        "progress": 0,
        "uploaded_count": 0,
        "total_files": total_files,
        "note": "Synced from Laptop Google Drive Desktop",
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    db.collection("photo_sessions").document(token).set(payload)
    private_url = f"{PUBLIC_BASE_URL}/?foto={token}"
    copied = copy_to_clipboard(private_url)

    print("\n============================================================")
    print(" LINK PRIVAT BERHASIL DIBUAT! (Hanya untuk sesi ini)")
    print(f" {private_url}")
    if copied:
        print(" [OK] Link sudah otomatis disalin ke Clipboard — tinggal Ctrl+V ke WA!")
    print("============================================================\n")
    return token, payload


def prompt_pick_existing_session(db):
    print("\nMengambil daftar sesi foto terbaru dari Firebase...")
    docs = list(db.collection("photo_sessions").stream())
    sessions = []
    for d in docs:
        data = d.to_dict() or {}
        data["token"] = d.id
        sessions.append(data)
    sessions.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
    recent = sessions[:10]
    if not recent:
        print("Belum ada sesi foto di database. Kita buat baru saja ya!")
        return prompt_create_new_session(db)

    print("\nDaftar 10 Sesi Foto Terbaru:")
    for idx, s in enumerate(recent, 1):
        st = "100% SIAP" if s.get("status") == "ready" else f"upload {s.get('progress', 0)}%"
        name = s.get("customer_name") or "-"
        print(f"  [{idx}] {s.get('date', '-')} | {s.get('time_range', '-')} | {name} | {st} ({s['token']})")

    choice = input("\nPilih nomor sesi (1-10) atau ketik Token langsung: ").strip()
    if choice.isdigit() and 1 <= int(choice) <= len(recent):
        picked = recent[int(choice) - 1]
        return picked["token"], picked
    for s in sessions:
        if s["token"] == choice:
            return s["token"], s
    print("Pilihan tidak valid.")
    sys.exit(1)


def watch_and_sync(db, token: str, session: dict, folder_path: Path):
    doc_ref = db.collection("photo_sessions").document(token)
    target_files = int(session.get("total_files") or 0)
    private_url = f"{PUBLIC_BASE_URL}/?foto={token}"

    print("\n============================================================")
    print(f" MEMANTAU FOLDER DRIVE DESKTOP:")
    print(f"   {folder_path}")
    print(f" LINK PRIVAT PELANGGAN:")
    print(f"   {private_url}")
    print("------------------------------------------------------------")
    print(" STATUS : Pelanggan melihat loading bar real-time (link masih terkunci).")
    print(" AKSI   : Begitu ikon Google Drive Desktop CENTANG HIJAU (100%),")
    print("          tekan [ENTER] di jendela ini untuk MEMBUKA LINK 100%!")
    print("          (Atau tekan [Q] untuk keluar tanpa membuka link)")
    print("============================================================\n")

    last_count = -1
    last_bytes = -1
    last_pct = -1
    last_push_ts = 0.0
    stable_since = None

    while True:
        # 1) Cek apakah pengguna menekan tombol di Windows console
        if msvcrt and msvcrt.kbhit():
            ch = msvcrt.getwch()
            if ch in ("\r", "\n", "1"):
                count, _ = scan_media_folder(folder_path)
                final_total = max(target_files, count)
                doc_ref.set(
                    {
                        "status": "ready",
                        "progress": 100,
                        "uploaded_count": final_total,
                        "total_files": final_total,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    },
                    merge=True,
                )
                print(f"\n[{now_wita().strftime('%H:%M:%S WITA')}] SELESAI 100%! ({final_total} file)")
                print(f"Tombol Google Drive pada link {private_url}")
                print("OTOMATIS TERBUKA di HP pelanggan dalam <= 5 detik! ✅\n")
                return
            elif ch.lower() == "q":
                print("\nDihentikan oleh operator. Link masih tetap terkunci (belum 100%).")
                return

        # 2) Scan folder lokal Google Drive Desktop
        count, total_bytes = scan_media_folder(folder_path)
        now_ts = time.time()

        if count == last_count and total_bytes == last_bytes:
            if stable_since is None and count > 0:
                stable_since = now_ts
        else:
            stable_since = None

        # Hitung progress (maksimal 95% selama belum dikonfirmasi centang hijau Drive Desktop)
        if count == 0:
            pct = 5
        elif target_files > 0:
            pct = min(95, max(10, int((count / target_files) * 95)))
        else:
            # Mode otomatis tanpa target: naik bertahap saat file masuk -> 90-95% saat copy selesai
            stable_secs = (now_ts - stable_since) if stable_since else 0
            if stable_secs >= 15:
                pct = 95
            elif stable_secs >= 6:
                pct = 85
            else:
                pct = min(80, 15 + count * 2)

        # Update Firestore hanya jika ada perubahan (dan minimal jeda 3 detik)
        changed = (count != last_count) or (pct != last_pct)
        if changed and (now_ts - last_push_ts >= 3.0):
            patch = {
                "status": "uploading",
                "progress": pct,
                "uploaded_count": count,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
            if target_files > 0:
                patch["total_files"] = max(target_files, count)
            doc_ref.set(patch, merge=True)
            mb = total_bytes / (1024 * 1024)
            target_txt = f"/{max(target_files, count)}" if target_files > 0 else ""
            print(
                f"[{now_wita().strftime('%H:%M:%S WITA')}] "
                f"Terdeteksi {count}{target_txt} file ({mb:.1f} MB) -> Progress di HP pelanggan: {pct}% "
                f"[Tekan ENTER jika Drive sudah centang hijau]"
            )
            last_count = count
            last_bytes = total_bytes
            last_pct = pct
            last_push_ts = now_ts

        time.sleep(1.0)


def main():
    print("============================================================")
    print(" SINGARAJA SOCCERFIELD - SYNC FOTO GOOGLE DRIVE DESKTOP")
    print("============================================================")
    db = init_firestore()

    print("\nPilih Mode:")
    print("  [1] Buat Link Foto Privat BARU (langsung dari laptop + auto-copy)")
    print("  [2] Sambungkan ke Link Foto yang sudah dibuat di Web Admin")
    mode = input("Pilih [1/2] (Enter = 1): ").strip() or "1"

    if mode == "2":
        token, session = prompt_pick_existing_session(db)
    else:
        token, session = prompt_create_new_session(db)

    print("Sekarang masukkan lokasi folder Google Drive Desktop di laptop Anda.")
    print("Tip: Cukup DRAG & DROP folder dari File Explorer ke jendela ini, lalu tekan Enter!")
    raw_folder = input("Path folder Google Drive Desktop: ").strip()
    folder_path = clean_path_input(raw_folder)
    while not folder_path.exists() or not folder_path.is_dir():
        print(f"Folder tidak ditemukan: {folder_path}")
        raw_folder = input("Masukkan ulang path folder yang valid: ").strip()
        folder_path = clean_path_input(raw_folder)

    try:
        watch_and_sync(db, token, session, folder_path)
    except KeyboardInterrupt:
        print("\nDihentikan.")


if __name__ == "__main__":
    main()
