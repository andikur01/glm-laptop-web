import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { devicePseudoIp } from '@/lib/ua'
import { encryptSecret, generatePin, decryptSecret } from '@/lib/pin'
import { sendMail, welcomeStaffEmail, pinEmail } from '@/lib/mailer'
import { logActivity } from '@/lib/activity'

function baseUrl(req: NextRequest) {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || 'localhost:3000'
  const proto = req.headers.get('x-forwarded-proto') || 'http'
  return `${proto}://${host}`
}

export async function GET() {
  const auth = await getAuth()
  if (!auth)
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // ---- karyawan: hanya akun PELANGGAN (sesama tim toko tidak terlihat) + IP perangkat ----
  if (auth.user.role === 'STAFF') {
    const users = await db.user.findMany({
      where: { role: 'CUSTOMER' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, email: true, username: true, role: true, homeDeviceId: true, createdAt: true },
    })
    return NextResponse.json({
      limited: true,
      items: users.map((u) => ({
        ...u,
        sessions: 0,
        pin: u.homeDeviceId ? null : null,
        deviceIp: u.homeDeviceId ? devicePseudoIp(u.homeDeviceId) : null,
      })),
    })
  }

  if (auth.user.role !== 'OWNER')
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const users = await db.user.findMany({
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { sessions: true } } },
  })

  // pelanggan terikat perangkat: tampilkan kunci perangkatnya (palsu-IP stabil) + label perangkat
  const deviceIds = [...new Set(users.map((u) => u.homeDeviceId).filter((x): x is string => !!x))]
  const devices = deviceIds.length
    ? await db.device.findMany({ where: { id: { in: deviceIds } }, select: { id: true, label: true } })
    : []
  const deviceLabelById = new Map(devices.map((d) => [d.id, d.label]))

  return NextResponse.json({
    limited: false,
    items: users.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      email: u.email,
      role: u.role,
      provider: u.provider,
      emailVerified: u.emailVerified,
      createdAt: u.createdAt,
      sessions: u._count.sessions,
      pin: u.pinEnc ? decryptSecret(u.pinEnc) : null,
      passwordPlain: u.passwordPlain ?? null,
      deviceIp: u.homeDeviceId ? devicePseudoIp(u.homeDeviceId) : null,
      deviceLabel: u.homeDeviceId ? deviceLabelById.get(u.homeDeviceId) ?? null : null,
    })),
  })
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER')
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })

  const body = await req.json().catch(() => ({}))
  const name = String(body.name || '').trim()
  const username = String(body.username || '').trim().toLowerCase()
  const email = String(body.email || '').trim().toLowerCase()
  const role = body.role === 'OWNER' ? 'OWNER' : 'STAFF'
  const password = String(body.password || '') || Math.random().toString(36).slice(2, 10) + 'A1'

  if (name.length < 2) return NextResponse.json({ error: 'Nama minimal 2 karakter' }, { status: 400 })
  if (!/^[a-z0-9_.]{3,20}$/.test(username))
    return NextResponse.json({ error: 'Username 3-20 karakter (a-z, 0-9, titik, garis bawah)' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
  if (password.length < 6)
    return NextResponse.json({ error: 'Kata sandi minimal 6 karakter' }, { status: 400 })

  const clash = await db.user.findFirst({ where: { OR: [{ email }, { username }] } })
  if (clash) return NextResponse.json({ error: 'Email atau username sudah terdaftar' }, { status: 409 })

  const pin = generatePin()
  const user = await db.user.create({
    data: {
      name,
      username,
      email,
      role,
      passwordHash: await bcrypt.hash(password, 10),
      passwordPlain: password,
      provider: 'credentials',
      emailVerified: true,
      pinEnc: encryptSecret(pin),
    },
  })

  const mail = await sendMail({
    ...welcomeStaffEmail(name, username, password, pin, baseUrl(req) + '/#/masuk'),
    to: email,
  })
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'AKUN_TAMBAH',
    detail: `Membuat akun baru: ${name} (${username})`,
  })

  return NextResponse.json({
    ok: true,
    item: { id: user.id, name, username, email, role: user.role, pin },
    demoMail: mail.demo ? { code: mail.code, password, pin } : undefined,
  })
}
