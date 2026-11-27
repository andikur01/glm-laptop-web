import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { clientIp } from '@/lib/ua'
import { devicePseudoIp } from '@/lib/ua'

/**
 * Pesanan via WhatsApp yang tidak boleh hilang: setiap kali pelanggan menekan
 * "Pesan via WhatsApp", teks pesanannya disimpan di sini sehingga admin/karyawan
 * tetap melihatnya di dasbor meskipun pelanggan tidak jadi chat.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const text = String(body.text || '').trim().slice(0, 4000)
  if (!text) return NextResponse.json({ error: 'Pesan kosong' }, { status: 400 })

  const auth = await getAuth()
  let userId: string | null = null
  let buyerName: string | null = null
  if (auth?.user.role === 'CUSTOMER') {
    userId = auth.user.id
    buyerName = auth.user.name
  } else if (typeof body.buyerName === 'string' && body.buyerName.trim()) {
    buyerName = body.buyerName.trim().slice(0, 60)
  }

  const items = Array.isArray(body.items) ? body.items.slice(0, 30) : []
  const cleanItems = items.map((it: Record<string, unknown>) => ({
    id: String(it.id || ''),
    code: String(it.code || ''),
    name: String(it.name || '').slice(0, 120),
    qty: Math.min(99, Math.max(1, parseInt(String(it.qty), 10) || 1)),
    price: Math.max(0, parseInt(String(it.price), 10) || 0),
  }))

  const cookieJar = await import('next/headers').then((m) => m.cookies())
  const deviceCookie = cookieJar.get('glm_dev')?.value || null
  const deviceIp = deviceCookie ? devicePseudoIp(deviceCookie) : null

  const created = await db.waOrder.create({
    data: {
      userId,
      buyerName,
      deviceIp,
      text,
      itemsJson: JSON.stringify(cleanItems),
      status: 'baru',
    },
  })
  // LAPTOP DITAHAN: hilang dari etalase umum, tetap terlihat di Kelola (admin yang
  // menentukan — mencatat pembelian ke akun pembeli lewat pesanan ini)
  const ids = cleanItems.map((it) => it.id).filter(Boolean)
  if (ids.length) {
    await db.product
      .updateMany({
        where: { id: { in: ids } },
        data: { active: false, reservedBy: buyerName, reservedDevice: deviceIp },
      })
      .catch(() => {})
  }

  return NextResponse.json({ ok: true, id: created.id, deviceIp })
}

/** GET — daftar pesanan WA masuk (admin & karyawan). */
export async function GET() {
  const auth = await getAuth()
  if (!auth || !['OWNER', 'STAFF'].includes(auth.user.role))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })

  const rows = await db.waOrder.findMany({ orderBy: { createdAt: 'desc' }, take: 100 })
  return NextResponse.json({
    items: rows.map((o) => ({
      id: o.id,
      userId: o.userId,
      buyerName: o.buyerName,
      deviceIp: o.deviceIp,
      text: o.text,
      items: JSON.parse(o.itemsJson || '[]') as Array<{ id: string; code: string; name: string; qty: number; price: number }>,
      status: o.status,
      createdAt: o.createdAt,
    })),
  })
}

/** PATCH — tandai pesanan sudah dicatat / hapus. */
export async function PATCH(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || !['OWNER', 'STAFF'].includes(auth.user.role))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const body = await req.json().catch(() => ({}))
  const id = String(body.id || '')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })
  if (body.delete) {
    await db.waOrder.delete({ where: { id } }).catch(() => {})
    return NextResponse.json({ ok: true })
  }
  const status = body.status === 'dicatat' ? 'dicatat' : 'baru'
  await db.waOrder.update({ where: { id }, data: { status } }).catch(() => {})
  return NextResponse.json({ ok: true })
}
