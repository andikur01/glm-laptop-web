import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import { getSettings, saveSettings, DEFAULT_SETTINGS, type SiteSettings } from '@/lib/settings'
import { logActivity } from '@/lib/activity'
import { emitRealtime } from '@/lib/realtime'

export async function GET() {
  const s = await getSettings()
  return NextResponse.json(s)
}

const TEXT_KEYS = [
  'siteName', 'logoText', 'logoUrl', 'introText', 'introVideoUrl',
  'waNumber', 'address', 'email', 'instagram', 'tiktok',
  'addrProvinsi', 'addrKota', 'addrKecamatan', 'addrDesa',
] as const

/** koordinat disimpan sebagai string angka — divalidasi sebelum masuk settings */
function coordOrNull(v: unknown): string | null {
  const n = parseFloat(String(v ?? ''))
  if (!Number.isFinite(n) || n < -180 || n > 180) return null
  return n.toFixed(6)
}

export async function PUT(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER')
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })

  const body = await req.json().catch(() => ({}))
  const patch: Partial<SiteSettings> = {}

  for (const k of TEXT_KEYS) {
    if (body[k] !== undefined) (patch as Record<string, unknown>)[k] = String(body[k]).slice(0, 500)
  }
  if (body.registerEnabled !== undefined) patch.registerEnabled = !!body.registerEnabled
  if (body.purchaseRetentionDays !== undefined) {
    const n = parseInt(String(body.purchaseRetentionDays), 10)
    patch.purchaseRetentionDays = Math.min(365, Math.max(1, Number.isFinite(n) ? n : 30))
  }
  if (body.googleClientId !== undefined) {
    patch.googleClientId = String(body.googleClientId).trim().slice(0, 300)
  }
  if (Array.isArray(body.heroStats)) {
    patch.heroStats = body.heroStats.slice(0, 4).map((x: Record<string, unknown>) => ({
      value: Math.max(0, parseInt(String(x.value), 10) || 0),
      suffix: String(x.suffix || '').slice(0, 4),
      label: String(x.label || '').slice(0, 30),
    }))
  }
  if (body.addrLat !== undefined) {
    const lat = coordOrNull(body.addrLat)
    if (lat !== null) patch.addrLat = lat
  }
  if (body.addrLon !== undefined) {
    const lon = coordOrNull(body.addrLon)
    if (lon !== null) patch.addrLon = lon
  }
  if (Array.isArray(body.brands)) {
    patch.brands = body.brands.map((x: unknown) => String(x).slice(0, 24)).filter(Boolean).slice(0, 14)
  }
  if (Array.isArray(body.driftWallImages)) {
    patch.driftWallImages = body.driftWallImages
      .map((x: unknown) => String(x).trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 12)
  }

  const saved = await saveSettings(patch)
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PENGATURAN',
    detail: 'Memperbarui pengaturan situs',
  })
  emitRealtime('glm:settings', { at: new Date().toISOString() })
  return NextResponse.json({ ok: true, settings: saved })
}
