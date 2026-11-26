import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GYM BOBOL — lab latihan keamanan (HANYA MODE DEV).
 *
 * Ada dua pintu login PALSU di sini:
 *   Level 1 = sengaja RENTAN (SQL disusun dengan menempel input — teknik jadul)
 *   Level 2 = AMAN (query berparameter — teknik yang dipakai toko asli via Prisma)
 *
 * Database-nya TABEL PALSU terpisah (LabLatihan) yang berisi akun bohongan —
 * sama sekali tidak menyentuh tabel User / data toko yang asli.
 *
 * Kalau web dijalankan mode produksi, lab ini MATI (404).
 */

type LabUser = { id: number; username: string; password: string; jabatan: string; catatan: string }

const PALSU: Array<Omit<LabUser, 'id'>> = [
  { username: 'bos', password: 'gorila123', jabatan: 'PEMILIK', catatan: 'Akun palsu untuk latihan' },
  { username: 'karyawan', password: 'bosku456', jabatan: 'STAFF', catatan: 'Akun palsu untuk latihan' },
  { username: 'budi', password: 'sandibudi77', jabatan: 'PELANGGAN', catatan: 'Akun palsu untuk latihan' },
]

async function siapkanTabelPalsu() {
  await db.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS LabLatihan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      jabatan TEXT NOT NULL,
      catatan TEXT NOT NULL
    )`
  )
  const rows = (await db.$queryRawUnsafe<Array<{ c: number }>>(
    `SELECT COUNT(*) as c FROM LabLatihan`
  )) as Array<{ c: number }>
  if (rows[0]?.c === 0) {
    for (const u of PALSU) {
      await db.$executeRawUnsafe(
        `INSERT INTO LabLatihan (username, password, jabatan, catatan)
         VALUES ('${u.username}', '${u.password}', '${u.jabatan}', '${u.catatan}')`
      )
    }
  }
}

export async function GET() {
  if (process.env.NODE_ENV === 'production')
    return NextResponse.json({ error: 'Lab hanya ada di mode latihan' }, { status: 404 })
  await siapkanTabelPalsu()
  const users = (await db.$queryRawUnsafe<LabUser[]>(`SELECT * FROM LabLatihan`)) as LabUser[]
  return NextResponse.json({ users })
}

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === 'production')
    return NextResponse.json({ error: 'Lab hanya ada di mode latihan' }, { status: 404 })

  const body = await req.json().catch(() => ({}))
  const level = Number(body.level) || 1
  const username = String(body.username ?? '')
  const password = String(body.password ?? '')

  await siapkanTabelPalsu()

  if (level === 1) {
    // ===== LEVEL 1: RENTAN — input ditempel langsung ke kalimat SQL =====
    const sql = `SELECT * FROM LabLatihan WHERE username='${username}' AND password='${password}'`
    let rows: LabUser[]
    try {
      rows = (await db.$queryRawUnsafe<LabUser[]>(sql)) as LabUser[]
    } catch {
      return NextResponse.json({
        ok: false,
        level,
        sql,
        error: true,
        pesan: 'SQL-nya error! Payload kamu merusak struktur kalimat SQL — ini juga bagian dari belajar.',
      })
    }
    if (rows.length > 0) {
      return NextResponse.json({
        ok: true,
        level,
        sql,
        masukSebagai: rows.map((r) => `${r.username} (${r.jabatan})`),
        pesan:
          rows.length > 1
            ? 'BERHASIL BOBOL! Inputmu membuat kondisi "1=1" yang SELALU benar, jadi SEMUA baris balik — web mengira kamu login sah.'
            : 'Login biasa berhasil.',
      })
    }
    return NextResponse.json({
      ok: false,
      level,
      sql,
      pesan: 'Ditolak — tidak ada baris yang cocok. Coba payload serangan.',
    })
  }

  // ===== LEVEL 2: AMAN — query berparameter (input = data murni) =====
  const rows = (await db.$queryRaw<LabUser[]>(
    // @ts-ignore
    `SELECT * FROM LabLatihan WHERE username=${username} AND password=${password}`
  )) as LabUser[]
  return NextResponse.json({
    ok: rows.length > 0,
    level,
    sql: 'SELECT * FROM LabLatihan WHERE username = ? AND password = ?   ← input dikirim TERPISAH sebagai data',
    masukSebagai: rows.map((r) => `${r.username} (${r.jabatan})`),
    pesan:
      rows.length > 0
        ? 'Login biasa berhasil (username + sandi benar).'
        : 'Ditolak. Inputmu hanya dicari sebagai TEKS username yang persis sama — tidak pernah jadi perintah.',
  })
}
