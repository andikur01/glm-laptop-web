import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { emitRealtime } from '@/lib/realtime'

/**
 * PENERIMA DATA OTOMATIS DARI BOT TERMUX — tanpa cookie login browser.
 * Auth: header `x-bot-key` == process.env.BOT_SECRET_KEY (fallback "glm-bot-2026").
 * Body: { produk: [{ name, brand?, price, category?, cpu?, ram?, storage?,
 *          gpu?, screen?, os?, desc?, minus?, image?, stock?, code? }] }
 * Balasan: { ok: true, jumlah }
 */

const BENTUK_VALID = ['gaming', 'kantor', 'desain', 'ultrabook']
const BATAS = 300

/** kunci bot: env BOT_SECRET_KEY, kalau belum diset pakai fallback bawaan */
function kunciBot(req: NextRequest): string {
  return req.headers.get('x-bot-key') || ''
}

export async function POST(req: NextRequest) {
  const dikirim = kunciBot(req)
  const rahasia = process.env.BOT_SECRET_KEY || 'glm-bot-2026'
  if (!dikirim || dikirim !== rahasia)
    return NextResponse.json({ error: 'x-bot-key tidak sah — kirim header x-bot-key: <BOT_SECRET_KEY>' }, { status: 401 })

  const body = (await req.json().catch(() => null)) as { produk?: unknown } | null
  if (!body) return NextResponse.json({ error: 'Body bukan JSON valid' }, { status: 400 })
  const masuk: Record<string, unknown>[] = Array.isArray(body.produk)
    ? (body.produk as Record<string, unknown>[])
    : body.produk && typeof body.produk === 'object'
      ? [body.produk as Record<string, unknown>] // toleransi: satu objek pun diterima
      : []
  if (!masuk.length) return NextResponse.json({ error: 'Body harus { produk: [...] } — daftar produk kosong' }, { status: 400 })
  if (masuk.length > BATAS)
    return NextResponse.json({ error: `Maksimal ${BATAS} produk per kiriman — pecah beberapa batch` }, { status: 413 })

  try {
    // kode otomatis = nomor TERTINGGI dari SEMUA produk (bukan produk terakhir
    // dibuat — urutan kode bisa loncat sehingga menabrak kode lama)
    const semua = await db.product.findMany({ select: { code: true } })
    let nomor = semua.reduce((m, p) => Math.max(m, parseInt(p.code.replace('GLM-', ''), 10) || 0), 0)

    const dibuat: Prisma.PrismaPromise<unknown>[] = []
    for (const k of masuk) {
      const name = String(k.name || '').trim().slice(0, 90)
      const brand = String(k.brand || '').trim().slice(0, 40) || 'Lainnya'
      if (name.length < 2) continue
      nomor++
      dibuat.push(
        db.product.create({
          data: {
            code: String(k.code || '').trim().toUpperCase() || `GLM-${String(nomor).padStart(3, '0')}`,
            name,
            brand,
            category: BENTUK_VALID.includes(String(k.category)) ? String(k.category) : 'gaming',
            cpu: String(k.cpu || '-').slice(0, 60) || '-',
            ram: String(k.ram || '-').slice(0, 30) || '-',
            storage: String(k.storage || '-').slice(0, 60) || '-',
            gpu: String(k.gpu || '-').slice(0, 60) || '-',
            screen: String(k.screen || '-').slice(0, 40) || '-',
            os: String(k.os || '') || null,
            desc: String(k.desc || '').slice(0, 400),
            minus: String(k.minus || '').slice(0, 300),
            price: Math.max(0, parseInt(String(k.price), 10) || 0),
            stock: Math.max(0, parseInt(String(k.stock ?? 1), 10) || 0),
            image: String(k.image || '/laptops/rog.jpg').slice(0, 600) || '/laptops/rog.jpg',
            featured: false,
            active: k.active !== false,
          },
        }),
      )
    }
    if (!dibuat.length) return NextResponse.json({ error: 'Tidak ada produk valid — tiap produk wajib punya "name"' }, { status: 400 })

    const produk = await db.$transaction(dibuat)
    // katalog di semua tab pengunjung langsung menyegarkan sendiri (real-time)
    emitRealtime('glm:catalog', { at: new Date().toISOString() })
    return NextResponse.json({ ok: true, jumlah: produk.length })
  } catch (err) {
    const pesan = err instanceof Error ? err.message : 'kesalahan tidak diketahui'
    // kode bentrok (bot mengirim code yang sudah ada) → pesan yang jelas, bukan 500 gelap
    const bentrok = /Unique constraint|P2002/i.test(pesan)
      ? 'Kode produk sudah dipakai produk lain — kirim "code" berbeda atau kosongkan agar kode dibuat otomatis'
      : `Database bermasalah: ${pesan.slice(0, 200)}`
    return NextResponse.json({ error: bentrok }, { status: bentrok.startsWith('Database') ? 500 : 409 })
  }
}
