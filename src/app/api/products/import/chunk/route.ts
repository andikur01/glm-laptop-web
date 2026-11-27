import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import path from 'path'

/**
 * IMPOR STOK — TAHAP 1 (potongan): foto dikirim dalam batch kecil (≤8 foto,
 * ≤5 MB per request). Upload raksasa sekali kirim kerap diputus proxy hosting
 * ("Koneksi terputus saat mengunggah"); dengan pecahan kecil, batch yang gagal
 * cukup diulang sendiri — foto yang sudah masuk tersimpan di sesi tmp ini.
 */

const DIR = path.join(tmpdir(), 'glm-impor')

/** buang sesi impor lebih tua dari 24 jam (lupa di-finish / tab ditutup). */
async function bersihLama() {
  try {
    const daftar = await readdir(DIR)
    const kini = Date.now()
    for (const f of daftar) {
      const p = path.join(DIR, f)
      const st = await stat(p)
      if (kini - st.mtimeMs > 24 * 3600 * 1000) await rm(p, { force: true })
    }
  } catch {}
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const id = (req.nextUrl.searchParams.get('id') || '').replace(/[^\w-]/g, '')
  if (!id || id.length < 8) return NextResponse.json({ error: 'id impor tidak sah' }, { status: 400 })

  await mkdir(DIR, { recursive: true })
  bersihLama()

  const form = await req.formData()
  const fotos = form.getAll('fotos').filter((x): x is File => x instanceof File)
  if (!fotos.length) return NextResponse.json({ error: 'Batch foto kosong' }, { status: 400 })

  const sesiPath = path.join(DIR, `${id}.json`)
  const sesi = await readFile(sesiPath, 'utf8')
    .then((t) => JSON.parse(t) as { fotoMap: Record<string, string>; jumlah: number })
    .catch(() => ({ fotoMap: {} as Record<string, string>, jumlah: 0 }))

  const dir = path.join(process.cwd(), 'public', 'uploads')
  await mkdir(dir, { recursive: true })
  for (const f of fotos) {
    const dasar = f.name.toLowerCase()
    if (!/\.(jpe?g|png|webp)$/.test(dasar)) continue
    if (f.size < 2048 || f.size > 20 * 1024 * 1024) continue
    const unik = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${dasar.replace(/[^\w.]/g, '')}`
    await writeFile(path.join(dir, unik), new Uint8Array(await f.arrayBuffer()))
    sesi.fotoMap[dasar] = `/uploads/${unik}`
    sesi.jumlah++
  }
  await writeFile(sesiPath, JSON.stringify(sesi))
  return NextResponse.json({ ok: true, jumlah: sesi.jumlah })
}
