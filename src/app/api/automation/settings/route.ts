import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'

/**
 * GET — mengembalikan semua pengaturan otomatisasi.
 * Response: { schedule, prepare_minutes, title_template, fb_cookies }
 */
export async function GET(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // Asumsikan tabel `automationSettings` memiliki satu baris (singleton)
  const settings = await db.automationSettings.findFirst()

  return NextResponse.json({
    schedule: settings?.schedule ?? [],
    prepare_minutes: settings?.prepare_minutes ?? 0,
    title_template: settings?.title_template ?? '{name}, Nego dan Bergaransi',
    fb_cookies: settings?.fb_cookies ?? '',
  })
}

/**
 * POST — menyimpan semua pengaturan otomatisasi.
 * Body: { schedule, prepare_minutes, title_template, fb_cookies }
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => ({}))

  const schedule = Array.isArray(body.schedule) ? body.schedule : []
  const prepareMinutes = parseInt(String(body.prepare_minutes), 10) || 0
  const titleTemplate = typeof body.title_template === 'string' ? body.title_template : '{name}, Nego dan Bergaransi'
  const fbCookies = typeof body.fb_cookies === 'string' ? body.fb_cookies : ''

  // Simpan sebagai singleton (id = 'singleton')
  await db.automationSettings.upsert({
    where: { id: 'singleton' },
    update: {
      schedule,
      prepare_minutes: prepareMinutes,
      title_template: titleTemplate,
      fb_cookies: fbCookies,
    },
    create: {
      id: 'singleton',
      schedule,
      prepare_minutes: prepareMinutes,
      title_template: titleTemplate,
      fb_cookies: fbCookies,
    },
  })

  return NextResponse.json({ ok: true })
}