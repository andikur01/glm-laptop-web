import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { emitRealtime } from '@/lib/realtime'
import { sinkronUnitProduk } from '@/lib/units'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuth()
  // hanya tim toko (pemilik/staf) — pelanggan tidak boleh mengubah katalog
  if (!auth || (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF'))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const { id } = await params
  const body = await req.json().catch(() => ({}))

  const existing = await db.product.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Produk tidak ditemukan' }, { status: 404 })

  const data: Record<string, unknown> = {}
  for (const k of ['name', 'brand', 'category', 'cpu', 'ram', 'storage', 'gpu', 'screen', 'os', 'desc', 'image', 'minus'] as const) {
    if (body[k] !== undefined) data[k] = String(body[k] ?? '') || (k === 'os' ? null : k === 'minus' ? '' : '-')
  }
  if (body.price !== undefined) data.price = Math.max(0, parseInt(body.price, 10) || 0)
  if (body.oldPrice !== undefined)
    data.oldPrice = body.oldPrice === null || body.oldPrice === '' ? null : Math.max(0, parseInt(body.oldPrice, 10) || 0)
  if (body.stock !== undefined) data.stock = Math.max(0, parseInt(body.stock, 10) || 0)
  if (body.featured !== undefined) data.featured = !!body.featured
  if (body.active !== undefined) data.active = !!body.active

  const product = await db.product.update({ where: { id }, data })
  // stok diubah → samakan jumlah unit fisik (1 unit = 1 ID)
  if (body.stock !== undefined) await sinkronUnitProduk(id).catch(() => {})
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_UBAH',
    detail: `Mengubah produk ${product.code} ${product.name}`,
  })
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return NextResponse.json({ ok: true, item: product })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuth()
  // hanya tim toko (pemilik/staf) — pelanggan tidak boleh menghapus produk
  if (!auth || (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF'))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const { id } = await params

  const existing = await db.product.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Produk tidak ditemukan' }, { status: 404 })

  await db.product.delete({ where: { id } })
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_HAPUS',
    detail: `Menghapus produk ${existing.code} ${existing.name}`,
  })
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return NextResponse.json({ ok: true })
}
