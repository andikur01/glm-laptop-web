import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { emitRealtime } from '@/lib/realtime'
import { syncProdukBaru } from '@/lib/github'
import { sinkronUnitProduk } from '@/lib/units'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const all = searchParams.get('all') === '1'
  const auth = await getAuth()

  if (all) {
    if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const items = await db.product.findMany({ orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }] })
    return NextResponse.json({ items })
  }

  // etalase publik: hanya unit aktif DAN masih ada stok fisiknya.
  // Unit yang sudah laku habis (stok 0) otomatis hilang dari toko.
  const items = await db.product.findMany({
    where: { active: true, stock: { gt: 0 } },
    orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
  })
  return NextResponse.json({ items })
}

function slugCode(n: number) {
  return `GLM-${String(n).padStart(3, '0')}`
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  // hanya tim toko (pemilik/staf) — pelanggan tidak boleh mengubah katalog
  if (!auth || (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF'))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })

  const body = await req.json().catch(() => ({}))
  const name = String(body.name || '').trim()
  const brand = String(body.brand || '').trim()
  if (name.length < 2 || !brand)
    return NextResponse.json({ error: 'Nama dan merek wajib diisi' }, { status: 400 })

  const last = await db.product.findFirst({ orderBy: { createdAt: 'desc' } })
  const nextNum = last ? parseInt(last.code.replace('GLM-', ''), 10) + 1 : 1

  const product = await db.product.create({
    data: {
      code: slugCode(nextNum),
      name,
      brand,
      category: ['gaming', 'kantor', 'desain', 'ultrabook'].includes(body.category)
        ? body.category
        : 'gaming',
      cpu: String(body.cpu || '-'),
      ram: String(body.ram || '-'),
      storage: String(body.storage || '-'),
      gpu: String(body.gpu || '-'),
      screen: String(body.screen || '-'),
      os: String(body.os || '') || null,
      desc: String(body.desc || ''),
      minus: String(body.minus || '').slice(0, 300),
      price: Math.max(0, parseInt(body.price, 10) || 0),
      oldPrice: body.oldPrice ? Math.max(0, parseInt(body.oldPrice, 10) || 0) : null,
      stock: Math.max(0, parseInt(body.stock, 10) || 0),
      image: String(body.image || '/laptops/rog.jpg'),
      featured: !!body.featured,
      active: body.active !== false,
    },
  })

  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_TAMBAH',
    detail: `Menambah produk ${product.code} ${product.name}`,
  })
  // stok per unit fisik: 1 unit = 1 baris dengan ID sendiri
  await sinkronUnitProduk(product.id).catch(() => {})
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  // AUTO-POST: unit baru langsung masuk stok.json + pemicu autopost.yml (tanpa menunggu jadwal)
  void syncProdukBaru(product)
    .then((r) =>
      logActivity({
        userId: auth.user.id,
        actor: auth.user.name,
        action: 'GH_AUTOPOST',
        detail: r.synced
          ? `${product.code} dikirim ke puncak stok.json + pemicu bot lokal ${r.dispatched ? 'terkirim (jadwal = sekarang)' : 'GAGAL'}`
          : `${product.code} — GitHub belum terhubung, sinkron dilewati`,
      })
    )
    .catch(() => {})
  return NextResponse.json({ ok: true, item: product })
}
