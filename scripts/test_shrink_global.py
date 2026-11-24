"""Uji global shrink HP, mading alir, map, statistik, desktop normal."""
import asyncio

from playwright.async_api import async_playwright

OUT = '/home/z/my-project/download/lihat-web'


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        for w, tag in ((440, '440px'), (375, '375px')):
            ctx = await b.new_context(viewport={'width': w, 'height': 956}, user_agent='Mozilla/5.0 (iPhone) Mobile', is_mobile=True, has_touch=True, device_scale_factor=2)
            A = await ctx.new_page()
            await A.goto('http://localhost:3000/#/', wait_until='networkidle')
            await A.wait_for_timeout(4000)

            root = await A.evaluate('getComputedStyle(document.documentElement).fontSize')
            print(f'[{tag}] root font-size:', root, '(14px)')
            h1 = await A.locator('#beranda h1').evaluate('el => getComputedStyle(el).fontSize')
            print(f'[{tag}] tulisan slider/hero:', h1, '(15.75px)')
            stats = await A.locator('body').inner_text()
            ok_stats = 'Pelanggan Puas' in stats and 'Original & Terpercaya' in stats and '1.000' in stats
            print(f'[{tag}] statistik 1.000+ Pelanggan Puas / Original & Terpercaya:', 'OK' if ok_stats else 'GAGAL')

            # mading: tempelan alir ke bawah, tidak overlap & tidak melebar
            await A.goto('http://localhost:3000/#/testimoni', wait_until='networkidle')
            await A.wait_for_timeout(3500)
            pins = await A.locator('main .grid > div.relative').all()
            print(f'[{tag}] jumlah tempelan terdeteksi: {len(pins)}')
            if len(pins) >= 2:
                b1 = await pins[0].bounding_box()
                b2 = await pins[1].bounding_box()
                sejajar = b1 and b2 and abs(b1['y'] - b2['y']) < 40 and b2['x'] > b1['x']
                posisi = await pins[0].evaluate('el => getComputedStyle(el).position')
                kanan = await pins[0].evaluate('el => el.getBoundingClientRect().right')
                print(f'[{tag}] mading mode alir (bukan absolut):', 'OK' if posisi == 'relative' else f'GAGAL ({posisi})')
                print(f'[{tag}] mading tempelan sejajar 2 kolom:', 'OK' if sejajar else 'GAGAL')
                print(f'[{tag}] mading tempelan tidak keluar layar:', 'OK' if kanan <= w else f'GAGAL (right={kanan})')
            else:
                print(f'[{tag}] mading: pin < 2 — cek screenshot')
            ov = await A.evaluate('document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth')
            print(f'[{tag}] mading tanpa geser samping:', 'OK' if ov <= 1 else f'GAGAL {ov}px')
            await A.screenshot(path=f'{OUT}/12-{tag}-mading-alir.png')

            # map
            await A.goto('http://localhost:3000/#/', wait_until='networkidle')
            await A.wait_for_timeout(3000)
            await A.locator('#lokasi').scroll_into_view_if_needed()
            await A.wait_for_timeout(1500)
            mp = await A.locator('#lokasi iframe').bounding_box()
            print(f'[{tag}] tinggi peta:', int(mp['height']) if mp else '?', 'px (190px)')
            print(f'[{tag}] peta tidak keluar layar:', 'OK' if mp and mp['x'] >= 0 and mp['x'] + mp['width'] <= w else 'GAGAL')
            await A.screenshot(path=f'{OUT}/13-{tag}-peta.png')
            await ctx.close()

        # DESKTOP: harus tetap NORMAL (root 16px)
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, user_agent='Mozilla/5.0 Chrome/120')
        D = await ctx.new_page()
        await D.goto('http://localhost:3000/#/', wait_until='networkidle')
        await D.wait_for_timeout(4000)
        root = await D.evaluate('getComputedStyle(document.documentElement).fontSize')
        h1 = await D.locator('#beranda h1').evaluate('el => getComputedStyle(el).fontSize')
        print(f'[1440px] root font-size:', root, '(16px — normal, tidak mengecil)')
        print(f'[1440px] judul hero desktop:', h1, '(60px lg:text-6xl)')
        stats = await D.locator('body').inner_text()
        print('[1440px] statistik baru tampil:', 'OK' if 'Pelanggan Puas' in stats else 'GAGAL')
        await D.screenshot(path=f'{OUT}/14-desktop-hero-normal.png')
        await ctx.close()
        await b.close()


asyncio.run(main())
