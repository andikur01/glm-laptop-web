"""Diagnostik: tangkap toast/error tiap 700ms selama impor zip."""
import zipfile, os
from PIL import Image
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'
ZIP = '/tmp/zippak/ekspor-wa.zip'
if not os.path.exists(ZIP):
    os.makedirs('/tmp/zippak', exist_ok=True)
    Image.new('RGB', (900, 600), (180, 40, 40)).save('/tmp/zippak/lenovo-thinkpad-t450.jpg', 'JPEG', quality=88)
    chat = '[26/11/26, 09.02.00] Admin Toko: lenovo thinkpad t450 2jt ready\n[26/11/26, 09.02.15] Admin Toko: lenovo-thinkpad-t450.jpg (file attached)\n[26/11/26, 09.03.00] Budi Pembeli: boleh cod gan?\n'
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('_chat.txt', chat)
        z.write('/tmp/zippak/lenovo-thinkpad-t450.jpg', 'WhatsApp Images/lenovo-thinkpad-t450.jpg')


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        A = await ctx.new_page()
        A.on('pageerror', lambda e: print('[pageerror]', str(e)[:500]))
        A.on('console', lambda m: print('[console]', m.text[:200]) if ('[zip]' in m.text or m.type == 'error') else None)
        await A.goto(f'{BASE}/#/masuk', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click()
        await A.wait_for_timeout(3500)
        await A.evaluate("window.location.hash = '#/dasbor/katalog'")
        await A.wait_for_timeout(2500)
        await A.get_by_role('button', name='Tambah Barang').first.click()
        await A.wait_for_timeout(1200)
        await A.get_by_text('Impor Ekspor Chat WhatsApp').first.click()
        await A.wait_for_timeout(1200)
        await A.locator('input[type="file"][accept=".zip"]').set_input_files(ZIP)
        kunci = ['gagal', 'Gagal', 'error', 'Error', 'dilewati', 'terdeteksi', 'Selesai', 'Membongkar', 'Mengunggah', 'Membaca', 'rusak', 'bisa dibaca']
        for i in range(10):
            await A.wait_for_timeout(700)
            teks = await A.locator('body').inner_text()
            for kata in kunci:
                idx = teks.find(kata)
                if idx >= 0:
                    print(f'[{i}] {kata}: …{teks[max(0, idx - 50):idx + 140].strip()[:190]}…')
        await ctx.close()
        await b.close()


import asyncio
asyncio.run(main())
