import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { clearImpersonation, clearSession } from '@/lib/session'
import { logActivity } from '@/lib/activity'

export async function POST() {
  const auth = await getAuth()
  if (auth) {
    if (auth.impersonating) {
      await clearImpersonation()
      await logActivity({
        userId: auth.user.id,
        actor: auth.impersonatorName || 'Pemilik',
        action: 'LOGOUT',
        detail: `Berhenti melihat sebagai ${auth.user.name}`,
      })
    } else {
      await db.session.update({
        where: { id: auth.sessionId },
        data: { revoked: true },
      }).catch(() => {})
      await clearSession()
      await logActivity({
        userId: auth.user.id,
        actor: auth.user.name,
        action: 'LOGOUT',
        detail: 'Keluar dari akun',
      })
    }
  }
  return NextResponse.json({ ok: true })
}
