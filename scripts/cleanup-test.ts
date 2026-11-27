import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  // hapus akun uji coba (selain owner pertama)
  const users = await db.user.findMany({ select: { id: true, email: true, role: true } })
  const owner = users.find((u) => u.role === 'OWNER')
  const removed = users.filter((u) => u.id !== owner?.id)

  for (const u of removed) {
    await db.user.delete({ where: { id: u.id } })
  }

  // produk uji (GLM-013 dibuat saat testing CRUD)
  await db.product.deleteMany({ where: { code: 'GLM-013' } })

  // reset ulang nomor urut tidak perlu; kosongkan jejak aktivitas & trafik uji
  await db.activityLog.deleteMany({})
  await db.visit.deleteMany({})
  await db.device.deleteMany({})
  await db.session.deleteMany({})
  await db.newsletter.deleteMany({})
  await db.emailOutbox.deleteMany({})
  await db.code.deleteMany({})
  await db.testimonial.deleteMany({})

  console.log('Owner dipertahankan:', owner?.email)
  console.log('Akun uji dihapus:', removed.length)
  console.log('Produk tersisa:', await db.product.count())
}

main().finally(() => db.$disconnect())
