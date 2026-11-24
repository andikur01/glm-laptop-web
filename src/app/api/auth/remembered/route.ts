import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureDeviceCookie, issueSession, tooManyAttempts, recordAttempt } from '@/lib/session'
import { deviceLabel } from '@/lib/ua'

/**
 * PERANGKAT TERINGAT — akun yang pernah login dari perangkat ini (tim & pelanggan).
 * - GET: daftar akun teringat di perangkat ini (maks 4, terbaru dulu) → tampil
 *   sebagai chip PP/username: klik langsung masuk, tanpa sandi & PIN.
 * - POST { username }: masuk cepat 1 klik. Tim: harus ada di daftar teringat
 *   perangkat. Pelanggan: akun harus milik perangkat ini (terikat homeDeviceId) —
 *   perangkat lain tetap wajib PIN kunci.
 */

type ChipAkun = { username: string; name: string; role: string; image: string | null; at: string }

export async function GET() {
  const deviceId = await ensureDeviceCookie()
  const rows = await db.remembered.findMany({
    where: { deviceId },
    orderBy: { at: 'desc' },
    take: 8,
    include: {
      user: { select: { name: true, username: true, role: true, image: true, updatedAt: true } },
    },
  })
  // akun pelanggan milik perangkat ini (akun lama mungkin belum tercatat di tabel Remembered)
  const custs = await db.user.findMany({
    where: { homeDeviceId: deviceId, role: 'CUSTOMER' },
    orderBy: { updatedAt: 'desc' },
    take: 4,
    select: { name: true, username: true, role: true, image: true, updatedAt: true },
  })

  const mentah = [
    ...rows.map((r) => ({ ...r.user, at: r.at })),
    ...custs.map((c) => ({ ...c, at: c.updatedAt })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  const items: ChipAkun[] = []
  const seen = new Set<string>()
  for (const x of mentah) {
    const un = x.username || ''
    const nm = x.name || un
    const rl = x.role || 'CUSTOMER'
    if (rl !== 'OWNER' && rl !== 'STAFF' && rl !== 'CUSTOMER') continue
    if (!un || seen.has(un) || items.length >= 4) continue
    seen.add(un)
    items.push({ username: un, name: nm, role: rl, image: x.image, at: new Date(x.at).toISOString() })
  }
  return NextResponse.json({ items })
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const username = String(body.username || '').trim().toLowerCase()
  if (!username) return NextResponse.json({ error: 'username wajib' }, { status: 400 })

  const deviceId = await ensureDeviceCookie()
  if (tooManyAttempts(`ingat:${deviceId}`)) {
    return NextResponse.json({ error: 'Coba lagi beberapa menit lagi' }, { status: 429 })
  }
  recordAttempt(`ingat:${deviceId}`)

  const user = await db.user.findFirst({
    where: { username },
    orderBy: { createdAt: 'asc' }, // username bukan unik global — ambil akun pertama yang pakai
  })
  if (!user) return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 404 })

  if (user.role === 'CUSTOMER') {
    // akun pelanggan cuma bisa masuk cepat di perangkat asalnya — perangkat lain wajib PIN kunci
    if (user.homeDeviceId !== deviceId)
      return NextResponse.json(
        { error: 'Akun pelanggan ini terikat ke perangkat lain — buka dengan PIN kuncinya.' },
        { status: 403 }
      )
  } else if (user.role === 'OWNER' || user.role === 'STAFF') {
    const masih = await db.remembered.findUnique({
      where: { deviceId_userId: { deviceId, userId: user.id } },
    })
    if (!masih) {
      return NextResponse.json({ error: 'Akun ini bukan akun teringat di perangkat ini' }, { status: 403 })
    }
    await db.remembered.update({ where: { id: masih.id }, data: { at: new Date() } })
  } else {
    return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 404 })
  }

  const ua = req.headers.get('user-agent')
  await issueSession({
    userId: user.id,
    deviceId,
    deviceLabel: deviceLabel(ua),
    trusted: true,
  })
  if (user.role === 'CUSTOMER') {
    await db.remembered
      .upsert({
        where: { deviceId_userId: { deviceId, userId: user.id } },
        create: { deviceId, userId: user.id, at: new Date() },
        update: { at: new Date() },
      })
      .catch(() => {})
  }
  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      image: user.image,
    },
  })
}
