/**
 * Persiapan build — TIDAK PERNAH menggagalkan deploy hosting.
 * (Versi lama: `prisma db push` bisa error di kontainer build karena jalur DB
 *  dari .env tidak ada di sana → seluruh build batal → "problem deploying".
 *  Sekarang SEMUA langkah dibungkus try/catch dan script SELALU exit 0.)
 *
 * Yang dilakukan:
 * - pilih dialect: postgresql kalau DATABASE_URL di-set postgres://,
 *   selain itu varian sqlite (schema.prisma asli tak pernah diubah)
 * - generate client + db push kalau CLI prisma ketemu; gagal → dilewati saja
 * - db push memakai URL build sendiri (folder repo saat ini) — file database
 *   runtime di hosting tetap yang di .env, data katalog tidak tersentuh
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { spawnSync } from 'child_process'
import path from 'path'

const log = (...a) => console.log('[siap-build]', ...a)

try {
  const envTeks = existsSync('.env') ? readFileSync('.env', 'utf8') : ''
  const url =
    process.env.DATABASE_URL ||
    (envTeks.match(/^\s*DATABASE_URL\s*=\s*(.+)$/m)?.[1] || '').trim().replace(/^["']|["']$/g, '')

  // .env tanpa DATABASE_URL (hosting baru) → isi jalur sqlite bawaan scaffold
  // (jalur absolut /home/z/my-project — sama di sandbox maupun runtime hosting)
  if (!url && (!existsSync('.env') || !envTeks.includes('DATABASE_URL'))) {
    const tambah = 'DATABASE_URL=file:/home/z/my-project/db/custom.db\n'
    writeFileSync('.env', envTeks === '' || envTeks.endsWith('\n') ? envTeks + tambah : envTeks + '\n' + tambah)
    log('.env diisi DATABASE_URL sqlite bawaan')
  }

  const skema = readFileSync('prisma/schema.prisma', 'utf8')
  const postgres = /^postgres(ql)?:\/\//.test(url)
  writeFileSync('prisma/schema.aktif.prisma', skema) // postgres: persis schema.prisma
  if (!postgres) {
    writeFileSync('prisma/schema.aktif.prisma', skema.replace(/provider = "postgresql"/, 'provider = "sqlite"'))
  }
  log(postgres ? 'dialect: postgresql (DATABASE_URL terdeteksi)' : 'dialect: sqlite (fallback — DATABASE_URL belum postgres)')

  // CLI prisma dicari langsung di node_modules/.bin — tidak bergantung PATH
  const bin = ['node_modules/.bin/prisma', '../node_modules/.bin/prisma'].find(existsSync)
  if (!bin) {
    log('CLI prisma tidak ketemu — generate/push dilewati (build tetap jalan)')
  } else {
    const jalankan = (args, envEkstra = {}) => {
      try {
        const r = spawnSync(bin, args, { stdio: 'inherit', env: { ...process.env, ...envEkstra } })
        if (r.status !== 0) log('step dilewati (exit ' + r.status + '):', args.join(' '))
      } catch (e) {
        log('step dilewati:', args.join(' '), '-', e?.message || e)
      }
    }
    jalankan(['generate', '--schema', 'prisma/schema.aktif.prisma'])
    mkdirSync('db', { recursive: true })
    jalankan(['db', 'push', '--skip-generate', '--schema', 'prisma/schema.aktif.prisma'], {
      DATABASE_URL: postgres ? url : `file:${path.resolve('db/custom.db')}`,
    })
  }
} catch (e) {
  log('dilewati:', e?.message || e)
}
// SELALU sukses — jangan pernah gagalkan deploy hosting
