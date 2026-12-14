import argparse
import calendar
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

WITA = timezone(timedelta(hours=8))
API_BASE = "https://mybossolution.com/openapi/v2"
DEFAULT_PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SNAPSHOT_PATH = os.path.join(DEFAULT_PROJECT_ROOT, "data", "live_snapshot.json")
DEFAULT_LOCAL_TUTUP_JSON = r"C:\Users\Juni\Documents\pjok\data\last_tutup_ongoing.json"
DEFAULT_LOCAL_NOTES_JSON = r"C:\Users\Juni\Documents\pjok\data\gosport_tutup_notes.json"


def load_dotenv(env_path: str):
    if not os.path.exists(env_path):
        return
    with open(env_path, "r", encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v


def add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    year = d.year + month // 12
    month = month % 12 + 1
    day = min(d.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def normalize_hhmm(raw: str) -> str:
    s = str(raw or "").strip()
    if ":" in s:
        h, m = s.split(":", 1)
        return f"{int(h):02d}:{int(m):02d}"
    return f"{int(s):02d}:00"


def make_slot_id(date_str: str, time_str: str) -> str:
    return f"{date_str.strip()}_{normalize_hhmm(time_str)}"


def fetch_upcoming_v2(api_key: str, start_date: date, end_date: date, per_page: int = 100) -> list[dict]:
    all_rows = []
    page = 1
    total_page = 1

    while page <= total_page:
        params = urllib.parse.urlencode({
            "start_period": start_date.strftime("%Y-%m-%d"),
            "end_period": end_date.strftime("%Y-%m-%d"),
            "page": str(page),
            "results_per_page": str(per_page),
        })
        url = f"{API_BASE}/order/upcomming?{params}"
        req = urllib.request.Request(
            url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "GoSportCalendarSync/1.0",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                payload = json.loads(resp.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            if e.code == 404 and page == 1:
                return []
            raise RuntimeError(f"GoSport API HTTP {e.code}: {body[:400]}") from e

        total_page = int(payload.get("total_page") or 1)
        rows = payload.get("data") or []
        all_rows.extend(rows)
        if not rows:
            break
        page += 1

    normalized = []
    for item in all_rows:
        d_str = str(item.get("date") or "").strip()
        t_str = normalize_hhmm(item.get("time") or "00:00")
        if not d_str:
            continue
        slot_id = make_slot_id(d_str, t_str)
        normalized.append({
            "slot_id": slot_id,
            "date": d_str,
            "time": t_str,
            "fullname": str(item.get("fullname") or "").strip(),
            "handphone": str(item.get("handphone") or "").strip(),
            "status_code": int(item.get("status_code") or 0),
            "status": str(item.get("status") or "").strip(),
            "is_using_dp": int(item.get("is_using_dp") or 0),
            "price": int(item.get("price") or 0),
            "dp": int(item.get("dp") or 0),
            "repayment": int(item.get("repayment") or 0),
            "pin_doorlock": str(item.get("pin_doorlock") or "").strip(),
            "booking_code": str(item.get("booking_code") or "").strip(),
            "arena": str(item.get("arena") or "SINGARAJA SOCCERFIELD").strip(),
            "sport_field_name": str(item.get("sport_field_name") or "Singaraja Soccerfield").strip(),
            "category_sport_name": str(item.get("category_sport_name") or "Mini Soccer").strip(),
            "source": "gosport_openapi_v2",
        })

    normalized.sort(key=lambda x: (x["date"], x["time"]))
    return normalized


def parse_gosport_dt_simple(s: str) -> tuple[date, int]:
    clean = " ".join(str(s).replace(",", " ").split())
    if clean.endswith(" 24:00"):
        base = clean[:-6].strip()
        for fmt in ("%d %b %Y", "%Y-%m-%d", "%d %B %Y"):
            try:
                return datetime.strptime(base, fmt).date(), 24
            except ValueError:
                continue
    for fmt in ("%d %b %Y %H:%M", "%Y-%m-%d %H:%M", "%d %B %Y %H:%M"):
        try:
            dt = datetime.strptime(clean, fmt)
            return dt.date(), dt.hour
        except ValueError:
            continue
    raise ValueError(f"Format tanggal tutup tidak dikenal: {s!r}")


def load_local_manual_closures(tutup_json_path: str, notes_json_path: str, today_d: date) -> list[dict]:
    if not os.path.exists(tutup_json_path):
        return []
    with open(tutup_json_path, "r", encoding="utf-8") as f:
        tutup_rows = json.load(f)

    notes = {}
    if os.path.exists(notes_json_path):
        with open(notes_json_path, "r", encoding="utf-8") as f:
            raw_notes = json.load(f)
            notes = raw_notes.get("notes", raw_notes) if isinstance(raw_notes, dict) else {}

    closures_by_slot = {}
    for row in tutup_rows:
        if str(row.get("status", "")).strip().lower() != "ongoing":
            continue
        d_start, h_start = parse_gosport_dt_simple(row["dari"])
        d_end, h_end = parse_gosport_dt_simple(row["sampai"])
        if d_end < today_d:
            continue

        aktivitas = str(row.get("aktivitas") or "Singaraja Soccerfield - Mini Soccer").strip()
        key_full = f"{d_start:%Y-%m-%d}|{h_start:02d}:00|{d_end:%Y-%m-%d}|{h_end:02d}:00|{aktivitas.lower()}"
        key_short = f"{d_start:%Y-%m-%d}|{h_start:02d}:00|{d_end:%Y-%m-%d}|{h_end:02d}:00|"
        note = notes.get(key_full) or notes.get(key_short) or {}

        # Expand inclusive hourly range
        epoch = date(2000, 1, 1)
        idx_start = (d_start - epoch).days * 24 + h_start
        idx_end = (d_end - epoch).days * 24 + h_end
        for idx in range(idx_start, idx_end + 1):
            q, r = divmod(idx - 1, 24)
            cur_d = epoch + timedelta(days=q)
            cur_h = r + 1
            if cur_d < today_d:
                continue
            d_str = cur_d.strftime("%Y-%m-%d")
            t_str = f"{cur_h:02d}:00"
            slot_id = make_slot_id(d_str, t_str)
            closures_by_slot[slot_id] = {
                "slot_id": slot_id,
                "date": d_str,
                "time": t_str,
                "public_label": str(note.get("public_label") or ("Booked" if "booking" in str(note.get("keterangan") or "").lower() else "Closed")).strip(),
                "nama_booking": str(note.get("nama_booking") or "").strip(),
                "no_wa": str(note.get("no_wa") or "").strip(),
                "keterangan": str(note.get("keterangan") or "").strip(),
                "aktivitas": aktivitas,
                "gosport_status": "synced_gosport",
                "source": "gosport_tutup_seed",
                "input_date": str(row.get("tanggal") or "").strip(),
                "updated_at": datetime.now(WITA).isoformat(timespec="seconds"),
            }

    return sorted(closures_by_slot.values(), key=lambda x: (x["date"], x["time"]))


def push_to_firestore(
    upcoming: list[dict],
    seed_closures: list[dict],
    start_date: date,
    end_date: date,
    synced_at: str,
    sa_path: str | None,
    sa_json_str: str | None,
    seed_tutup: bool = False,
):
    import firebase_admin
    from firebase_admin import credentials, firestore

    if not firebase_admin._apps:
        if sa_json_str:
            cred = credentials.Certificate(json.loads(sa_json_str))
        elif sa_path and os.path.exists(sa_path):
            cred = credentials.Certificate(sa_path)
        else:
            raise RuntimeError(
                "Service Account Firebase tidak ditemukan. Set FIREBASE_SERVICE_ACCOUNT_JSON atau FIREBASE_SERVICE_ACCOUNT_PATH."
            )
        firebase_admin.initialize_app(cred)

    db = firestore.client()
    col_up = db.collection("upcoming_bookings")
    bundle_ref = db.collection("meta").document("upcoming_bundle")

    # 1) Diff-only sync: baca bundle terakhir (hanya 1 read!) untuk bandingkan perubahan
    #    sehingga tidak memboroskan kuota write harian Firebase Spark (20.000/hari).
    prev_bundle_snap = bundle_ref.get()
    prev_items = (prev_bundle_snap.to_dict() or {}).get("items", {}) if prev_bundle_snap.exists else {}
    if not isinstance(prev_items, dict):
        prev_items = {}

    new_map = {item["slot_id"]: item for item in upcoming}
    today_str = start_date.strftime("%Y-%m-%d")
    now_hour_wita = datetime.now(WITA).hour
    for sid, old_item in prev_items.items():
        if sid not in new_map and isinstance(old_item, dict) and old_item.get("date") == today_str:
            try:
                old_h = int(str(old_item.get("time") or "0").split(":")[0])
                if old_h <= now_hour_wita:
                    new_map[sid] = old_item
            except ValueError:
                pass
    ops = []
    changed_count = 0
    deleted_count = 0

    if not prev_items:
        # Inisialisasi pertama jika bundle belum pernah dibuat -> cek existing IDs sekali saja
        existing_ids = {doc.id for doc in col_up.stream()}
        stale_ids = existing_ids - set(new_map.keys())
        for slot_id, item in new_map.items():
            if slot_id not in existing_ids:
                doc_payload = dict(item)
                doc_payload["synced_at"] = synced_at
                ops.append(("set", col_up.document(slot_id), doc_payload))
                changed_count += 1
        for slot_id in stale_ids:
            ops.append(("delete", col_up.document(slot_id), None))
            deleted_count += 1
    else:
        # Hanya tulis dokumen yang BARU atau BERUBAH!
        for slot_id, item in new_map.items():
            old_item = prev_items.get(slot_id)
            if old_item != item:
                doc_payload = dict(item)
                doc_payload["synced_at"] = synced_at
                ops.append(("set", col_up.document(slot_id), doc_payload))
                changed_count += 1
        for slot_id in set(prev_items.keys()) - set(new_map.keys()):
            ops.append(("delete", col_up.document(slot_id), None))
            deleted_count += 1

    # Optional initial seed of existing GoSport Arena Tutup entries
    seeded_count = 0
    if seed_tutup and seed_closures:
        col_man = db.collection("manual_closures")
        existing_manual = {doc.id for doc in col_man.stream()}
        for item in seed_closures:
            sid = item["slot_id"]
            if sid in new_map or sid in existing_manual:
                continue
            ops.append(("set", col_man.document(sid), item))
            seeded_count += 1

    # Selalu perbarui 1 dokumen bundle ringkas (hemat 99% read di web app: 1 read vs 230 read!)
    bundle_changed = (not prev_bundle_snap.exists) or (changed_count > 0) or (deleted_count > 0)
    if bundle_changed:
        ops.append((
            "set",
            bundle_ref,
            {
                "synced_at": synced_at,
                "period_start": start_date.strftime("%Y-%m-%d"),
                "period_end": end_date.strftime("%Y-%m-%d"),
                "total_upcoming": len(upcoming),
                "items": new_map,
            },
        ))

    # Commit in chunks of 400 (Firestore batch limit = 500)
    for i in range(0, len(ops), 400):
        batch = db.batch()
        for kind, ref, payload in ops[i:i + 400]:
            if kind == "set":
                batch.set(ref, payload)
            else:
                batch.delete(ref)
        batch.commit()

    # Update sync metadata (1 write)
    db.collection("meta").document("sync_status").set({
        "last_sync_at": synced_at,
        "period_start": start_date.strftime("%Y-%m-%d"),
        "period_end": end_date.strftime("%Y-%m-%d"),
        "total_upcoming": len(upcoming),
        "changed_docs": changed_count,
        "deleted_stale": deleted_count,
        "arena_name": "Singaraja Soccerfield",
        "source": "gosport_openapi_v2",
    })

    print(
        f"FIREBASE SYNC OK | upcoming={len(upcoming)}, changed_written={changed_count}, "
        f"stale_deleted={deleted_count}, bundle_updated={bundle_changed}, seeded_manual={seeded_count}"
    )


def main():
    load_dotenv(os.path.join(DEFAULT_PROJECT_ROOT, ".env"))

    parser = argparse.ArgumentParser(description="Sync live GoSport OpenAPI v2 bookings to Firebase & local snapshot.")
    parser.add_argument("--months", type=int, default=int(os.environ.get("GOSPORT_SYNC_MONTHS", "3")))
    parser.add_argument("--snapshot-out", default=DEFAULT_SNAPSHOT_PATH, help="Output JSON snapshot untuk preview/fallback")
    parser.add_argument("--push-firebase", action="store_true", help="Dorong data live ke Firebase Firestore")
    parser.add_argument("--seed-tutup", action="store_true", help="Sekaligus impor Arena Tutup lokal ke manual_closures")
    parser.add_argument("--tutup-json", default=DEFAULT_LOCAL_TUTUP_JSON)
    parser.add_argument("--notes-json", default=DEFAULT_LOCAL_NOTES_JSON)
    args = parser.parse_args()

    api_key = os.environ.get("GOSPORT_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("ERROR: GOSPORT_API_KEY tidak ditemukan di environment atau file .env")

    now_wita = datetime.now(WITA)
    start_date = now_wita.date()
    end_date = add_months(start_date, args.months)
    synced_at = now_wita.isoformat(timespec="seconds")

    upcoming = fetch_upcoming_v2(api_key, start_date, end_date)
    seed_closures = load_local_manual_closures(args.tutup_json, args.notes_json, start_date)

    # Save snapshot for instant preview / offline fallback
    if args.snapshot_out:
        os.makedirs(os.path.dirname(os.path.abspath(args.snapshot_out)), exist_ok=True)
        # Filter out any local closure that clashes with a newer upcoming booking
        upcoming_ids = {u["slot_id"] for u in upcoming}
        safe_closures = [c for c in seed_closures if c["slot_id"] not in upcoming_ids]
        snapshot = {
            "meta": {
                "last_sync_at": synced_at,
                "period_start": start_date.strftime("%Y-%m-%d"),
                "period_end": end_date.strftime("%Y-%m-%d"),
                "total_upcoming": len(upcoming),
                "total_manual_closures": len(safe_closures),
                "arena_name": "Singaraja Soccerfield",
                "source": "gosport_openapi_v2",
            },
            "upcoming_bookings": upcoming,
            "manual_closures": safe_closures,
        }
        with open(args.snapshot_out, "w", encoding="utf-8") as f:
            json.dump(snapshot, f, ensure_ascii=False, indent=2)
        print(
            f"SNAPSHOT OK | {start_date} s.d. {end_date} | "
            f"upcoming={len(upcoming)} | manual_closures={len(safe_closures)} -> {args.snapshot_out}"
        )

    if args.push_firebase:
        sa_json_str = os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip() or None
        sa_path = os.environ.get("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip() or None
        if sa_path and not os.path.isabs(sa_path):
            sa_path = os.path.join(DEFAULT_PROJECT_ROOT, sa_path)
        push_to_firestore(
            upcoming=upcoming,
            seed_closures=seed_closures,
            start_date=start_date,
            end_date=end_date,
            synced_at=synced_at,
            sa_path=sa_path,
            sa_json_str=sa_json_str,
            seed_tutup=args.seed_tutup,
        )


if __name__ == "__main__":
    main()
