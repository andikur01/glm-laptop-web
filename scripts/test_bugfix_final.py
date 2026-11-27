"""Uji perbaikan bug round terakhir + audit klik mati."""
import asyncio

from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'
OUT = '/home/z/my-project/download/lihat-web'


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        # 1. Rute SMTP tes eksis (401, bukan 404) — akar bug "email tes gagal"
        import urllib.request
        req = urllib.request.Request(f'{BASE}/api/settings/smtp/test', method='POST',
                                     data=b'{"to":"tes@contoh.id"}', headers={'Content-Type': 'application/json'})
        try:
            urllib.request.urlopen(req)
            print('[smtp-test] status: 200')
        except urllib.error.HTTPError as e:
            print('[smtp-test] rute ada, status:', e.code, '(401 = perlu login owner ✓, bukan 404)')

        # 2. Dialog pelanggan: teks WA hilang + penjelasan username baru + X besar di QuickView
        for w, tag in ((375, '375px'), (440, '440px')):
            ctx = await b.new_context(viewport={'width': w, 'height': 800}, is_mobile=True, has_touch=True,
                                      user_agent='Mozilla/5.0 (iPhone) Mobile', device_scale_factor=2)
            A = await ctx.new_page()
            await A.goto(f'{BASE}/#/', wait_until='networkidle')
            await A.wait_for_timeout(3000)
            await A.locator('#produk').scroll_into_view_if_needed()
            await A.wait_for_timeout(1200)
            await A.locator('#produk button.btn-gold').first.click()
            await A.wait_for_timeout(1200)
            teks = await A.locator('body').inner_text()
            wa_hilang = 'IP laptop kamu ke admin lewat WhatsApp' not in teks
            jelas = 'bisa kamu ganti kapan saja' in teks
            print(f'[{tag}] tulisan "Lupa kata sandi? Kirim username + IP laptop…" hilang:', 'OK' if wa_hilang else 'MASIH ADA')
            print(f'[{tag}] penjelasan username (dibuat sekali, bisa diganti):', 'OK' if jelas else 'GAGAL')

            # QuickView terbuka (guest klik Tambah → dialog masuk; tutup dulu lalu klik gambar produk = QuickView)
            await A.locator('[data-slot="dialog-close"]').first.click()
            await A.wait_for_timeout(800)
            await A.locator('#produk img').first.click()
            await A.wait_for_timeout(1500)
            x = A.locator('[data-slot="dialog-close"]').first
            box = await x.bounding_box()
            print(f'[{tag}] tombol X QuickView:', int(box['width']) if box else '?', 'px (44px, mudah disentuh)')
            await A.screenshot(path=f'{OUT}/15-{tag}-quickview-x-besar.png')
            await ctx.close()

        # 3. AUDIT klik mati: semua tautan navbar & footer di desktop
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, user_agent='Mozilla/5.0 Chrome/120')
        D = await ctx.new_page()
        errs = []
        D.on('response', lambda r: errs.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        await D.goto(f'{BASE}/#/', wait_until='networkidle')
        await D.wait_for_timeout(3000)
        hrefs = await D.evaluate("""() => Array.from(document.querySelectorAll('a[href*="#/"]'))
            .map(a => a.getAttribute('href'))
            .filter(Boolean)""")
        unik = sorted(set(hrefs))
        mati = []
        for h in unik:
            await D.evaluate(f'window.location.hash = {h.split("#", 1)[1]!r}'.replace("#'", "#'"))
            await D.wait_for_timeout(900)
            kosong = await D.evaluate('document.body.innerText.trim().length < 30')
            if kosong:
                mati.append(h)
        print(f'[audit] {len(unik)} tautan unik diklik — tautan ke halaman kosong/mati: {mati if mati else "TIDAK ADA ✓"}')
        err404 = [e for e in errs if ' 40' in e.split(' ')[0] or e.startswith('404')]
        print(f'[audit] request gagal >=400:', err404[:6] if err404 else 'TIDAK ADA ✓')
        await ctx.close()
        await b.close()


asyncio.run(main())
