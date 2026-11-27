"""E2E impor ZIP WA: progress realtime, video dilewati, jam-post pairing, deskripsi chat."""
import zipfile

from PIL import Image
from playwright.async_api import async_playwright

BASE = 'http://localhost:3000'
ZIP = '/tmp/zippak/ekspor-wa.zip'
OUT = '/home/z/my-project/download/lihat-web'

# --- buat zip uji: subfolder + 3 foto asli (2 tanpa nama WA + 1 bernama) + 2 video + chat ---
import os
os.makedirs('/tmp/zippak', exist_ok=True)
for nama, warna in [
    ('IMG-20241126-WA0001.jpg', (40, 160, 60)),   # foto dell (hijau) — tanpa nama
    ('IMG-20241126-WA0002.jpg', (230, 140, 30)),  # foto hp (oranye) — tanpa nama
    ('lenovo-thinkpad-t450.jpg', (180, 40, 40)),  # foto bernama seri
]:
    Image.new('RGB', (900, 600), warna).save('/tmp/zippak/' + nama, 'JPEG', quality=88)
for i in range(2):
    with open(f'/tmp/zippak/VID-20241126-WA00{i+3}.mp4', 'wb') as f:
        f.write(os.urandom(5_000_000))
chat = (
    '[26/11/26, 09.00.00] Admin Toko: dell latitude 5440 4jt\n'
    '[26/11/26, 09.00.05] Admin Toko: IMG-20241126-WA0001.jpg (file attached)\n'
    '[26/11/26, 09.01.00] Admin Toko: hp elitebook 840 g8 3jt\n'
    '[26/11/26, 09.01.05] Admin Toko: IMG-20241126-WA0002.jpg (file attached)\n'
    '[26/11/26, 09.02.00] Admin Toko: lenovo thinkpad t450 2jt ready\n'
    '[26/11/26, 09.02.15] Admin Toko: lenovo-thinkpad-t450.jpg (file attached)\n'
    '[26/11/26, 09.03.00] Budi Pembeli: boleh cod gan?\n'
)
with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('_chat.txt', chat)
    z.write('/tmp/zippak/IMG-20241126-WA0001.jpg', 'WhatsApp Images/IMG-20241126-WA0001.jpg')
    z.write('/tmp/zippak/IMG-20241126-WA0002.jpg', 'WhatsApp Images/IMG-20241126-WA0002.jpg')
    z.write('/tmp/zippak/lenovo-thinkpad-t450.jpg', 'WhatsApp Images/lenovo-thinkpad-t450.jpg')
    for i in range(2):
        z.write(f'/tmp/zippak/VID-20241126-WA00{i+3}.mp4', f'WhatsApp Video/VID-20241126-WA00{i+3}.mp4')
print('[zip uji] dibuat:', ZIP, '-', os.path.getsize(ZIP) // 1024 // 1024 + 1, 'MB (2 video 5MB di dalamnya)')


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

        # unggah + polling progres realtime (tangkap tahap & persen yang terlihat)
        tahap_terlihat = set()
        persen_terlihat = []
        shot_progres = ''
        await A.locator('input[type="file"][accept=".zip"]').set_input_files(ZIP)
        for _ in range(120):  # ~14 detik polling 120ms
            teks = await A.locator('body').inner_text()
            for pola in ['Membaca file ZIP', 'Membongkar isi ZIP', 'Menyiapkan teks chat', 'Mengunggah', 'Server menyusun', 'Selesai!']:
                if pola in teks:
                    tahap_terlihat.add(pola)
            for token in teks.split():
                if token.endswith('%') and token[:-1].isdigit():
                    persen_terlihat.append(int(token[:-1]))
            if ('Membongkar isi ZIP' in teks or 'Mengunggah' in teks) and not shot_progres:
                await A.screenshot(path=f'{OUT}/17-import-zip-progress.png')
                shot_progres = 'ya'
            if 'Produk Terdeteksi Valid' in teks or 'Konfirmasi Impor' in teks:
                break
            await A.wait_for_timeout(120)

        teks = await A.locator('body').inner_text()
        ok_progres = len(tahap_terlihat) >= 2 and len(set(persen_terlihat)) >= 3
        print('[e2e] progres realtime terlihat (tahap):', sorted(tahap_terlihat), '→', 'OK' if len(tahap_terlihat) >= 2 else 'KURANG')
        print('[e2e] persen bergerak:', sorted(set(persen_terlihat))[:12], '→', 'OK (bukan stuck/lompat)' if ok_progres else 'KURANG')
        print('[e2e] toast video dilewati:', 'OK' if 'dilewati' in teks else 'GAGAL')
        ok_unit = all(x.lower() in teks.lower() for x in ['latitude 5440', 'elitebook 840', 'Thinkpad T450'])
        print('[e2e] 3 unit terdeteksi (dell/hp/lenovo):', 'OK' if ok_unit else 'GAGAL')
        print('[e2e] deskripsi dari chat tampil:', 'OK' if 'Dari chat:' in teks else 'GAGAL')
        await A.screenshot(path=f'{OUT}/18-import-zip-hasil-kandidat.png')

        batal = A.get_by_role('button', name='Batal').last
        if await batal.count():
            await batal.click()
        await ctx.close()
        await b.close()


import asyncio
asyncio.run(main())
