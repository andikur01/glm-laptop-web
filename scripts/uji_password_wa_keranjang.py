"""Uji: hapus PIN (password saja), lupa sandi WA, kelola akun search IP, keranjang tahan laptop."""
import asyncio
import random
from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'


async def baru(browser):
    ctx = await browser.new_context(viewport={'width': 1360, 'height': 850}, user_agent=UA)
    return ctx, await ctx.new_page()


async def login_tim(A):
    """Login tim TANPA PIN — cukup password."""
    await A.goto('http://localhost:3000/#/masuk', wait_until='networkidle')
    await A.wait_for_timeout(2000)
    await A.locator('input[autocomplete="username"]').fill('owner')
    await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
    await A.get_by_role('button', name='Masuk').first.click()
    await A.wait_for_timeout(3000)
    pin_muncul = await A.locator('input[inputmode="numeric"]').count()
    di_dasbor = await A.get_by_text('Ringkasan').count() or 'dasbor' in A.url
    print('T1 login tim TANPA PIN (password langsung masuk):', 'OK' if pin_muncul == 0 and di_dasbor else f'GAGAL pin={pin_muncul} url={A.url}')


async def main():
    sfx = str(random.randint(1000, 9999))
    U = f'ujiwa{sfx}'      # username acak biar test bisa diulang
    NAMA = f'Ujiwa{sfx}'   # nama tampil (huruf awal kapital)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ===== T1: TIM — password saja, tanpa PIN =====
        ctxA, A = await baru(browser)
        await login_tim(A)

        # ===== T2: PELANGGAN BARU — kata sandi WAJIB saat daftar =====
        ctxB, B = await baru(browser)
        await B.goto('http://localhost:3000/#beranda', wait_until='networkidle')
        await B.wait_for_timeout(2200)
        await B.locator('button:has-text("Masuk")').first.click()
        await B.wait_for_timeout(1500)
        dlg = B.locator('[role="dialog"]')
        await dlg.locator('input[placeholder="cth: budi"]').fill(U)
        await dlg.locator('button[type="submit"]').click()
        await B.wait_for_timeout(1500)
        sandi_muncul = await dlg.get_by_text('Buat kata sandi').count()
        print('T2 akun baru → kata sandi WAJIB diminta:', 'OK' if sandi_muncul else 'GAGAL')
        await dlg.locator('input[type="password"]').fill('rahasia123')
        await dlg.locator('button[type="submit"]').click()
        await B.wait_for_timeout(2200)
        masuk = await B.get_by_text(NAMA).count()
        print('T3 daftar + buat sandi berhasil (chip user muncul):', 'OK' if masuk else 'GAGAL')
        # chip teringat masih jalan setelah logout
        await B.evaluate("fetch('/api/auth/logout',{method:'POST'})")
        await B.wait_for_timeout(900)
        await B.reload()
        await B.wait_for_timeout(3000)
        chip = B.locator('button[title^="Masuk cepat"]')
        ada = await chip.count()
        teks = (await chip.first.inner_text()) if ada else '-'
        print('T4 logout → chip "Ujiwa1" muncul:', 'OK' if ada and NAMA in teks else f'GAGAL ({teks})')
        await chip.first.click()
        await B.wait_for_timeout(2200)
        balik = await B.locator('button[title^="Masuk cepat"]').count() == 0 and await B.get_by_text(NAMA).count() > 0
        print('T5 klik chip = masuk TANPA sandi (fitur teringat tetap):', 'OK' if balik else 'GAGAL')

        # ===== T6: PERANGKAT LAIN — kata sandi (salah lalu benar) =====
        ctxC, C = await baru(browser)
        await C.goto('http://localhost:3000/#beranda', wait_until='networkidle')
        await C.wait_for_timeout(2200)
        await C.locator('button:has-text("Masuk")').first.click()
        await C.wait_for_timeout(1500)
        dlgC = C.locator('[role="dialog"]')
        await dlgC.locator('input[placeholder="cth: budi"]').fill(U)
        await dlgC.locator('button[type="submit"]').click()
        await C.wait_for_timeout(1500)
        minta = await dlgC.get_by_text('Kata sandi akun').count()
        print('T6 perangkat lain → diminta kata sandi:', 'OK' if minta else 'GAGAL')
        await dlgC.locator('input[type="password"]').fill('salahbanget')
        await dlgC.locator('button[type="submit"]').click()
        await C.wait_for_timeout(1500)
        salah = await C.get_by_text('Kata sandi salah').count()
        print('T7 sandi salah ditolak:', 'OK' if salah else 'GAGAL')
        await dlgC.locator('input[type="password"]').fill('rahasia123')
        await dlgC.locator('button[type="submit"]').click()
        await C.wait_for_timeout(2200)
        lolos = await C.get_by_text(NAMA).count()
        print('T8 sandi benar → masuk di perangkat baru:', 'OK' if lolos else 'GAGAL')

        # ===== T9: LUPA SANDI → WA berisi username + IP laptop (IP tak tampil di web) =====
        ctxD, D = await baru(browser)
        await D.goto('http://localhost:3000/#beranda', wait_until='networkidle')
        await D.wait_for_timeout(2200)
        ip_di_halaman = await D.get_by_text('IP Laptop').count()
        await D.locator('button:has-text("Masuk")').first.click()
        await D.wait_for_timeout(1500)
        dlgD = D.locator('[role="dialog"]')
        await dlgD.locator('input[placeholder="cth: budi"]').fill(U)
        await D.evaluate("window.__wa=null; window.open=(u)=>{window.__wa=u; return null}")
        await dlgD.get_by_text('Lupa kata sandi?').click()
        await D.wait_for_timeout(2500)
        wa_url = (await D.evaluate("window.__wa")) or ''
        wa_ok = 'wa.me' in wa_url and U in wa_url and 'IP%20Laptop' in wa_url
        print('T9 lupa sandi → WA otomatis bawa username + IP laptop:', 'OK' if wa_ok else f'GAGAL ({wa_url[:80]})')
        print('T10 IP laptop TIDAK tampil di halaman web:', 'OK' if ip_di_halaman == 0 else 'GAGAL')
        await ctxD.close()

        # ===== T11: KELOLA AKUN — search IP laptop ketemu + reset sandi =====
        accounts = await A.evaluate("fetch('/api/accounts').then(r=>r.json())")
        baris = [x for x in accounts.get('items', []) if x.get('username') == U]
        ip = baris[0].get('deviceIp') if baris else None
        print('T11a akun ujiwa1 ada di Kelola + deviceIp:', 'OK' if ip else f'GAGAL ({ip})')
        await A.goto('http://localhost:3000/#/dasbor/akun', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[placeholder*="Cari akun"]').fill(ip or 'xxx')
        await A.wait_for_timeout(800)
        ketemu = await A.get_by_text(NAMA).count()
        print('T11b search IP laptop → akun ketemu di Kelola Akun:', 'OK' if ketemu else 'GAGAL')
        if baris:
            r = await A.evaluate(
                "fetch('/api/accounts/" + baris[0]['id'] + "',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({resetPassword:'sandiBaru99'})}).then(r=>r.json())"
            )
            print('T11c admin reset sandi pelanggan:', 'OK' if r.get('ok') and r.get('password') == 'sandiBaru99' else f'GAGAL ({r})')

        # ===== T12: KERANJANG → WA + LAPTOP HILANG DARI UMUM, TETAP DI KELOLA =====
        await C.goto('http://localhost:3000/#produk', wait_until='networkidle')
        await C.wait_for_timeout(3000)
        tombol = C.locator('button:has-text("Tambah ke Keranjang")').first
        await tombol.click()
        await C.wait_for_timeout(1000)
        nama_unit = await C.evaluate(
            "document.querySelector('[data-unit]') ? '' : ''"
        )
        # ambil kode+nama unit pertama dari API publik sebelum dicek hilang
        publik = await C.evaluate("fetch('/api/products').then(r=>r.json())")
        unit = publik['items'][0]
        await C.evaluate("window.scrollTo(0, 0)")
        await C.wait_for_timeout(900)
        await C.locator('[aria-label^="Keranjang"]').first.click()
        await C.wait_for_timeout(1200)
        await C.evaluate("window.__wa=null; window.open=(u)=>{window.__wa=u; return null}")
        await C.locator('button:has-text("Pesan via WhatsApp")').click()
        await C.wait_for_timeout(3000)
        wa2 = (await C.evaluate("window.__wa")) or ''
        wa2_ok = 'wa.me' in wa2 and 'IP%20Laptop' in wa2 and 'Akun%3A' in wa2
        print('T12a pesan WA keranjang bawa Akun + IP laptop:', 'OK' if wa2_ok else f'GAGAL ({wa2[:100]})')
        await C.reload()
        await C.wait_for_timeout(2500)
        publik2 = await C.evaluate("fetch('/api/products').then(r=>r.json())")
        hilang = all(x['id'] != unit['id'] for x in publik2['items'])
        print('T12b laptop hilang dari etalase umum:', 'OK' if hilang else 'GAGAL')
        admin = await A.evaluate("fetch('/api/products',{headers:{'x-auth':'me'}}).then(r=>r.json()).catch(()=>({items:[]}))")
        # admin pakai halaman kelola katalog (sesi owner) — cek via halaman katalog
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        badge = await A.get_by_text(f'DIPESAN: {NAMA}').count()
        nama_ada = await A.get_by_text(unit['name'][:24]).count()
        print('T12c laptop tetap di Kelola + badge DIPESAN:', 'OK' if badge and nama_ada else f'GAGAL badge={badge} nama={nama_ada}')
        # balikkan unit (aktifkan lagi) biar toko demo rapi
        await A.evaluate(
            "fetch('/api/products/" + unit['id'] + "',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:true})})"
        )
        print('   (unit dikembalikan ke etalase biar toko demo rapi)')

        await ctxA.close(); await ctxB.close(); await ctxC.close()
        await browser.close()


asyncio.run(main())
