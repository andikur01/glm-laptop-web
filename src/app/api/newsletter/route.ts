import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'

/**
 * Kabar promo — HANYA untuk yang sudah login.
 * Tamu tidak bisa mengirim apa pun dari sini (pesannya ditolak server).
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth)
    return NextResponse.json(
      { error: 'Masuk dulu ya — tombol pesan hanya untuk akun yang sudah login.' },
      { status: 401 }
    )

  const body = await req.json().catch(() => ({}))
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: 'Format email tidak valid' }, { status: 400 })
  }
  await db.newsletter.upsert({
    where: { email },
    update: { at: new Date() },
    create: { email },
  })
  return NextResponse.json({ ok: true, message: 'Terima kasih! Kamu akan dapat kabar promo terbaru.' })
}
