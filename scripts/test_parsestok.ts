/** Uji parseStok: nama seri dari file foto, penjodohan JAM POST, deskripsi. */
import { parseStok } from '../src/lib/parseStok'

// ---- 1. foto bernama: nama lengkap + foto nyambung sesuai nama ----
const chat = [
  '[26/11/26, 10.00.01] Admin Toko: lenovo thinkpad t450 2jt ready',
  '[26/11/26, 10.00.15] Admin Toko: lenovo-thinkpad-t450.jpg (file attached)',
  '[26/11/26, 10.01.00] Admin Toko: asus rog strix g15 rtx 3050 9jt',
  '[26/11/26, 10.01.20] Admin Toko: asus rog strix g15.jpg (file attached)',
  '[26/11/26, 10.02.00] Budi Pembeli: boleh cod gan?',
].join('\n')

const fotoMap = new Map([
  ['lenovo-thinkpad-t450.jpg', '/uploads/f-leno.jpg'],
  ['asus rog strix g15.jpg', '/uploads/f-asus.jpg'],
])

const { produk, diabaikan } = parseStok(chat, fotoMap)
console.log('1) kandidat:', produk.length, '| diabaikan:', diabaikan.length)
for (const p of produk) console.log('   -', p.name, '|', p.price, '| img:', p.image)

const nama1 = produk.find((p) => /thinkpad/i.test(p.name))
const nama2 = produk.find((p) => /strix/i.test(p.name))
console.log(
  '   nama seri lengkap + foto nyambung:',
  !!nama1 && /lenovo thinkpad t450/i.test(nama1.name) && nama1.image === '/uploads/f-leno.jpg' &&
    !!nama2 && /asus rog strix g15/i.test(nama2.name) && nama2.image === '/uploads/f-asus.jpg'
    ? 'OK'
    : 'GAGAL',
)
console.log('   deskripsi dari chat ada:', nama1?.desc ? 'OK' : 'GAGAL', '→', (nama1?.desc || '').slice(0, 50))

// ---- 2. foto tanpa nama (IMG-WA) → dijodohkan lewat JAM POST terdekat ----
const chat2 = [
  '[26/11/26, 09.00.00] Admin Toko: dell latitude 5440 4jt',
  '[26/11/26, 09.00.05] Admin Toko: IMG-20241126-WA0001.jpg (file attached)',
  '[26/11/26, 09.01.00] Admin Toko: hp elitebook 840 g8 3jt',
  '[26/11/26, 09.01.05] Admin Toko: IMG-20241126-WA0002.jpg (file attached)',
].join('\n')
const r2 = parseStok(
  chat2,
  new Map([
    ['img-20241126-wa0001.jpg', '/uploads/f-dell.jpg'],
    ['img-20241126-wa0002.jpg', '/uploads/f-hp.jpg'],
  ]),
)
const dell = r2.produk.find((p) => /latitude/i.test(p.name))
const hp = r2.produk.find((p) => /elitebook/i.test(p.name))
console.log('2) jam post pasangkan foto tanpa nama:',
  dell?.image === '/uploads/f-dell.jpg' && hp?.image === '/uploads/f-hp.jpg' ? 'OK' : 'GAGAL',
  `| dell: ${dell?.image} | hp: ${hp?.image}`,
)

// ---- 3. foto bernama beda unit TIDAK dipaksa nempel (bukan asal laptop asal foto) ----
const chat3 = [
  '[26/11/26, 09.00.00] Admin Toko: msi katana 15 8jt',
  '[26/11/26, 09.00.10] Admin Toko: lenovo-thinkpad-t450.jpg (file attached)',
  '[26/11/26, 09.00.30] Budi Pembeli: ready gan?',
].join('\n')
const r3 = parseStok(chat3, new Map([['lenovo-thinkpad-t450.jpg', '/uploads/f-leno.jpg']]))
const msi = r3.produk.find((p) => /katana/i.test(p.name))
console.log('3) foto bernama salah unit tidak dipaksa:',
  msi && msi.image === '' && !/thinkpad/i.test(msi.name) ? 'OK' : 'GAGAL',
  `| msi img: "${msi?.image}" | nama: ${msi?.name}`,
)

// ---- 4. nama file sampah WA tidak jadi nama produk ----
const chat4 = '[26/11/26, 10.00.01] Admin Toko: dell latitude 3jt\n[26/11/26, 10.00.15] Admin Toko: IMG-20240101-WA0001.jpg (file attached)'
const r4 = parseStok(chat4, new Map([['img-20240101-wa0001.jpg', '/uploads/x.jpg']]))
const namaImg = r4.produk.some((p) => /img|wa0|2024/i.test(p.name))
console.log('4) nama file sampah WA tidak jadi nama produk:', !namaImg && r4.produk.length === 1 ? 'OK' : 'GAGAL')
