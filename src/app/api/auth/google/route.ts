import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { generatePin, encryptSecret, decryptSecret } from '@/lib/pin'
import { sendMail, pinEmail } from '@/lib/mailer'
import { deviceLabel } from '@/lib/ua'
import { ensureDeviceCookie, issueSession, issuePending, tooManyAttempts, recordAttempt } from '@/lib/session'
import { logActivity } from '@/lib/activity'

type GProfile = { email: string; name?: string; picture?: string; aud?: string }

/** Verifikasi ID token dari Google Identity Services (OAuth asli, gratis, tanpa API key bayar). */
async function verifyGoogleCredential(credential: string): Promise<GProfile | null> {
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data = (await res.json()) as Record<string, string>
    if (!data.email) return null
    return {
      email: data.email.toLowerCase(),
      name: data.name,
      picture: data.picture,
      aud: data.aud,
    }
  } catch {
    return null
  }
}

/**
 * Masuk dengan Google.
 * - Kalau owner sudah mengisi Google Client ID di Pengaturan: kirim `credential`
 *   (ID token asli dari tombol Google) → diverifikasi ke server Google.
 * - Belum ada Client ID: mode simulasi — kirim {email, name} dari pemilih akun.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  let email = String(body.email || '').trim().toLowerCase()
  let name = String(body.name || '').trim()
  let picture: string | null = null

  // ---- OAuth asli: verifikasi ID token ----
  if (body.credential) {
    const settings = await getSettings()
    if (!settings.googleClientId)
      return NextResponse.json({ error: 'Google Client ID belum diisi pemilik toko' }, { status: 400 })

    const profile = await verifyGoogleCredential(String(body.credential))
    if (!profile)
      return NextResponse.json({ error: 'Token Google tidak valid' }, { status: 401 })
    if (profile.aud && profile.aud !== settings.googleClientId)
      return NextResponse.json({ error: 'Token bukan untuk aplikasi ini' }, { status: 401 })

    email = profile.email
    name = profile.name || email.split('@')[0]
    picture = profile.picture || null
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2) {
    return NextResponse.json({ error: 'Data Google tidak lengkap' }, { status: 400 })
  }
  if (tooManyAttempts(`gg:${email}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  const deviceId = await ensureDeviceCookie()
  const trustedDevice = await db.session.findFirst({
    where: { deviceId, trusted: true },
    select: { id: true },
  })
  const user = await db.user.findUnique({ where: { email } })

  // returning Google user
  if (user) {
    if (user.provider !== 'google') {
      return NextResponse.json(
        { error: 'Email ini terdaftar dengan kata sandi. Gunakan masuk biasa.' },
        { status: 409 }
      )
    }
    // simpan foto profil terbaru kalau ada
    if (picture && picture !== user.image) {
      await db.user.update({ where: { id: user.id }, data: { image: picture } }).catch(() => {})
    }
    if (!trustedDevice || !user.pinEnc) {
      recordAttempt(`gg:${email}`)
      let demoMail: { code: string } | undefined
      const pin = user.pinEnc ? decryptSecret(user.pinEnc) : null
      if (pin) {
        const mail = await sendMail({ ...pinEmail(user.name, pin, false), to: email })
        if (mail.demo && mail.code) demoMail = { code: mail.code }
        await logActivity({
          userId: user.id,
          actor: user.name,
          action: 'KIRIM_PIN',
          detail: `PIN perangkat baru dikirim ke ${email}`,
        }).catch(() => {})
      }
      return NextResponse.json({
        pinRequired: true,
        pending: await issuePending(user.id),
        email: email,
        name: user.name,
        demoMail,
      })
    }
    await issueSession({
      userId: user.id,
      deviceId,
      deviceLabel: deviceLabel(req.headers.get('user-agent')),
      trusted: true,
    })
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'LOGIN',
      detail: 'Masuk lewat Google di perangkat yang dikenal',
    })
    return NextResponse.json({
      ok: true,
      user: { id: user.id, name: user.name, username: user.username, email, role: user.role, image: picture || user.image },
    })
  }

  // new Google user: register
  const settings = await getSettings()
  if (!settings.registerEnabled) {
    return NextResponse.json({ error: 'Pendaftaran sedang ditutup' }, { status: 403 })
  }

  let username = email.split('@')[0].replace(/[^a-z0-9_.]/g, '').slice(0, 18) || 'user'
  while (await db.user.findFirst({ where: { username } })) {
    username = `${username}${Math.floor(Math.random() * 90 + 10)}`.slice(0, 20)
  }

  const pin = generatePin()
  const created = await db.user.create({
    data: {
      name,
      username,
      email,
      role: 'STAFF',
      provider: 'google',
      emailVerified: true,
      image: picture,
      pinEnc: encryptSecret(pin),
    },
  })
  const mail = await sendMail({ ...pinEmail(name, pin, true), to: email })

  await issueSession({
    userId: created.id,
    deviceId,
    deviceLabel: deviceLabel(req.headers.get('user-agent')),
    trusted: true,
  })
  await logActivity({
    userId: created.id,
    actor: name,
    action: 'DAFTAR',
    detail: 'Mendaftar lewat Google',
  })

  return NextResponse.json({
    ok: true,
    user: { id: created.id, name, username, email, role: created.role, image: picture },
    demoMail: mail.demo ? { code: mail.code } : undefined,
  })
}
