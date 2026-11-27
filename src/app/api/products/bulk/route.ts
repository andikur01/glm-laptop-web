import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { emitRealtime } from '@/lib/realtime'
import { syncBanyakProduk } from '@/lib/github'

/**
 * SIMPAN MASSAL kandidat produk hasil impor (OWNER/STAFF).
 * Body: { produk: [{ name, brand, category, cpu, ram, storage, gpu, screen,
 *          os?, desc?, price, minus?, image?, stock?, featured?, active? }] }
 */

const BENTUK_VALID = ['gaming', 'kantor', 'desain', 'ultrabook']
const BATAS = 300

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const kandidat: Record<string, unknown>[] = Array.isArray(body.produk) ? body.produk.slice(0, BATAS) : []
  if (!kandidat.length) return NextResponse.json({ error: 'Tidak ada produk untuk disimpan' }, { status: 400 })

  // kode otomatis = nomor TERTINGGI dari SEMUA produk (bukan produk terakhir
  // dibuat — urutan kode bisa loncat sehingga menabrak kode lama)
  const semua = await db.product.findMany({ select: { code: true } })
  let nomor = semua.reduce((m, p) => Math.max(m, parseInt(p.code.replace('GLM-', ''), 10) || 0), 0)

  const dibuat: Prisma.PrismaPromise<unknown>[] = []
  for (const k of kandidat) {
    const name = String(k.name || '').trim().slice(0, 90)
    const brand = String(k.brand || '').trim().slice(0, 40) || 'Lainnya'
    if (name.length < 2 || !brand) continue
    nomor++
    dibuat.push(
      db.product.create({
        data: {
          code: `GLM-${String(nomor).padStart(3, '0')}`,
          name,
          brand,
          category: BENTUK_VALID.includes(String(k.category)) ? String(k.category) : 'gaming',
          cpu: String(k.cpu || '-').slice(0, 60) || '-',
          ram: String(k.ram || '-').slice(0, 30) || '-',
          storage: String(k.storage || '-').slice(0, 60) || '-',
          gpu: String(k.gpu || '-').slice(0, 60) || '-',
          screen: String(k.screen || '-').slice(0, 40) || '-',
          os: String(k.os || '') || null,
          desc: String(k.desc || '').slice(0, 400),
          minus: String(k.minus || '').slice(0, 300),
          price: Math.max(0, parseInt(String(k.price), 10) || 0),
          stock: Math.max(0, parseInt(String(k.stock ?? 1), 10) || 0),
          image: String(k.image || '/laptops/rog.jpg').slice(0, 600) || '/laptops/rog.jpg',
          featured: false,
          active: k.active !== false,
        },
      })
    )
  }

  const produk = await db.$transaction(dibuat)
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_TAMBAH',
    detail: `Konfirmasi impor: ${produk.length} unit masuk katalog`,
  })
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  // AUTO-POST: semua unit baru masuk stok.json + satu pemicu autopost.yml
  void syncBanyakProduk(produk as unknown as Parameters<typeof syncBanyakProduk>[0])
    .then((r) =>
      logActivity({
        userId: auth.user.id,
        actor: auth.user.name,
        action: 'GH_AUTOPOST',
        detail: r.synced
          ? `${r.jumlah} unit impor masuk puncak stok.json + pemicu bot lokal ${r.dispatched ? 'terkirim (jadwal = sekarang)' : 'GAGAL'}`
          : `${r.jumlah} unit impor — GitHub belum terhubung, sinkron dilewati`,
      })
    )
    .catch(() => {})
  return NextResponse.json({ ok: true, jumlah: produk.length })
}

/**
 * DELETE — HAPUS SEMUA PRODUK sekaligus (hanya OWNER).
 * Body: { all: true }. Unit fisik ikut terhapus (relasi cascade),
 * riwayat pembelian tetap aman karena menyimpan snapshot sendiri.
 */
export async function DELETE(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER')
    return NextResponse.json({ error: 'Hanya pemilik toko yang bisa menghapus semua produk' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  if (body.all !== true)
    return NextResponse.json({ error: 'Konfirmasi wajib: { all: true }' }, { status: 400 })

  const jumlah = await db.product.count()
  await db.product.deleteMany({})
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_HAPUS',
    detail: `${auth.user.name} menghapus SEMUA produk (${jumlah} unit) dari katalog`,
  }).catch(() => {})
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return NextResponse.json({ ok: true, jumlah })
}
