import { NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'

export async function GET() {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ user: null })
  return NextResponse.json({
    user: auth.user,
    impersonating: auth.impersonating,
    impersonatorName: auth.impersonatorName ?? null,
    sessionId: auth.sessionId,
  })
}
