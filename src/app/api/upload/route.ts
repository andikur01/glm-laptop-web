import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'

/**
 * UPLOAD FOTO untuk tempelan mading — khusus OWNER & STAFF.
 * Disimpan ke public/uploads/<waktu>-<nama>.<ext>, dikembalikan sebagai URL publik.
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'Masuk dulu ya' }, { status: 401 })
  if (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return NextResponse.json({ error: 'Upload hanya untuk tim toko' }, { status: 403 })

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'File tidak ada' }, { status: 400 })
  if (!file.type.startsWith('image/')) return NextResponse.json({ error: 'Harus file gambar' }, { status: 415 })
  if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: 'Maksimal 4 MB' }, { status: 413 })

  const ext = (file.type.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'jpg'
  const nama = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
  const dir = path.join(process.cwd(), 'public', 'uploads')
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, nama), Buffer.from(await file.arrayBuffer()))

  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'MADING',
    detail: `Upload foto tempelan ${nama}`,
  }).catch(() => {})

  return NextResponse.json({ ok: true, url: `/uploads/${nama}` })
}
