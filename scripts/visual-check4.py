"""Verifikasi visual: bab homepage (judul→drift→chat) + mading (pengunjung & editor tim toko)."""
import asyncio
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'

def cookie_dari_jar(path):
    out = []
    for line in open(path):
        if line.startswith('# Netscape') or line.startswith('# http') or not line.strip():
            continue
        line = line.replace('#HttpOnly_', '')
        if line.startswith('#'):
            continue
        parts = line.split()
        if len(parts) >= 7:
            out.append({'name': parts[5], 'value': parts[6], 'domain': 'localhost', 'path': '/'})
    return out

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ===== pengunjung umum: bab homepage =====
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 860},
                                        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        page = await ctx.new_page()
        await page.goto(BASE, wait_until='networkidle')
        await page.wait_for_timeout(4000)
        pos = await page.evaluate("""() => {
            const el = document.querySelector('#testimoni')
            return el ? el.getBoundingClientRect().top + window.scrollY : 0
        }""")
        await page.evaluate(f"window.scrollTo(0, {int(pos) + 250})")
        await page.wait_for_timeout(2200)
        await page.screenshot(path='/tmp/render/bab1_judul.png')
        await page.evaluate(f"window.scrollTo(0, {int(pos) + 1150})")
        await page.wait_for_timeout(2000)
        await page.screenshot(path='/tmp/render/bab_peralihan.png')
        await page.evaluate(f"window.scrollTo(0, {int(pos) + 1900})")
        await page.wait_for_timeout(2000)
        await page.screenshot(path='/tmp/render/bab2_drift.png')
        await page.evaluate(f"window.scrollTo(0, {int(pos) + 3250})")
        await page.wait_for_timeout(2000)
        await page.screenshot(path='/tmp/render/bab3_chat.png')

        # ===== mading pengunjung =====
        await page.evaluate("window.scrollTo(0, 0)")
        await page.goto(BASE + '/#/testimoni', wait_until='networkidle')
        await page.wait_for_timeout(3000)
        await page.screenshot(path='/tmp/render/mading_pengunjung.png')
        await ctx.close()

        # ===== mading tim toko (editor) =====
        ctx2 = await browser.new_context(viewport={'width': 1280, 'height': 860},
                                         user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        await ctx2.add_cookies(cookie_dari_jar('/tmp/adm.txt'))
        page2 = await ctx2.new_page()
        await page2.goto(BASE + '/#/testimoni', wait_until='networkidle')
        await page2.wait_for_timeout(3500)
        await page2.screenshot(path='/tmp/render/mading_owner.png')
        # klik Edit Papan → toolbar bentuk muncul → tempel kotak → modal isi
        try:
            await page2.click('text=Edit Papan', timeout=4000)
            await page2.wait_for_timeout(900)
            await page2.screenshot(path='/tmp/render/mading_edit_mode.png')
            await page2.click('button[title="Tempel Kotak"]', timeout=4000)
            await page2.wait_for_timeout(1400)
            await page2.screenshot(path='/tmp/render/mading_modal_isi.png')
        except Exception as e:
            print('editor interaksi:', e)
        await ctx2.close()
        await browser.close()
        print('OK')

asyncio.run(main())
