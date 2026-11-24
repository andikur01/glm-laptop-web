import crypto from 'crypto'

function key() {
  return crypto.createHash('sha256')
    .update(process.env.APP_SECRET || 'glm-app-secret-ganti-di-production')
    .digest()
}

/** AES-256-GCM encrypt a short secret (account PIN) so the owner can still view it. */
export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc]).toString('base64')
}

export function decryptSecret(payload: string): string | null {
  try {
    const buf = Buffer.from(payload, 'base64')
    const iv = buf.subarray(0, 12)
    const tag = buf.subarray(12, 28)
    const data = buf.subarray(28)
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function generatePin(): string {
  return String(crypto.randomInt(100000, 1000000))
}

export function generateCode(): string {
  return String(crypto.randomInt(100000, 1000000))
}

export function hashCode(code: string): string {
  return crypto.createHmac('sha256', key()).update(code).digest('hex')
}

export function verifyHashed(code: string, hash: string): boolean {
  return crypto.timingSafeEqual(Buffer.from(hashCode(code)), Buffer.from(hash))
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  if (!domain) return email
  const visible = name.slice(0, 2)
  return `${visible}${'*'.repeat(Math.max(name.length - 2, 1))}@${domain}`
}

export function newDeviceId(): string {
  return crypto.randomUUID()
}
