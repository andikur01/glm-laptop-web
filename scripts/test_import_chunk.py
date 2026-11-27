"""E2E impor ZIP BESAR via upload bertahap (chunked): 120 foto ±60 MB di PROD build."""
import zipfile, os

from PIL import Image
from playwright.async_api import async_playwright

BASE = os.sys.argv[1] if len(os.sys.argv) > 1 else 'http://localhost:3000'
ZIP = '/tmp/zippak/ekspor-wa-besar.zip'
OUT = '/home/z/my-project/download/lihat-web'

# --- zip besar: 120 foto noise JPEG (±500 KB per foto ≈ 60 MB → 10+ batch) ---
os.makedirs('/tmp/zippak', exist_ok=True)
import numpy as np
os.system('rm -f /tmp/zippak/big-*.jpg')
nama_foto = []
for i in range(250):
    p = f'/tmp/zippak/big-{i:03d}.jpg'
    if not os.path.exists(p):
        arr = np.random.randint(0, 255, (1200, 900, 3), dtype=np.uint8)
        Image.fromarray(arr).save(p, 'JPEG', quality=85)
    nama_foto.append(p)
print('[zip uji] total foto MB:', round(sum(os.path.getsize(p) for p in nama_foto) / 1e6, 1))

chat = (
    '[26/11/26, 09.00.00] Admin Toko: dell latitude 5440 4jt\n'
    '[26/11/26, 09.00.05] Admin Toko: IMG-20241126-WA0001.jpg (file attached)\n'
    '[26/11/26, 09.01.00] Admin Toko: hp elitebook 840 g8 3jt\n'
    '[26/11/26, 09.01.05] Admin Toko: IMG-20241126-WA0002.jpg (file attached)\n'
    '[26/11/26, 09.02.00] Admin Toko: lenovo thinkpad t450 2jt ready\n'
    '[26/11/26, 09.02.15] Admin Toko: lenovo-thinkpad-t450.jpg (file attached)\n'
    '[26/11/26, 09.03.00] Budi Pembeli: boleh cod gan?\n'
)
with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_STORED) as z:  # STORED: jpeg tak dikompres ulang
    z.writestr('_chat.txt', chat)
    # foto chat bernama sesuai teks (3 pertama) + 117 foto filler
    alias = ['IMG-20241126-WA0001.jpg', 'IMG-20241126-WA0002.jpg', 'lenovo-thinkpad-t450.jpg']
    for i, p in enumerate(nama_foto):
        z.write(p, f'WhatsApp Images/{alias[i] if i < len(alias) else f"IMG-20241126-WA0{len(alias)+i:03d}.jpg"}')
print('[zip uji] dibuat:', ZIP, '-', round(os.path.getsize(ZIP) / 1e6, 1), 'MB')


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        A = await ctx.new_page()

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
        await A.evaluate('window.__glm_e2e_aktif = true')  # penanda: kalau tab reload/crash, ini hilang

        tahap_terlihat = set()
        batch_terlihat = False
        await A.locator('input[type="file"][accept=".zip"]').set_input_files(ZIP)
        for _ in range(2600):  # maks ~6,5 menit polling 150ms
            teks = await A.locator('body').inner_text()
            for pola in ['Membaca & membongkar', 'terkirim', 'Teks chat siap', 'Server menyusun', 'Selesai!']:
                if pola in teks:
                    tahap_terlihat.add(pola)
            if 'terkirim' in teks:
                batch_terlihat = True
            if 'Produk Terdeteksi Valid' in teks or 'Konfirmasi Impor' in teks:
                break
            await A.wait_for_timeout(150)

        teks = await A.locator('body').inner_text()
        tanpa_reload = await A.evaluate('window.__glm_e2e_aktif === true')
        print('[e2e] tab TIDAK reload/crash saat proses:', 'OK' if tanpa_reload else 'GAGAL — halaman termuat ulang (OOM dulu terjadi di sini)')
        print('[e2e] tahap terlihat:', sorted(tahap_terlihat))
        print('[e2e] unggah per-batch tampil:', 'OK' if batch_terlihat else 'GAGAL — masih satu request?')
        ok_unit = all(x.lower() in teks.lower() for x in ['latitude 5440', 'elitebook 840', 'Thinkpad T450'])
        print('[e2e] 3 unit terdeteksi (dell/hp/lenovo):', 'OK' if ok_unit else 'GAGAL')
        print('[e2e] dialog konfirmasi tampil:', 'OK' if ('Produk Terdeteksi Valid' in teks or 'Konfirmasi Impor' in teks) else 'GAGAL')
        await A.screenshot(path=f'{OUT}/20-import-chunk-besar-hasil.png')

        batal = A.get_by_role('button', name='Batal').last
        if await batal.count():
            await batal.click()
        await ctx.close()
        await b.close()


import asyncio
asyncio.run(main())
