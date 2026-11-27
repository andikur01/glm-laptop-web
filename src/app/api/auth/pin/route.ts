import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { decryptSecret } from '@/lib/pin'
import { deviceLabel } from '@/lib/ua'
import {
  ensureDeviceCookie,
  issueSession,
  readPending,
  tooManyAttempts,
  recordAttempt,
  resetAttempts,
} from '@/lib/session'
import { logActivity } from '@/lib/activity'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const pending = String(body.pending || '')
  const pin = String(body.pin || '').trim()

  const uid = await readPending(pending)
  if (!uid) return NextResponse.json({ error: 'Sesi kedaluwarsa. Masuk lagi.' }, { status: 440 })

  if (tooManyAttempts(`pin:${uid}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  const user = await db.user.findUnique({ where: { id: uid } })
  if (!user || !user.pinEnc) {
    return NextResponse.json({ error: 'PIN belum diatur. Hubungi pemilik toko.' }, { status: 400 })
  }

  const real = decryptSecret(user.pinEnc)
  if (!real || real !== pin) {
    recordAttempt(`pin:${uid}`)
    return NextResponse.json({ error: 'PIN salah' }, { status: 401 })
  }

  resetAttempts(`pin:${uid}`)
  const deviceId = await ensureDeviceCookie()
  const label = deviceLabel(req.headers.get('user-agent'))
  await issueSession({ userId: user.id, deviceId, deviceLabel: label, trusted: true })
  await logActivity({
    userId: user.id,
    actor: user.name,
    action: 'VERIFIKASI_PIN',
    detail: `Perangkat baru diverifikasi lewat PIN: ${label}`,
  })

  return NextResponse.json({
    ok: true,
    user: { id: user.id, name: user.name, username: user.username, email: user.email, role: user.role },
  })
}
