import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { parseStok } from '@/lib/parseStok'
import { readFile, rm } from 'fs/promises'
import { tmpdir } from 'os'
import path from 'path'

/**
 * IMPOR STOK — TAHAP 2 (akhir): teks chat dikirim (kecil, sekali kirim),
 * server memetakan foto yang sudah diunggah lewat /import/chunk lalu
 * memecah chat jadi kandidat produk — respons sama dengan endpoint impor lama.
 */

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const body = (await req.json().catch(() => ({}))) as { id?: string; text?: string }
  const id = String(body.id || '').replace(/[^\w-]/g, '')
  const teks = String(body.text || '')
  if (!id || id.length < 8) return NextResponse.json({ error: 'id impor tidak sah' }, { status: 400 })
  if (!teks.trim()) return NextResponse.json({ error: 'Tidak ada isi chat yang bisa dibaca' }, { status: 400 })

  const sesiPath = path.join(tmpdir(), 'glm-impor', `${id}.json`)
  const sesi = await readFile(sesiPath, 'utf8')
    .then((t) => JSON.parse(t) as { fotoMap?: Record<string, string>; jumlah?: number })
    .catch(() => null)
  if (!sesi) return NextResponse.json({ error: 'Sesi impor kedaluwarsa/tidak ada — ulangi unggah zip dari awal' }, { status: 410 })

  const fotoMap = new Map(Object.entries(sesi.fotoMap || {}) as [string, string][])
  const { produk, diabaikan } = parseStok(teks, fotoMap)
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_UBAH',
    detail: `Impor stok (bertahap): ${produk.length} kandidat unit, ${diabaikan.length} baris diabaikan${sesi.jumlah ? `, ${sesi.jumlah} foto terunggah` : ''}`,
  }).catch(() => {})
  await rm(sesiPath, { force: true }).catch(() => {})

  return NextResponse.json({ produk, diabaikan, jumlahFoto: sesi.jumlah || 0 })
}
