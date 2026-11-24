import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { deviceLabel } from '@/lib/ua'
import { encryptSecret, generatePin } from '@/lib/pin'
import { sendMail, pinEmail } from '@/lib/mailer'
import { ensureDeviceCookie, issueSession } from '@/lib/session'
import { logActivity } from '@/lib/activity'

/** First-run: whoever reaches this first (and no owner exists) claims the owner account. */
export async function POST(req: NextRequest) {
  const owners = await db.user.count({ where: { role: 'OWNER' } })
  if (owners > 0) {
    return NextResponse.json({ error: 'Setup sudah dilakukan sebelumnya' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const name = String(body.name || '').trim()
  const username = String(body.username || '').trim().toLowerCase()
  const email = String(body.email || '').trim().toLowerCase()
  const password = String(body.password || '')

  if (name.length < 2) return NextResponse.json({ error: 'Nama minimal 2 karakter' }, { status: 400 })
  if (!/^[a-z0-9_.]{3,20}$/.test(username))
    return NextResponse.json({ error: 'Username 3-20 karakter (huruf kecil, angka, titik, garis bawah)' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
  if (password.length < 6)
    return NextResponse.json({ error: 'Kata sandi minimal 6 karakter' }, { status: 400 })

  const clash = await db.user.findFirst({
    where: { OR: [{ email }, { username }] },
  })
  if (clash)
    return NextResponse.json({ error: 'Email atau username sudah terdaftar' }, { status: 409 })

  const pin = generatePin()
  const user = await db.user.create({
    data: {
      name,
      username,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      passwordPlain: password,
      role: 'OWNER',
      provider: 'credentials',
      emailVerified: true,
      pinEnc: encryptSecret(pin),
    },
  })

  const mail = await sendMail({ ...pinEmail(name, pin, true), to: email })
  const deviceId = await ensureDeviceCookie()
  await issueSession({
    userId: user.id,
    deviceId,
    deviceLabel: deviceLabel(req.headers.get('user-agent')),
    trusted: true,
  })
  await logActivity({
    userId: user.id,
    actor: name,
    action: 'LOGIN',
    detail: 'Setup pemilik toko dan masuk pertama kali',
  })

  return NextResponse.json({
    ok: true,
    user: { id: user.id, name, username, email, role: user.role },
    demoMail: mail.demo ? { code: mail.code } : undefined,
  })
}
