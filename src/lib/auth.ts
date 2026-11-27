import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'

export const SESSION_COOKIE = 'glm_sess'
export const IMP_COOKIE = 'glm_imp'
export const DEVICE_COOKIE = 'glm_dev'

function secret() {
  return new TextEncoder().encode(
    process.env.AUTH_SECRET || 'glm-dev-secret-ganti-di-production-2024'
  )
}

export async function signToken(payload: Record<string, unknown>, maxAge = '60d') {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(maxAge)
    .sign(secret())
}

export async function verifyToken<T = Record<string, unknown>>(token: string): Promise<T | null> {
  try {
    const { payload } = await jwtVerify(token, secret())
    return payload as T
  } catch {
    return null
  }
}

export type AuthShape = {
  sessionId: string
  user: {
    id: string
    name: string
    username: string | null
    email: string
    role: string
    provider: string
    hasPin: boolean
    image: string | null
  }
  deviceId: string
  impersonating: boolean
  impersonatorName?: string
}

/** Resolve the current session (supports owner impersonation via IMP_COOKIE).
 *  Sesi terikat ke perangkatnya: cookie yang dipindah ke perangkat lain otomatis mati. */
async function handleGetAuth(): Promise<AuthShape | null> {
  const jar = await cookies()
  const deviceCookie = jar.get(DEVICE_COOKIE)?.value
  const rawMain = jar.get(SESSION_COOKIE)?.value
  if (!rawMain || !deviceCookie) return null
  const main = await verifyToken<{ sid: string }>(rawMain)
  if (!main?.sid) return null

  let session = await db.session.findUnique({
    where: { id: main.sid },
    include: { user: true },
  })
  if (!session || session.revoked) return null
  // beda perangkat = bukan sesi kamu
  if (session.deviceId !== deviceCookie) return null

  let impersonating = false
  let impersonatorName: string | undefined
  const rawImp = jar.get(IMP_COOKIE)?.value
  if (rawImp) {
    const imp = await verifyToken<{ sid: string }>(rawImp)
    if (imp?.sid) {
      const impSession = await db.session.findUnique({
        where: { id: imp.sid },
        include: { user: true },
      })
      // impersonation sessions always carry the creator (owner) id — and must stay on the owner's device
      if (
        impSession &&
        !impSession.revoked &&
        impSession.impersonatedBy &&
        impSession.deviceId === deviceCookie
      ) {
        const owner = await db.user.findUnique({
          where: { id: impSession.impersonatedBy },
          select: { name: true, role: true },
        })
        if (owner?.role === 'OWNER') {
          impersonating = true
          impersonatorName = owner.name
          session = impSession
        }
      }
    }
  }

  return {
    sessionId: session.id,
    deviceId: session.deviceId,
    impersonating,
    impersonatorName,
    user: {
      id: session.user.id,
      name: session.user.name,
      username: session.user.username,
      email: session.user.email,
      role: session.user.role,
      provider: session.user.provider,
      hasPin: !!session.user.pinEnc,
      image: session.user.image,
    },
  }
}

/** getAuth untuk semua route: kalau database bermasalah (DATABASE_URL salah /
 *  postgres belum jalan), catat jelas di log dan perlakukan sesi tak ada —
 *  bukan crash 500 gelap di tiap endpoint. */
export async function getAuth(): Promise<AuthShape | null> {
  try {
    return await handleGetAuth()
  } catch (err) {
    console.error('[getAuth] database bermasalah:', err instanceof Error ? err.message : err)
    return null
  }
}

export async function requireAuth(roles?: string[]) {
  const auth = await getAuth()
  if (!auth) return { error: 'unauthorized' as const }
  if (roles && !roles.includes(auth.user.role)) return { error: 'forbidden' as const }
  return { auth }
}
