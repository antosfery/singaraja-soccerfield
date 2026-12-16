"""
GoSport CMS Instant Auto-Close Worker (Real-Time ~2-3 Detik)
============================================================
Memantau koleksi Firebase Firestore `manual_closures` secara real-time
(`gosport_status == "pending_gosport"`). Begitu ada jadwal baru masuk dari
web Admin atau Pembayaran Online Midtrans:
  1. Cek anti-bentrok Booking Upcoming via GoSport OpenAPI v2 (~0.3 detik)
  2. Cek anti-bentrok Tutup Double pada Page 1 GoSport CMS (~0.5 detik)
  3. Otomatis isi & simpan form "+ Tambah" Arena Tutup (~1.5 detik)
  4. Perbarui status dokumen di Firestore menjadi `synced_gosport`
     (atau `conflict_gosport` jika ditemukan bentrok).

Browser memakai profil persisten (Edge/Chrome) sehingga cukup login GoSport
CMS 1x saja di awal, sesi tersimpan permanen.
"""

from __future__ import annotations

import argparse
import json
import os
import queue
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

WITA = timezone(timedelta(hours=8))
API_BASE = "https://mybossolution.com/openapi/v2"
GOSPORT_TUTUP_URL = "https://mybossolution.com/gosport/dashboard/arena_OW/show/tutup/66"
DEFAULT_AKTIVITAS = "Singaraja Soccerfield - Mini Soccer"

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PJOK_ROOT = PROJECT_ROOT.parent
DEFAULT_SA_PATH = PROJECT_ROOT / "firebase-service-account.json"
DEFAULT_ENV_PATH = PROJECT_ROOT / ".env"
DEFAULT_PROFILE_DIR = PJOK_ROOT / "data" / "gosport_browser_profile"
DEFAULT_NOTES_PATH = PJOK_ROOT / "data" / "gosport_tutup_notes.json"
DEFAULT_LOG_PATH = PJOK_ROOT / "data" / "gosport_autoclose_worker.log"

MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "mei": 5,
    "jun": 6, "jul": 7, "aug": 8, "agu": 8, "sep": 9, "oct": 10,
    "okt": 10, "nov": 11, "dec": 12, "des": 12,
}


def now_wita_str() -> str:
    return datetime.now(WITA).isoformat(timespec="seconds")


def disable_windows_quick_edit():
    """Matikan QuickEdit Mode di jendela CMD Windows agar klik layar hitam TIDAK pernah mem-pause bot!"""
    if os.name != "nt":
        return
    try:
        import ctypes
        kernel32 = ctypes.windll.kernel32
        STD_INPUT_HANDLE = -10
        ENABLE_QUICK_EDIT_MODE = 0x0040
        ENABLE_EXTENDED_FLAGS = 0x0080
        h_stdin = kernel32.GetStdHandle(STD_INPUT_HANDLE)
        mode = ctypes.c_uint32()
        if kernel32.GetConsoleMode(h_stdin, ctypes.byref(mode)):
            new_mode = (mode.value & ~ENABLE_QUICK_EDIT_MODE) | ENABLE_EXTENDED_FLAGS
            kernel32.SetConsoleMode(h_stdin, new_mode)
    except Exception:
        pass


def log(msg: str):
    ts = datetime.now(WITA).strftime("%H:%M:%S")
    line = f"[{ts} WITA] {msg}"
    # Tulis ke file log LEBIH DULU sebelum print ke konsol agar tidak pernah hilang jika stdout tertahan
    try:
        DEFAULT_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(DEFAULT_LOG_PATH, "a", encoding="utf-8") as f:
            f.write(f"[{datetime.now(WITA).strftime('%Y-%m-%d %H:%M:%S')}] {msg}\n")
    except Exception:
        pass
    try:
        print(line, flush=True)
    except Exception:
        pass


def load_dotenv(env_path: Path):
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


def normalize_hhmm(raw: str) -> str:
    s = str(raw or "00:00").strip()
    if ":" in s:
        h, m = s.split(":", 1)
        return f"{int(h):02d}:{int(m):02d}"
    return f"{int(s):02d}:00"


def parse_gosport_dt(s: str) -> tuple[date, int] | None:
    clean = " ".join(str(s or "").replace(",", " ").split())
    if not clean:
        return None
    if clean.endswith(" 24:00"):
        base = clean[:-6].strip()
        for fmt in ("%d %b %Y", "%Y-%m-%d", "%d %B %Y"):
            try:
                return datetime.strptime(base, fmt).date(), 24
            except ValueError:
                pass
    for fmt in ("%d %b %Y %H:%M", "%Y-%m-%d %H:%M", "%d %B %Y %H:%M"):
        try:
            dt = datetime.strptime(clean, fmt)
            return dt.date(), dt.hour
        except ValueError:
            pass
    return None


def expand_hours(d_start: date, h_start: int, d_end: date, h_end: int) -> set[tuple[str, int]]:
    out = set()
    epoch = date(2000, 1, 1)
    idx_s = (d_start - epoch).days * 24 + h_start
    idx_e = (d_end - epoch).days * 24 + h_end
    for idx in range(idx_s, idx_e + 1):
        q, r = divmod(idx - 1, 24)
        cur_d = epoch + timedelta(days=q)
        cur_h = r + 1
        out.add((cur_d.strftime("%Y-%m-%d"), cur_h))
    return out


