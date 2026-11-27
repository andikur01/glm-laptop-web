import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { generateCode, hashCode } from '@/lib/pin'
import { sendMail, codeEmail } from '@/lib/mailer'
import { tooManyAttempts, recordAttempt } from '@/lib/session'

export async function POST(req: NextRequest) {
  const settings = await getSettings()
  if (!settings.registerEnabled) {
    return NextResponse.json({ error: 'Pendaftaran sedang ditutup' }, { status: 403 })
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

  if (tooManyAttempts(`reg:${email}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  const clash = await db.user.findFirst({ where: { OR: [{ email }, { username }] } })
  if (clash)
    return NextResponse.json({ error: 'Email atau username sudah terdaftar' }, { status: 409 })

  // create the account right away but keep it unverified until the code is confirmed
  await db.user.create({
    data: {
      name,
      username,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      passwordPlain: password,
      role: 'STAFF',
      provider: 'credentials',
      emailVerified: false,
    },
  })

  const code = generateCode()
  await db.code.create({
    data: {
      email,
      codeHash: hashCode(code),
      purpose: 'verify_email',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  })

  const mail = await sendMail({ ...codeEmail(name, code, 'verifikasi'), to: email })
  recordAttempt(`reg:${email}`)

  return NextResponse.json({
    ok: true,
    email,
    demoMail: mail.demo ? { code: mail.code } : undefined,
  })
}
