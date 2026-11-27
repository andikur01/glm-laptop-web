"""E2E alur login pada PROD build (next start): pastikan TIDAK dibalikin ke masuk."""
import subprocess, sys, time
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
OUT = '/home/z/my-project/download/lihat-web'


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        A = await ctx.new_page()
        set_cookie_seen = []
        A.on(
            'response',
            lambda r: set_cookie_seen.append(r.url)
            if '/api/auth/login' in r.url and r.header_values('set-cookie')
            else None,
        )
        await A.goto(f'{BASE}/#/masuk', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click()
        # tunggu sampai BENAR-BENAR masuk dasbor (maks 30 detik)
        sampai_dasbor = False
        for _ in range(60):
            await A.wait_for_timeout(500)
            h = await A.evaluate('window.location.hash')
            if h.startswith('#/dasbor'):
                sampai_dasbor = True
                break
        print('[login] Set-Cookie dari login terlihat:', 'OK' if set_cookie_seen else 'TIDAK ADA (cek all_headers)')
        print('[login] sampai dasbor:', 'OK' if sampai_dasbor else 'GAGAL — tidak pernah sampai dasbor')
        teks = await A.locator('body').inner_text()
        print('[login] toast "sesi berakhir" muncul:', 'YA (GAGAL)' if 'berakhir' in teks.lower() else 'TIDAK (OK)')
        print('[login] UI dasbor tampil:', 'OK' if ('Ringkasan' in teks or 'Katalog Laptop' in teks) else 'GAGAL')
        # diamkan 6 detik — heartbeat & panggilan berkala jangan sampai melempar keluar
        await A.wait_for_timeout(6000)
        h = await A.evaluate('window.location.hash')
        teks2 = await A.locator('body').inner_text()
        stabil = h.startswith('#/dasbor') and 'berakhir' not in teks2.lower()
        print('[login] masih di dasbor setelah 6 detik:', 'OK' if stabil else 'GAGAL — terlempar ke masuk')
        await A.screenshot(path=f'{OUT}/19-login-prod-dasbor.png')
        await ctx.close()
        await b.close()


import asyncio
asyncio.run(main())
