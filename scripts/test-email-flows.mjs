// Uji end-to-end: ganti email owner (tanpa OTP), ganti email karyawan (OTP email lama),
// kelola akun oleh owner (email + reset sandi). Akun uji dibuat & dihapus otomatis.
const BASE = 'http://localhost:3000'
const results = []
const ok = (name, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  if (!cond) process.exitCode = 1
}

function jar() {
  const cookies = {}
  return {
    header() {
      return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')
    },
    absorb(res) {
      for (const c of res.headers.getSetCookie?.() || []) {
        const [pair] = c.split(';')
        const i = pair.indexOf('=')
        cookies[pair.slice(0, i)] = pair.slice(i + 1)
      }
    },
  }
}

async function call(cj, path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(cj.header() ? { Cookie: cj.header() } : {}), ...(opts.headers || {}) },
  })
  cj.absorb(res)
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

/** login penuh: sandi → PIN perangkat (demoMail) → sesi aktif */
async function fullLogin(id, password) {
  const cj = jar()
  const step1 = await call(cj, '/api/auth/login', { method: 'POST', body: JSON.stringify({ id, password }) })
  if (!step1.json.pinRequired) return { cj, user: step1.json.user, step1 }
  const pin = step1.json.demoMail?.code
  const step2 = await call(cj, '/api/auth/pin', { method: 'POST', body: JSON.stringify({ pending: step1.json.pending, pin }) })
  return { cj, user: step2.json.user, step1 }
}

// ---- 0) buat akun karyawan uji (PIN 123456 dienkripsi ala lib/pin) ----
const { PrismaClient } = await import('/home/z/my-project/node_modules/@prisma/client/index.js')
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
const db = new PrismaClient()
const encKey = crypto.createHash('sha256').update(process.env.APP_SECRET || 'glm-app-secret-ganti-di-production').digest()
function encryptSecret(plain) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', encKey, iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')
}
const temp = await db.user.create({
  data: {
    name: 'Karyawan Uji', username: 'uji.email', email: 'uji.email@staff.test', role: 'STAFF',
    passwordHash: await bcrypt.hash('Sandi-123', 10), emailVerified: true, pinEnc: encryptSecret('123456'),
  },
})
console.log('akun uji dibuat:', temp.id)

try {
  // ---- 1) owner login, ganti email sendiri TANPA OTP ----
  const owner = await fullLogin('owner', 'Glm-j71s7w48')
  ok('owner login penuh', !!owner.json?.user || !!owner.user?.id, owner.user?.email)
  const d1 = await call(owner.cj, '/api/auth/account', { method: 'PATCH', body: JSON.stringify({ directEmail: true, newEmail: 'pemilik.baru@glmstore.id' }) })
  ok('owner ganti email sendiri tanpa OTP', d1.status === 200, JSON.stringify(d1.json))
  const me1 = await call(owner.cj, '/api/auth/me')
  ok('email owner benar-benar berganti', me1.json.user?.email === 'pemilik.baru@glmstore.id', me1.json.user?.email)
  await call(owner.cj, '/api/auth/account', { method: 'PATCH', body: JSON.stringify({ directEmail: true, newEmail: 'owner@glmstore.id' }) })

  // ---- 2) owner mengelola akun karyawan: email + reset sandi tanpa OTP ----
  const p1 = await call(owner.cj, `/api/accounts/${temp.id}`, { method: 'PATCH', body: JSON.stringify({ email: 'uji.email2@staff.test', resetPassword: 'Sandi-Baru-9' }) })
  ok('owner ubah email karyawan + reset sandi', p1.status === 200 && p1.json.password === 'Sandi-Baru-9', JSON.stringify(p1.json))

  // ---- 3) karyawan login dgn email+sandi baru, ganti email sendiri wajib OTP ke email lama ----
  const staff = await fullLogin('uji.email2@staff.test', 'Sandi-Baru-9')
  ok('karyawan login setelah owner reset', !!staff.user?.id, staff.user?.email)
  const forb = await call(staff.cj, '/api/auth/account', { method: 'PATCH', body: JSON.stringify({ directEmail: true, newEmail: 'x@y.z' }) })
  ok('karyawan DITOLAK ganti email tanpa OTP (403)', forb.status === 403, String(forb.status))
  const req1 = await call(staff.cj, '/api/auth/account', { method: 'PATCH', body: JSON.stringify({ requestEmailCode: true, newEmail: 'uji.email3@staff.test' }) })
  ok('kode OTP karyawan terkirim (demo ke email lama)', req1.status === 200 && !!req1.json.demoMail?.code, JSON.stringify(req1.json))
  const otp = req1.json.demoMail?.code
  const bad = await call(staff.cj, '/api/auth/account', { method: 'PATCH', body: JSON.stringify({ confirmEmailCode: true, newEmail: 'uji.email3@staff.test', code: '000000' }) })
  ok('OTP salah ditolak', bad.status === 400)
  const conf = await call(staff.cj, '/api/auth/account', { method: 'PATCH', body: JSON.stringify({ confirmEmailCode: true, newEmail: 'uji.email3@staff.test', code: otp }) })
  ok('OTP benar → email karyawan berganti', conf.status === 200, JSON.stringify(conf.json))
  const me2 = await call(staff.cj, '/api/auth/me')
  ok('email karyawan terverifikasi berganti', me2.json.user?.email === 'uji.email3@staff.test', me2.json.user?.email)
} finally {
  await db.user.delete({ where: { id: temp.id } })
  console.log('akun uji dihapus')
  await db.$disconnect()
}

console.log('\n=== HASIL ===')
for (const r of results) console.log(r)
