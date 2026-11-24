"""Screenshot storefront + dasbor admin untuk verifikasi visual."""
import json
import asyncio
from playwright.async_api import async_playwright

# cookie sesi owner dari tes curl (/tmp/adm.txt)
cookies = []
with open('/tmp/adm.txt') as f:
    for line in f:
        line = line.strip()
        if line.startswith('#HttpOnly_'):
            line = line[len('#HttpOnly_'):]
        elif not line or line.startswith('#'):
            continue
        parts = line.split('\t')
        if len(parts) == 7:
            cookies.append({
                'name': parts[5],
                'value': parts[6],
                'url': 'http://localhost:3000',
            })

BASE = 'http://localhost:3000'

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 800},
                                        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        if cookies:
            await ctx.add_cookies(cookies)
        page = await ctx.new_page()

        # 1) storefront full page
        await page.goto(BASE, wait_until='networkidle')
        await page.wait_for_timeout(4000)
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await page.wait_for_timeout(1500)
        await page.screenshot(path='/tmp/render/store_full.png', full_page=True)

        # 2) dasbor: settings (alamat + tombol lokasi)
        await page.goto(BASE + '/#/dasbor/pengaturan', wait_until='networkidle')
        await page.wait_for_timeout(3500)
        await page.screenshot(path='/tmp/render/admin_settings.png')

        # 3) dasbor: perangkat
        await page.goto(BASE + '/#/dasbor/perangkat', wait_until='networkidle')
        await page.wait_for_timeout(2500)
        await page.screenshot(path='/tmp/render/admin_devices.png')

        await browser.close()
        print('OK - screenshots saved')

asyncio.run(main())
