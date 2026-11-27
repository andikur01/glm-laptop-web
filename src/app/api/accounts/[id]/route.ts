import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { encryptSecret, generatePin } from '@/lib/pin'
import { sendMail, pinEmail } from '@/lib/mailer'
import { logActivity } from '@/lib/activity'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER')
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const { id } = await params
  const body = await req.json().catch(() => ({}))

  const user = await db.user.findUnique({ where: { id } })
  if (!user) return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 404 })

  // ---- reset PIN ----
  if (body.resetPin) {
    const pin = generatePin()
    await db.user.update({ where: { id }, data: { pinEnc: encryptSecret(pin) } })
    await db.session.updateMany({ where: { userId: id }, data: { trusted: false } })
    const mail = await sendMail({ ...pinEmail(user.name, pin, false), to: user.email })
    await logActivity({
      userId: auth.user.id,
      actor: auth.user.name,
      action: 'AKUN_PIN_RESET',
      detail: `Mereset PIN akun ${user.name}`,
    })
    return NextResponse.json({ ok: true, pin, demoMail: mail.demo ? { code: mail.code } : undefined })
  }

  // ---- profile/role edit ----
  const data: Record<string, unknown> = {}
  if (body.name !== undefined) {
    const name = String(body.name).trim()
    if (name.length < 2) return NextResponse.json({ error: 'Nama minimal 2 karakter' }, { status: 400 })
    data.name = name
  }
  if (body.username !== undefined) {
    const username = String(body.username).trim().toLowerCase()
    if (!/^[a-z0-9_.]{3,20}$/.test(username))
      return NextResponse.json({ error: 'Username tidak valid' }, { status: 400 })
    const clash = await db.user.findFirst({ where: { username, NOT: { id } } })
    if (clash) return NextResponse.json({ error: 'Username sudah dipakai' }, { status: 409 })
    data.username = username
  }
  if (body.email !== undefined) {
    // Pemilik mengganti email karyawan langsung — tanpa OTP (OTP hanya untuk ganti email sendiri).
    const email = String(body.email).trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email))
      return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
    const clash = await db.user.findFirst({ where: { email, NOT: { id } } })
    if (clash) return NextResponse.json({ error: 'Email sudah dipakai akun lain' }, { status: 409 })
    data.email = email
  }
  if (body.role !== undefined) {
    if (id === auth.user.id) {
      return NextResponse.json({ error: 'Tidak bisa mengubah role sendiri' }, { status: 400 })
    }
    data.role = body.role === 'OWNER' ? 'OWNER' : 'STAFF'
  }
  if (Object.keys(data).length > 0) {
    const updated = await db.user.update({ where: { id }, data })
    await logActivity({
      userId: auth.user.id,
      actor: auth.user.name,
      action: 'AKUN_UBAH',
      detail: `Mengubah akun ${updated.name}`,
    })
  }

  // ---- reset kata sandi (pemilik → karyawan, tanpa OTP) ----
  if (body.resetPassword !== undefined && String(body.resetPassword).length > 0) {
    const next = String(body.resetPassword)
    if (next.length < 6)
      return NextResponse.json({ error: 'Kata sandi minimal 6 karakter' }, { status: 400 })
    await db.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(next, 10), passwordPlain: next } })
    await db.session.updateMany({ where: { userId: id }, data: { revoked: true } })
    await logActivity({
      userId: auth.user.id,
      actor: auth.user.name,
      action: 'AKUN_SANDI_RESET',
      detail: `Mengatur ulang kata sandi akun ${user.name}`,
    })
    return NextResponse.json({ ok: true, password: next })
  }

  if (Object.keys(data).length === 0)
    return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 })

  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER')
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const { id } = await params
  if (id === auth.user.id)
    return NextResponse.json({ error: 'Tidak bisa menghapus akun sendiri' }, { status: 400 })

  const user = await db.user.findUnique({ where: { id } })
  if (!user) return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 404 })

  await db.user.delete({ where: { id } })
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'AKUN_HAPUS',
    detail: `Menghapus akun ${user.name} (${user.username || user.email})`,
  })
  return NextResponse.json({ ok: true })
}
