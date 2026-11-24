import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import { db } from '@/lib/db'
import { logActivity } from '@/lib/activity'

/**
 * PAPAN MADING (#/testimoni) — tempelan teks & foto yang dipasang tim toko:
 * - GET: publik (semua pengunjung melihat papan).
 * - POST / PATCH / DELETE: khusus OWNER & STAFF (termasuk sesi impersonasi
 *   "karyawan berkedok admin" — peran sesi tetap dipakai).
 */

const BENTUK = ['kotak', 'polaroid', 'segitiga', 'bintang', 'lingkaran']

async function requireTeam() {
  const auth = await getAuth()
  if (!auth) return { error: NextResponse.json({ error: 'Masuk dulu ya untuk menempel di papan' }, { status: 401 }) }
  if (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return { error: NextResponse.json({ error: 'Papan hanya bisa diatur tim toko (pemilik & admin)' }, { status: 403 }) }
  return { auth }
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = parseInt(String(v ?? ''), 10)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export async function GET() {
  const items = await db.boardItem.findMany({ orderBy: { createdAt: 'asc' } })
  return NextResponse.json({ items })
}

export async function POST(req: NextRequest) {
  const { auth, error } = (await requireTeam()) as { auth?: Awaited<ReturnType<typeof getAuth>>; error?: NextResponse }
  if (error || !auth) return error!
  const body = await req.json().catch(() => ({}))

  const bentuk = BENTUK.includes(String(body.bentuk)) ? String(body.bentuk) : 'kotak'
  const item = await db.boardItem.create({
    data: {
      bentuk,
      tipe: String(body.imageUrl || '') ? 'foto' : bentuk === 'polaroid' ? 'foto' : 'teks',
      text: String(body.text ?? '').slice(0, 300),
      x: clampInt(body.x, 2, 92, 34),
      y: clampInt(body.y, 10, 760, 260),
      w: clampInt(body.w, 120, 780, bentuk === 'polaroid' ? 300 : 280),
      h: clampInt(body.h, 90, 780, bentuk === 'polaroid' ? 320 : 240),
      rotate: Math.min(14, Math.max(-14, parseFloat(String(body.rotate ?? 0)) || 0)),
      createdBy: auth.user.name.slice(0, 60),
    },
  })
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'MADING',
    detail: `Tempel ${bentuk} baru di papan mading`,
  }).catch(() => {})
  return NextResponse.json({ ok: true, item })
}

export async function PATCH(req: NextRequest) {
  const { auth, error } = (await requireTeam()) as { auth?: Awaited<ReturnType<typeof getAuth>>; error?: NextResponse }
  if (error || !auth) return error!
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })
  const body = await req.json().catch(() => ({}))

  const data: Record<string, unknown> = {}
  if (body.text !== undefined) data.text = String(body.text).slice(0, 300)
  if (body.caption !== undefined) data.caption = String(body.caption).slice(0, 80)
  if (body.imageUrl !== undefined) {
    data.imageUrl = String(body.imageUrl).slice(0, 600)
    data.tipe = data.imageUrl ? 'foto' : 'teks' // semua bentuk bisa berganti gambar <-> teks
  }
  if (body.createdBy !== undefined) data.createdBy = String(body.createdBy).slice(0, 60)
  if (body.x !== undefined) data.x = Math.min(96, Math.max(0, parseFloat(String(body.x)) || 0))
  if (body.y !== undefined) data.y = Math.min(6000, Math.max(0, parseInt(String(body.y), 10) || 0))
  if (body.w !== undefined) data.w = clampInt(body.w, 110, 800, 220)
  if (body.h !== undefined) data.h = clampInt(body.h, 80, 800, 170)
  if (body.rotate !== undefined) data.rotate = Math.min(14, Math.max(-14, parseFloat(String(body.rotate)) || 0))

  const item = await db.boardItem.update({ where: { id }, data }).catch(() => null)
  if (!item) return NextResponse.json({ error: 'Tempelan tidak ditemukan' }, { status: 404 })
  return NextResponse.json({ ok: true, item })
}

export async function DELETE(req: NextRequest) {
  const { auth, error } = (await requireTeam()) as { auth?: Awaited<ReturnType<typeof getAuth>>; error?: NextResponse }
  if (error || !auth) return error!
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })
  await db.boardItem.delete({ where: { id } }).catch(() => {})
  return NextResponse.json({ ok: true })
}
