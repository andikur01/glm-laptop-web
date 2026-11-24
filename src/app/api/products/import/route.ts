import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { parseStok } from '@/lib/parseStok'
import { unzipSync, strFromU8 } from 'fflate'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'

/**
 * IMPOR DAFTAR STOK untuk dasbor tim toko (OWNER/STAFF):
 * - .zip Ekspor Chat WhatsApp (dengan media): ekstrak foto + pisah chat admin/pembeli
 * - .txt / tempel teks langsung
 * - .pdf daftar stok (teks dipindai)
 * Hasil: kandidat produk (belum masuk katalog) + daftar teks/chat yang diabaikan.
 */

const MAX_DIABAIKAN = 60_000

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const ct = req.headers.get('content-type') || ''
  let teks = ''
  let fotoMap: Map<string, string> | undefined
  let jumlahFoto = 0

  try {
    if (ct.includes('multipart/form-data')) {
      const form = await req.formData()
      const file = form.get('file')
      if (file instanceof File) {
        const nama = file.name.toLowerCase()
        if (nama.endsWith('.zip')) {
          const buf = new Uint8Array(await file.arrayBuffer())
          const entri = unzipSync(buf, { filter: (f) => f.originalSize < 12 * 1024 * 1024 })
          // cari file .txt chat terbesar
          const txtNama = Object.keys(entri)
            .filter((n) => n.toLowerCase().endsWith('.txt'))
            .sort((a, b) => entri[b].length - entri[a].length)[0]
          if (!txtNama) return NextResponse.json({ error: 'Di dalam zip tidak ada file chat .txt — pastikan ekspor WA "dengan media"' }, { status: 400 })
          teks = strFromU8(entri[txtNama])

          // simpan foto dari zip ke uploads, petakan nama → url
          fotoMap = new Map()
          const dir = path.join(process.cwd(), 'public', 'uploads')
          await mkdir(dir, { recursive: true })
          for (const [namaEntri, data] of Object.entries(entri)) {
            const dasar = namaEntri.split('/').pop()!.toLowerCase()
            if (!/\.(jpe?g|png|webp)$/.test(dasar)) continue
            if (data.length < 2048 || dasar.startsWith('.')) continue // thumbnail/sampah sistem
            const unik = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${dasar.replace(/[^\w.]/g, '')}`
            await writeFile(path.join(dir, unik), data)
            fotoMap.set(dasar, `/uploads/${unik}`)
            jumlahFoto++
          }
        } else if (nama.endsWith('.txt')) {
          teks = await file.text()
        } else if (nama.endsWith('.pdf')) {
          const buf = await file.arrayBuffer()
          const { extractText, getDocumentProxy } = await import('unpdf')
          const pdf = await getDocumentProxy(new Uint8Array(buf))
          const { text } = await extractText(pdf, { mergePages: true })
          teks = typeof text === 'string' ? text : String(text)
        } else {
          return NextResponse.json({ error: 'Format belum didukung. Pakai .zip Ekspor Chat WA, .txt, atau .pdf' }, { status: 415 })
        }
      } else {
        teks = String(form.get('text') || '')
      }
    } else {
      const body = await req.json().catch(() => ({}))
      teks = String(body.text || '')
    }
  } catch (err) {
    const pesan = err instanceof Error && /pdf|unpdf/i.test(err.message)
      ? 'PDF gagal dipindai — coba simpan daftar stok sebagai .txt'
      : 'File tidak bisa dibaca. Pastikan file tidak rusak'
    return NextResponse.json({ error: pesan }, { status: 400 })
  }

  if (!teks.trim()) return NextResponse.json({ error: 'Tidak ada isi chat/teks yang bisa dibaca' }, { status: 400 })

  const { produk, diabaikan } = parseStok(teks, fotoMap)
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PRODUK_UBAH',
    detail: `Impor stok: ${produk.length} kandidat unit, ${diabaikan.length} baris teks diabaikan${jumlahFoto ? `, ${jumlahFoto} foto diekstrak` : ''}`,
  }).catch(() => {})

  return NextResponse.json({ produk, diabaikan, jumlahFoto })
}