def fetch_upcoming_for_date(api_key: str, target_date: str) -> dict[int, dict]:
    """Ambil Booking Upcoming GoSport OpenAPI v2 khusus 1 tanggal (~0.3 detik)."""
    if not api_key:
        return {}
    params = urllib.parse.urlencode({
        "start_period": target_date,
        "end_period": target_date,
        "page": "1",
        "results_per_page": "100",
    })
    url = f"{API_BASE}/order/upcomming?{params}"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "GoSportAutoCloseWorker/1.0",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return {}
        raise RuntimeError(f"GoSport OpenAPI HTTP {e.code}") from e

    by_hour: dict[int, dict] = {}
    for row in payload.get("data") or []:
        if str(row.get("date") or "").strip() != target_date:
            continue
        hh = int(normalize_hhmm(row.get("time") or "00:00").split(":")[0])
        by_hour[hh] = {
            "fullname": str(row.get("fullname") or "").strip(),
            "status": str(row.get("status") or "").strip(),
            "handphone": str(row.get("handphone") or "").strip(),
        }
    return by_hour


def group_consecutive_slots(items: list[dict]) -> list[dict]:
    """
    Gabungkan slot pending berurutan di tanggal & aktivitas sama agar 2 jam
    (misal 20:00 & 21:00) cukup ditutup 1x form di GoSport (Dari 20:00 -> Sampai 21:00).
    """
    parsed = []
    for item in items:
        d_str = str(item.get("date") or "").strip()
        t_str = normalize_hhmm(item.get("time") or "00:00")
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", d_str):
            continue
        h_int = int(t_str.split(":")[0])
        akt = str(item.get("aktivitas") or DEFAULT_AKTIVITAS).strip() or DEFAULT_AKTIVITAS
        parsed.append({**item, "date": d_str, "hour": h_int, "time": t_str, "aktivitas": akt})

    parsed.sort(key=lambda x: (x["date"], x["aktivitas"].lower(), x["hour"]))
    groups: list[dict] = []
    for slot in parsed:
        if (
            groups
            and groups[-1]["date"] == slot["date"]
            and groups[-1]["aktivitas"].lower() == slot["aktivitas"].lower()
            and groups[-1]["end_hour"] + 1 == slot["hour"]
        ):
            groups[-1]["end_hour"] = slot["hour"]
            groups[-1]["slots"].append(slot)
        else:
            groups.append({
                "date": slot["date"],
                "aktivitas": slot["aktivitas"],
                "start_hour": slot["hour"],
                "end_hour": slot["hour"],
                "slots": [slot],
            })
    return groups


