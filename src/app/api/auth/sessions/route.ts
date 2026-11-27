import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'

export async function GET() {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const sessions = await db.session.findMany({
    where: { userId: auth.user.id, revoked: false },
    orderBy: { lastSeenAt: 'desc' },
  })
  return NextResponse.json({
    items: sessions.map((s) => ({
      id: s.id,
      device: s.deviceLabel,
      trusted: s.trusted,
      current: s.id === auth.sessionId,
      impersonated: !!s.impersonatedBy,
      lastSeenAt: s.lastSeenAt,
      createdAt: s.createdAt,
    })),
  })
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })
  if (id === auth.sessionId)
    return NextResponse.json({ error: 'Tidak bisa mencabut sesi yang sedang dipakai' }, { status: 400 })

  await db.session.updateMany({
    where: { id, userId: auth.user.id },
    data: { revoked: true },
  })
  return NextResponse.json({ ok: true })
}
