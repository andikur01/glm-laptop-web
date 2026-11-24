import { db } from '@/lib/db'

/**
 * STOK PER UNIT — tidak ada stok massal: setiap 1 unit laptop fisik punya 1 baris
 * di tabel Unit dengan ID unik sendiri (GLM-004-U01, dst), walau merek/tipe sama.
 * Stok produk (angka) hanyalah jumlah unit berstatus "tersedia".
 */

/** Ambil unit tersedia paling lama (FIFO) — yang pertama masuk, pertama terjual. */
export async function ambilUnitTersedia(productId: string) {
  return db.unit.findFirst({
    where: { productId, status: 'tersedia' },
    orderBy: { createdAt: 'asc' },
  })
}

/** Lanjutan nomor urut unit suatu produk (dipakai saat membuat unit baru). */
async function nomorBerikutnya(productId: string, productCode: string): Promise<string> {
  const units = await db.unit.findMany({ where: { productId }, select: { unitCode: true } })
  let max = 0
  for (const u of units) {
    const m = new RegExp(`^${productCode}-U(\\d+)$`).exec(u.unitCode)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  return `${productCode}-U${String(max + 1).padStart(2, '0')}`
}

/**
 * Samakan jumlah unit "tersedia" dengan kolom stok produk.
 * Dipanggil setiap kali admin menambah/mengubah stok lewat Tambah Barang / edit produk.
 */
export async function sinkronUnitProduk(productId: string): Promise<void> {
  const p = await db.product.findUnique({ where: { id: productId }, include: { units: true } })
  if (!p) return
  const tersedia = p.units.filter((u) => u.status === 'tersedia')
  const selisih = p.stock - tersedia.length
  if (selisih > 0) {
    let seq = 0
    for (const u of p.units) {
      const m = new RegExp(`-U(\\d+)$`).exec(u.unitCode)
      if (m) seq = Math.max(seq, parseInt(m[1], 10))
    }
    const data: { productId: string; unitCode: string; status: string }[] = []
    for (let i = 0; i < selisih; i++) {
      seq += 1
      data.push({ productId: p.id, unitCode: `${p.code}-U${String(seq).padStart(2, '0')}`, status: 'tersedia' })
    }
    await db.unit.createMany({ data })
  } else if (selisih < 0) {
    // kurangi unit yang paling BARU masuk (unit lama tetap terjaga urutannya)
    const buang = [...tersedia]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, -selisih)
    await db.unit.deleteMany({ where: { id: { in: buang.map((u) => u.id) } } })
  }
}

/** Snapshot spesifikasi untuk struk (tetap ada walau produk dihapus). */
export function spekProduk(p: { cpu: string; ram: string; gpu: string; storage: string; screen: string }): string {
  return `CPU ${p.cpu}, RAM ${p.ram}, GPU ${p.gpu}, Storage ${p.storage}, Layar ${p.screen}`
}

export { nomorBerikutnya }
