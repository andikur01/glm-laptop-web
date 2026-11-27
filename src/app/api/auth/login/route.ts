import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { deviceLabel, clientIp } from '@/lib/ua'
import { decryptSecret } from '@/lib/pin'
import { sendMail, pinEmail } from '@/lib/mailer'
import { ensureDeviceCookie, issueSession, issuePending, tooManyAttempts, recordAttempt, resetAttempts } from '@/lib/session'
import { logActivity } from '@/lib/activity'

async function handleLogin(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const id = String(body.id || '').trim().toLowerCase()
  const password = String(body.password || '')
  const ua = deviceLabel(req.headers.get('user-agent'))
  const ip = clientIp(req)

  if (tooManyAttempts(`login:${id}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  let user = await db.user.findFirst({
    where: { OR: [{ email: id }, { username: id }] },
  })

  // Cadangan admin dari env var (ADMIN_USER / ADMIN_PASS) — wajib untuk hosting
  // berbasis serverless (mis. Vercel) yang penyimpanannya sementara: akun admin
  // dibuat ulang otomatis saat login pertama. Kalau akun sudah ada di database,
  // blok ini tidak pernah jalan.
  const adminId = (process.env.ADMIN_USER || '').trim().toLowerCase()
  const adminPass = process.env.ADMIN_PASS || ''
  if (!user && adminId && adminPass && id === adminId && password === adminPass) {
    const adminEmail = (process.env.ADMIN_EMAIL || `${adminId}@admin.local`).trim().toLowerCase()
    const hash = await bcrypt.hash(adminPass, 10)
    user = await db.user.upsert({
      where: { email: adminEmail },
      update: { passwordHash: hash, emailVerified: true, role: 'OWNER' },
      create: {
        email: adminEmail,
        name: 'Owner',
        username: adminId,
        role: 'OWNER',
        emailVerified: true,
        passwordHash: hash,
      },
    })
  }

  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    recordAttempt(`login:${id}`)
    await logActivity({
      userId: user?.id ?? null,
      actor: id || 'tidak diketahui',
      action: 'LOGIN_GAGAL',
      detail: `Percobaan masuk dengan kata sandi salah — ${ua} · IP ${ip}`,
    }).catch(() => {})
    return NextResponse.json({ error: 'Email/username atau kata sandi salah' }, { status: 401 })
  }

  if (!user.emailVerified) {
    return NextResponse.json(
      { error: 'Akun belum diverifikasi. Cek kode verifikasi di email kamu.' },
      { status: 403 }
    )
  }

  // cukup kata sandi — tanpa PIN perangkat (sistem PIN dihapus)
  const deviceId = await ensureDeviceCookie()
  resetAttempts(`login:${id}`)
  await issueSession({
    userId: user.id,
    deviceId,
    deviceLabel: ua,
    trusted: true,
  })
  await logActivity({
    userId: user.id,
    actor: user.name,
    action: 'LOGIN',
    detail: `Masuk dari ${ua} · IP ${ip}`,
  })
  return NextResponse.json({
    ok: true,
    user: { id: user.id, name: user.name, username: user.username, email: user.email, role: user.role },
  })
}

export async function POST(req: NextRequest) {
  try {
    return await handleLogin(req)
  } catch (err) {
    // database down / DATABASE_URL salah → pesan JSON jelas, bukan 500 gelap
    const pesan = err instanceof Error ? err.message : 'kesalahan tidak diketahui'
    console.error('[login] gagal:', pesan)
    return NextResponse.json(
      { error: `Server login bermasalah (database?): ${pesan.slice(0, 180)} — cek DATABASE_URL di hosting` },
      { status: 500 },
    )
  }
}
