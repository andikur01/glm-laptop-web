import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { generatePin, verifyHashed, encryptSecret } from '@/lib/pin'
import { sendMail, pinEmail } from '@/lib/mailer'
import { deviceLabel } from '@/lib/ua'
import { ensureDeviceCookie, issueSession, tooManyAttempts, recordAttempt, resetAttempts } from '@/lib/session'
import { logActivity } from '@/lib/activity'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const email = String(body.email || '').trim().toLowerCase()
  const code = String(body.code || '').trim()

  if (tooManyAttempts(`ver:${email}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  const user = await db.user.findUnique({ where: { email } })
  if (!user) return NextResponse.json({ error: 'Kode tidak cocok atau kedaluwarsa' }, { status: 400 })

  const row = await db.code.findFirst({
    where: {
      email,
      purpose: 'verify_email',
      used: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  })
  if (!row || !verifyHashed(code, row.codeHash)) {
    recordAttempt(`ver:${email}`)
    return NextResponse.json({ error: 'Kode tidak cocok atau kedaluwarsa' }, { status: 400 })
  }

  await db.code.update({ where: { id: row.id }, data: { used: true } })

  const pin = generatePin()
  const updated = await db.user.update({
    where: { id: user.id },
    data: { emailVerified: true, pinEnc: encryptSecret(pin) },
  })
  const mail = await sendMail({ ...pinEmail(user.name, pin, true), to: email })
  resetAttempts(`ver:${email}`)

  const deviceId = await ensureDeviceCookie()
  await issueSession({
    userId: user.id,
    deviceId,
    deviceLabel: deviceLabel(req.headers.get('user-agent')),
    trusted: true,
  })
  await logActivity({
    userId: user.id,
    actor: user.name,
    action: 'DAFTAR',
    detail: 'Akun baru terverifikasi dan langsung masuk',
  })

  return NextResponse.json({
    ok: true,
    user: {
      id: updated.id,
      name: updated.name,
      username: updated.username,
      email: updated.email,
      role: updated.role,
    },
    demoMail: mail.demo ? { code: mail.code } : undefined,
  })
}
