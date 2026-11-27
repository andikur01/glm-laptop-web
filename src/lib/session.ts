import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { SESSION_COOKIE, DEVICE_COOKIE, IMP_COOKIE, signToken } from '@/lib/auth'

/** Atribut cookie sesi (permintaan pemilik): SameSite=Lax, Secure hanya saat
 *  production build (HTTPS hosting). Kalau sesi tak mau tersimpan di konteks
 *  preview/iframe yang sangat ketat, finish() di AuthApp menampilkan petunjuk
 *  "buka di tab terpisah" — tidak pernah gagal diam-diam. */
function opsiCookie(): { sameSite: 'lax'; secure: boolean } {
  return { sameSite: 'lax', secure: process.env.NODE_ENV === 'production' }
}

/**
 * Kunci perangkat stabil: cookie tahunan sebagai utama. Kalau cookie hilang
 * (dibersihkan / browser berbeda di laptop yang sama), jatuh ke sidik jari
 * deterministik dari UA + IP publik + fingerprint klien — jadi perangkat fisik
 * yang sama tetap menghasilkan kunci (dan "IP perangkat") yang sama.
 */
export async function ensureDeviceCookie(fallback?: {
  ua?: string | null
  ip?: string | null
  fp?: string | null
}): Promise<string> {
  const jar = await cookies()
  const existing = jar.get(DEVICE_COOKIE)?.value
  if (existing) return existing
  const material = [fallback?.ua || '', fallback?.ip || '', fallback?.fp || ''].join('|')
  let id: string
  if (material.replace(/\|/g, '').length >= 12) {
    const bytes = new TextEncoder().encode('glm-dev:' + material)
    const buf = await crypto.subtle.digest('SHA-256', bytes)
    id = 'dev-' + Array.from(new Uint8Array(buf).slice(0, 12)).map((b) => b.toString(16).padStart(2, '0')).join('')
  } else {
    id = crypto.randomUUID()
  }
  jar.set(DEVICE_COOKIE, id, {
    httpOnly: true,
    ...opsiCookie(),
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  })
  return id
}

export async function issueSession(opts: {
  userId: string
  deviceId: string
  deviceLabel: string
  trusted: boolean
  impersonatedBy?: string | null
  /** impersonation keeps the caller's own main cookie untouched */
  setMainCookie?: boolean
}): Promise<string> {
  const session = await db.session.create({
    data: {
      userId: opts.userId,
      deviceId: opts.deviceId,
      deviceLabel: opts.deviceLabel,
      trusted: opts.trusted,
      impersonatedBy: opts.impersonatedBy ?? null,
    },
  })

  // PERANGKAT TERINGAT: login asli (bukan impersonasi) → ingat akun di perangkat ini
  if (!opts.impersonatedBy) {
    await db.remembered
      .upsert({
        where: { deviceId_userId: { deviceId: opts.deviceId, userId: opts.userId } },
        update: { at: new Date() },
        create: { deviceId: opts.deviceId, userId: opts.userId },
      })
      .catch(() => {})
  }
  if (opts.setMainCookie !== false) {
    const token = await signToken({ sid: session.id })
    const jar = await cookies()
    jar.set(SESSION_COOKIE, token, {
      httpOnly: true,
      ...opsiCookie(),
      maxAge: 60 * 60 * 24 * 60,
      path: '/',
    })
  }
  return session.id
}

/** Pending login token: user credentials valid, but device is not trusted yet. */
export async function issuePending(uid: string): Promise<string> {
  return signToken({ uid, purpose: 'pin' }, '10m')
}

export async function readPending(token: string): Promise<string | null> {
  const { verifyToken } = await import('@/lib/auth')
  const payload = await verifyToken<{ uid: string; purpose: string }>(token)
  if (!payload || payload.purpose !== 'pin') return null
  return payload.uid
}

export async function setImpersonation(sessionId: string) {
  const token = await signToken({ sid: sessionId }, '8h')
  const jar = await cookies()
  jar.set(IMP_COOKIE, token, {
    httpOnly: true,
    ...opsiCookie(),
    maxAge: 60 * 60 * 8,
    path: '/',
  })
}

export async function clearImpersonation() {
  const jar = await cookies()
  jar.set(IMP_COOKIE, '', { httpOnly: true, maxAge: 0, path: '/' })
}

export async function clearSession() {
  const jar = await cookies()
  jar.set(SESSION_COOKIE, '', { httpOnly: true, maxAge: 0, path: '/' })
}

// ---- simple in-memory rate limiting (per process) ----
type Attempt = { count: number; lockUntil: number }
const attempts = new Map<string, Attempt>()

export function tooManyAttempts(key: string, max = 5, lockMs = 10 * 60 * 1000): boolean {
  const a = attempts.get(key)
  if (!a) return false
  if (a.lockUntil > Date.now()) return true
  return false
}

export function recordAttempt(key: string, max = 5, lockMs = 10 * 60 * 1000) {
  const a = attempts.get(key) || { count: 0, lockUntil: 0 }
  a.count += 1
  if (a.count >= max) {
    a.lockUntil = Date.now() + lockMs
    a.count = 0
  }
  attempts.set(key, a)
}

export function resetAttempts(key: string) {
  attempts.delete(key)
}

