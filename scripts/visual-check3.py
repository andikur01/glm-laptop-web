"""Screenshot: sticky testimoni (drift wall + 1 baris marquee) & halaman Chat Pelanggan."""
import asyncio
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 860},
                                        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        page = await ctx.new_page()

        # homepage: gulir ke tengah ruang sticky testimoni
        await page.goto(BASE, wait_until='networkidle')
        await page.wait_for_timeout(4000)
        pos = await page.evaluate("""() => {
            const el = document.querySelector('#testimoni')
            return el ? el.getBoundingClientRect().top + window.scrollY : 0
        }""")
        await page.evaluate(f"window.scrollTo(0, {int(pos) + 800})")
        await page.wait_for_timeout(2500)
        await page.screenshot(path='/tmp/render/drift_marquee.png')

        # halaman chat pelanggan
        await page.goto(BASE + '/#/chat', wait_until='networkidle')
        await page.wait_for_timeout(3500)
        await page.screenshot(path='/tmp/render/chat_wall.png')
        # scroll sedikit → kartu bawah muncul dengan animasi
        await page.evaluate("window.scrollTo(0, 700)")
        await page.wait_for_timeout(1600)
        await page.screenshot(path='/tmp/render/chat_wall_scrolled.png')

        await browser.close()
        print('OK')

asyncio.run(main())
