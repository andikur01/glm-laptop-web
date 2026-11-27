"""Debug: apakah GET /api/auth/remembered balik chip habis logout."""
import asyncio
from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1360, 'height': 850}, user_agent=UA)
        page = await ctx.new_page()

        await page.goto('http://localhost:3000/#/masuk', wait_until='networkidle')
        await page.wait_for_timeout(2000)
        await page.locator('input[autocomplete="username"]').fill('owner')
        await page.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await page.get_by_role('button', name='Masuk').first.click()
        await page.wait_for_timeout(1600)
        await page.locator('input[inputmode="numeric"], input[mode="numeric"]').first.fill('421734')
        await page.keyboard.press('Enter')
        await page.wait_for_timeout(2500)

        sebelum = await page.evaluate("fetch('/api/auth/remembered').then(r=>r.json())")
        print('SEBELUM logout:', sebelum)

        await page.evaluate("fetch('/api/auth/logout',{method:'POST'})")
        await page.wait_for_timeout(900)
        await page.reload()
        await page.wait_for_timeout(3000)

        sesudah = await page.evaluate("fetch('/api/auth/remembered').then(r=>r.json())")
        chip = await page.locator('button[title^="Masuk cepat"]').count()
        print('SESUDAH logout:', sesudah, '| chip di navbar:', chip)

        page.on('console', lambda m: print('CONSOLE', m.type, m.text[:160]))
        await page.reload()
        await page.wait_for_timeout(5000)
        chip2 = await page.locator('button[title^="Masuk cepat"]').count()
        semua_btn = await page.evaluate(
            "Array.from(document.querySelectorAll('header nav button')).map(b=>b.title||b.textContent.trim().slice(0,30))"
        )
        print('chip setelah tunggu 5s:', chip2, '| tombol di nav:', semua_btn)

        # pindah ke halaman TOKO — Navbar di sini
        await page.goto('http://localhost:3000/#beranda', wait_until='networkidle')
        await page.wait_for_timeout(4000)
        chip3 = await page.locator('button[title^="Masuk cepat"]').count()
        semua_btn2 = await page.evaluate(
            "Array.from(document.querySelectorAll('header nav button')).map(b=>b.title||b.textContent.trim().slice(0,30))"
        )
        print('DI HALAMAN TOKO — chip:', chip3, '| tombol di nav:', semua_btn2)
        await browser.close()


asyncio.run(main())
