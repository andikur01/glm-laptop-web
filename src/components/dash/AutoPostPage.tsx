'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Github,
  RefreshCw,
  Save,
  Send,
  UploadCloud,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  X,
  Facebook,
  History,
  Loader2,
  Cookie,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/format'

type Jadwal = {
  enabled: boolean
  aktif: boolean
  times: string[]
  jam_dasar: string[]
  prepare_minutes: number
  next_run: string
  jadwal_berikutnya: string
  terakhir_diubah: string
  trigger_id: string
}

type Riwayat = {
  id?: string | number
  waktu?: string
  merek?: string
  judul_post?: string
  harga?: string | number
  status?: string
  jadwal_berikutnya?: string
}

type ApiJadwal = Partial<Jadwal> & {
  enabled?: boolean
  aktif?: boolean
  times?: string[]
  jam_dasar?: string[]
  prepare_minutes?: number
  next_run?: string
  jadwal_berikutnya?: string
  terakhir_diubah?: string
  trigger_id?: string
}

type FileResponse<T> = {
  ok: boolean
  data: T | null
}

const INP =
  'w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]'
const KARTU = 'hairline rounded-2xl bg-[#111111] p-5'
const JUDUL = 'text-sm font-semibold text-[#F5F5F5] flex items-center gap-2'
const BTN =
  'inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm cursor-pointer disabled:opacity-50 disabled:cursor-wait transition-colors'
const JADWAL_DEFAULT: Jadwal = {
  enabled: true,
  aktif: true,
  times: ['05:00', '14:00', '19:30'],
  jam_dasar: ['05:00', '14:00', '19:30'],
  prepare_minutes: 10,
  next_run: '-',
  jadwal_berikutnya: '-',
  terakhir_diubah: '-',
  trigger_id: '',
}
const PREPARE_OPTIONS = [0, 5, 10, 15, 30]
const POLL_LOCK_MS = 20_000
const STRICT_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function normalizeTime(value: unknown): string | null {
  const text = String(value ?? '').trim()
  if (STRICT_TIME_PATTERN.test(text)) return text

  // Membaca nilai jadwal lama HH.MM agar data historis tetap tampil.
  const legacyMatch = /^([01]\d|2[0-3])\.([0-5]\d)$/.exec(text)
  return legacyMatch ? `${legacyMatch[1]}:${legacyMatch[2]}` : null
}

function normalizeTimes(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return values
    .map(normalizeTime)
    .filter((time): time is string => time !== null)
}

function jadwalDariApi(value: ApiJadwal): Jadwal {
  const normalized = normalizeTimes(value.times ?? value.jam_dasar)
  const times = normalized.length ? normalized : JADWAL_DEFAULT.times
  const enabled = value.enabled ?? value.aktif ?? true
  const nextRun = value.next_run ?? value.jadwal_berikutnya ?? '-'
  const originalTimes = normalizeTimes(value.jam_dasar)

  return {
    enabled,
    aktif: value.aktif ?? enabled,
    times,
    jam_dasar: originalTimes.length ? originalTimes : times,
    prepare_minutes: Number.isFinite(Number(value.prepare_minutes))
      ? Number(value.prepare_minutes)
      : JADWAL_DEFAULT.prepare_minutes,
    next_run: nextRun,
    jadwal_berikutnya: value.jadwal_berikutnya ?? nextRun,
    terakhir_diubah: value.terakhir_diubah ?? '-',
    trigger_id: value.trigger_id ?? '',
  }
}

