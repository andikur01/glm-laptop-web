import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { emitRealtime } from '@/lib/realtime'

/** Logged-in heartbeat: keeps "who is online and where" fresh. */
export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ ok: false }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const path = typeof body.path === 'string' ? body.path.slice(0, 200) : '/dasbor'

  await db.session.update({
    where: { id: auth.sessionId },
    data: { lastSeenAt: new Date(), lastPath: path },
  })

  // presence snapshot: active sessions in the last 90 seconds
  const since = new Date(Date.now() - 90 * 1000)
  const rows = await db.session.findMany({
    where: { revoked: false, lastSeenAt: { gt: since } },
    include: { user: { select: { name: true, role: true } } },
    orderBy: { lastSeenAt: 'desc' },
  })
  const online = rows.map((r) => ({
    session: r.id,
    name: r.user.name,
    role: r.user.role,
    path: r.lastPath || '/',
    device: r.deviceLabel,
    at: r.lastSeenAt,
    impersonatedBy: r.impersonatedBy,
  }))
  emitRealtime('glm:presence', { online })
  return NextResponse.json({ ok: true })
}
