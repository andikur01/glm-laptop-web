import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'
import {
  getGhConfig,
  saveGhConfig,
  ghGet,
  ghRepoInfo,
  syncSemuaStok,
  pollRiwayat,
  simpanJadwal,
  bacaJadwal,
  picuJadwalSekarang,
  postUnitSekarang,
  sinkronDariGithub,
} from '@/lib/github'

/** Panel Auto-Post FB (dashboard admin). Token GitHub tidak pernah dikirim ke browser. */

const FILE_MAP: Record<string, string> = { stok: 'stok.json', jadwal: 'jadwal.json', riwayat: 'riwayat_post.json' }

export async function GET(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role === 'CUSTOMER') return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const cfg = await getGhConfig()
  const file = req.nextUrl.searchParams.get('file')
  if (file) {
    const nama = FILE_MAP[file]
    if (!nama) return NextResponse.json({ error: 'file tidak dikenal' }, { status: 400 })
    if (!cfg) return NextResponse.json({ error: 'Token GitHub belum disimpan' }, { status: 400 })
    try {
      const { text } = await ghGet(cfg, nama)
      return NextResponse.json({ ok: true, file: nama, data: text ? JSON.parse(text) : null })
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : 'Gagal membaca GitHub' }, { status: 502 })
    }
  }

  let jadwal: Awaited<ReturnType<typeof bacaJadwal>> = null
  if (cfg) {
    try {
      jadwal = await bacaJadwal()
    } catch {
      jadwal = null
    }
  }
  return NextResponse.json({
    ok: true,
    configured: !!cfg,
    repo: cfg?.repo || 'andikur01/bot-auto-fb',
    branch: cfg?.branch || 'main',
    tokenSet: !!cfg,
    jadwal,
  })
}

export async function PUT(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER') return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const body = (await req.json().catch(() => ({}))) as { repo?: string; branch?: string; token?: string }
  await saveGhConfig({
    repo: body.repo,
    branch: body.branch,
    token: body.token, // kosong → token lama dipertahankan
  })
  const cfg = await getGhConfig()
  return NextResponse.json({ ok: true, repo: cfg?.repo, branch: cfg?.branch, tokenSet: !!cfg })
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (auth.user.role !== 'OWNER') return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const body = (await req.json().catch(() => ({}))) as {
    action?: string
    aktif?: boolean
    jam_dasar?: string[]
    id?: string
  }

  try {
    switch (body.action) {
      case 'test': {
        const cfg = await getGhConfig()
        if (!cfg) return NextResponse.json({ ok: false, pesan: 'Token GitHub belum disimpan.' }, { status: 400 })
        const info = await ghRepoInfo(cfg)
        return NextResponse.json({ ok: info.ok, pesan: info.pesan })
      }
      case 'sync-stok': {
        const r = await syncSemuaStok()
        return NextResponse.json({ ok: true, jumlah: r.jumlah, pesan: `${r.jumlah} unit laptop terunggah ke stok.json di GitHub.` })
      }
      case 'picu-bot': {
        const r = await picuJadwalSekarang()
        return NextResponse.json({
          ok: true,
          jadwal: r.jadwal,
          pesan: `Bot lokal dipanggil — jadwal_berikutnya = SEKARANG (${r.jadwal.jadwal_berikutnya} WIB). Bot yang memantau jadwal.json tiap 2 menit akan langsung posting.`,
        })
      }
      case 'post-sekarang': {
        if (!body.id) return NextResponse.json({ error: 'id produk wajib diisi' }, { status: 400 })
        const r = await postUnitSekarang(body.id)
        return NextResponse.json({
          ok: true,
          jadwal: r.jadwal,
          pesan: `Unit dinaikkan ke puncak stok.json + jadwal = sekarang (${r.jadwal.jadwal_berikutnya} WIB) — bot lokal memposting ≤2 menit.`,
        })
      }
      case 'sinkron-balik': {
        const r = await sinkronDariGithub()
        return NextResponse.json({
          ok: true,
          dibuat: r.dibuat,
          diperbarui: r.diperbarui,
          pesan: `Sinkron balik selesai: ${r.dibuat} unit baru dibuat, ${r.diperbarui} status diperbarui.`,
        })
      }
      case 'save-jadwal': {
        const b = body as Record<string, unknown>
        const rawTimes = Array.isArray(b.times) && b.times.length > 0
          ? b.times.map(String)
          : Array.isArray(b.jam_dasar) && b.jam_dasar.length > 0
            ? b.jam_dasar.map(String)
            : undefined
        const jadwal = await simpanJadwal({
          aktif: typeof b.enabled === 'boolean' ? b.enabled : typeof b.aktif === 'boolean' ? b.aktif : true,
          jam_dasar: rawTimes,
          prepare_minutes: typeof b.prepare_minutes === 'number' ? b.prepare_minutes : Number(b.prepare_minutes || 15),
          trigger_id: typeof b.trigger_id === 'string' ? b.trigger_id : String(Date.now()),
        })
        return NextResponse.json({ ok: true, jadwal, pesan: 'Jadwal tersimpan ke jadwal.json di GitHub.' })
      }
      case 'poll': {
        const r = await pollRiwayat()
        return NextResponse.json(r)
      }
      default:
        return NextResponse.json({ error: 'action tidak dikenal' }, { status: 400 })
    }
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Gagal menghubungi GitHub' }, { status: 502 })
  }
}
