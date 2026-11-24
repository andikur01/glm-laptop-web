"""Bangun zip tiruan 'Ekspor Chat WhatsApp dengan media' untuk uji impor katalog."""
import zipfile, os

CHAT = """05/11/24, 19.02.31 - Pesan dan panggilan dilindungi enkripsi end-to-end. Di luar WhatsApp, pihak ketiga tidak dapat membacanya.
05/11/24, 19.02.40 - Admin: READY STOK HARI INI GAN
05/11/24, 19.02.55 - Admin: ASUS ROG Strix G16 Core i7-13650HX RTX 4060 16GB 512GB SSD 16 inch Rp 18.500.000 minus baret halus di lid atas
IMG-20241105-WA0001.jpg (file attached)
05/11/24, 19.03.10 - Andika: berapa yg rog gan? masih ada?
05/11/24, 19.03.22 - Admin: Lenovo Legion 5 Ryzen 7 7735HS RTX 4060 16GB 1TB SSD 15.6 inch 13,5 juta kondisi mulus
05/11/24, 19.03.30 - Rani: bisa COD? lokasi mana ya
05/11/24, 19.03.41 - Admin: kirim2 part bro, terima kasih sudah order, ditunggu reviewnya
05/11/24, 19.03.58 - Admin: Acer Nitro V15 Core i5-12450H RTX 3050 16GB 512GB SSD 15.6 inch Rp 10.750.000; minus ngelotok sedikit di hinge
IMG-20241105-WA0002.jpg (file attached)
05/11/24, 19.04.15 - Joko: yg nitro ram bisa diupgrade gak bang
05/11/24, 19.04.33 - Admin: terima kasih
"""

img1 = bytes(os.urandom(60_000)) + b"\xff\xd9"
img2 = bytes(os.urandom(70_000)) + b"\xff\xd9"

os.makedirs('/tmp/stok-test', exist_ok=True)
dengan = '/tmp/stok-test/ekspor-wa-dengan-media.zip'
with zipfile.ZipFile(dengan, 'w') as z:
    z.writestr('WhatsApp Chat dengan Admin/WhatsApp Chat dengan Admin.txt', CHAT)
    z.writestr('WhatsApp Chat dengan Admin/media/IMG-20241105-WA0001.jpg', img1)
    z.writestr('WhatsApp Chat dengan Admin/media/IMG-20241105-WA0002.jpg', img2)

tanpa = '/tmp/stok-test/daftar-stok.txt'
open(tanpa, 'w').write("""ASUS TUF Gaming F15 Core i5-11400H RTX 3050 16GB 512GB SSD 15.6 inch Rp 12.000.000 minus baterai 88%
Dell XPS 13 Core Ultra 7 32GB 1TB SSD 13.4 inch 21 juta
macbook air m2 8gb 256gb ssd 13.6 inch 15,7 jt
terima kasih sudah order ditunggu
""")

print('zip:', os.path.getsize(dengan), 'byte | txt:', os.path.getsize(tanpa), 'byte')