export default function AutoPostPage() {
  const [repo, setRepo] = useState('andikur01/bot-auto-fb')
  const [branch, setBranch] = useState('main')
  const [token, setToken] = useState('')
  const [tokenSet, setTokenSet] = useState(false)
  const [status, setStatus] = useState<{ ok?: boolean; pesan?: string } | null>(
    null,
  )
  const [jadwal, setJadwal] = useState<Jadwal>(JADWAL_DEFAULT)
  const [cookies, setCookies] = useState('')
  const [riwayat, setRiwayat] = useState<Riwayat[]>([])
  const [stokJumlah, setStokJumlah] = useState<number | null>(null)
  const [busy, setBusy] = useState('')
  const [loadingStage, setLoadingStage] = useState('')
  const [botActive, setBotActive] = useState(false)
  const [botTimeout, setBotTimeout] = useState(false)

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastSaveTsRef = useRef(0)
  const lastEditTsRef = useRef(0)
  const editingRef = useRef(false)

  const lockPolling = useCallback(() => {
    editingRef.current = true
    lastEditTsRef.current = Date.now()
  }, [])

  const unlockPolling = useCallback(() => {
    editingRef.current = false
    lastEditTsRef.current = Date.now()
  }, [])

  const isPollingLocked = useCallback(() => {
    return (
      editingRef.current ||
      Date.now() - lastEditTsRef.current < POLL_LOCK_MS ||
      Date.now() - lastSaveTsRef.current < POLL_LOCK_MS
    )
  }, [])

  const muatSemua = useCallback(async () => {
    try {
      const cfg = await api<{
        ok: boolean
        repo: string
        branch: string
        tokenSet: boolean
        jadwal: ApiJadwal | null
      }>('/api/github')

      setRepo(cfg.repo || 'andikur01/bot-auto-fb')
      setBranch(cfg.branch || 'main')
      setTokenSet(!!cfg.tokenSet)

      if (cfg.jadwal && !isPollingLocked()) {
        setJadwal(jadwalDariApi(cfg.jadwal))
      }

      if (cfg.tokenSet) {
        const [historyResult, stockResult, cookiesResult] = await Promise.all([
          api<FileResponse<Riwayat[]>>('/api/github?file=riwayat'),
          api<FileResponse<{ id: string; merek: string }[]>>(
            '/api/github?file=stok',
          ),
          api<FileResponse<unknown>>('/api/github?file=cookies'),
        ])

        setRiwayat(
          Array.isArray(historyResult.data) ? historyResult.data : [],
        )
        setStokJumlah(
          Array.isArray(stockResult.data) ? stockResult.data.length : null,
        )

        if (cookiesResult.data !== null && !isPollingLocked()) {
          if (typeof cookiesResult.data === 'string') {
            try {
              setCookies(
                JSON.stringify(JSON.parse(cookiesResult.data), null, 2),
              )
            } catch {
              setCookies(cookiesResult.data)
            }
          } else {
            setCookies(JSON.stringify(cookiesResult.data, null, 2))
          }
        }
      }
    } catch {
      // Token belum ada atau layanan GitHub sedang offline.
    }
  }, [isPollingLocked])

  useEffect(() => {
    void muatSemua()
    const refreshTimer = setInterval(() => void muatSemua(), 30_000)

    return () => {
      clearInterval(refreshTimer)
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [muatSemua])

  const beginEditing = () => lockPolling()
  const finishEditing = () => unlockPolling()

  const simpanKoneksi = async () => {
    setBusy('simpan')
    try {
      await api('/api/github', {
        method: 'PUT',
        json: { repo, branch, token },
      })
      setTokenSet(true)

      const result = await api<{ ok: boolean; pesan: string }>('/api/github', {
        method: 'POST',
        keepalive: true,
        json: { action: 'test' },
      })

      setStatus({ ok: result.ok, pesan: result.pesan })
      toast.success(
        result.ok
          ? 'Koneksi GitHub berhasil!'
          : 'Koneksi gagal — cek pesan di bawah.',
      )
      setToken('')
      await muatSemua()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Gagal menyimpan koneksi',
      )
    } finally {
      setBusy('')
    }
  }

  const sinkronStok = async () => {
    setBusy('sync')
    try {
      const result = await api<{ ok: boolean; pesan: string }>('/api/github', {
        method: 'POST',
        keepalive: true,
        json: { action: 'sync-stok' },
      })
      toast.success(result.pesan || 'Stok tersinkron ke GitHub.')
      await muatSemua()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Sinkron gagal')
    } finally {
      setBusy('')
    }
  }

  const pollWorkerAck = (triggerId: string): Promise<boolean> =>
    new Promise((resolve) => {
      let attempts = 0
      const maxAttempts = 13
      const interval = setInterval(async () => {
        attempts++
        try {
          const ack = await api<
            FileResponse<{ trigger_id?: string } | string>
          >('/api/github?file=worker_ack')

          if (
            ack.data &&
            typeof ack.data === 'object' &&
            ack.data.trigger_id === triggerId
          ) {
            clearInterval(interval)
            resolve(true)
            return
          }
        } catch {
          // Lanjutkan polling sampai batas percobaan.
        }

        if (attempts >= maxAttempts) {
          clearInterval(interval)
          resolve(false)
        }
      }, 2_000)

      pollRef.current = interval
    })

  const postSekarang = async () => {
    setBusy('dispatch')
    setBotActive(false)
    setBotTimeout(false)
    setLoadingStage('1/3 Menyimpan pemicu ke GitHub...')

    try {
      const result = await api<{
        ok: boolean
        pesan: string
        trigger_id?: string
        jadwal?: Jadwal
      }>('/api/github', {
        method: 'POST',
        keepalive: true,
        json: { action: 'picu-bot' },
      })

      if (result.ok) {
        const triggerId =
          result.trigger_id ??
          result.jadwal?.trigger_id ??
          Date.now().toString()
        setLoadingStage('2/3 Menunggu bot HP membaca jadwal...')

        if (await pollWorkerAck(triggerId)) {
          setBotActive(true)
          toast.success('Bot HP Aktif & Jadwal Tersinkron!')
        } else {
          setBotTimeout(true)
          toast.info('File tersimpan di GitHub. Menunggu siklus cek worker HP.')
        }
      } else {
        toast.error(result.pesan)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Pemicu gagal')
    } finally {
      setBusy('')
      setLoadingStage('')
    }
  }

  const tarikStok = async () => {
    setBusy('tarik')
    try {
      const result = await api<{ ok: boolean; pesan: string }>('/api/github', {
        method: 'POST',
        keepalive: true,
        json: { action: 'sinkron-balik' },
      })
      toast.success(result.pesan || 'Stok tersinkron dari GitHub.')
      await muatSemua()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Tarik stok gagal')
    } finally {
      setBusy('')
    }
  }

  const simpanJadwalCookies = async () => {
    setBusy('jadwal')
    setBotActive(false)
    setBotTimeout(false)
    setLoadingStage('1/3 Menyimpan jadwal & cookies ke GitHub...')
    lastSaveTsRef.current = Date.now()
    lastEditTsRef.current = Date.now()
    editingRef.current = false

    try {
      let cookiesData: string | null = null
      if (cookies.trim()) {
        try {
          JSON.parse(cookies)
          cookiesData = cookies
        } catch {
          toast.error('JSON Cookies FB tidak valid. Perbaiki format JSON.')
          return
        }
      }

      if (
        jadwal.times.length === 0 ||
        jadwal.times.some((time) => !STRICT_TIME_PATTERN.test(time))
      ) {
        toast.error('Setiap jam harus memakai format HH:MM yang valid (00:00–23:59).')
        return
      }

      const triggerId = Date.now().toString()
      const chosenTimes = [...jadwal.times]
      const result = await api<{
        ok: boolean
        jadwal: ApiJadwal
        pesan: string
      }>('/api/github', {
        method: 'POST',
        keepalive: true,
        json: {
          action: 'save-jadwal',
          enabled: jadwal.enabled,
          aktif: jadwal.enabled,
          times: chosenTimes,
          jam_dasar: chosenTimes,
          prepare_minutes: jadwal.prepare_minutes,
          trigger_id: triggerId,
          cookies: cookiesData,
        },
      })

      lastSaveTsRef.current = Date.now()
      lastEditTsRef.current = Date.now()

      if (result.jadwal) {
        const saved = jadwalDariApi({
          ...result.jadwal,
          enabled: result.jadwal.enabled ?? jadwal.enabled,
          aktif: result.jadwal.aktif ?? jadwal.enabled,
          times: result.jadwal.times ?? chosenTimes,
          jam_dasar: result.jadwal.jam_dasar ?? chosenTimes,
          prepare_minutes:
            result.jadwal.prepare_minutes ?? jadwal.prepare_minutes,
          trigger_id: result.jadwal.trigger_id ?? triggerId,
        })

        setJadwal(saved)
        window.dispatchEvent(
          new CustomEvent('glm-jadwal-updated', {
            detail: {
              enabled: saved.enabled,
              aktif: saved.aktif,
              times: saved.times,
              jam_dasar: saved.jam_dasar,
              prepare_minutes: saved.prepare_minutes,
              trigger_id: saved.trigger_id,
            },
          }),
        )
      }

      setLoadingStage('2/3 Menunggu bot HP membaca jadwal...')
      if (await pollWorkerAck(triggerId)) {
        setBotActive(true)
        toast.success('Bot HP Aktif & Jadwal Tersinkron!')
      } else {
        setBotTimeout(true)
        toast.info('File tersimpan di GitHub. Menunggu siklus cek worker HP.')
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Gagal menyimpan jadwal',
      )
    } finally {
      setBusy('')
      setLoadingStage('')
    }
  }

  const ubahJam = (index: number, value: string) => {
    const times = [...jadwal.times]
    times[index] = value.slice(0, 5)
    setJadwal((current) => ({ ...current, times, jam_dasar: times }))
  }

  const hapusJam = (index: number) => {
    const times = jadwal.times.filter((_, currentIndex) => currentIndex !== index)
    setJadwal((current) => ({ ...current, times, jam_dasar: times }))
  }

  const tambahJam = () => {
    const times = [...jadwal.times, '20:00']
    setJadwal((current) => ({ ...current, times, jam_dasar: times }))
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-[#F5F5F5]">
            Auto-Post Facebook Marketplace
          </h2>
          <p className="text-sm text-[#9C9C9C] mt-1">
            Sinkron katalog ↔ GitHub{' '}
            <span className="text-[#C9A96E]">andikur01/bot-auto-fb</span>: stok,
            foto, jadwal posting otomatis, pemicu bot lokal, dan notifikasi
            berhasil post.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void muatSemua()}
          className={`${BTN} border border-white/12 text-[#B3B3B3] hover:text-[#F5F5F5]`}
          title="Segarkan data dari GitHub"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Segarkan
        </button>
      </div>

      <div className={KARTU}>
        <h3 className={JUDUL}>
          <Github className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
          Koneksi GitHub
          {tokenSet && (
            <span className="ml-2 text-[10px] bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 rounded-full px-2 py-0.5">
              token tersimpan (terenkripsi)
            </span>
          )}
        </h3>

        <div className="grid sm:grid-cols-2 gap-3.5 mt-3">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Repository</span>
            <input
              value={repo}
              onChange={(event) => setRepo(event.target.value)}
              className={INP}
              placeholder="andikur01/bot-auto-fb"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Branch</span>
            <input
              value={branch}
              onChange={(event) => setBranch(event.target.value)}
              className={INP}
              placeholder="main"
            />
          </label>
        </div>

        <label className="block mt-3">
          <span className="text-xs text-[#9C9C9C]">Token GitHub (ghp_...)</span>
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className={INP}
            placeholder={
              tokenSet
                ? '•••••••••••••••••••• (sudah tersimpan — kosongkan bila ingin mengganti)'
                : 'ghp_xxxxxxxxxxxxxxxxxxxx'
            }
          />
          <span className="mt-1 block text-[11px] leading-4 text-[#6f6f6f]">
            Token disimpan terenkripsi di server dan tidak pernah ditampilkan
            lagi.
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void simpanKoneksi()}
            disabled={!!busy}
            className={`${BTN} btn-gold text-[#1a1a1a] font-semibold`}
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {busy === 'simpan' ? 'Menyimpan...' : 'Simpan & Uji Koneksi'}
          </button>
          {status && (
            <span
              className={`inline-flex items-center gap-1.5 text-sm ${
                status.ok ? 'text-emerald-300' : 'text-[#ff8a8a]'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <XCircle className="w-4 h-4" aria-hidden="true" />
              )}
              {status.pesan}
            </span>
          )}
        </div>
      </div>

      <div className={KARTU}>
        <h3 className={JUDUL}>
          <UploadCloud className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
          Sinkron Stok &amp; Post Langsung
        </h3>
        <p className="text-[13px] text-[#9C9C9C] mt-2 leading-relaxed">
          Sinkronkan katalog web ke{' '}
          <span className="text-[#C9A96E]">stok.json</span>, unggah foto ke
          folder <span className="text-[#C9A96E]">images/</span>, atau picu bot
          lokal untuk memproses unit.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void sinkronStok()}
            disabled={!!busy || !tokenSet}
            className={`${BTN} btn-gold text-[#1a1a1a] font-semibold`}
          >
            <UploadCloud className="w-4 h-4" aria-hidden="true" />
            {busy === 'sync' ? 'Menyinkronkan...' : 'Sinkronkan Stok Sekarang'}
          </button>
          <button
            type="button"
            onClick={() => void postSekarang()}
            disabled={!!busy || !tokenSet}
            className={`${BTN} border border-[#C9A96E]/40 text-[#C9A96E] hover:bg-[#C9A96E]/10`}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {busy === 'dispatch' ? 'Memanggil...' : 'Panggil Bot Sekarang'}
          </button>
          <button
            type="button"
            onClick={() => void tarikStok()}
            disabled={!!busy || !tokenSet}
            className={`${BTN} border border-white/12 text-[#B3B3B3] hover:text-[#F5F5F5]`}
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            {busy === 'tarik' ? 'Menarik...' : 'Tarik Stok dari GitHub'}
          </button>
          {stokJumlah !== null && (
            <span className="text-xs text-[#8A8A8A]">
              stok.json saat ini:{' '}
              <span className="text-[#C9A96E] font-semibold">
                {stokJumlah} unit
              </span>
            </span>
          )}
        </div>
      </div>

      <div className={KARTU}>
        <h3 className={JUDUL}>
          <Clock className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
          Jadwal Auto-Post, Cookies FB &amp; Anti-Ban
        </h3>

        {botActive && (
          <div className="mt-3 hairline rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-emerald-300">
              Bot HP Aktif &amp; Jadwal Tersinkron!
            </p>
          </div>
        )}

        {botTimeout && (
          <div className="mt-3 hairline rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-300" aria-hidden="true" />
            <p className="text-sm text-amber-300">
              File sudah tersimpan di GitHub. Menunggu siklus cek worker HP.
            </p>
          </div>
        )}

        <div className="mt-4 hairline rounded-xl bg-[#C9A96E]/8 border border-[#C9A96E]/25 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1.5">
          <div>
            <p className="text-[11px] text-[#9C9C9C] uppercase tracking-wider">
              Post berikutnya
            </p>
            <p className="text-lg font-semibold text-[#C9A96E] tabular-nums">
              {jadwal.next_run || '-'}{' '}
              <span className="text-xs text-[#9C9C9C]">WIB</span>
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#9C9C9C] uppercase tracking-wider">
              Status
            </p>
            <p
              className={`text-sm font-semibold ${
                jadwal.enabled ? 'text-emerald-300' : 'text-[#ff8a8a]'
              }`}
            >
              {jadwal.enabled
                ? 'AKTIF — bot posting otomatis'
                : 'MATI — auto-post dinonaktifkan'}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() =>
              setJadwal((current) => ({
                ...current,
                enabled: !current.enabled,
                aktif: !current.enabled,
              }))
            }
            className={`inline-flex items-center gap-2 h-9 px-4 rounded-xl text-sm cursor-pointer border ${
              jadwal.enabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-white/12 text-[#9C9C9C]'
            }`}
          >
            {jadwal.enabled ? (
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4" aria-hidden="true" />
            )}
            {jadwal.enabled
              ? 'Auto-post AKTIF (klik untuk matikan)'
              : 'Auto-post MATI (klik untuk nyalakan)'}
          </button>
        </div>

        <div className="mt-4">
          <p className="text-xs text-[#9C9C9C] mb-2">Jam dasar posting:</p>
          <div className="flex flex-wrap items-center gap-2">
            {jadwal.times.map((jam, index) => (
              <span
                key={`jam-${index}`}
                className="inline-flex items-center gap-1"
              >
                <input
                  type="text"
                  maxLength={5}
                  placeholder="07:30"
                  value={jam}
                  onFocus={beginEditing}
                  onPointerDown={beginEditing}
                  onChange={(event) => {
                    beginEditing()
                    ubahJam(index, event.target.value)
                  }}
                  onBlur={finishEditing}
                  aria-label={`Jam posting ${index + 1}`}
                  aria-invalid={jam.length > 0 && !STRICT_TIME_PATTERN.test(jam)}
                  className="h-9 w-20 rounded-xl bg-white/[0.04] hairline px-3 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50"
                />
                {jadwal.times.length > 1 && (
                  <button
                    type="button"
                    onClick={() => hapusJam(index)}
                    className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                    title="Hapus jam"
                    aria-label={`Hapus jam posting ${jam}`}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
            <button
              type="button"
              onClick={tambahJam}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/12 text-xs text-[#B3B3B3] hover:text-[#F5F5F5] hover:border-white/25 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Tambah Jam
            </button>
          </div>
          {jadwal.times.some(
            (time) => time.length > 0 && !STRICT_TIME_PATTERN.test(time),
          ) && (
            <p className="mt-2 text-xs text-amber-300">
              Gunakan format HH:MM, misalnya 07:30 (00:00 sampai 23:59).
            </p>
          )}
        </div>

        <div className="mt-4">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">
              Persiapan sebelum posting (menit)
            </span>
            <select
              value={jadwal.prepare_minutes}
              onChange={(event) => {
                const prepareMinutes = Number.parseInt(event.target.value, 10)
                setJadwal((current) => ({
                  ...current,
                  prepare_minutes: prepareMinutes,
                }))
              }}
              className="mt-1 h-10 rounded-xl bg-white/[0.04] hairline px-3 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 cursor-pointer"
            >
              {PREPARE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} menit
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4">
          <label className="block">
            <span className="text-xs text-[#9C9C9C] flex items-center gap-1.5">
              <Cookie className="w-3.5 h-3.5" aria-hidden="true" />
              Cookies Akun Facebook (JSON)
            </span>
            <textarea
              value={cookies}
              onFocus={beginEditing}
              onPointerDown={beginEditing}
              onChange={(event) => {
                beginEditing()
                setCookies(event.target.value)
              }}
              onBlur={finishEditing}
              rows={5}
              className="mt-1 w-full rounded-xl bg-white/[0.04] hairline px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] font-mono resize-y"
              placeholder='{"c_user": "...", "xs": "...", "datr": "..."}'
            />
            <span className="mt-1 block text-[11px] leading-4 text-[#6f6f6f]">
              Tempelkan JSON cookies FB. Cookies yang tersimpan dimuat dari
              cookies.json di GitHub.
            </span>
          </label>
        </div>

        {jadwal.terakhir_diubah && jadwal.terakhir_diubah !== '-' && (
          <p className="text-[11px] text-[#6f6f6f] mt-3">
            Terakhir diubah: {jadwal.terakhir_diubah} WIB
          </p>
        )}

        <div className="mt-4">
          <button
            type="button"
            onClick={() => void simpanJadwalCookies()}
            disabled={!!busy || !tokenSet}
            className={`${BTN} btn-gold text-[#1a1a1a] font-semibold w-full sm:w-auto`}
          >
            {busy === 'jadwal' || busy === 'dispatch' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                {loadingStage || 'Memproses...'}
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                Simpan Jadwal, Cookies &amp; Sinkron ke Bot
              </>
            )}
          </button>
        </div>
      </div>

      <div className={KARTU}>
        <h3 className={JUDUL}>
          <History className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
          Riwayat Berhasil Post ke Facebook
        </h3>
        <p className="text-[13px] text-[#9C9C9C] mt-2">
          Riwayat dibaca dari riwayat_post.json. Post baru akan tampil di sini
          setelah data diperbarui.
        </p>

        {riwayat.length === 0 ? (
          <p className="text-sm text-[#8A8A8A] mt-4">
            Belum ada riwayat posting. Bot menulis file ini setelah berhasil
            post.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {riwayat.map((entry, index) => (
              <li
                key={String(entry.id ?? `${entry.waktu ?? 'riwayat'}-${index}`)}
                className="hairline rounded-xl bg-white/[0.03] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1"
              >
                <Facebook
                  className="w-4 h-4 text-[#4d8bff]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm text-[#F5F5F5] truncate">
                    {entry.merek || entry.judul_post || '-'}
                  </p>
                  <p className="text-[11px] text-[#8A8A8A]">
                    {entry.waktu || '-'} WIB · tayang: “
                    {entry.judul_post || '-'}”
                  </p>
                </div>
                <span className="text-[10px] bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 rounded-full px-2 py-0.5">
                  berhasil
                </span>
                {entry.jadwal_berikutnya && (
                  <span className="text-[11px] text-[#C9A96E] ml-auto tabular-nums">
                    post berikutnya: {entry.jadwal_berikutnya} WIB
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
