import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { deviceLabel } from '@/lib/ua'
import { ensureDeviceCookie, issueSession, setImpersonation, clearImpersonation } from '@/lib/session'
import { logActivity } from '@/lib/activity'

/** Owner views the dashboard as another account, fully audited. */
export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER' || auth.impersonating)
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })

  const body = await req.json().catch(() => ({}))
  const targetId = String(body.userId || '')
  const target = await db.user.findUnique({ where: { id: targetId } })
  if (!target) return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 404 })
  if (target.id === auth.user.id)
    return NextResponse.json({ error: 'Itu akun kamu sendiri' }, { status: 400 })

  const deviceId = await ensureDeviceCookie()
  const sessionId = await issueSession({
    userId: target.id,
    deviceId,
    deviceLabel: deviceLabel(req.headers.get('user-agent')),
    trusted: true,
    impersonatedBy: auth.user.id,
    setMainCookie: false,
  })
  await setImpersonation(sessionId)
  await logActivity({
    userId: target.id,
    actor: auth.user.name,
    action: 'MELIHAT_SEBAGAI',
    detail: `Masuk sebagai ${target.name} untuk memantau tanpa logout`,
  })
  return NextResponse.json({ ok: true })
}

export async function DELETE() {
  const auth = await getAuth()
  if (!auth || !auth.impersonating)
    return NextResponse.json({ error: 'Tidak sedang melihat sebagai orang lain' }, { status: 400 })
  await clearImpersonation()
  return NextResponse.json({ ok: true })
}