def save_local_note(group: dict):
    try:
        notes_data = {"updated_at": "", "notes": {}}
        if DEFAULT_NOTES_PATH.exists():
            notes_data = json.loads(DEFAULT_NOTES_PATH.read_text(encoding="utf-8"))
        notes_map = notes_data.setdefault("notes", {})
        first = group["slots"][0]
        d_str = group["date"]
        t_start = f"{group['start_hour']:02d}:00"
        t_end = f"{group['end_hour']:02d}:00"
        akt = group["aktivitas"]
        key = f"{d_str}|{t_start}|{d_str}|{t_end}|{akt.lower()}"
        now_str = datetime.now(WITA).strftime("%Y-%m-%d %H:%M:%S")
        notes_data["updated_at"] = now_str
        notes_map[key] = {
            "tanggal_dari": d_str,
            "jam_mulai": t_start,
            "tanggal_sampai": d_str,
            "jam_selesai": t_end,
            "aktivitas": akt,
            "nama_booking": str(first.get("nama_booking") or "").strip(),
            "no_wa": str(first.get("no_wa") or "").strip(),
            "keterangan": str(first.get("keterangan") or "").strip(),
            "updated_at": now_str,
        }
        DEFAULT_NOTES_PATH.parent.mkdir(parents=True, exist_ok=True)
        DEFAULT_NOTES_PATH.write_text(json.dumps(notes_data, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as exc:
        log(f"Peringatan gagal update gosport_tutup_notes.json: {exc}")


class GosportCmsSession:
    def __init__(self, profile_dir: Path, headless: bool = False):
        self.profile_dir = profile_dir
        self.headless = headless
        self._pw = None
        self.context = None
        self.page = None

    def start(self):
        from playwright.sync_api import sync_playwright

        self.profile_dir.mkdir(parents=True, exist_ok=True)
        self._pw = sync_playwright().start()

        launch_err = None
        for channel in ("msedge", "chrome", None):
            try:
                kwargs = {
                    "user_data_dir": str(self.profile_dir),
                    "headless": self.headless,
                    "viewport": {"width": 1280, "height": 800},
                }
                if channel:
                    kwargs["channel"] = channel
                self.context = self._pw.chromium.launch_persistent_context(**kwargs)
                log(f"Browser persisten terbuka (channel={channel or 'chromium'}).")
                break
            except Exception as exc:
                launch_err = exc
        if self.context is None:
            raise RuntimeError(f"Gagal membuka browser Playwright: {launch_err}")

        self.page = self.context.pages[0] if self.context.pages else self.context.new_page()
        self.ensure_on_tutup_page(wait_for_login=True)

    def stop(self):
        try:
            if self.context:
                self.context.close()
        except Exception:
            pass
        try:
            if self._pw:
                self._pw.stop()
        except Exception:
            pass

    def _is_tutup_table_visible(self) -> bool:
        try:
            return (
                "/arena_OW/show/tutup/66" in self.page.url
                and self.page.locator(".ant-table-row").count() > 0
            )
        except Exception:
            return False

    def _is_login_screen(self) -> bool:
        try:
            if "login" in (self.page.url or "").lower():
                return True
            if self.page.locator('input[type="password"]').count() > 0:
                return True
            return False
        except Exception:
            return True

    def _is_logged_in_dashboard(self) -> bool:
        try:
            if self._is_login_screen():
                return False
            has_nav = (
                self.page.locator(".ant-layout-sider, .ant-menu, .ant-table-row").count() > 0
            )
            return has_nav and "/gosport/dashboard" in (self.page.url or "")
        except Exception:
            return False

    def ensure_on_tutup_page(self, wait_for_login: bool = False, force_reload: bool = False):
        if force_reload or "/arena_OW/show/tutup/66" not in (self.page.url or ""):
            self.page.goto(GOSPORT_TUTUP_URL, wait_until="domcontentloaded", timeout=30000)

        try:
            self.page.locator(".ant-table-row").first.wait_for(state="visible", timeout=8000)
        except Exception:
            if not wait_for_login:
                raise RuntimeError("Sesi login GoSport CMS berakhir. Silakan login ulang di jendela browser worker.")
            log("================================================================")
            log("BELUM LOGIN GOSPORT CMS!")
            log("Silakan login GoSport CMS di jendela Microsoft Edge yang terbuka.")
            log("Cukup 1 kali saja — sesi login akan tersimpan permanen.")
            log("================================================================")
            while True:
                time.sleep(2)
                if self._is_logged_in_dashboard():
                    if "/arena_OW/show/tutup/66" not in (self.page.url or ""):
                        self.page.goto(GOSPORT_TUTUP_URL, wait_until="domcontentloaded", timeout=30000)
                        try:
                            self.page.locator(".ant-table-row").first.wait_for(state="visible", timeout=12000)
                        except Exception:
                            continue
                    if self._is_tutup_table_visible():
                        log("Login GoSport CMS berhasil! Sesi tersimpan & halaman Arena Tutup siap.")
                        break

        self._ensure_100_per_page()

    def _ensure_100_per_page(self):
        try:
            size_item = self.page.locator(".ant-pagination-options-size-changer .ant-select-selection-item").first
            if size_item.count() == 0:
                return
            current = size_item.inner_text().strip()
            if "100" in current:
                return
            size_item.scroll_into_view_if_needed()
            size_item.click()
            opt100 = self.page.locator(
                ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option"
            ).filter(has_text="100").first
            opt100.wait_for(state="visible", timeout=5000)
            opt100.click()
            time.sleep(0.9)
        except Exception:
            pass

    def get_page1_ongoing_rows(self) -> tuple[set[tuple[str, int]], dict[str, dict]]:
        """Ambil seluruh baris Ongoing Page 1 beserta `data-row-key` uniknya (~10ms via single JS evaluate)."""
        self.ensure_on_tutup_page(wait_for_login=False, force_reload=True)
        ongoing_slots: set[tuple[str, int]] = set()
        rows_by_key: dict[str, dict] = {}
        raw_rows = self.page.evaluate(
            """() => Array.from(document.querySelectorAll('tr.ant-table-row')).map(tr => ({
                key: (tr.getAttribute('data-row-key') || '').trim(),
                cells: Array.from(tr.querySelectorAll('td')).map(td => (td.innerText || '').trim())
            }))"""
        )
        for item in raw_rows or []:
            cells = item.get("cells") or []
            if len(cells) < 6:
                continue
            status = str(cells[5] or "").strip().lower()
            if status != "ongoing":
                continue
            p_start = parse_gosport_dt(cells[3])
            p_end = parse_gosport_dt(cells[4])
            if p_start and p_end:
                ongoing_slots |= expand_hours(p_start[0], p_start[1], p_end[0], p_end[1])
                row_key = str(item.get("key") or "").strip()
                if row_key:
                    rows_by_key[row_key] = {
                        "row_key": row_key,
                        "start_date": p_start[0].strftime("%Y-%m-%d"),
                        "start_hour": p_start[1],
                        "end_date": p_end[0].strftime("%Y-%m-%d"),
                        "end_hour": p_end[1],
                        "status": status,
                    }
        return ongoing_slots, rows_by_key

    def get_page1_ongoing_slots(self) -> set[tuple[str, int]]:
        """Ambil seluruh slot Ongoing dari Page 1 (100/halaman) untuk cek anti-double-tutup (~0.5 detik)."""
        slots, _ = self.get_page1_ongoing_rows()
        return slots

    def _select_date(self, input_locator, target_date_str: str):
        target_y, target_m, _ = [int(x) for x in target_date_str.split("-")]
        target_ym = target_y * 12 + target_m

        input_locator.click()
        dd = self.page.locator(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)").last
        dd.wait_for(state="visible", timeout=5000)
        header_view = dd.locator(".ant-picker-header-view")
        header_view.wait_for(state="visible", timeout=5000)

        for _ in range(18):
            h_text = header_view.inner_text().strip()
            m_match = re.search(r"([A-Za-z]{3})[A-Za-z]*", h_text)
            y_match = re.search(r"(20\d{2})", h_text)
            if m_match and y_match:
                cur_m = MONTH_MAP.get(m_match.group(1).lower(), 0)
                cur_y = int(y_match.group(1))
                cur_ym = cur_y * 12 + cur_m
                if cur_ym == target_ym:
                    break
                if cur_ym < target_ym:
                    dd.locator(".ant-picker-header-next-btn").click()
                else:
                    dd.locator(".ant-picker-header-prev-btn").click()
                time.sleep(0.12)
            else:
                break

        cell = dd.locator(f'.ant-picker-cell-in-view[title="{target_date_str}"]').first
        cell.wait_for(state="visible", timeout=5000)
        cell.click()

    def _select_time(self, select_locator, target_time: str):
        time.sleep(0.12)
        select_locator.click()
        dd = self.page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden)").last
        dd.wait_for(state="visible", timeout=5000)
        holder = dd.locator(".rc-virtual-list-holder").first
        holder.wait_for(state="visible", timeout=5000)
        dd.locator(".ant-select-item-option").first.wait_for(state="visible", timeout=5000)

        exact_pat = re.compile(rf"^\s*{re.escape(target_time)}\s*$")

        def try_click_option() -> bool:
            opt = dd.locator(f'.ant-select-item-option[title="{target_time}"]').first
            if opt.count() == 0:
                opt = dd.locator(".ant-select-item-option").filter(has_text=exact_pat).first
            if opt.count() > 0 and opt.is_visible():
                opt.scroll_into_view_if_needed()
                opt.click()
                time.sleep(0.10)
                return True
            return False

        # Cek langsung tanpa scroll dulu
        if try_click_option():
            return

        # Metode 1: Scroll bertahap via scrollTop + dispatch Event('scroll') agar rc-virtual-list pasti merender ulang
        holder.evaluate("el => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll', { bubbles: true })); }")
        time.sleep(0.08)
        inner_h = holder.evaluate(
            """el => {
                const inner = el.querySelector('.rc-virtual-list-holder-inner');
                return Math.max(el.scrollHeight || 0, inner ? inner.offsetHeight : 0, 900);
            }"""
        )
        max_scroll = max(int(inner_h) - 100, 900)
        step_px = 96
        for pos in list(range(0, max_scroll + step_px, step_px)) + [max_scroll]:
            holder.evaluate("(el, y) => { el.scrollTop = y; el.dispatchEvent(new Event('scroll', { bubbles: true })); }", pos)
            time.sleep(0.05)
            if try_click_option():
                return

        # Metode 2 (Fallback super andal): Hover holder & gulir dengan real mouse wheel dari atas ke bawah!
        box = holder.bounding_box()
        if box:
            cx = box["x"] + box["width"] * 0.5
            cy = box["y"] + box["height"] * 0.5
            self.page.mouse.move(cx, cy)
            holder.evaluate("el => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll', { bubbles: true })); }")
            time.sleep(0.08)
            for _ in range(28):
                if try_click_option():
                    return
                self.page.mouse.wheel(0, 120)
                time.sleep(0.05)

        raise RuntimeError(f"Opsi jam tidak ditemukan di dropdown: {target_time}")

    def submit_arena_tutup(self, aktivitas: str, target_date: str, start_hour: int, end_hour: int):
        """Isi & submit form '+ Tambah' Arena Tutup di GoSport CMS (~1.5 detik)."""
        t_start = f"{start_hour:02d}:00"
        t_end = f"{end_hour:02d}:00"

        btn_tambah = self.page.get_by_role("button", name=re.compile(r"Tambah", re.I)).first
        btn_tambah.wait_for(state="visible", timeout=8000)
        btn_tambah.click()

        modal = self.page.locator(".ant-modal-content").last
        modal.wait_for(state="visible", timeout=6000)
        form = self.page.locator("#newInsert")

        try:
            # 1. Lapangan / Aktivitas
            form.locator(".ant-select .ant-select-selector").nth(0).click()
            dd_lap = self.page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden)").last
            dd_lap.wait_for(state="visible", timeout=5000)
            dd_lap.locator(".ant-select-item-option").filter(has_text=aktivitas).first.click()

            # 2. Dari (Tanggal + Jam) & Sampai (Tanggal + Jam)
            self._select_date(form.locator(".ant-picker input").nth(0), target_date)
            self._select_time(form.locator(".ant-select .ant-select-selector").nth(1), t_start)
            self._select_date(form.locator(".ant-picker input").nth(1), target_date)
            self._select_time(form.locator(".ant-select .ant-select-selector").nth(2), t_end)

            # 3. Verifikasi nilai form sebelum klik Simpan
            v_lap = form.locator(".ant-select").nth(0).locator(".ant-select-selection-item").inner_text().strip()
            v_dm = form.locator(".ant-picker input").nth(0).input_value().strip()
            v_jm = form.locator(".ant-select").nth(1).locator(".ant-select-selection-item").inner_text().strip()
            v_ds = form.locator(".ant-picker input").nth(1).input_value().strip()
            v_js = form.locator(".ant-select").nth(2).locator(".ant-select-selection-item").inner_text().strip()

            if v_lap != aktivitas or v_dm != target_date or v_jm != t_start or v_ds != target_date or v_js != t_end:
                raise RuntimeError(
                    f"Verifikasi form tidak cocok: lap={v_lap!r}, dari={v_dm} {v_jm}, sampai={v_ds} {v_js}"
                )

            # 4. Klik Simpan & tunggu modal tertutup
            modal.get_by_role("button", name=re.compile(r"Simpan", re.I)).first.click()
            modal.wait_for(state="hidden", timeout=12000)
            time.sleep(0.5)
        except Exception:
            # Tutup modal agar percobaan berikutnya selalu mulai dari halaman bersih
            try:
                self.page.keyboard.press("Escape")
                time.sleep(0.15)
                if modal.is_visible():
                    modal.get_by_role("button", name=re.compile(r"Batal|Cancel", re.I)).first.click()
            except Exception:
                pass
            raise

    def submit_arena_tutup_and_capture_key(
        self,
        aktivitas: str,
        target_date: str,
        start_hour: int,
        end_hour: int,
        before_rows: dict[str, dict] | None = None,
    ) -> tuple[str, dict[str, dict]]:
        """Tutup 1 blok jadwal lalu tangkap `data-row-key` unik yang BARU dibuat agar hapus hold 100% presisi."""
        if before_rows is None:
            _, before_rows = self.get_page1_ongoing_rows()
        before_keys = set(before_rows.keys())

        self.submit_arena_tutup(aktivitas, target_date, start_hour, end_hour)
        time.sleep(0.6)

        _, after_rows = self.get_page1_ongoing_rows()
        new_keys = [
            k for k, info in after_rows.items()
            if k not in before_keys
            and info["start_date"] == target_date
            and info["end_date"] == target_date
            and info["start_hour"] == start_hour
            and info["end_hour"] == end_hour
        ]
        if len(new_keys) == 1:
            return new_keys[0], after_rows
        if new_keys:
            new_keys.sort(key=lambda x: int(x) if x.isdigit() else 0, reverse=True)
            return new_keys[0], after_rows
        return "", after_rows

    def delete_arena_tutup_by_exact_key(self, row_key: str, target_date: str, start_hour: int, end_hour: int) -> bool:
        """
        PENGAMAN SUPER KETAT ANTI-SALAH-HAPUS:
        Hanya menghapus 1 baris yang `data-row-key`-nya 100% cocok + status Ongoing + tanggal & jam persis sama!
        """
        clean_key = str(row_key or "").strip()
        if not clean_key or not clean_key.isdigit():
            log(f"ABORT HAPUS: row_key tidak valid ({clean_key!r}) -> tidak menyentuh jadwal lain!")
            return False

        _, rows_by_key = self.get_page1_ongoing_rows()
        info = rows_by_key.get(clean_key)
        if not info:
            log(f"SKIP HAPUS: baris data-row-key={clean_key} sudah tidak berstatus Ongoing di GoSport CMS.")
            return True

        # Verifikasi silang tanggal & jam 100% persis sebelum menyentuh tombol hapus!
        if (
            info["start_date"] != target_date
            or info["end_date"] != target_date
            or info["start_hour"] != start_hour
            or info["end_hour"] != end_hour
        ):
            log(
                f"ABORT HAPUS KEAMANAN: data-row-key={clean_key} punya jadwal "
                f"({info['start_date']} {info['start_hour']:02d}:00-{info['end_hour']:02d}:00) "
                f"tidak cocok target ({target_date} {start_hour:02d}:00-{end_hour:02d}:00)!"
            )
            return False

        row_loc = self.page.locator(f'tr.ant-table-row[data-row-key="{clean_key}"]')
        if row_loc.count() != 1:
            log(f"ABORT HAPUS: ditemukan {row_loc.count()} baris untuk data-row-key={clean_key} (harus tepat 1).")
            return False

        del_btn = row_loc.locator("button.ant-btn-danger").first
        if del_btn.count() == 0:
            log(f"ABORT HAPUS: tombol hapus tidak ditemukan pada baris data-row-key={clean_key}.")
            return False

        del_btn.scroll_into_view_if_needed()
        del_btn.click()
        time.sleep(0.35)

        confirm_selectors = [
            ".ant-modal-confirm .ant-btn-primary",
            ".ant-modal-confirm .ant-btn-danger",
            ".ant-popover:not(.ant-popover-hidden) .ant-btn-primary",
            ".ant-modal-content .ant-btn-primary",
        ]
        confirmed = False
        for sel in confirm_selectors:
            btn = self.page.locator(sel).last
            if btn.count() > 0 and btn.is_visible():
                btn.click()
                confirmed = True
                break
        if not confirmed:
            ok_btn = self.page.get_by_role("button", name=re.compile(r"^(ya|yes|ok|hapus|delete|confirm)$", re.I)).last
            if ok_btn.count() > 0 and ok_btn.is_visible():
                ok_btn.click()
                confirmed = True

        time.sleep(1.0)
        _, after_rows = self.get_page1_ongoing_rows()
        if clean_key not in after_rows:
            log(f"SUKSES LEPAS HOLD GOSPORT: baris data-row-key={clean_key} [{target_date} {start_hour:02d}:00-{end_hour:02d}:00] dibuka kembali.")
            return True
        log(f"PERINGATAN: baris data-row-key={clean_key} masih muncul setelah klik hapus (confirmed={confirmed}).")
        return False


