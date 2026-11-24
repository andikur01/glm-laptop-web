import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { devicePseudoIp } from '@/lib/ua'

/** Owner: snapshot penuh. STAFF: hanya log aktivitas miliknya sendiri. */
export async function GET() {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // karyawan: hanya log aktivitasnya sendiri — log rekan/admin tidak diizinkan
  if (auth.user.role === 'STAFF') {
    const own = await db.activityLog.findMany({
      where: { userId: auth.user.id },
      orderBy: { at: 'desc' },
      take: 30,
    })
    return NextResponse.json({
      stats: { devicesTotal: 0, devicesOnline: 0, visitsToday: 0, loginsToday: 0, productsTotal: 0, productViews: 0, boardViews: 0 },
      online: [],
      devices: [],
      logs: own.map((l) => ({ id: l.id, actor: l.actor, action: l.action, detail: l.detail, at: l.at })),
      visitsChart: [],
      loginsChart: [],
    })
  }

  if (auth.user.role !== 'OWNER')
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const now = Date.now()
  const startOfDay = new Date(new Date().setHours(0, 0, 0, 0))
  const since24h = new Date(now - 24 * 3600 * 1000)
  const since14d = new Date(now - 14 * 24 * 3600 * 1000)
  const sinceOnline = new Date(now - 90 * 1000)

  const [devicesTotal, visitsToday, loginsToday, devicesOnline, visits24, logins14, online, devicesRecent, logs, productsTotal, deviceSessions] =
    await Promise.all([
      db.device.count(),
      db.visit.count({ where: { at: { gte: startOfDay } } }),
      db.activityLog.count({ where: { action: 'LOGIN', at: { gte: startOfDay } } }),
      db.device.count({ where: { lastSeenAt: { gte: sinceOnline } } }),
      db.visit.findMany({ where: { at: { gte: since24h } }, select: { at: true } }),
      db.activityLog.findMany({ where: { action: 'LOGIN', at: { gte: since14d } }, select: { at: true } }),
      db.session.findMany({
        where: { revoked: false, lastSeenAt: { gte: sinceOnline } },
        include: { user: { select: { name: true, role: true } } },
        orderBy: { lastSeenAt: 'desc' },
      }),
      db.device.findMany({ orderBy: { lastSeenAt: 'desc' }, take: 20 }),
      db.activityLog.findMany({ orderBy: { at: 'desc' }, take: 30, include: { user: { select: { name: true } } } }),
      db.product.count(),
      // sesi terakhir tiap perangkat — siapa yang terakhir masuk dari perangkat itu
      db.session.findMany({
        where: { revoked: false },
        orderBy: { lastSeenAt: 'desc' },
        take: 400,
        select: { deviceId: true, lastSeenAt: true, user: { select: { name: true, role: true } } },
      }),
    ])

  // pemetaan: perangkat → pengguna terakhir yang masuk darinya
  const lastUserByDevice = new Map<string, { name: string; role: string }>()
  for (const s of deviceSessions) {
    if (!lastUserByDevice.has(s.deviceId)) lastUserByDevice.set(s.deviceId, s.user)
  }

  // hourly buckets for the last 24 hours
  const visitsChart: { label: string; count: number }[] = []
  for (let i = 23; i >= 0; i--) {
    const start = new Date(now - i * 3600 * 1000)
    const hourStart = new Date(start.setMinutes(0, 0, 0))
    const end = new Date(hourStart.getTime() + 3600 * 1000)
    const count = visits24.filter((v) => v.at >= hourStart && v.at < end).length
    visitsChart.push({
      label: `${String(hourStart.getHours()).padStart(2, '0')}:00`,
      count,
    })
  }

  // daily buckets for the last 14 days
  const loginsChart: { label: string; count: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const dayStart = new Date(new Date(now - i * 24 * 3600 * 1000).setHours(0, 0, 0, 0))
    const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000)
    const count = logins14.filter((v) => v.at >= dayStart && v.at < dayEnd).length
    loginsChart.push({
      label: `${dayStart.getDate()}/${dayStart.getMonth() + 1}`,
      count,
    })
  }

  const [productSum, boardSum] = await Promise.all([
    db.product.aggregate({ _sum: { views: true } }),
    db.boardItem.aggregate({ _sum: { views: true } }),
  ])

  return NextResponse.json({
    stats: {
      devicesTotal,
      devicesOnline,
      visitsToday,
      loginsToday,
      productsTotal,
      productViews: productSum._sum.views || 0,
      boardViews: boardSum._sum.views || 0,
    },
    online: online.map((s) => ({
      name: s.user.name,
      role: s.user.role,
      path: s.lastPath || '/',
      device: s.deviceLabel,
      ip: devicePseudoIp(s.deviceId),
      at: s.lastSeenAt,
      impersonatedBy: s.impersonatedBy,
    })),
    devices: devicesRecent.map((d) => ({
      id: d.id,
      ip: devicePseudoIp(d.id),
      label: d.label,
      visits: d.visits,
      firstSeenAt: d.firstSeenAt,
      lastSeenAt: d.lastSeenAt,
      online: d.lastSeenAt.getTime() > now - 90 * 1000,
      user: lastUserByDevice.get(d.id) ?? null,
    })),
    logs: logs.map((l) => ({
      id: l.id,
      actor: l.actor,
      action: l.action,
      detail: l.detail,
      at: l.at,
    })),
    visitsChart,
    loginsChart,
  })
}
