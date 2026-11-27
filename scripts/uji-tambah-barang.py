"""Uji UI end-to-end fitur Tambah Barang: modal metode, popover panduan, impor zip, konfirmasi dua kolom."""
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
        ctx = await browser.new_context(viewport={'width': 1360, 'height': 860},
                                        user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')
        await ctx.add_cookies(cookie_dari_jar('/tmp/adm.txt'))
        page = await ctx.new_page()
        await page.goto(BASE + '/#/dasbor/katalog', wait_until='networkidle')
        await page.wait_for_timeout(3500)
        await page.screenshot(path='/tmp/render/dasbor_katalog.png')

        # 1. buka modal pilih metode
        await page.click('button:has-text("Tambah Barang")')
        await page.wait_for_timeout(700)
        await page.screenshot(path='/tmp/render/tb_pilih_metode.png')

        # 2. pilih impor zip WA
        await page.click('text=Impor Ekspor Chat WhatsApp')
        await page.wait_for_timeout(600)

        # 3. klik ikon info → popover panduan
        await page.click('button[aria-label="Panduan penggunaan"]')
        await page.wait_for_timeout(500)
        await page.screenshot(path='/tmp/render/tb_zip_info.png')
        await page.mouse.click(680, 640)  # klik luar popover → tertutup
        await page.wait_for_timeout(400)

        # 4. unggah zip tiruan → overlay konfirmasi dua kolom
        await page.locator('input[type="file"]').set_input_files('/tmp/stok-test/ekspor-wa-dengan-media.zip')
        await page.wait_for_selector('text=Konfirmasi Impor Katalog', timeout=20000)
        await page.wait_for_timeout(1200)
        await page.screenshot(path='/tmp/render/tb_konfirmasi.png')

        # 5. edit cepat kartu pertama
        await page.click('button:has-text("Edit Cepat") >> nth=0')
        await page.wait_for_timeout(500)
        await page.screenshot(path='/tmp/render/tb_edit_cepat.png')

        # 6. konfirmasi simpan
        await page.click('button:has-text("Konfirmasi & Simpan ke Katalog")')
        await page.wait_for_timeout(2500)
        await page.screenshot(path='/tmp/render/tb_setelah_simpan.png')

        await ctx.close()
        await browser.close()
        print('OK - semua screenshot tersimpan')

asyncio.run(main())
