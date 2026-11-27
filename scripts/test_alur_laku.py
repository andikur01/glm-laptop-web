"""Uji end-to-end alur Laku baru + screenshot tiap tahap."""
import asyncio
import re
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

        # 1. kartu katalog bersih
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(4000)
        grid = await A.locator('div[data-unit]').first.inner_text()
        print('kartu tanpa "dilihat":', 'OK' if 'dilihat' not in grid else 'GAGAL')
        print('kartu tanpa ID GLM:', 'OK' if 'GLM-0' not in grid else 'GAGAL')
        tombol = await A.locator('div[data-unit]').first.locator('button').all_inner_texts()
        print('tombol kartu:', [t.strip() for t in tombol if t.strip()])
        await A.screenshot(path=f'{OUT}/0-kartu-bersih.png')

        # 2. buka modal Laku HP Omen 16 (unit terakhir, stok 1)
        await A.locator('button[aria-label="Catat laku HP Omen 16"]').filter(has_text='Laku').first.click()
        await A.wait_for_timeout(1800)
        harga = await A.locator('input[inputmode="numeric"]').first.input_value()
        print('harga terisi awal:', harga)
        await A.screenshot(path=f'{OUT}/1-modal-laku-baru.png')

        # 3. isi nama pembeli (jalur WA tanpa akun — default terpilih)
        await A.get_by_placeholder('misal: Budi — dari WhatsApp').fill('Budi Santoso')
        await A.wait_for_timeout(400)
        wa_chip = await A.get_by_text('Pembeli Langsung WA (Tanpa Akun / Tanpa IP)').count()
        print('chip WA default ada:', wa_chip > 0)
        await A.screenshot(path=f'{OUT}/2-modal-terisi.png')

        # 4. Konfirmasi Laku → struk
        await A.get_by_role('button', name='Konfirmasi Laku').click()
        await A.wait_for_timeout(5000)
        url = A.url
        print('diarahkan ke struk:', 'OK' if '/dasbor/struk' in url else f'GAGAL ({url})')
        await A.wait_for_timeout(2000)
        struk = await A.locator('body').inner_text()
        m = re.search(r'GLM-\d+-U\d+', struk)
        print('ID unit tampil di struk:', m.group(0) if m else 'TIDAK ADA')
        print('struk berisi pembeli:', 'OK' if 'Budi Santoso' in struk else 'GAGAL')
        print('struk berisi spek:', 'OK' if 'CPU' in struk else 'GAGAL')
        print('struk berisi admin:', 'OK' if 'Pemilik GLM' in struk else 'GAGAL')
        await A.screenshot(path=f'{OUT}/3-struk-pembelian.png', full_page=True)

        # 5. riwayat pembelian
        await A.goto('http://localhost:3000/#/dasbor/pembelian', wait_until='networkidle')
        await A.wait_for_timeout(3500)
        riwayat = await A.locator('tbody').first.inner_text()
        print('riwayat ada unit GLM-006-U01:', 'OK' if 'GLM-006-U01' in riwayat else 'GAGAL')
        print('riwayat pembeli WA tampil:', 'OK' if 'Budi Santoso' in riwayat else 'GAGAL')
        await A.screenshot(path=f'{OUT}/4-riwayat-baru.png', full_page=False)

        # 6. etalase publik: tanpa ID, HP Omen 16 habis → hilang
        await A.goto('http://localhost:3000/#/', wait_until='networkidle')
        await A.wait_for_timeout(4000)
        pub = await A.locator('body').inner_text()
        print('publik tanpa ID GLM:', 'OK' if 'GLM-0' not in pub else 'GAGAL')
        print('publik tanpa "views":', 'OK' if 'views' not in pub else 'GAGAL')
        print('HP Omen 16 hilang dari etalase (stok 0):', 'OK' if 'HP Omen 16' not in pub else 'MASIH ADA')
        await A.screenshot(path=f'{OUT}/5-etalase-publik-bersih.png')

        await b.close()

    # verifikasi database
    con = sqlite3.connect('file:/home/z/my-project/db/custom.db?mode=ro', uri=True)
    cur = con.cursor()
    print('stok GLM-006:', cur.execute("SELECT stock FROM Product WHERE code='GLM-006'").fetchone()[0])
    print('unit GLM-006-U01:', cur.execute("SELECT status, buyerName, soldPrice FROM Unit WHERE unitCode='GLM-006-U01'").fetchone())
    print('purchase terakhir:', cur.execute("SELECT productName, unitCode, buyerName, price FROM Purchase ORDER BY createdAt DESC LIMIT 1").fetchone())
    con.close()


asyncio.run(main())