def init_firestore(sa_path: Path):
    import firebase_admin
    from firebase_admin import credentials, firestore

    if not sa_path.exists():
        raise SystemExit(f"ERROR: File service account tidak ditemukan: {sa_path}")
    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(str(sa_path)))
    return firestore.client()


def process_pending_groups(db, cms: GosportCmsSession, api_key: str, pending_docs: dict[str, dict]):
    if not pending_docs:
        return
    groups = group_consecutive_slots(list(pending_docs.values()))
    if not groups:
        return

    log(f"Memproses {len(pending_docs)} slot pending ({len(groups)} blok jadwal)...")

    # Cache 1x baca tabel Ongoing Page 1 untuk seluruh batch ini (~0.5 detik)
    t0 = time.perf_counter()
    ongoing_slots = cms.get_page1_ongoing_slots()
    upcoming_cache: dict[str, dict[int, dict]] = {}

    for group in groups:
        d_str = group["date"]
        akt = group["aktivitas"]
        hours = list(range(group["start_hour"], group["end_hour"] + 1))

        # 1) Cek bentrok Booking Upcoming GoSport OpenAPI v2 khusus tanggal ini (~0.3 detik)
        if d_str not in upcoming_cache:
            upcoming_cache[d_str] = fetch_upcoming_for_date(api_key, d_str)
        up_for_day = upcoming_cache[d_str]

        up_conflicts = []
        for h in hours:
            if h in up_for_day:
                b = up_for_day[h]
                up_conflicts.append(f"{h:02d}:00 ({b['fullname']} • {b['status']})")

        if up_conflicts:
            reason = "Bentrok Booking Upcoming GoSport: " + ", ".join(up_conflicts)
            log(f"BENTROK [{d_str} {group['start_hour']:02d}:00-{group['end_hour']:02d}:00] -> {reason}")
            batch = db.batch()
            for s in group["slots"]:
                ref = db.collection("manual_closures").document(s["slot_id"])
                batch.set(ref, {
                    "gosport_status": "conflict_gosport",
                    "gosport_sync_note": reason,
                    "gosport_checked_at": now_wita_str(),
                }, merge=True)
            batch.commit()
            continue

        # 2) Cek apakah sudah tertutup di GoSport CMS (idempotent, anti-double-tutup!)
        hours_to_close = [h for h in hours if (d_str, h) not in ongoing_slots]
        if not hours_to_close:
            log(f"SUDAH TERTUTUP [{d_str} {group['start_hour']:02d}:00-{group['end_hour']:02d}:00] -> tandai synced_gosport.")
            batch = db.batch()
            for s in group["slots"]:
                ref = db.collection("manual_closures").document(s["slot_id"])
                batch.set(ref, {
                    "gosport_status": "synced_gosport",
                    "gosport_synced_at": now_wita_str(),
                    "gosport_sync_note": "Sudah tertutup di GoSport CMS",
                }, merge=True)
            batch.commit()
            continue

        # Jika sebagian jam sudah tutup dan sebagian belum, tutup rentang sisanya per blok berurutan
        sub_ranges: list[tuple[int, int]] = []
        for h in hours_to_close:
            if sub_ranges and sub_ranges[-1][1] + 1 == h:
                sub_ranges[-1] = (sub_ranges[-1][0], h)
            else:
                sub_ranges.append((h, h))

        try:
            for sh, eh in sub_ranges:
                last_err = None
                for attempt in range(1, 3):
                    try:
                        if attempt > 1:
                            log(f"  Retry #{attempt} tutup [{d_str} {sh:02d}:00-{eh:02d}:00]...")
                            cms.ensure_on_tutup_page(wait_for_login=False, force_reload=True)
                        cms.submit_arena_tutup(akt, d_str, sh, eh)
                        last_err = None
                        break
                    except Exception as e_try:
                        last_err = e_try
                        time.sleep(0.6)
                if last_err is not None:
                    raise last_err
                for h in range(sh, eh + 1):
                    ongoing_slots.add((d_str, h))
            elapsed = time.perf_counter() - t0
            log(
                f"SUKSES TUTUP GOSPORT [{d_str} {group['start_hour']:02d}:00-{group['end_hour']:02d}:00] "
                f"({group['slots'][0].get('nama_booking', '-')}) dalam {elapsed:.1f} detik!"
            )

            batch = db.batch()
            for s in group["slots"]:
                ref = db.collection("manual_closures").document(s["slot_id"])
                batch.set(ref, {
                    "gosport_status": "synced_gosport",
                    "gosport_synced_at": now_wita_str(),
                    "gosport_sync_note": "Ditutup otomatis di GoSport CMS",
                }, merge=True)
            batch.commit()
            save_local_note(group)
        except Exception as exc:
            log(f"ERROR tutup [{d_str} {group['start_hour']:02d}:00-{group['end_hour']:02d}:00]: {exc}")


