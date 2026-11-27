import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * Hitungan VIEWS — publik, dipakai kartu produk & mading.
 * Body: { type: 'product' | 'board', ids: string[] }
 * Setiap kali produk/quickview atau mading dibuka, view tiap id bertambah 1.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const type = body.type === 'board' ? 'board' : 'product'
  const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((x: unknown) => typeof x === 'string').slice(0, 60) : []
  if (!ids.length) return NextResponse.json({ error: 'ids kosong' }, { status: 400 })

  try {
    if (type === 'product') {
      await db.product.updateMany({ where: { id: { in: ids } }, data: { views: { increment: 1 } } })
    } else {
      await db.boardItem.updateMany({ where: { id: { in: ids } }, data: { views: { increment: 1 } } })
    }
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 })
  }
  return NextResponse.json({ ok: true })
}

/** GET — ringkasan views (owner & karyawan di dasbor ringkasan). */
export async function GET() {
  const [productViews, boardViews] = await Promise.all([
    db.product.aggregate({ _sum: { views: true } }),
    db.boardItem.aggregate({ _sum: { views: true } }),
  ])
  return NextResponse.json({
    productViews: productViews._sum.views || 0,
    boardViews: boardViews._sum.views || 0,
  })
}
