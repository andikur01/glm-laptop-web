import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { generateCode, hashCode, verifyHashed } from '@/lib/pin'
import { sendMail, codeEmail } from '@/lib/mailer'
import { tooManyAttempts, recordAttempt, resetAttempts } from '@/lib/session'
import { logActivity } from '@/lib/activity'

/**
 * Lupa kata sandi — alur publik tanpa sesi (halaman masuk tim):
 * 1) requestReset: minta kode 6 digit yang dikirim ke email terdaftar
 * 2) confirmReset: kode + kata sandi baru → sandi diganti, semua sesi dicabut
 * Tanpa SMTP, kode dimunculkan di layar lewat demoMail (pola sama dengan pendaftaran).
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const email = String(body.email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })

  if (tooManyAttempts(`forgot:${email}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  const user = await db.user.findFirst({ where: { email } })

  // ---- langkah 1: minta kode atur ulang ----
  if (body.requestReset) {
    // Akun tak terdaftar atau akun Google tanpa sandi: pesan yang sama, tanpa kode.
    if (!user || !user.passwordHash) {
      recordAttempt(`forgot:${email}`)
      return NextResponse.json({
        error: 'Email tidak terdaftar atau akun ini tidak memakai kata sandi. Hubungi pemilik toko.',
      }, { status: 404 })
    }
    const code = generateCode()
    // Kode lama yang masih menggantung dinyatakan terpakai supaya tidak menumpuk.
    await db.code.updateMany({
      where: { email, purpose: 'reset_password', used: false },
      data: { used: true },
    })
    await db.code.create({
      data: {
        email,
        codeHash: hashCode(code + '|reset_password'),
        purpose: 'reset_password',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    })
    const mail = await sendMail({ ...codeEmail(user.name, code, 'lupa-sandi'), to: email })
    recordAttempt(`forgot:${email}`)
    return NextResponse.json({ ok: true, demoMail: mail.demo ? { code: mail.code } : undefined })
  }

  // ---- langkah 2: verifikasi kode + simpan kata sandi baru ----
  if (body.confirmReset) {
    const code = String(body.code || '').trim()
    const next = String(body.password || '')
    if (next.length < 6)
      return NextResponse.json({ error: 'Kata sandi baru minimal 6 karakter' }, { status: 400 })
    if (!user || !user.passwordHash)
      return NextResponse.json({ error: 'Kode salah atau kedaluwarsa' }, { status: 400 })
    if (tooManyAttempts(`forgot:${email}`))
      return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

    const row = await db.code.findFirst({
      where: { email, purpose: 'reset_password', used: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    })
    if (!row || !verifyHashed(code + '|reset_password', row.codeHash)) {
      recordAttempt(`forgot:${email}`)
      return NextResponse.json({ error: 'Kode salah atau kedaluwarsa' }, { status: 400 })
    }
    await db.code.update({ where: { id: row.id }, data: { used: true } })
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(next, 10) },
    })
    // Sandi baru berarti semua sesi lama tidak lagi bisa dipercaya — cabut semua.
    await db.session.updateMany({ where: { userId: user.id }, data: { revoked: true } })
    resetAttempts(`forgot:${email}`)
    await logActivity({
      userId: user.id,
      actor: user.name,
      action: 'SANDI_RESET',
      detail: 'Mengatur ulang kata sandi lewat fitur lupa kata sandi',
    })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Permintaan tidak dikenal' }, { status: 400 })
}
