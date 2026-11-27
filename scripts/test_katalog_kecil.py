"""Verifikasi kartu katalog compact di 440px & 375px + hero kecil."""
import asyncio

from playwright.async_api import async_playwright


async def cek(A, w, tag):
    await A.goto('http://localhost:3000/#/', wait_until='networkidle')
    await A.wait_for_timeout(4000)
    ov = await A.evaluate('document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth')
    print(f'[{tag}] tanpa geser samping:', 'OK' if ov <= 1 else f'GAGAL {ov}px')
    hero = await A.locator('#beranda .order-1').first.bounding_box()
    print(f'[{tag}] tinggi gambar hero:', int(hero['height']) if hero else '?', 'px (240px)')
    await A.locator('#produk').scroll_into_view_if_needed()
    await A.wait_for_timeout(1800)
    t = await A.locator('#produk h3').first.evaluate('el => getComputedStyle(el).fontSize')
    pr = await A.locator('#produk h3').first.evaluate("el => el.closest('.hairline').querySelector('.font-bold').getComputedStyle ? '' : getComputedStyle(el.closest('.hairline').querySelector('span.font-bold') || el).fontSize")
    btn = await A.locator('#produk button.btn-gold').first.bounding_box()
    img = await A.locator('#produk img').first.bounding_box()
    b1 = await A.locator('#produk h3').nth(0).bounding_box()
    b2 = await A.locator('#produk h3').nth(1).bounding_box()
    print(f'[{tag}] judul kartu:', t, '(11px) · harga:', pr, '(13px)')
    print(f'[{tag}] gambar kartu:', int(img['height']) if img else '?', 'px (104px) · tombol:', int(btn['height']) if btn else '?', 'px (32px)')
    print(f'[{tag}] 2 kolom sejajar:', 'OK' if b1 and b2 and abs(b1['y'] - b2['y']) < 8 else 'GAGAL')
    await A.screenshot(path=f'/home/z/my-project/download/lihat-web/11-{tag}-katalog-kecil.png')


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        for w, tag in ((440, '440px'), (375, '375px')):
            ctx = await b.new_context(viewport={'width': w, 'height': 956}, user_agent='Mozilla/5.0 (iPhone) Mobile', is_mobile=True, has_touch=True, device_scale_factor=2)
            A = await ctx.new_page()
            await cek(A, w, tag)
            await ctx.close()
        # desktop tetap utuh
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, user_agent='Mozilla/5.0 Chrome/120')
        D = await ctx.new_page()
        await D.goto('http://localhost:3000/#/', wait_until='networkidle')
        await D.wait_for_timeout(4000)
        await D.locator('#produk').scroll_into_view_if_needed()
        await D.wait_for_timeout(1500)
        k4 = await D.locator('#produk h3').nth(3).bounding_box()
        k1 = await D.locator('#produk h3').first.bounding_box()
        print('[1440px] tetap 4 kolom:', 'OK' if k1 and k4 and abs(k1['y'] - k4['y']) < 8 else 'CEK')
        await ctx.close()
        await b.close()

asyncio.run(main())