def check_order_status_on_server(order_id: str) -> str:
    """Cek status final order langsung ke Vercel /api/payment-status (DOKU API) sebelum melepas hold!"""
    if not order_id:
        return ""
    url = f"https://singarajasoccerfield.my.id/api/payment-status?order_id={urllib.parse.quote(order_id)}"
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "GoSportHoldWorker/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
            return str(data.get("status") or "").lower()
    except Exception as exc:
        log(f"  [Hold Check] Gagal cek status server untuk {order_id}: {exc}")
        return ""


def process_payment_holds(db, cms: GosportCmsSession, api_key: str, holds_override: list[dict] | None = None):
    """
    Opsi A — Kunci Sementara GoSport saat Checkout DOKU (10 Menit) & Lepas Aman jika Cancel/Expired:
    1) pending_hold_close (masih aktif): tutup sementara di GoSport CMS & catat exact `data-row-key`.
    2) pending_hold_release / held_in_gosport expired (> 10 menit + 30 dtk toleransi):
       - Cek 4 lapis: order_id bukan paid (cek DOKU API), manual_closures tidak ada, exact data-row-key,
         dan tanggal + jam persis sama! Tidak mungkin menghapus jadwal tutup lainnya!
    """
    now_ms = int(time.time() * 1000)
    if holds_override is not None:
        all_holds = list(holds_override)
    else:
        all_holds = []
        for doc in db.collection("payment_holds").stream():
            d = doc.to_dict() or {}
            d["slot_id"] = doc.id
            all_holds.append(d)
    if not all_holds:
        return

    # --- A) PROSES PENUTUPAN SEMENTARA (pending_hold_close) ---
    to_close = [
        h for h in all_holds
        if h.get("gosport_hold_status") == "pending_hold_close"
        and int(h.get("expires_at_ms") or 0) > now_ms
    ]
    if to_close:
        log(f"Memproses {len(to_close)} slot hold checkout DOKU (kunci sementara 10 menit di GoSport)...")
        # Kelompokkan per order_id + tanggal + blok jam berurutan agar 1 baris hold = 1 data-row-key unik!
        by_order_date: dict[tuple[str, str], list[dict]] = {}
        for h in to_close:
            key = (str(h.get("order_id") or ""), str(h.get("date") or ""))
            by_order_date.setdefault(key, []).append(h)

        ongoing_slots, current_rows = cms.get_page1_ongoing_rows()
        upcoming_cache: dict[str, dict[int, dict]] = {}

        for (oid, d_str), items in by_order_date.items():
            if not oid or not d_str:
                continue
            items.sort(key=lambda x: int(x.get("hour") or int(str(x.get("time", "0")).split(":")[0])))
            # Pecah jadi rentang jam berurutan
            blocks: list[list[dict]] = []
            for it in items:
                hr = int(it.get("hour") or int(str(it.get("time", "0")).split(":")[0]))
                it["_hr"] = hr
                if blocks and blocks[-1][-1]["_hr"] + 1 == hr:
                    blocks[-1].append(it)
                else:
                    blocks.append([it])

            if d_str not in upcoming_cache:
                upcoming_cache[d_str] = fetch_upcoming_for_date(api_key, d_str)
            up_day = upcoming_cache[d_str]

            for blk in blocks:
                sh = blk[0]["_hr"]
                eh = blk[-1]["_hr"]
                akt = str(blk[0].get("aktivitas") or DEFAULT_AKTIVITAS)
                # Cek jika sudah ada di Upcoming GoSport atau SUDAH tertutup sebelum hold -> JANGAN buat/hapus!
                if any(h in up_day for h in range(sh, eh + 1)):
                    log(f"HOLD SKIP [{oid} {d_str} {sh:02d}:00-{eh:02d}:00]: sudah ada di Upcoming GoSport.")
                    for it in blk:
                        db.collection("payment_holds").document(it["slot_id"]).set({
                            "gosport_hold_status": "skipped_upcoming",
                            "updated_at": now_wita_str(),
                        }, merge=True)
                    continue

                if any((d_str, h) in ongoing_slots for h in range(sh, eh + 1)):
                    log(f"HOLD SKIP [{oid} {d_str} {sh:02d}:00-{eh:02d}:00]: sebagian/seluruh jam sudah tertutup sebelumnya -> ditandai preexisting_closed (tidak akan disentuh).")
                    for it in blk:
                        db.collection("payment_holds").document(it["slot_id"]).set({
                            "gosport_hold_status": "preexisting_closed",
                            "updated_at": now_wita_str(),
                        }, merge=True)
                    continue

                try:
                    t0 = time.perf_counter()
                    row_key, current_rows = cms.submit_arena_tutup_and_capture_key(
                        akt, d_str, sh, eh, before_rows=current_rows
                    )
                    for h in range(sh, eh + 1):
                        ongoing_slots.add((d_str, h))
                    el = time.perf_counter() - t0
                    log(
                        f"HOLD GOSPORT AKTIF [{oid} {d_str} {sh:02d}:00-{eh:02d}:00] "
                        f"data-row-key={row_key or 'UNKNOWN'} ({el:.1f} dtk)"
                    )
                    batch = db.batch()
                    for it in blk:
                        batch.set(db.collection("payment_holds").document(it["slot_id"]), {
                            "gosport_hold_status": "held_in_gosport",
                            "gosport_row_key": row_key,
                            "gosport_hold_date": d_str,
                            "gosport_hold_start_hour": sh,
                            "gosport_hold_end_hour": eh,
                            "gosport_held_at": now_wita_str(),
                        }, merge=True)
                    batch.commit()
                except Exception as exc:
                    log(f"ERROR hold GoSport [{oid} {d_str} {sh:02d}:00-{eh:02d}:00]: {exc}")

    # --- B) PROSES PELEPASAN HOLD EXPIRED / CANCEL (4 LAPIS PENGAMAN!) ---
    grace_ms = 30_000  # 30 detik toleransi setelah batas 10 menit DOKU
    to_release = [
        h for h in all_holds
        if h.get("gosport_hold_status") == "pending_hold_release"
        or (
            h.get("gosport_hold_status") == "held_in_gosport"
            and int(h.get("expires_at_ms") or 0) > 0
            and int(h.get("expires_at_ms") or 0) + grace_ms < now_ms
        )
        or (
            h.get("gosport_hold_status") in ("pending_hold_close", "preexisting_closed", "skipped_upcoming", None, "")
            and int(h.get("expires_at_ms") or 0) > 0
            and int(h.get("expires_at_ms") or 0) + grace_ms < now_ms
        )
    ]
    if not to_release:
        return

    # Kelompokkan berdasarkan (order_id, gosport_row_key) agar 1 baris CMS dihapus 1x saja!
    rel_groups: dict[tuple[str, str], list[dict]] = {}
    for h in to_release:
        rk = str(h.get("gosport_row_key") or "").strip()
        oid = str(h.get("order_id") or "").strip()
        rel_groups.setdefault((oid, rk), []).append(h)

    for (oid, row_key), items in rel_groups.items():
        # Jika tidak pernah dibuat baris hold baru di GoSport (atau preexisting_closed), hapus dokumen hold Firestore saja!
        hold_st = str(items[0].get("gosport_hold_status") or "")
        if not row_key or hold_st not in ("held_in_gosport", "pending_hold_release"):
            batch = db.batch()
            for it in items:
                batch.delete(db.collection("payment_holds").document(it["slot_id"]))
            batch.commit()
            continue

        # PENGAMAN LAPIS 1: Cek status order langsung ke server DOKU (/api/payment-status) bila masih pending!
        order_doc = db.collection("payment_orders").document(oid).get() if oid else None
        order_data = order_doc.to_dict() if (order_doc and order_doc.exists) else {}
        order_status = str(order_data.get("status") or "").lower()

        if order_status == "pending":
            srv_status = check_order_status_on_server(oid)
            if srv_status:
                order_status = srv_status

        if order_status == "paid":
            log(f"AMAN! Order {oid} ternyata SUDAH LUNAS -> BATALKAN hapus hold data-row-key={row_key} (tetap tertutup di GoSport)!")
            batch = db.batch()
            for it in items:
                batch.delete(db.collection("payment_holds").document(it["slot_id"]))
            batch.commit()
            continue

        # PENGAMAN LAPIS 2: Pastikan TIDAK ADA satupun slot di manual_closures (booking lunas / tutup manual Admin)!
        any_in_manual = False
        for it in items:
            msnap = db.collection("manual_closures").document(it["slot_id"]).get()
            if msnap.exists:
                any_in_manual = True
                log(f"AMAN! Slot {it['slot_id']} sudah ada di manual_closures -> BATALKAN hapus data-row-key={row_key}!")
                break
        if any_in_manual:
            batch = db.batch()
            for it in items:
                batch.delete(db.collection("payment_holds").document(it["slot_id"]))
            batch.commit()
            continue

        # PENGAMAN LAPIS 3 & 4: Hapus HANYA baris dengan exact data-row-key + tanggal & jam persis sama!
        d_str = str(items[0].get("gosport_hold_date") or items[0].get("date") or "")
        sh = int(items[0].get("gosport_hold_start_hour") or items[0].get("hour") or 0)
        eh = int(items[0].get("gosport_hold_end_hour") or items[0].get("hour") or 0)

        try:
            ok_del = cms.delete_arena_tutup_by_exact_key(row_key, d_str, sh, eh)
            if ok_del:
                batch = db.batch()
                for it in items:
                    batch.delete(db.collection("payment_holds").document(it["slot_id"]))
                batch.commit()
        except Exception as exc:
            log(f"ERROR lepas hold GoSport [{oid} key={row_key}]: {exc}")


