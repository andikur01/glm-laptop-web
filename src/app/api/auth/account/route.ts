import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { encryptSecret, decryptSecret, generatePin, generateCode, hashCode, verifyHashed } from '@/lib/pin'
import { sendMail, pinEmail, codeEmail } from '@/lib/mailer'
import { tooManyAttempts, recordAttempt, resetAttempts } from '@/lib/session'
import { logActivity } from '@/lib/activity'

/**
 * Account self-service: change name/username, request email change code,
 * confirm email change, change password, change PIN.
 */
export async function PATCH(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const user = await db.user.findUnique({ where: { id: auth.user.id } })
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // ---- profile ----
  if (body.name !== undefined || body.username !== undefined) {
    const name = body.name !== undefined ? String(body.name).trim() : user.name
    const username =
      body.username !== undefined ? String(body.username).trim().toLowerCase() : user.username
    if (name.length < 2) return NextResponse.json({ error: 'Nama minimal 2 karakter' }, { status: 400 })
    if (username && !/^[a-z0-9_.]{3,20}$/.test(username))
      return NextResponse.json({ error: 'Username 3-20 karakter (a-z, 0-9, titik, garis bawah)' }, { status: 400 })
    if (username && username !== user.username) {
      const clash = await db.user.findFirst({ where: { username, id: { not: user.id } } })
      if (clash) return NextResponse.json({ error: 'Username sudah dipakai' }, { status: 409 })
    }
    await db.user.update({ where: { id: user.id }, data: { name, username: username || null } })
    await logActivity({
      userId: user.id,
      actor: name,
      action: 'AKUN_UBAH',
      detail: 'Memperbarui profil (nama/username)',
    })
    return NextResponse.json({ ok: true })
  }

  // ---- ganti email langsung (khusus PEMILIK — tanpa OTP) ----
  // Karyawan wajib OTP ke email lama; pemilik boleh langsung mengganti sendiri.
  if (body.directEmail) {
    if (user.role !== 'OWNER')
      return NextResponse.json({ error: 'Hanya pemilik toko yang bisa mengganti email tanpa kode' }, { status: 403 })
    const newEmail = String(body.newEmail || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail))
      return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
    if (newEmail === user.email)
      return NextResponse.json({ error: 'Email sama dengan yang sekarang' }, { status: 400 })
    const clash = await db.user.findUnique({ where: { email: newEmail } })
    if (clash) return NextResponse.json({ error: 'Email sudah dipakai akun lain' }, { status: 409 })
    await db.user.update({ where: { id: user.id }, data: { email: newEmail } })
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'EMAIL_UBAH',
      detail: 'Mengganti email akun (pemilik, tanpa OTP)',
    })
    return NextResponse.json({ ok: true })
  }

  // ---- email change: request code (OTP dikirim ke EMAIL LAMA) ----
  // Kode diikat ke email baru (code|newEmail) dan diverifikasi pada langkah berikutnya,
  // tetapi terkirim ke email sekarang — jadi hanya pemegang email lama yang bisa lanjut.
  if (body.requestEmailCode) {
    const newEmail = String(body.newEmail || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail))
      return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
    if (newEmail === user.email)
      return NextResponse.json({ error: 'Email sama dengan yang sekarang' }, { status: 400 })
    const clash = await db.user.findUnique({ where: { email: newEmail } })
    if (clash) return NextResponse.json({ error: 'Email sudah dipakai akun lain' }, { status: 409 })
    if (tooManyAttempts(`chg:${user.id}`))
      return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429 })

    const code = generateCode()
    await db.code.create({
      data: {
        email: user.email,
        codeHash: hashCode(code + '|' + newEmail),
        purpose: 'change_email',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    })
    const mail = await sendMail({
      ...codeEmail(user.name, code, 'ganti-email'),
      to: user.email,
    })
    recordAttempt(`chg:${user.id}`)
    return NextResponse.json({ ok: true, demoMail: mail.demo ? { code: mail.code } : undefined })
  }

  // ---- email change: confirm ----
  if (body.confirmEmailCode) {
    const newEmail = String(body.newEmail || '').trim().toLowerCase()
    const code = String(body.code || '').trim()
    if (tooManyAttempts(`chg:${user.id}`))
      return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429 })
    const row = await db.code.findFirst({
      where: {
        email: user.email,
        purpose: 'change_email',
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    })
    if (!row || !verifyHashed(code + '|' + newEmail, row.codeHash)) {
      recordAttempt(`chg:${user.id}`)
      return NextResponse.json({ error: 'Kode salah atau kedaluwarsa' }, { status: 400 })
    }
    await db.code.update({ where: { id: row.id }, data: { used: true } })
    await db.user.update({ where: { id: user.id }, data: { email: newEmail } })
    resetAttempts(`chg:${user.id}`)
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'EMAIL_UBAH',
      detail: 'Mengganti email akun',
    })
    return NextResponse.json({ ok: true })
  }

  // ---- ganti sandi: langkah 1 — cek sandi lama, kirim PIN verifikasi ke email ----
  if (body.requestPasswordChange) {
    const current = String(body.currentPassword || '')
    if (!user.passwordHash || !(await bcrypt.compare(current, user.passwordHash)))
      return NextResponse.json({ error: 'Kata sandi sekarang salah' }, { status: 401 })
    if (tooManyAttempts(`chg:${user.id}`))
      return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429 })

    const code = generateCode()
    await db.code.create({
      data: {
        email: user.email,
        codeHash: hashCode(code + '|change_password'),
        purpose: 'change_password',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    })
    const mail = await sendMail({ ...codeEmail(user.name, code, 'ganti-kata-sandi'), to: user.email })
    recordAttempt(`chg:${user.id}`)
    return NextResponse.json({ ok: true, demoMail: mail.demo ? { code: mail.code } : undefined })
  }

  // ---- ganti sandi: langkah 2 — verifikasi PIN, lalu simpan sandi baru ----
  if (body.confirmPasswordChange) {
    const code = String(body.code || '').trim()
    const next = String(body.password || '')
    if (next.length < 6)
      return NextResponse.json({ error: 'Kata sandi baru minimal 6 karakter' }, { status: 400 })
    if (tooManyAttempts(`chg:${user.id}`))
      return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429 })
    const row = await db.code.findFirst({
      where: {
        email: user.email,
        purpose: 'change_password',
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    })
    if (!row || !verifyHashed(code + '|change_password', row.codeHash)) {
      recordAttempt(`chg:${user.id}`)
      return NextResponse.json({ error: 'PIN verifikasi salah atau kedaluwarsa' }, { status: 400 })
    }
    await db.code.update({ where: { id: row.id }, data: { used: true } })
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(next, 10), passwordPlain: next },
    })
    resetAttempts(`chg:${user.id}`)
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'SANDI_UBAH',
      detail: 'Mengganti kata sandi (verifikasi PIN email)',
    })
    return NextResponse.json({ ok: true })
  }

  // ---- password change (langsung, untuk akun Google tanpa sandi) ----
  if (body.password !== undefined) {
    const current = String(body.currentPassword || '')
    const next = String(body.password)
    if (user.provider === 'google' && !user.passwordHash) {
      if (next.length < 6)
        return NextResponse.json({ error: 'Kata sandi minimal 6 karakter' }, { status: 400 })
      await db.user.update({
        where: { id: user.id },
        data: { passwordHash: await bcrypt.hash(next, 10), passwordPlain: next },
      })
    } else {
      if (!user.passwordHash || !(await bcrypt.compare(current, user.passwordHash)))
        return NextResponse.json({ error: 'Kata sandi sekarang salah' }, { status: 401 })
      if (next.length < 6)
        return NextResponse.json({ error: 'Kata sandi minimal 6 karakter' }, { status: 400 })
      await db.user.update({
        where: { id: user.id },
        data: { passwordHash: await bcrypt.hash(next, 10), passwordPlain: next },
      })
    }
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'SANDI_UBAH',
      detail: 'Mengganti kata sandi',
    })
    return NextResponse.json({ ok: true })
  }

  // ---- PIN change ----
  if (body.pin !== undefined) {
    const pin = String(body.pin).trim()
    const currentPin = String(body.currentPin || '').trim()
    const password = String(body.withPassword || '')
    let allowed = false
    if (user.pinEnc) {
      const real = decryptSecret(user.pinEnc)
      allowed = !!real && real === currentPin
    }
    if (!allowed && user.passwordHash) {
      allowed = await bcrypt.compare(password, user.passwordHash)
    }
    if (!allowed)
      return NextResponse.json({ error: 'PIN lama atau kata sandi salah' }, { status: 401 })
    if (!/^\d{6}$/.test(pin))
      return NextResponse.json({ error: 'PIN harus 6 angka' }, { status: 400 })
    await db.user.update({ where: { id: user.id }, data: { pinEnc: encryptSecret(pin) } })
    const mail = await sendMail({ ...pinEmail(user.name, pin, false), to: user.email })
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'PIN_UBAH',
      detail: 'Mengganti PIN perangkat',
    })
    return NextResponse.json({ ok: true, demoMail: mail.demo ? { code: mail.code } : undefined })
  }

  return NextResponse.json({ error: 'Permintaan tidak dikenal' }, { status: 400 })
}
