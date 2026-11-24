import { db } from '@/lib/db'
import { decryptSecret, encryptSecret } from '@/lib/pin'

export type SmtpConfig = {
  enabled: boolean
  host: string
  port: number
  secure: boolean
  user: string // alamat email pengirim (login SMTP)
  passEnc: string // App Password terenkripsi AES-256-GCM
  fromName: string
}

export const SMTP_KEY = 'smtp'

export const DEFAULT_SMTP: SmtpConfig = {
  enabled: false,
  host: '',
  port: 465,
  secure: true,
  user: '',
  passEnc: '',
  fromName: 'GLM Laptop Store',
}

export async function getSmtp(): Promise<SmtpConfig> {
  const row = await db.setting.findUnique({ where: { key: SMTP_KEY } })
  if (!row) return DEFAULT_SMTP
  try {
    const parsed = JSON.parse(row.value)
    return { ...DEFAULT_SMTP, ...parsed }
  } catch {
    return DEFAULT_SMTP
  }
}

export async function saveSmtp(patch: Partial<Omit<SmtpConfig, 'passEnc'>> & { pass?: string }): Promise<SmtpConfig> {
  const current = await getSmtp()
  const next: SmtpConfig = {
    ...current,
    ...patch,
    passEnc: patch.pass && patch.pass.trim() ? encryptSecret(patch.pass.trim()) : current.passEnc,
  }
  delete (next as Partial<SmtpConfig> & { pass?: string }).pass
  await db.setting.upsert({
    where: { key: SMTP_KEY },
    update: { value: JSON.stringify(next) },
    create: { key: SMTP_KEY, value: JSON.stringify(next) },
  })
  return next
}

/** Resolved, ready-to-use SMTP transport options. Env vars act as fallback for hosting setups. */
export async function resolveSmtp(): Promise<{
  ok: boolean
  options?: { host: string; port: number; secure: boolean; auth: { user: string; pass: string }; from: string }
  source?: 'dashboard' | 'env'
  reason?: string
}> {
  const cfg = await getSmtp()
  if (cfg.enabled && cfg.host && cfg.user && cfg.passEnc) {
    const pass = decryptSecret(cfg.passEnc)
    if (pass) {
      return {
        ok: true,
        source: 'dashboard',
        options: {
          host: cfg.host,
          port: cfg.port,
          secure: cfg.secure,
          auth: { user: cfg.user, pass },
          from: cfg.fromName ? `"${cfg.fromName.replace(/"/g, '')}" <${cfg.user}>` : cfg.user,
        },
      }
    }
  }

  const envHost = process.env.SMTP_HOST
  const envUser = process.env.SMTP_USER
  const envPass = process.env.SMTP_PASS
  if (envHost && envUser && envPass) {
    const port = Number(process.env.SMTP_PORT || 587)
    return {
      ok: true,
      source: 'env',
      options: {
        host: envHost,
        port,
        secure: port === 465,
        auth: { user: envUser, pass: envPass },
        from: process.env.SMTP_FROM || envUser,
      },
    }
  }

  return { ok: false, reason: 'SMTP belum diatur' }
}
