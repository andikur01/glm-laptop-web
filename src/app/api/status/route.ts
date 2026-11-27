import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { ensureDeviceCookie } from '@/lib/session'

export async function GET() {
  const deviceId = await ensureDeviceCookie()
  const owners = await db.user.count({ where: { role: 'OWNER' } })
  const settings = await getSettings()
  return NextResponse.json({
    needsSetup: owners === 0,
    registerEnabled: settings.registerEnabled,
    deviceId,
  })
}
