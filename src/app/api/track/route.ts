import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { deviceLabel } from '@/lib/ua'
import { ensureDeviceCookie } from '@/lib/session'
import { getAuth } from '@/lib/auth'
import { emitRealtime } from '@/lib/realtime'

/** Public visit tracking: records the device, the visit, and refreshes presence. */
export async function POST(req: NextRequest) {
  const deviceId = await ensureDeviceCookie()
  const body = await req.json().catch(() => ({}))
  const path: string = typeof body.path === 'string' ? body.path.slice(0, 200) : '/'
  const ua = req.headers.get('user-agent')
  const label = deviceLabel(ua)

  const device = await db.device.upsert({
    where: { id: deviceId },
    update: { lastSeenAt: new Date(), label },
    create: { id: deviceId, label, visits: 0 },
  })
  await db.device.update({ where: { id: deviceId }, data: { visits: { increment: 1 } } })

  const last = await db.visit.findFirst({
    where: { deviceId, path },
    orderBy: { at: 'desc' },
  })
  const quiet = !last || Date.now() - last.at.getTime() > 2 * 60 * 1000
  if (quiet) await db.visit.create({ data: { deviceId, path } })

  // if the visitor also has a session, refresh it
  const auth = await getAuth()
  if (auth) {
    await db.session.update({
      where: { id: auth.sessionId },
      data: { lastSeenAt: new Date(), lastPath: path },
    })
  }

  emitRealtime('glm:ping', { at: new Date().toISOString() })
  return NextResponse.json({ ok: true, visits: device.visits + 1 })
}
