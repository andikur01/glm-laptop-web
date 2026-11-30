import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'

/**
 * GET — mengembalikan antrian posting berikutnya.
 * Produk yang berstatus `sold` atau `terjual` dikeluarkan dari antrian
 * dan ditandai `sold: true` pada respons.
 */
export async function GET(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  // Ambil semua produk yang belum diposting
  const all = await db.product.findMany({
    where: { posted: false },
    orderBy: { createdAt: 'asc' },
  })

  // Filter produk yang sudah terjual (status = 'sold' atau 'terjual')
  const next = all.find(p => p.status !== 'sold' && p.status !== 'terjual') ?? null

  // Tandai semua yang terjual dalam antrian sebagai `sold: true`
  const queue = all.map(p => ({
    id: p.id,
    name: p.name,
    status: p.status,
    sold: p.status === 'sold' || p.status === 'terjual',
  }))

  return NextResponse.json({
    next,
    queue,
  })
}