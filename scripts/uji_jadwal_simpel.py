"""Uji panel jadwal simpel: tanpa kolom acak menit, jadwal.json 4 field, pemicu bot lokal."""
import asyncio
import base64
import json
import urllib.request
from datetime import datetime, timedelta, timezone

from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'
REPO = 'andikur01/bot-auto-fb'

GT = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('GITHUB_TOKEN='):
        GT = line.strip().split('=', 1)[1]


def baca_gh(path):
    req = urllib.request.Request(
        f'https://api.github.com/repos/{REPO}/contents/{path}?ref=main',
        headers={'Authorization': f'Bearer {GT}', 'Accept': 'application/vnd.github+json', 'User-Agent': 'uji-jadwal'},
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(base64.b64decode(json.load(r)['content']).decode())


def wib():
    return datetime.now(timezone(timedelta(hours=7)))


def jam_dasar_berikutnya(jam_list):
    """Jam dasar PERSIS berikutnya (tanpa acak) — sesuai logika web baru."""
    kandidat = []
    for hari in [0, 1, 2]:
        for j in jam_list:
            hh, mm = map(int, j.split(':'))
            t = (wib().replace(hour=hh, minute=mm, second=0, microsecond=0) + timedelta(days=hari))
            if t > wib() + timedelta(seconds=60):
                kandidat.append(t)
    return min(kandidat).strftime('%Y-%m-%d %H:%M')


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1400, 'height': 900}, user_agent=UA)
        A = await ctx.new_page()

        await A.goto('http://localhost:3000/#/masuk', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click()
        await A.wait_for_timeout(3000)
        await A.goto('http://localhost:3000/#/dasbor/autopost', wait_until='networkidle')
        await A.wait_for_timeout(4000)

        # J1: panel jadwal BERSIH — tanpa input angka, tanpa "Rentang acak", tanpa 25
        jumlah_angka = await A.locator('input[type="number"]').count()
        rentang_acak = await A.get_by_text('Rentang acak').count()
        teks_halaman = await A.locator('body').inner_text()
        ada25 = '25 menit' in teks_halaman or 'acak_menit' in teks_halaman
        print('J1 tanpa input angka & label acak & angka 25:', 'OK' if jumlah_angka == 0 and rentang_acak == 0 and not ada25 else f'GAGAL (number={jumlah_angka}, rentang={rentang_acak}, 25={ada25})')

        # J2: jam dasar tampil 3 kolom waktu (default 05:00 / 14:00 / 19:30)
        jam_ui = await A.locator('input[type="time"]').evaluate_all("els => els.map(e => e.value)")
        print('J2 jam dasar di UI:', jam_ui, '→', 'OK' if sorted(jam_ui) == ['05:00', '14:00', '19:30'] else 'GAGAL')

        # J3: simpan dari UI → jadwal.json 4 field, berikutnya = jam dasar PERSIS
        await A.get_by_role('button', name='Simpan Jadwal ke GitHub').click()
        await A.wait_for_timeout(8000)
        jadwal = baca_gh('jadwal.json')
        empat_field = set(jadwal.keys()) == {'aktif', 'jam_dasar', 'jadwal_berikutnya', 'terakhir_diubah'}
        ekspektasi = jam_dasar_berikutnya(jadwal['jam_dasar'])
        persis = jadwal['jadwal_berikutnya'] == ekspektasi
        print('J3 struktur jadwal.json 4 field (tanpa acak_menit):', 'OK' if empat_field else f'GAGAL ({list(jadwal.keys())})')
        print('J3b berikutnya = jam dasar PERSIS ({} == {}):'.format(jadwal['jadwal_berikutnya'], ekspektasi), 'OK' if persis else 'GAGAL')

        # J4: pemicu bot lokal dari panel → jadwal = SEKARANG, tetap 4 field
        await A.get_by_role('button', name='Panggil Bot Sekarang (jadwal = sekarang)').click()
        await A.wait_for_timeout(8000)
        jadwal2 = baca_gh('jadwal.json')
        sekarang = any(jadwal2['jadwal_berikutnya'] == (wib() + timedelta(minutes=d)).strftime('%Y-%m-%d %H:%M') for d in (-1, 0, 1))
        empat_lagi = set(jadwal2.keys()) == {'aktif', 'jam_dasar', 'jadwal_berikutnya', 'terakhir_diubah'}
        print('J4 pemicu bot → jadwal = sekarang ({}):'.format(jadwal2['jadwal_berikutnya']), 'OK' if sekarang and empat_lagi else 'GAGAL')

        # J5: reset ke default (jadwal berikutnya kembali persis jam dasar, bukan "sekarang")
        await A.evaluate("fetch('/api/github',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save-jadwal',aktif:true,jam_dasar:['05:00','14:00','19:30']})})")
        await A.wait_for_timeout(8000)
        jadwal3 = baca_gh('jadwal.json')
        reset_ok = jadwal3['jadwal_berikutnya'] == jam_dasar_berikutnya(['05:00', '14:00', '19:30'])
        print('J5 reset default → berikutnya {} :'.format(jadwal3['jadwal_berikutnya']), 'OK' if reset_ok else 'GAGAL')

        await browser.close()


asyncio.run(main())
