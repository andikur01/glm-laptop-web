"""Uji UI: tombol testimoni langsung halaman 2, PIN kunci pelanggan, akun teringat 1 klik."""
import asyncio
from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'


async def baru(browser):
    ctx = await browser.new_context(viewport={'width': 1360, 'height': 850}, user_agent=UA)
    return ctx, await ctx.new_page()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ===== A: OWNER — tombol testimoni langsung halaman 2, masuk cepat habis logout =====
        ctxA, A = await baru(browser)
        await A.goto('http://localhost:3000/#/masuk', wait_until='networkidle'); await A.wait_for_timeout(2000)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click(); await A.wait_for_timeout(1600)
        await A.locator('input[inputmode="numeric"], input[mode="numeric"]').first.fill('421734'); await A.keyboard.press('Enter')
        await A.wait_for_timeout(2500)
        await A.goto('http://localhost:3000/#beranda', wait_until='networkidle'); await A.wait_for_timeout(2500)
        btn = A.locator('a[href="#/kata-pelanggan"]', has_text='Tulis testimoni').first
        print('A1 tombol testimoni ada & href kata-pelanggan:', 'OK' if await btn.count() else 'GAGAL')
        await btn.click(); await A.wait_for_timeout(2500)
        url_ok = '#/kata-pelanggan' in A.url
        judul = await A.get_by_text('Punya pengalaman belanja di sini').count()
        print('A2 langsung ke halaman 2 (tanpa mampir mading):', 'OK' if url_ok and judul else f'GAGAL url={A.url}')
        await A.screenshot(path='/tmp/render/uji_kata_form.png')
        await A.evaluate("fetch('/api/auth/logout',{method:'POST'})"); await A.wait_for_timeout(900)
        await A.reload(); await A.wait_for_timeout(3000)
        await A.goto('http://localhost:3000/#beranda', wait_until='networkidle'); await A.wait_for_timeout(3000)
        chip = A.locator('button[title^="Masuk cepat"]')
        print('A3 habis logout chip PP muncul di navbar:', 'OK' if await chip.count() else 'GAGAL')
        await chip.first.click(); await A.wait_for_timeout(2200)
        chip_hilang = await A.locator('button[title^="Masuk cepat"]').count() == 0
        print('A4 klik chip = langsung masuk tanpa sandi/PIN:', 'OK' if chip_hilang else 'GAGAL')
        await ctxA.close()

        # ===== B: PELANGGAN BARU — PIN kunci WAJIB + masuk cepat =====
        ctxB, B = await baru(browser)
        await B.goto('http://localhost:3000/#beranda', wait_until='networkidle'); await B.wait_for_timeout(2200)
        await B.locator('button[title="Masuk"], button:has-text("Masuk")').first.click(); await B.wait_for_timeout(1600)
        dlg = B.locator('[role="dialog"]')
        await dlg.locator('input[placeholder="cth: budi"]').fill('ujipin1')
        await dlg.locator('button[type="submit"]').click(); await B.wait_for_timeout(1600)
        pin_baru = await dlg.get_by_text('Buat PIN kunci akun').count()
        print('B1 akun baru → PIN kunci WAJIB diminta:', 'OK' if pin_baru else 'GAGAL (langsung masuk tanpa PIN)')
        await dlg.locator('input[inputmode="numeric"]').fill('4913')
        await dlg.locator('button[type="submit"]').click(); await B.wait_for_timeout(2200)
        masuk = await B.get_by_text('Ujipin1').count()
        print('B2 daftar + kunci akun berhasil (chip user muncul):', 'OK' if masuk else 'GAGAL')
        await B.evaluate("fetch('/api/auth/logout',{method:'POST'})"); await B.wait_for_timeout(900)
        await B.reload(); await B.wait_for_timeout(3000)
        await B.goto('http://localhost:3000/#beranda', wait_until='networkidle'); await B.wait_for_timeout(3000)
        chipB = B.locator('button[title^="Masuk cepat"]')
        ada = await chipB.count()
        teks = (await chipB.first.inner_text()) if ada else '-'
        print('B3 logout → chip PP "Ujipin1" di navbar:', 'OK' if ada and 'Ujipin1' in teks else f'GAGAL ({teks})')
        await chipB.first.click(); await B.wait_for_timeout(2200)
        balik = await B.locator('button[title^="Masuk cepat"]').count() == 0 and await B.get_by_text('Ujipin1').count() > 0
        print('B4 klik chip = masuk lagi TANPA PIN:', 'OK' if balik else 'GAGAL')
        await ctxB.close()

        # ===== C: PERANGKAT LAIN — akun terkunci PIN, salah dulu lalu benar =====
        ctxC, C = await baru(browser)
        await C.goto('http://localhost:3000/#beranda', wait_until='networkidle'); await C.wait_for_timeout(2200)
        await C.locator('button[title="Masuk"], button:has-text("Masuk")').first.click(); await C.wait_for_timeout(1600)
        dlgC = C.locator('[role="dialog"]')
        await dlgC.locator('input[placeholder="cth: budi"]').fill('ujipin1')
        await dlgC.locator('button[type="submit"]').click(); await C.wait_for_timeout(1600)
        pin_lain = await dlgC.get_by_text('PIN kunci akun').count()
        print('C1 perangkat lain → diminta PIN kunci (bukan daftar):', 'OK' if pin_lain else 'GAGAL')
        await dlgC.locator('input[inputmode="numeric"]').fill('1111')
        await dlgC.locator('button[type="submit"]').click(); await C.wait_for_timeout(1600)
        salah = await C.get_by_text('PIN salah').count()
        print('C2 PIN salah ditolak:', 'OK' if salah else 'GAGAL')
        await dlgC.locator('input[inputmode="numeric"]').fill('4913')
        await dlgC.locator('button[type="submit"]').click(); await C.wait_for_timeout(2200)
        lolos = await C.get_by_text('Ujipin1').count()
        print('C3 PIN benar → akun terbuka di perangkat baru:', 'OK' if lolos else 'GAGAL')
        await ctxC.close()
        await browser.close()


asyncio.run(main())
