"""Bangun bot.py versi BOT LOKAL: salin mesin posting FB dari bot.py lama,
ganti orkestrasi jadi polling jadwal.json via GitHub API tiap 2 menit."""
import re
import os
import py_compile

LAMA = open('/tmp/botlama/bot.py').read()

def ambil_fungsi(nama):
    m = re.search(rf'^def {nama}\(.*?(?=^def |\Z)', LAMA, re.S | re.M)
    assert m, f'fungsi {nama} gak ketemu'
    return m.group(0).rstrip() + '\n'

VERBATIM = ''.join(ambil_fungsi(n) for n in [
    'sekarang_wib', 'kirim_telegram', 'kirim_foto_telegram', 'siapkan_foto',
    'pilih_model_groq_aktif', 'tanya_groq', 'buat_konten_ai', 'siapkan_cookies',
    'ketik_pelan', 'pindai_layar_fb',
])

# blok penuh sesi Facebook: dari tahap BUKA_FACEBOOK sampai browser.close() — dipakai utuh
m = re.search(r'(        tahap = "BUKA_FACEBOOK_MARKETPLACE".*?^            browser\.close\(\)\n)', LAMA, re.S | re.M)
assert m, 'blok sesi FB gak ketemu'
BLOK_POSTING = m.group(1)

