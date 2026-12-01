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

/** Panel Auto-Post FB. Token GitHub tidak pernah dikirim ke browser. */

const FILE_MAP: Record<string, string> = {
  stok: 'stok.json',
  jadwal: 'jadwal.json',
  riwayat: 'riwayat_post.json',
  cookies: 'cookies.json',
  worker_ack: 'worker_ack.json',
}

type GithubPostBody = {
  action?: string
  aktif?: boolean
  enabled?: boolean
  jam_dasar?: string[]
  times?: string[]
  prepare_minutes?: number | string
  trigger_id?: string
  cookies?: string | null
  id?: string
}

export async function GET(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role === 'CUSTOMER') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const cfg = await getGhConfig()
  const file = req.nextUrl.searchParams.get('file')

  if (file) {
    const nama = FILE_MAP[file]
    if (!nama) {
      return NextResponse.json({ error: 'file tidak dikenal' }, { status: 400 })
    }
    if (!cfg) {
      return NextResponse.json(
        { error: 'Token GitHub belum disimpan' },
        { status: 400 },
      )
    }

    try {
      const { text } = await ghGet(cfg, nama)
      let data: unknown = null

      if (text) {
        try {
          data = JSON.parse(text) as unknown
        } catch {
          data = text
        }
      }

      return NextResponse.json({ ok: true, file: nama, data })
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Gagal membaca GitHub',
        },
        { status: 502 },
      )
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
  if (!auth) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (auth.user.role !== 'OWNER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    repo?: string
    branch?: string
    token?: string
  }

  await saveGhConfig({
    repo: body.repo,
    branch: body.branch,
    token: body.token,
  })

  const cfg = await getGhConfig()
  return NextResponse.json({
    ok: true,
    repo: cfg?.repo,
    branch: cfg?.branch,
    tokenSet: !!cfg,
  })
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (auth.user.role !== 'OWNER') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = (await req.json().catch(() => ({}))) as GithubPostBody

  try {
    switch (body.action) {
      case 'test': {
        const cfg = await getGhConfig()
        if (!cfg) {
          return NextResponse.json(
            { ok: false, pesan: 'Token GitHub belum disimpan.' },
            { status: 400 },
          )
        }
        const info = await ghRepoInfo(cfg)
        return NextResponse.json({ ok: info.ok, pesan: info.pesan })
      }

      case 'sync-stok': {
        const result = await syncSemuaStok()
        return NextResponse.json({
          ok: true,
          jumlah: result.jumlah,
          pesan: `${result.jumlah} unit laptop terunggah ke stok.json di GitHub.`,
        })
      }

      case 'picu-bot': {
        const result = await picuJadwalSekarang()
        return NextResponse.json({
          ok: true,
          jadwal: result.jadwal,
          trigger_id: result.jadwal.trigger_id,
          pesan: `Bot lokal dipanggil — jadwal_berikutnya = SEKARANG (${result.jadwal.jadwal_berikutnya} WIB). Bot yang memantau jadwal.json akan membaca pemicu tersebut.`,
        })
      }

      case 'post-sekarang': {
        if (!body.id) {
          return NextResponse.json(
            { error: 'id produk wajib diisi' },
            { status: 400 },
          )
        }

        const result = await postUnitSekarang(body.id)
        return NextResponse.json({
          ok: true,
          jadwal: result.jadwal,
          pesan: `Unit dinaikkan ke puncak stok.json + jadwal = sekarang (${result.jadwal.jadwal_berikutnya} WIB).`,
        })
      }

      case 'sinkron-balik': {
        const result = await sinkronDariGithub()
        return NextResponse.json({
          ok: true,
          dibuat: result.dibuat,
          diperbarui: result.diperbarui,
          pesan: `Sinkron balik selesai: ${result.dibuat} unit baru dibuat, ${result.diperbarui} status diperbarui.`,
        })
      }

      case 'save-jadwal': {
        const times =
          Array.isArray(body.times) && body.times.length > 0
            ? body.times.map(String)
            : undefined
        const jamDasar =
          Array.isArray(body.jam_dasar) && body.jam_dasar.length > 0
            ? body.jam_dasar.map(String)
            : undefined
        const prepareMinutes = Number(body.prepare_minutes ?? 15)

        const jadwal = await simpanJadwal({
          enabled:
            typeof body.enabled === 'boolean' ? body.enabled : undefined,
          aktif: typeof body.aktif === 'boolean' ? body.aktif : undefined,
          times,
          jam_dasar: jamDasar,
          prepare_minutes: Number.isFinite(prepareMinutes)
            ? prepareMinutes
            : 15,
          trigger_id:
            typeof body.trigger_id === 'string'
              ? body.trigger_id
              : String(Date.now()),
          cookies: typeof body.cookies === 'string' ? body.cookies : null,
        })

        return NextResponse.json({
          ok: true,
          jadwal,
          pesan: 'Jadwal tersimpan ke jadwal.json di GitHub.',
        })
      }

      case 'poll': {
        const result = await pollRiwayat()
        return NextResponse.json(result)
      }

      default:
        return NextResponse.json(
          { error: 'action tidak dikenal' },
          { status: 400 },
        )
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi GitHub',
      },
      { status: 502 },
    )
  }
}
