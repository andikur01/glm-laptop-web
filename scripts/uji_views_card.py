"""Uji views di card (tampil + nambah saat QuickView dibuka) dan tombol like terhapus."""
import asyncio
import re

from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1400, 'height': 900}, user_agent=UA)
        page = await ctx.new_page()

        await page.goto('http://localhost:3000/#/katalog', wait_until='networkidle')
        await page.wait_for_timeout(3500)

        # tombol like/wishlist di card harus hilang
        like = await page.locator('button[aria-label*="wishlist"]').count()
        print('V1 tombol like/Heart di card hilang:', 'OK' if like == 0 else f'GAGAL (masih ada {like})')

        # views tampil di card
        teks = await page.get_by_text(re.compile(r'\d+ views')).all_inner_texts()
        print('V2 views tampil di card:', 'OK' if teks else 'GAGAL', '→', teks[:5])

        # buka QuickView → views produk +1 → ambil ulang data
        awal = await page.evaluate("fetch('/api/products').then(r=>r.json()).then(d=>d.items.map(x=>({id:x.id,nama:x.name,v:x.views})))")
        target = max(awal, key=lambda x: x['v']) if awal else None
        if target:
            card = page.locator('[aria-label="Lihat detail {}"]'.format(target['nama'])).first
            await card.click()
            await page.wait_for_timeout(2500)  # QuickView terbuka + POST /api/views
            sesudah = await page.evaluate("fetch('/api/products').then(r=>r.json()).then(d=>d.items.find(x=>x.id==='%s').views)" % target['id'])
            naik = sesudah == target['v'] + 1
            print('V3 buka produk → views nambah ({} → {}):'.format(target['v'], sesudah), 'OK' if naik else 'GAGAL')

        await browser.close()


asyncio.run(main())
