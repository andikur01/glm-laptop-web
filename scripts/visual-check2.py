"""Screenshot seksi testimoni sticky (storefront) + halaman mading."""
import asyncio
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 860},
                                        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        page = await ctx.new_page()

        # storefront: gulir ke tengah ruang sticky testimoni → panel harus menempel
        await page.goto(BASE, wait_until='networkidle')
        await page.wait_for_timeout(3500)
        pos = await page.evaluate("""() => {
            const el = document.querySelector('#testimoni')
            return el ? el.getBoundingClientRect().top + window.scrollY : 0
        }""")
        await page.evaluate(f"window.scrollTo(0, {int(pos) + 700})")
        await page.wait_for_timeout(2500)
        await page.screenshot(path='/tmp/render/sticky_marquee.png')

        # mading: bawah halaman (form testimoni + ruang obrolan tim toko)
        await page.goto(BASE + '/#/testimoni', wait_until='networkidle')
        await page.wait_for_timeout(3000)
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await page.wait_for_timeout(1200)
        await page.screenshot(path='/tmp/render/mading_chat.png')

        await browser.close()
        print('OK')

asyncio.run(main())