def main():
    disable_windows_quick_edit()
    load_dotenv(DEFAULT_ENV_PATH)

    parser = argparse.ArgumentParser(description="Real-time GoSport CMS Auto-Close + Safe 10-Min Hold Worker")
    parser.add_argument("--once", action="store_true", help="Proses antrean pending_gosport & payment_holds 1x lalu keluar")
    parser.add_argument("--headless", action="store_true", help="Jalankan browser tanpa jendela (hanya setelah pernah login 1x)")
    parser.add_argument("--sa-path", default=str(DEFAULT_SA_PATH))
    parser.add_argument("--profile-dir", default=str(DEFAULT_PROFILE_DIR))
    args = parser.parse_args()

    api_key = os.environ.get("GOSPORT_API_KEY", "").strip()
    if not api_key:
        log("PERINGATAN: GOSPORT_API_KEY kosong — cek bentrok Upcoming akan dilewati!")

    db = init_firestore(Path(args.sa_path))
    cms = GosportCmsSession(Path(args.profile_dir), headless=args.headless)
    cms.start()

    from google.cloud.firestore_v1.base_query import FieldFilter

    pending_query = db.collection("manual_closures").where(
        filter=FieldFilter("gosport_status", "==", "pending_gosport")
    )
    holds_col = db.collection("payment_holds")

    if args.once:
        docs = {d.id: {**d.to_dict(), "slot_id": d.id} for d in pending_query.stream()}
        if docs:
            process_pending_groups(db, cms, api_key, docs)
        process_payment_holds(db, cms, api_key)
        cms.stop()
        return

    event_q: queue.Queue[dict[str, dict]] = queue.Queue()
    hold_q: queue.Queue[list[dict]] = queue.Queue()
    latest_holds_cache: list[dict] = []

    def on_snapshot(col_snapshot, changes, read_time):
        docs = {}
        for doc in col_snapshot:
            data = doc.to_dict() or {}
            data["slot_id"] = doc.id
            docs[doc.id] = data
        if docs:
            event_q.put(docs)

    def on_holds_snapshot(col_snapshot, changes, read_time):
        items = []
        for doc in col_snapshot:
            data = doc.to_dict() or {}
            data["slot_id"] = doc.id
            items.append(data)
        hold_q.put(items)

    watch = pending_query.on_snapshot(on_snapshot)
    watch_holds = holds_col.on_snapshot(on_holds_snapshot)
    log("Worker AKTIF & STANDBY! Memantau booking lunas + hold checkout DOKU 10 menit secara real-time (Anti-Pause Aktif)...")

    last_hold_sweep = 0.0
    try:
        while True:
            got_manual = None
            got_hold_update = False
            try:
                got_manual = event_q.get(timeout=1.0)
            except queue.Empty:
                pass

            while True:
                try:
                    latest_holds_cache = hold_q.get_nowait()
                    got_hold_update = True
                except queue.Empty:
                    break

            if got_manual is not None:
                time.sleep(0.8)
                while True:
                    try:
                        got_manual = event_q.get_nowait()
                    except queue.Empty:
                        break
                try:
                    process_pending_groups(db, cms, api_key, got_manual)
                except Exception as exc:
                    log(f"Kesalahan saat memproses antrean manual: {exc}")
                    time.sleep(3)

            now_mono = time.monotonic()
            if latest_holds_cache and (got_hold_update or (now_mono - last_hold_sweep >= 10.0)):
                last_hold_sweep = now_mono
                if got_hold_update:
                    time.sleep(0.4)
                    while True:
                        try:
                            latest_holds_cache = hold_q.get_nowait()
                        except queue.Empty:
                            break
                try:
                    process_payment_holds(db, cms, api_key, holds_override=latest_holds_cache)
                except Exception as exc:
                    log(f"Kesalahan saat memproses hold DOKU: {exc}")
                    time.sleep(3)
    except KeyboardInterrupt:
        log("Worker dihentikan oleh pengguna.")
    finally:
        try:
            watch.unsubscribe()
        except Exception:
            pass
        try:
            watch_holds.unsubscribe()
        except Exception:
            pass
        cms.stop()


if __name__ == "__main__":
    main()
