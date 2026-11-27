/**
 * Seed unit fisik dari stok yang sudah ada: setiap 1 stok = 1 baris Unit
 * dengan ID unik {kodeProduk}-U01 dst. Idempoten — unit yang sudah ada dilewati.
 */
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const produk = await db.product.findMany({ include: { units: true }, orderBy: { createdAt: 'asc' } })
  let total = 0
  for (const p of produk) {
    const ada = p.units.length
    const perlu = Math.max(0, p.stock)
    let seq = 0
    for (const u of p.units) {
      const m = /-U(\d+)$/.exec(u.unitCode)
      if (m) seq = Math.max(seq, parseInt(m[1], 10))
    }
    for (let i = 0; i < perlu - ada; i++) {
      seq += 1
      const unitCode = `${p.code}-U${String(seq).padStart(2, '0')}`
      await db.unit.create({ data: { productId: p.id, unitCode, status: 'tersedia' } })
      total += 1
    }
    console.log(`${p.code} ${p.name} — stok ${p.stock}, unit sebelum ${ada}, dibuat ${Math.max(0, perlu - ada)}`)
  }
  console.log(`Selesai. Total unit baru: ${total}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
