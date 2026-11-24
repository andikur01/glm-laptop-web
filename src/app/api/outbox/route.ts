import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/auth'

export async function GET() {
  const { auth, error } = await requireAuth(['OWNER'])
  if (error) return NextResponse.json({ error }, { status: error === 'unauthorized' ? 401 : 403 })

  const items = await db.emailOutbox.findMany({
    orderBy: { at: 'desc' },
    take: 50,
    select: { id: true, to: true, subjek: true, kode: true, status: true, error: true, at: true },
  })
  return NextResponse.json({ items })
}