BOT_BARU = '''"""
BOT LOKAL — auto-post laptop ke Facebook Marketplace untuk web katalog GLM Store.
Jalan di laptop sendiri (TANPA GitHub Actions): memantau jadwal.json di repo
andikur01/bot-auto-fb tiap 2 menit; saat waktunya tiba, ambil unit pertama yang
status_fb "belum", posting ke FB Marketplace, lalu:
  - stok.json      -> status_fb "sudah" + waktu_post_fb
  - riwayat_post.json -> entri baru (web memunculkan toast "Berhasil Post")
  - jadwal.json    -> jadwal_berikutnya = jam dasar berikutnya + MENIT ACAK 0-59
    (contoh: dasar 05:00 -> bisa 05:13, 05:47, dst. — anti-ban otomatis)

CARA PAKAI DI LAPTOP:
  1. pip install requests pillow groq playwright && python -m playwright install chromium
  2. Buat file .env di samping bot.py (atau set sebagai environment variable):
     GITHUB_TOKEN=ghp_xxx           (token repo, izin contents:write)
     GITHUB_REPO=andikur01/bot-auto-fb
     GITHUB_BRANCH=main
     GROQ_API_KEY=gsk_xxx
     FB_COOKIES_JSON=[{...cookies facebook...}]
     TELEGRAM_BOT_TOKEN=...   (opsional)
     TELEGRAM_CHAT_ID=...     (opsional)
  3. python bot.py   -> biarkan jalan terus; pengacakan menit ditangani di sini.
"""
import os
import re
import json
import time
import random
import base64
import traceback
from datetime import datetime, timedelta, timezone

import requests
from PIL import Image, ImageEnhance, ImageOps
from groq import Groq
from playwright.sync_api import sync_playwright

# ---- muat .env sederhana dari sebelah bot.py (tanpa dependensi python-dotenv) ----
def muat_env_lokal():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    if os.path.exists(path):
        for baris in open(path, encoding="utf-8"):
            baris = baris.strip()
            if baris and not baris.startswith("#") and "=" in baris:
                kunci, nilai = baris.split("=", 1)
                os.environ.setdefault(kunci.strip(), nilai.strip())

muat_env_lokal()

# PENGAMAN: bot ini khusus LOKAL di laptop. Kalau ternyata masih dipicu GitHub
# Actions (event schedule/dispatch), langsung keluar tanpa posting apa pun.
if os.getenv("GITHUB_EVENT_NAME"):
    print("Terpicu GitHub Actions — dinonaktifkan. Posting kini lewat BOT LOKAL di laptop (python bot.py).")
    raise SystemExit(0)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID")
FB_COOKIES_JSON = os.getenv("FB_COOKIES_JSON")

GH_TOKEN = os.getenv("GITHUB_TOKEN", "")
GH_REPO = os.getenv("GITHUB_REPO", "andikur01/bot-auto-fb")
GH_BRANCH = os.getenv("GITHUB_BRANCH", "main")
GH_API = "https://api.github.com"
JEDA_PANTAU_DETIK = 120  # memantau jadwal.json tiap 2 menit

WIB = timezone(timedelta(hours=7))


def sekarang_wib():
    return datetime.now(WIB)


def gh_header():
    return {
        "Authorization": f"Bearer {GH_TOKEN}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "bot-lokal-glmstore",
    }


def gh_api(path, method="GET", body=None):
    req = requests.Request(
        method, GH_API + path,
        headers=gh_header(),
        data=json.dumps(body).encode() if body else None,
    )
    with requests.Session().send(req.prepare(), timeout=30) as r:
        if r.status_code >= 300 and r.status_code != 404:
            raise RuntimeError(f"GitHub API {method} {path} -> HTTP {r.status_code}: {r.text[:200]}")
        return r.status_code, (r.json() if r.status_code != 204 and r.content else {})


def gh_baca_file(path):
    """Return (teks, sha) — (None, None) kalau file belum ada."""
    status, data = gh_api(f"/repos/{GH_REPO}/contents/{path}?ref={GH_BRANCH}")
    if status != 200 or "content" not in data:
        return None, None
    teks = base64.b64decode(data["content"]).decode("utf-8")
    return teks, data.get("sha")


def gh_baca_json(path, bawaan):
    teks, _ = gh_baca_file(path)
    if not teks:
        return bawaan
    try:
        return json.loads(teks)
    except Exception:
        return bawaan


def gh_tulis_file(path, isi, pesan):
    _, sha = gh_baca_file(path)
    status, _ = gh_api(
        f"/repos/{GH_REPO}/contents/{path}",
        method="PUT",
        body={"message": pesan, "content": base64.b64encode(isi.encode("utf-8")).decode(), "branch": GH_BRANCH, **({"sha": sha} if sha else {})},
    )
    return status


def gh_unduh_file(path):
    """Unduh file biner (foto) dari folder images/ di repo -> path lokal sementara."""
    status, data = gh_api(f"/repos/{GH_REPO}/contents/{path}?ref={GH_BRANCH}")
    if status != 200 or "content" not in data:
        raise FileNotFoundError(f"Foto {path} tidak ada di repo ({GH_REPO}).")
    isi = base64.b64decode(data["content"])
    with open("temp_foto_gh.bin", "wb") as f:
        f.write(isi)
    return "temp_foto_gh.bin"


def kirim_telegram(pesan):
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        return
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    try:
        requests.post(url, data={"chat_id": TELEGRAM_CHAT_ID, "text": pesan[:3900]}, timeout=15)
    except Exception as e:
        print(f"Gagal kirim Telegram: {e}")


def kirim_foto_telegram(path_foto, caption=""):
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID or not os.path.exists(path_foto):
        return
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendPhoto"
    try:
        with open(path_foto, "rb") as f:
            requests.post(url, data={"chat_id": TELEGRAM_CHAT_ID, "caption": caption[:1000]}, files={"photo": f}, timeout=20)
    except Exception as e:
        print(f"Gagal kirim foto Telegram: {e}")


def resolusi_foto(sumber):
    """foto "images/xxx.jpg" dari stok.json -> diunduh dari repo ke file lokal."""
    if sumber and str(sumber).startswith("images/"):
        return gh_unduh_file(sumber)
    return sumber


def hitung_jadwal_berikutnya(jadwal):
    """Jam dasar tetap, MENIT ACAK 0-59 (contoh: 05:00 -> 05:13 / 05:47 / ...)."""
    now = sekarang_wib()
    jam_list = jadwal.get("jam_dasar") or ["05:00", "14:00", "19:30"]
    kandidat = []
    for hari_tambah in [0, 1, 2]:
        tgl = now.date() + timedelta(days=hari_tambah)
        for jam_str in jam_list:
            try:
                hh, mm = map(int, str(jam_str).strip().split(":"))
                t = datetime(tgl.year, tgl.month, tgl.day, hh, mm, tzinfo=WIB)
                if t > now:
                    kandidat.append(t)
            except Exception:
                continue
    if not kandidat:
        t = (now + timedelta(days=1)).replace(hour=9, minute=0, second=0, microsecond=0)
        kandidat.append(t)
    kandidat.sort()
    berikutnya = kandidat[0] + timedelta(minutes=random.randint(0, 59))
    return berikutnya.strftime("%Y-%m-%d %H:%M")


def ambil_unit_berikutnya():
    """Unit pertama dengan status_fb != "sudah" (kalau semua sudah, putar dari yang paling lama)."""
    daftar = gh_baca_json("stok.json", [])
    if isinstance(daftar, list) and daftar:
        for item in daftar:
            if item.get("status_fb") != "sudah":
                return item, daftar
        daftar.sort(key=lambda x: x.get("waktu_post_fb", ""))
        return daftar[0], daftar
    raise FileNotFoundError("stok.json kosong / belum ada — sinkronkan stok dari web dulu.")


def simpan_hasil(unit, semua_stok, judul_ai, harga_angka):
    """Status unit -> sudah; riwayat +; jadwal berikutnya = acak menit. Semua ke GitHub."""
    waktu_skrg = sekarang_wib().strftime("%Y-%m-%d %H:%M:%S")
    unit["status_fb"] = "sudah"
    unit["waktu_post_fb"] = waktu_skrg
    gh_tulis_file("stok.json", json.dumps(semua_stok, indent=2), f"Unit {unit.get('id')} diposting bot lokal ({waktu_skrg} WIB)")

    riwayat = gh_baca_json("riwayat_post.json", [])
    riwayat.insert(0, {
        "id": str(int(time.time())),
        "waktu": waktu_skrg,
        "unit_id": unit.get("id", ""),
        "merek": unit.get("merek", judul_ai),
        "judul_post": judul_ai,
        "harga": harga_angka,
        "status": "berhasil",
    })
    gh_tulis_file("riwayat_post.json", json.dumps(riwayat[:30], indent=2), f"Riwayat post bot lokal: {unit.get('merek', judul_ai)[:40]}")

    jadwal = gh_baca_json("jadwal.json", {"aktif": True, "jam_dasar": ["05:00", "14:00", "19:30"]})
    jadwal["aktif"] = True
    jadwal["jadwal_berikutnya"] = hitung_jadwal_berikutnya(jadwal)
    jadwal["terakhir_diubah"] = waktu_skrg
    gh_tulis_file("jadwal.json", json.dumps(jadwal, indent=2), f"Jadwal berikutnya (menit acak): {jadwal['jadwal_berikutnya']} WIB")
    return jadwal["jadwal_berikutnya"], waktu_skrg


def majukan_jadwal_gagal(menit=15):
    """Gagal posting -> geser target 15 menit biar gak spam mencoba tiap 2 menit."""
    jadwal = gh_baca_json("jadwal.json", {"aktif": True, "jam_dasar": ["05:00", "14:00", "19:30"]})
    jadwal["jadwal_berikutnya"] = (sekarang_wib() + timedelta(minutes=menit)).strftime("%Y-%m-%d %H:%M")
    jadwal["terakhir_diubah"] = sekarang_wib().strftime("%Y-%m-%d %H:%M:%S")
    gh_tulis_file("jadwal.json", json.dumps(jadwal, indent=2), f"Gagal post -> target digeser +{menit} menit")


''' + VERBATIM + '''

def jalankan():
    """Satu siklus posting: ambil unit dari stok.json (GitHub) -> post FB -> simpan hasil."""
    tahap = "BACA_JADWAL_STOK"
    page = None
    try:
        jadwal = gh_baca_json("jadwal.json", {"aktif": True, "jam_dasar": ["05:00", "14:00", "19:30"]})
        unit, semua_stok = ambil_unit_berikutnya()

        tahap = "SIAPKAN_FOTO"
        foto_siap = siapkan_foto(resolusi_foto(unit.get("foto", "")))

        tahap = "BUAT_KONTEN_AI"
        client = Groq(api_key=GROQ_API_KEY)
        daftar_model = pilih_model_groq_aktif(client)
        judul_ai, deskripsi_ai = buat_konten_ai(client, daftar_model, unit)
        harga_angka = re.sub(r"\\D", "", str(unit.get("harga", "0")))

''' + BLOK_POSTING + '''
        jadwal_baru, waktu_post = simpan_hasil(unit, semua_stok, judul_ai, harga_angka)
        kirim_telegram(
            f"[BERHASIL POST FB - {waktu_post} WIB]\\n"
            f"Unit: {judul_ai}\\n"
            f"Harga: Rp {harga_angka}\\n"
            f"Jadwal Berikutnya (menit acak): {jadwal_baru} WIB"
        )
        print(f"BERHASIL: {judul_ai} | jadwal berikutnya {jadwal_baru} WIB")

    except Exception as e:
        waktu_skrg = sekarang_wib().strftime("%d-%m-%Y %H:%M")
        detail = traceback.format_exc()[-800:]
        if page:
            try:
                page.screenshot(path="error_layar.png")
            except Exception:
                pass
        kirim_telegram(
            f"[GAGAL POST FB - {waktu_skrg} WIB]\\n"
            f"Berhenti di: {tahap}\\n"
            f"Penyebab: {str(e)}\\n\\n"
            f"Detail:\\n{detail}"
        )
        kirim_foto_telegram("error_layar.png", f"Tangkapan layar saat berhenti di {tahap}")
        print(f"GAGAL di {tahap}: {e}")
        majukan_jadwal_gagal()


if __name__ == "__main__":
    print("=" * 60)
    print("BOT LOKAL GLM STORE — memantau jadwal.json tiap 2 menit")
    print(f"Repo: {GH_REPO} @{GH_BRANCH}")
    print("=" * 60)
    while True:
        try:
            jadwal = gh_baca_json("jadwal.json", {"aktif": True, "jam_dasar": ["05:00", "14:00", "19:30"]})
            if not jadwal.get("aktif", True):
                print("Auto-post MATI dari web — menunggu...")
            else:
                target = jadwal.get("jadwal_berikutnya", "")
                if target:
                    target_dt = datetime.strptime(target, "%Y-%m-%d %H:%M").replace(tzinfo=WIB)
                    if sekarang_wib() >= target_dt:
                        print(f"WAKTUNYA POST (target {target}) — menjalankan...")
                        jalankan()
                    else:
                        print(f"Belum waktunya: target {target} | sekarang {sekarang_wib().strftime('%Y-%m-%d %H:%M')} WIB")
                else:
                    jalankan()
        except KeyboardInterrupt:
            print("Dihentikan.")
            break
        except Exception as err_loop:
            print(f"Kesalahan loop pantau: {err_loop}")
        time.sleep(JEDA_PANTAU_DETIK)
'''

BOT_BARU = re.sub(r'\n{4,}', '\n\n\n', BOT_BARU)

import tempfile
path = tempfile.mktemp(suffix='_bot.py')
open(path, 'w').write(BOT_BARU)
py_compile.compile(path, doraise=True)
os.makedirs('/tmp/bot_baru', exist_ok=True)
open('/tmp/bot_baru/bot.py', 'w').write(BOT_BARU)
print('SYNTAX OK —', len(BOT_BARU.splitlines()), 'baris → /tmp/bot_baru/bot.py')
