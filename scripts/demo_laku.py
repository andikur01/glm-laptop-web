"""Demo fitur 'laku': catat penjualan HP Omen 16 via UI + screenshot tiap tahap."""
import asyncio
import sqlite3

from playwright.async_api import async_playwright

OUT = '/home/z/my-project/download/lihat-web'


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        A = await ctx.new_page()

        # login owner
        await A.goto('http://localhost:3000/#/masuk', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click()
        await A.wait_for_timeout(3500)

        # buka katalog dashboard
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(4000)
        await A.screenshot(path=f'{OUT}/0-dashboard-katalog-laptop.png', full_page=False)

        # klik tombol "Laku" pada HP Omen 16
        btn = A.locator('button[aria-label="Catat laku HP Omen 16"]').filter(has_text='Laku')
        await btn.first.click()
        await A.wait_for_timeout(1500)
        print('modal terbuka:', await A.get_by_text('Catat Penjualan — Laku').count() > 0)
        await A.screenshot(path=f'{OUT}/1-modal-catat-laku.png')

        # langkah 1: pilih pembeli (qty tetap 1)
        await A.get_by_placeholder('cari nama atau IP…').fill('pelanggan')
        await A.wait_for_timeout(1200)
        await A.get_by_text('Pelanggan.demo').first.click()
        await A.wait_for_timeout(600)
        lanjut = A.get_by_role('button', name='Konfirmasi')
        print('tombol konfirmasi:', await lanjut.count())
        await lanjut.first.click()
        await A.wait_for_timeout(1200)
        await A.screenshot(path=f'{OUT}/2-modal-garansi-bukti.png')

        # langkah 2: simpan (garansi default)
        await A.get_by_role('button', name='Simpan ke Riwayat Beli').click()
        await A.wait_for_timeout(6000)
        await A.screenshot(path=f'{OUT}/3-tercatat-sukses.png')

        # halaman riwayat laptop laku
        await A.goto('http://localhost:3000/#/dasbor/pembelian', wait_until='networkidle')
        await A.wait_for_timeout(4000)
        await A.screenshot(path=f'{OUT}/4-riwayat-laptop-laku.png', full_page=True)

        # katalog publik
        await A.goto('http://localhost:3000/#/', wait_until='networkidle')
        await A.wait_for_timeout(4000)
        await A.screenshot(path=f'{OUT}/5-katalog-publik.png', full_page=False)

        await b.close()

    # verifikasi db: stok HP Omen 16 turun & purchase bertambah
    con = sqlite3.connect('file:/home/z/my-project/db/custom.db?mode=ro', uri=True)
    cur = con.cursor()
    print('stok HP Omen 16 sekarang:', cur.execute("SELECT stock FROM Product WHERE code='GLM-006'").fetchone())
    print('jumlah purchase sekarang:', cur.execute("SELECT COUNT(*) FROM Purchase").fetchone())
    print('entry terbaru:', cur.execute("SELECT productName, price, qty, warrantyMonths, recordedBy FROM Purchase ORDER BY createdAt DESC LIMIT 1").fetchone())
    con.close()


asyncio.run(main())
