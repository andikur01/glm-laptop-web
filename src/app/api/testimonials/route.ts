import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { logActivity } from '@/lib/activity'
import { deviceLabel, clientIp } from '@/lib/ua'

/** Normalisasi ringan: huruf kecil + leetspeak (0→o, 1→i, 3→e, 4→a, 5→s, @→a). */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/[*_~.]+/g, ' ')
}

/** Kata-kata kasar — dipakai dengan batas kata supaya "mati"/"aktivitas" tidak ikut kena. */
const BAD_WORDS = [
  // Indonesia
  'anjing', 'bangsat', 'bajingan', 'asu', 'tai', 'tolol', 'goblok', 'goblog',
  'bego', 'idiot', 'kampret', 'sialan', 'memek', 'kontol', 'jembut', 'pepek',
  'ngentot', 'bugil', 'setan', 'iblis', 'babi', 'monyet', 'gay', 'lesbi',
  // Inggris
  'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'cunt', 'bastard', 'slut',
]

const BAD_RE = new RegExp(
  `(^|[^a-z])(${BAD_WORDS.map((w) => w.replace(/[a-z]/g, '$&')).join('|')})([^a-z]|$)`,
  'i'
)

export function containsBadWords(text: string): boolean {
  return BAD_RE.test(normalize(text))
}

export async function GET(req: NextRequest) {
  // default & ?all=1 → ulasan pelanggan (review); ?kind=chat → pesan resmi tim toko;
  // ?kind=semua → semua pesan (halaman Chat Pelanggan). Batas aman 200.
  const params = new URL(req.url).searchParams
  const all = params.get('all') === '1'
  const kindParam = params.get('kind')
  const kind = kindParam === 'chat' ? 'chat' : kindParam === 'semua' ? undefined : 'review'
  const items = await db.testimonial.findMany({
    where: { shown: true, ...(kind ? { kind } : {}) },
    orderBy: { createdAt: 'desc' },
    take: all ? 200 : 20,
  })
  return NextResponse.json({ items })
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth)
    return NextResponse.json({ error: 'Masuk dulu ya untuk menulis testimoni' }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const text = String(body.text || '').trim()
  const kind = body.kind === 'chat' ? 'chat' : 'review'

  // RUANG OBROLAN KHUSUS TIM TOKO: pesan chat resmi hanya dari pemilik/admin.
  // Pelanggan tetap bisa menulis ulasan bintang (kind 'review') lewat form testimoni.
  if (kind === 'chat' && auth.user.role !== 'OWNER' && auth.user.role !== 'STAFF')
    return NextResponse.json(
      { error: 'Ruang obrolan khusus tim toko — pesan resmi hanya dari pemilik & admin.' },
      { status: 403 }
    )

  const rating = kind === 'chat' ? 0 : Math.min(5, Math.max(1, parseInt(body.rating, 10) || 5))
  if (text.length < 10)
    return NextResponse.json({ error: 'Ulasan minimal 10 karakter' }, { status: 400 })

  const ua = deviceLabel(req.headers.get('user-agent'))
  const ip = clientIp(req)

  // anti spam: satu testimoni per menit per akun
  const last = await db.testimonial.findFirst({
    where: { name: auth.user.name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: { id: true },
  })
  if (last)
    return NextResponse.json(
      { error: 'Sabar sebentar — kirim satu testimoni dulu, tunggu 1 menit.' },
      { status: 429 }
    )

  // MODERASI OTOMATIS: komentar kasar langsung ditolak (tidak pernah tampil),
  // pelakunya tercatat lengkap dengan username, merek perangkat, dan IP asli.
  if (containsBadWords(text)) {
    await logActivity({
      userId: auth.user.id,
      actor: auth.user.name,
      action: 'TESTIMONI_TOLAK',
      detail: `Komentar buruk diblokir otomatis oleh sistem — ${ua} · IP ${ip} · username ${auth.user.username || '-'} · email ${auth.user.email}`,
    }).catch(() => {})
    return NextResponse.json(
      {
        error:
          'Komentar kamu berisi kata-kata kasar dan otomatis dihapus sistem. Tulis ulasan dengan bahasa yang sopan ya.',
      },
      { status: 422 }
    )
  }

  const item = await db.testimonial.create({
    data: {
      kind,
      name: auth.user.name.slice(0, 60),
      city: auth.user.username ? `@${auth.user.username}` : 'Pelanggan GLM',
      text: text.slice(0, 400),
      rating,
    },
  })
  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'TESTIMONI',
    detail:
      kind === 'chat'
        ? `Kirim pesan resmi tim toko di mading — ${ua} · IP ${ip}`
        : `Menulis testimoni (${rating} bintang) — ${ua} · IP ${ip}`,
  })
  return NextResponse.json({ ok: true, item })
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER')
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })
  await db.testimonial.delete({ where: { id } }).catch(() => {})
  return NextResponse.json({ ok: true })
}
