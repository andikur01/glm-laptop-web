/** Ambil token GitHub dari db (Setting 'github', terenkripsi) → cek stok.json di repo. Tidak pernah mencetak token. */
import { PrismaClient } from '@prisma/client'
import crypto from 'crypto'

const db = new PrismaClient()

function decryptSecret(payload: string): string | null {
  try {
    const buf = Buffer.from(payload, 'base64')
    const iv = buf.subarray(0, 12)
    const tag = buf.subarray(12, 28)
    const data = buf.subarray(28)
    const k = crypto.createHash('sha256').update(process.env.APP_SECRET || 'glm-app-secret-ganti-di-production').digest()
    const decipher = crypto.createDecipheriv('aes-256-gcm', k, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

async function main() {
  const row = await db.setting.findUnique({ where: { key: 'github' } })
  if (!row) return console.log('setting github tidak ada')
  const parsed = JSON.parse(row.value) as { repo?: string; branch?: string; tokenEnc?: string }
  const token = parsed.tokenEnc ? decryptSecret(parsed.tokenEnc) : null
  if (!token) return console.log('token tidak bisa didekripsi')
  const url = `https://api.github.com/repos/${parsed.repo}/contents/stok.json?ref=${parsed.branch}`
  const res = await fetch(url, { headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github.raw+json' } })
  console.log('HTTP', res.status)
  if (!res.ok) return
  const stok = JSON.parse(await res.text()) as Array<{ id: string; merek: string }>
  console.log('unit di stok.json:', stok.length)
  console.log('GLM-006 (HP Omen 16) masih ada?', stok.some((u) => u.id === 'cmw60qcxs0005r39qpp3vt7ro'))
  console.log('stok.json commit terakhir? unit pertama:', stok[0]?.merek)
}

main().finally(() => db.$disconnect())
