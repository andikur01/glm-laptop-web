"""Uji responsif mobile-first (375px) + desktop (1440px) + screenshot."""
import asyncio

from playwright.async_api import async_playwright

OUT = '/home/z/my-project/download/lihat-web'


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        # ================= HP 375px =================
        ctx = await b.new_context(viewport={'width': 375, 'height': 812}, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile Safari', is_mobile=True, has_touch=True, device_scale_factor=2)
        A = await ctx.new_page()
        await A.goto('http://localhost:3000/#/', wait_until='networkidle')
        await A.wait_for_timeout(4500)

        overflow = await A.evaluate('document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth')
        print('HP etalase tanpa geser samping:', 'OK' if overflow <= 1 else f'GAGAL (lebih {overflow}px)')

        # navbar: logo kiri utuh, tombol kanan utuh
        logo = await A.locator('header nav button').first.bounding_box()
        print('logo di kiri terlihat utuh:', 'OK' if logo and logo['x'] >= 0 and logo['x'] + logo['width'] <= 375 else 'GAGAL')
        menu_btn = await A.locator('header nav button[aria-label="Buka menu"]').bounding_box()
        print('tombol menu di kanan utuh:', 'OK' if menu_btn and menu_btn['x'] + menu_btn['width'] <= 376 else 'GAGAL')

        h1 = await A.locator('#beranda h1').evaluate('el => getComputedStyle(el).fontSize')
        print('ukuran judul hero di HP:', h1, '(harus 20px)')
        cap = A.locator('#beranda').get_by_text('Mulai').last
        cb = await cap.bounding_box()
        print('caption slider muat di layar:', 'OK' if cb and cb['x'] >= 0 and cb['x'] + cb['width'] <= 376 else 'GAGAL')
        await A.screenshot(path=f'{OUT}/6-hp-etalase-atas.png')

        # katalog: 2 kolom + bersih
        await A.locator('#produk').scroll_into_view_if_needed()
        await A.wait_for_timeout(1500)
        kartu = A.locator('#produk h3')
        n_kartu = await kartu.count()
        if n_kartu >= 2:
            b1 = await kartu.nth(0).bounding_box()
            b2 = await kartu.nth(1).bounding_box()
            dua_kolom = abs(b1['y'] - b2['y']) < 8 and b2['x'] > b1['x']
            print('grid HP 2 kolom bersebelahan:', 'OK' if dua_kolom else 'GAGAL')
        pub = await A.locator('body').inner_text()
        print('HP etalase tanpa ID GLM:', 'OK' if 'GLM-0' not in pub else 'GAGAL')
        print('HP etalase tanpa views/dilihat:', 'OK' if 'views' not in pub and 'dilihat' not in pub else 'GAGAL')
        await A.screenshot(path=f'{OUT}/7-hp-katalog-2kolom.png')

        # keranjang hanya tampil untuk yang login — cek setelah login

        # login → dasbor katalog di HP
        await A.goto('http://localhost:3000/#/masuk', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click()
        await A.wait_for_timeout(3500)
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(4000)
        overflow2 = await A.evaluate('document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth')
        print('HP dasbor katalog tanpa geser samping:', 'OK' if overflow2 <= 1 else f'GAGAL (lebih {overflow2}px)')
        await A.screenshot(path=f'{OUT}/8-hp-dasbor-katalog.png')

        # kembali ke etalase (masih login) → buka keranjang, pastikan tanpa ID
        await A.goto('http://localhost:3000/#/', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('button[aria-label*="Keranjang"]').first.click()
        await A.wait_for_timeout(1200)
        cart_text = await A.locator('body').inner_text()
        print('keranjang terbuka tanpa ID GLM:', 'OK' if 'GLM-0' not in cart_text else 'GAGAL')
        await A.keyboard.press('Escape')
        await A.wait_for_timeout(600)

        # balik ke dasbor → uji drawer hamburger dasbor
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('header button[aria-label="Buka menu"]').first.click()
        await A.wait_for_timeout(900)
        # nav[aria-label] ada 2: sidebar desktop (hidden) + drawer HP — ambil yang terakhir (drawer)
        drawer = await A.locator('nav[aria-label="Menu dasbor"] button').last.bounding_box()
        print('drawer dasbor terbuka di HP:', 'OK' if drawer else 'GAGAL')
        await A.screenshot(path=f'{OUT}/9-hp-dasbor-drawer.png')
        await ctx.close()

        # ================= DESKTOP 1440px =================
        ctx2 = await b.new_context(viewport={'width': 1440, 'height': 900}, user_agent='Mozilla/5.0 Chrome/120')
        D = await ctx2.new_page()
        await D.goto('http://localhost:3000/#/', wait_until='networkidle')
        await D.wait_for_timeout(4500)
        overflow3 = await D.evaluate('document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth')
        print('desktop tanpa geser samping:', 'OK' if overflow3 <= 1 else f'GAGAL (lebih {overflow3}px)')
        await D.locator('#produk').scroll_into_view_if_needed()
        await D.wait_for_timeout(1500)
        h2 = await D.locator('#produk h2').evaluate('el => getComputedStyle(el).fontSize')
        print('judul katalog desktop:', h2, '(48px)')
        k1 = await D.locator('#produk h3').first.bounding_box()
        k4 = await D.locator('#produk h3').nth(3).bounding_box()
        print('desktop 4 kolom sebaris:', 'OK' if k1 and k4 and abs(k1['y'] - k4['y']) < 8 else 'CEK MANUAL')
        await D.screenshot(path=f'{OUT}/10-desktop-etalase.png')
        await ctx2.close()
        await b.close()


asyncio.run(main())
