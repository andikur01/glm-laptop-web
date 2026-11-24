import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'

/**
 * KATEGORI DINAMIS — admin (pemilik) & karyawan bisa tambah/hapus.
 * - GET: publik (filter kategori di toko & dasbor ikut daftar ini).
 * - POST { label, key? }: tambah kategori baru (semua angka tim).
 * - DELETE ?key=: hapus kategori (boleh sampai habis semua).
 *   Produk tidak ikut terhapus — hanya chip kategorinya yang hilang.
 */

const bersih = (s: string) => s.trim().slice(0, 40)

function slug(s: string): string {
  return bersih(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export async function GET() {
  const items = await db.category.findMany({ orderBy: { createdAt: 'asc' } })
  return NextResponse.json({ items })
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')) {
    return NextResponse.json({ error: 'Khusus tim toko' }, { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  const label = bersih(String(body.label || ''))
  if (!label) return NextResponse.json({ error: 'Nama kategori wajib' }, { status: 400 })
  const key = slug(String(body.key || '')) || slug(label)
  if (!key) return NextResponse.json({ error: 'Kunci kategori tidak valid' }, { status: 400 })

  const ada = await db.category.findUnique({ where: { key } })
  if (ada) return NextResponse.json({ error: 'Kategori itu sudah ada' }, { status: 409 })
  const item = await db.category.create({ data: { key, label } })
  return NextResponse.json({ ok: true, item })
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || (auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')) {
    return NextResponse.json({ error: 'Khusus tim toko' }, { status: 401 })
  }
  const key = bersih(new URL(req.url).searchParams.get('key') || '')
  if (!key) return NextResponse.json({ error: 'key wajib' }, { status: 400 })
  await db.category.delete({ where: { key } }).catch(() => null)
  return NextResponse.json({ ok: true })
}
