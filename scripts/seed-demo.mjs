// Seed data contoh: testimoni tampilan awal + 1 pembelian demo
// Jalankan: bun scripts/seed-demo.mjs
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

const count = await db.testimonial.count()
if (count === 0) {
  await db.testimonial.createMany({
    data: [
      {
        name: 'Rizky Pratama',
        city: 'Jakarta Selatan',
        rating: 5,
        text: 'Laptop sampai sehari kemudian, packing kayu rapi banget. Admin fast respon, garansi resmi beneran dicek dulu sebelum kirim.',
      },
      {
        name: 'Sinta Maharani',
        city: 'Surabaya',
        rating: 5,
        text: 'Dibantu pilih MacBook sesuai budget desain. Cicilan 0% gampang, unit mulus seperti baru. Recommended!',
      },
      {
        name: 'Andi Wijaya',
        city: 'Bandung',
        rating: 4,
        text: 'Harga kompetitif dan original. Tukar tambah laptop lama diproses transparan, dapat harga yang masuk akal.',
      },
      {
        name: 'Dewi Lestari',
        city: 'Medan',
        rating: 5,
        text: 'Beli ROG Strix buat kuliah kerja, stok live-nya akurat. Konsultasi spek dibantu sampai ketemu yang pas.',
      },
    ],
  })
  console.log('Seed: 4 testimoni contoh dibuat')
} else {
  console.log('Seed: testimoni sudah ada, dilewati')
}

// 1 pembelian demo untuk akun raehan (kalau ada) supaya kartu garansi kelihatan
const demoUser = await db.user.findFirst({ where: { email: 'raehan.trio2@smk.belajar.id' } })
const demoOwned = demoUser ? await db.purchase.count({ where: { userId: demoUser.id } }) : 0
if (demoUser && demoOwned === 0) {
  await db.purchase.create({
    data: {
      userId: demoUser.id,
      productCode: 'GLM-DEMO',
      productName: 'ASUS ROG Strix G16',
      productImage: '/laptops/rog.jpg',
      brand: 'ASUS',
      price: 24499000,
      warrantyMonths: 12,
      purchasedAt: new Date(Date.now() - 10 * 24 * 3600 * 1000),
      note: 'Pembelian contoh dari admin — boleh dihapus.',
    },
  })
  console.log('Seed: 1 pembelian demo untuk raehan.trio2')
} else {
  console.log('Seed: pembelian demo dilewati')
}

await db.$disconnect()
