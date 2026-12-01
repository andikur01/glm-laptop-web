import { useEffect, useState, useRef } from 'react'
import {
  Github, RefreshCw, Save, Send, UploadCloud, Clock, CheckCircle2, XCircle,
  Plus, X, Facebook, History, Loader2, Cookie,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/format'

/**
 * PANEL AUTO-POST FB (dashboard admin / OWNER):
 * - Koneksi GitHub (repo andikur01/bot-auto-fb, branch main, token ghp_...).
 * - "Sinkronkan Stok Sekarang" → seluruh katalog web diunggah ke stok.json (+ foto ke images/).
 * - "Panggil Bot Sekarang" → jadwal_berikutnya = sekarang; BOT LOKAL (pantau jadwal.json tiap 2 menit) langsung posting.
 * - Panel "Jadwal Auto-Post, Cookies FB & Anti-Ban" → baca/tulis jadwal.json & cookies.json.
 * - Riwayat post dari riwayat_post.json (toast hijau "Berhasil Post" dikirim DashApp tiap 30 detik).
 */

type Jadwal = {
  enabled: boolean
  aktif?: boolean
  times: string[]
  jam_dasar?: string[]
  prepare_minutes: number
  next_run: string
  jadwal_berikutnya?: string
  terakhir_diubah?: string
  trigger_id?: string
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

const INP =
  'w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]'
const KARTU = 'hairline rounded-2xl bg-[#111111] p-5'
const JUDUL = 'text-sm font-semibold text-[#F5F5F5] flex items-center gap-2'
const BTN = 'inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm cursor-pointer disabled:opacity-50 disabled:cursor-wait transition-colors'

const JADWAL_DEFAULT: Jadwal = {
  enabled: true,
  times: ['05:00', '14:00', '19:30'],
  prepare_minutes: 10,
  next_run: '-',
  trigger_id: '',
  terakhir_diubah: '-',
}

const PREPARE_OPTIONS = [0, 5, 10, 15, 30]

export default function AutoPostPage() {
  const [repo, setRepo] = useState('andikur01/bot-auto-fb')
  const [branch, setBranch] = useState('main')
  const [token, setToken] = useState('')
  const [tokenSet, setTokenSet] = useState(false)
  const [status, setStatus] = useState<{ ok?: boolean; pesan?: string } | null>(null)
  const [jadwal, setJadwal] = useState<Jadwal>(JADWAL_DEFAULT)
  const [cookies, setCookies] = useState('')
  const [riwayat, setRiwayat] = useState<Riwayat[]>([])
  const [stokJumlah, setStokJumlah] = useState<number | null>(null)
  const [busy, setBusy] = useState('')
  const [loadingStage, setLoadingStage] = useState('')
  const [botActive, setBotActive] = useState(false)
  const [botTimeout, setBotTimeout] = useState(false)
  const pollRef = useRef<NodeJS.Timeout | null>(null)
  const lastSaveTsRef = useRef<number>(0)

  const muatSemua = async () => {
    try {
      const cfg = await api<{ ok: boolean; repo: string; branch: string; tokenSet: boolean; jadwal: Jadwal | null }>('/api/github')
      setRepo(cfg.repo || 'andikur01/bot-auto-fb')
      setBranch(cfg.branch || 'main')
      setTokenSet(!!cfg.tokenSet)
      if (cfg.jadwal && Date.now() - lastSaveTsRef.current > 20000) {
        setJadwal({
          ...JADWAL_DEFAULT,
          ...cfg.jadwal,
          enabled: cfg.jadwal.enabled ?? cfg.jadwal.aktif ?? true,
          times: (cfg.jadwal.times ?? cfg.jadwal.jam_dasar ?? JADWAL_DEFAULT.times).map((t: string) => String(t).replace(':', '.')),
          prepare_minutes: cfg.jadwal.prepare_minutes ?? 10,
          next_run: cfg.jadwal.next_run ?? cfg.jadwal.jadwal_berikutnya ?? '-',
          trigger_id: cfg.jadwal.trigger_id ?? '',
        })
      }
      if (cfg.tokenSet) {
        const [rw, st, ck] = await Promise.all([
          api<{ ok: boolean; data: Riwayat[] | null }>('/api/github?file=riwayat'),
          api<{ ok: boolean; data: { id: string; merek: string }[] | null }>('/api/github?file=stok'),
          api<{ ok: boolean; data: string | null }>('/api/github?file=cookies'),
        ])
        setRiwayat(Array.isArray(rw.data) ? rw.data : [])
        setStokJumlah(Array.isArray(st.data) ? st.data.length : null)
        if (ck.data) {
          try {
            const parsed = JSON.parse(ck.data)
            setCookies(JSON.stringify(parsed, null, 2))
          } catch {
            setCookies(ck.data)
          }
        }
      }
    } catch {
      // token belum ada / offline — panel tetap tampil
    }
  }

  useEffect(() => {
    muatSemua()
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const simpanKoneksi = async () => {
    setBusy('simpan')
    try {
      await api('/api/github', { method: 'PUT', json: { repo, branch, token } })
      setTokenSet(true)
      const t = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', keepalive: true, json: { action: 'test' } })
      setStatus({ ok: t.ok, pesan: t.pesan })
      toast.success(t.ok ? 'Koneksi GitHub berhasil!' : 'Koneksi gagal — cek pesan di bawah.')
      setToken('')
      await muatSemua()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan koneksi')
    }
    setBusy('')
  }

  const sinkronStok = async () => {
    setBusy('sync')
    try {
      const r = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', keepalive: true, json: { action: 'sync-stok' } })
      toast.success(r.pesan || 'Stok tersinkron ke GitHub.')
      await muatSemua()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sinkron gagal')
    }
    setBusy('')
  }

  const postSekarang = async () => {
    setBusy('dispatch')
    setBotActive(false)
    setBotTimeout(false)
    setLoadingStage('1/3 Menyimpan jadwal & cookies ke GitHub...')
    try {
      const r = await api<{ ok: boolean; pesan: string; trigger_id?: string }>('/api/github', { method: 'POST', keepalive: true, json: { action: 'picu-bot' } })
      if (r.ok) {
        const triggerId = r.trigger_id || Date.now().toString()
        setLoadingStage('2/3 Menunggu bot HP membaca jadwal & hidup...')
        const ack = await pollWorkerAck(triggerId)
        if (ack) {
          setBotActive(true)
          toast.success('Bot HP Aktif & Jadwal Tersinkron!')
        } else {
          setBotTimeout(true)
          toast.info('File tersimpan di GitHub. Menunggu siklus cek worker HP.')
        }
      } else {
        toast.error(r.pesan)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Pemicu gagal')
    }
    setBusy('')
    setLoadingStage('')
  }

  const tarikStok = async () => {
    setBusy('tarik')
    try {
      const r = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', keepalive: true, json: { action: 'sinkron-balik' } })
      toast.success(r.pesan || 'Stok tersinkron dari GitHub.')
      await muatSemua()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tarik stok gagal')
    }
    setBusy('')
  }

  const pollWorkerAck = (triggerId: string): Promise<boolean> => {
    return new Promise((resolve) => {
      let attempts = 0
      const maxAttempts = 13 // 25 detik / 2 detik
      const interval = setInterval(async () => {
        attempts++
        try {
          const ack = await api<{ ok: boolean; data: { trigger_id?: string } | null }>('/api/github?file=worker_ack')
          if (ack.data && ack.data.trigger_id === triggerId) {
            clearInterval(interval)
            resolve(true)
          } else if (attempts >= maxAttempts) {
            clearInterval(interval)
            resolve(false)
          }
        } catch {
          if (attempts >= maxAttempts) {
            clearInterval(interval)
            resolve(false)
          }
        }
      }, 2000)
      pollRef.current = interval
    })
  }

  const simpanJadwalCookies = async () => {
    setBusy('jadwal')
    setBotActive(false)
    setBotTimeout(false)
    setLoadingStage('1/3 Menyimpan jadwal & cookies ke GitHub...')
    try {
      let cookiesValid = false
      let cookiesData = ''
      if (cookies.trim()) {
        try {
          JSON.parse(cookies)
          cookiesValid = true
          cookiesData = cookies
        } catch {
          toast.error('JSON Cookies FB tidak valid. Perbaiki format JSON.')
          setBusy('')
          setLoadingStage('')
          return
        }
      }

      const triggerId = Date.now().toString()
      const r = await api<{ ok: boolean; jadwal: Jadwal; pesan: string }>('/api/github', {
        method: 'POST', keepalive: true,
        json: {
          action: 'save-jadwal',
          enabled: jadwal.enabled,
          times: jadwal.times,
          prepare_minutes: jadwal.prepare_minutes,
          trigger_id: triggerId,
          cookies: cookiesValid ? cookiesData : null,
        },
      })
      
      if (r.jadwal) {
        lastSaveTsRef.current = Date.now()
        const rawT = r.jadwal.times ?? r.jadwal.jam_dasar ?? jadwal.times
        const normT = Array.isArray(rawT) && rawT.length > 0
          ? rawT.map((t: string) => String(t).replace(':', '.'))
          : jadwal.times
        const nextEnabled = r.jadwal.enabled ?? r.jadwal.aktif ?? jadwal.enabled
        const nextPrep = Number(r.jadwal.prepare_minutes ?? jadwal.prepare_minutes ?? 10)
        const nextRunStr = r.jadwal.next_run ?? r.jadwal.jadwal_berikutnya ?? jadwal.next_run
        setJadwal((prev) => ({
          ...prev,
          ...r.jadwal,
          enabled: nextEnabled,
          times: normT,
          prepare_minutes: nextPrep,
          next_run: nextRunStr,
          trigger_id: triggerId,
        }))
        window.dispatchEvent(
          new CustomEvent('glm-jadwal-updated', {
            detail: { enabled: nextEnabled, times: normT, prepare_minutes: nextPrep },
          })
        )
      }

      setLoadingStage('2/3 Menunggu bot HP membaca jadwal & hidup...')
      const ack = await pollWorkerAck(triggerId)
      if (ack) {
        setBotActive(true)
        toast.success('Bot HP Aktif & Jadwal Tersinkron!')
      } else {
        setBotTimeout(true)
        toast.info('File tersimpan di GitHub. Menunggu siklus cek worker HP.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan jadwal')
    }
    setBusy('')
    setLoadingStage('')
  }

  const ubahJam = (idx: number, nilai: string) => {
    const times = [...jadwal.times]
    times[idx] = nilai
    setJadwal({ ...jadwal, times })
  }
  const hapusJam = (idx: number) => {
    setJadwal({ ...jadwal, times: jadwal.times.filter((_, i) => i !== idx) })
  }
  const tambahJam = () => {
    setJadwal({ ...jadwal, times: [...jadwal.times, '20:00'] })
  }

  return (
    <div className="space-y-5">
      {/* ===== HEADER ===== */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-[#F5F5F5]">Auto-Post Facebook Marketplace</h2>
          <p className="text-sm text-[#9C9C9C] mt-1">
            Sinkron katalog ↔ GitHub <span className="text-[#C9A96E]">andikur01/bot-auto-fb</span>: stok, foto, jadwal posting otomatis,
            pemicu <span className="text-[#C9A96E]">bot lokal</span> (memantau jadwal.json tiap 2 menit), dan notifikasi berhasil post —
            semua otomatis, tanpa GitHub Actions.
          </p>
        </div>
        <button type="button" onClick={muatSemua} className={`${BTN} border border-white/12 text-[#B3B3B3] hover:text-[#F5F5F5]`} title="Segarkan data dari GitHub">
          <RefreshCw className="w-4 h-4" aria-hidden="true" /> Segarkan
        </button>
      </div>

      {/* ===== 1. KONEKSI GITHUB ===== */}
      <div className={KARTU}>
        <h3 className={JUDUL}>
          <Github className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" /> Koneksi GitHub
          {tokenSet && (
            <span className="ml-2 text-[10px] bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 rounded-full px-2 py-0.5">
              token tersimpan (terenkripsi)
            </span>
          )}
        </h3>
        <div className="grid sm:grid-cols-2 gap-3.5 mt-3">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Repository</span>
            <input value={repo} onChange={(e) => setRepo(e.target.value)} className={INP} placeholder="andikur01/bot-auto-fb" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Branch</span>
            <input value={branch} onChange={(e) => setBranch(e.target.value)} className={INP} placeholder="main" />
          </label>
        </div>
        <label className="block mt-3">
          <span className="text-xs text-[#9C9C9C]">Token GitHub (ghp_...)</span>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className={INP}
            placeholder={tokenSet ? '•••••••••••••••••••• (sudah tersimpan — kosongkan bila ingin mengganti)' : 'ghp_xxxxxxxxxxxxxxxxxxxx'}
          />
          <span className="mt-1 block text-[11px] leading-4 text-[#6f6f6f]">
            Token disimpan terenkripsi di server &amp; tidak pernah tampil lagi. Butuh izin: repo (push) + actions:write.
          </span>
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={simpanKoneksi} disabled={!!busy} className={`${BTN} btn-gold text-[#1a1a1a] font-semibold`}>
            <Save className="w-4 h-4" aria-hidden="true" /> {busy === 'simpan' ? 'Menyimpan...' : 'Simpan & Uji Koneksi'}
          </button>
          {status && (
            <span className={`inline-flex items-center gap-1.5 text-sm ${status.ok ? 'text-emerald-300' : 'text-[#ff8a8a]'}`}>
              {status.ok ? <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> : <XCircle className="w-4 h-4" aria-hidden="true" />}
              {status.pesan}
            </span>
          )}
        </div>
      </div>

      {/* ===== 2. SINKRON & POST SEKARANG ===== */}
      <div className={KARTU}>
        <h3 className={JUDUL}>
          <UploadCloud className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" /> Sinkron Stok &amp; Post Langsung
        </h3>
        <p className="text-[13px] text-[#9C9C9C] mt-2 leading-relaxed">
          Mengunggah <span className="text-[#F5F5F5]">seluruh</span> laptop di katalog ke{' '}
          <span className="text-[#C9A96E] font-mono">stok.json</span> — foto lokal/base64 diunggah dulu ke folder{' '}
          <span className="text-[#C9A96E] font-mono">images/</span>. Laptop baru yang ditambahkan langsung dinaikkan ke{' '}
          <span className="text-[#F5F5F5]">puncak stok.json</span> + <span className="text-[#F5F5F5]">jadwal_berikutnya = sekarang</span>,
          jadi <span className="text-[#F5F5F5]">bot lokal</span> yang memantau jadwal.json tiap 2 menit mempostingnya saat itu juga
          (tanpa GitHub Actions). Sebaliknya, tiap dasbor dibuka/di-refresh (&amp; tiap 30 detik) web menarik ulang stok.json &amp;
          gambar dari folder images/ di GitHub — sinkron dua arah.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={sinkronStok} disabled={!!busy || !tokenSet} className={`${BTN} btn-gold text-[#1a1a1a] font-semibold`}>
            <UploadCloud className="w-4 h-4" aria-hidden="true" /> {busy === 'sync' ? 'Menyinkronkan...' : 'Sinkronkan Stok Sekarang'}
          </button>
          <button type="button" onClick={postSekarang} disabled={!!busy || !tokenSet} className={`${BTN} border border-[#C9A96E]/40 text-[#C9A96E] hover:bg-[#C9A96E]/10`}>
            <Send className="w-4 h-4" aria-hidden="true" /> {busy === 'dispatch' ? 'Memanggil...' : 'Panggil Bot Sekarang (jadwal = sekarang)'}
          </button>
          <button type="button" onClick={tarikStok} disabled={!!busy || !tokenSet} className={`${BTN} border border-white/12 text-[#B3B3B3] hover:text-[#F5F5F5]`}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" /> {busy === 'tarik' ? 'Menarik...' : 'Tarik Stok dari GitHub'}
          </button>
          {stokJumlah !== null && (
            <span className="text-xs text-[#8A8A8A]">
              stok.json saat ini: <span className="text-[#C9A96E] font-semibold">{stokJumlah} unit</span>
            </span>
          )}
        </div>
      </div>

      {/* ===== 3. JADWAL AUTO-POST, COOKIES FB & ANTI-BAN ===== */}
      <div className={KARTU}>
        <h3 className={JUDUL}>
          <Clock className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" /> Jadwal Auto-Post, Cookies FB &amp; Anti-Ban
        </h3>
        
        {/* Status Banner */}
        {botActive && (
          <div className="mt-3 hairline rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-emerald-300">Bot HP Aktif &amp; Jadwal Tersinkron!</p>
          </div>
        )}
        {botTimeout && (
          <div className="mt-3 hairline rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-300" aria-hidden="true" />
            <p className="text-sm text-amber-300">File sudah tersimpan di GitHub. Menunggu siklus cek worker HP.</p>
          </div>
        )}

        <div className="mt-4 hairline rounded-xl bg-[#C9A96E]/8 border border-[#C9A96E]/25 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1.5">
          <div>
            <p className="text-[11px] text-[#9C9C9C] uppercase tracking-wider">Post berikutnya</p>
            <p className="text-lg font-semibold text-[#C9A96E] tabular-nums">{jadwal.next_run || '-'} <span className="text-xs text-[#9C9C9C]">WIB</span></p>
          </div>
          <div>
            <p className="text-[11px] text-[#9C9C9C] uppercase tracking-wider">Status</p>
            <p className={`text-sm font-semibold ${jadwal.enabled ? 'text-emerald-300' : 'text-[#ff8a8a]'}`}>
              {jadwal.enabled ? 'AKTIF — bot posting otomatis' : 'MATI — auto-post dinonaktifkan'}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setJadwal({ ...jadwal, enabled: !jadwal.enabled })}
            className={`inline-flex items-center gap-2 h-9 px-4 rounded-xl text-sm cursor-pointer border ${
              jadwal.enabled ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-white/12 text-[#9C9C9C]'
            }`}
          >
            {jadwal.enabled ? <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> : <XCircle className="w-4 h-4" aria-hidden="true" />}
            {jadwal.enabled ? 'Auto-post AKTIF (klik untuk matikan)' : 'Auto-post MATI (klik untuk nyalakan)'}
          </button>
        </div>

        {/* Jam Dasar & Persiapan */}
        <div className="mt-4">
          <p className="text-xs text-[#9C9C9C] mb-2">Jam dasar posting:</p>
          <div className="flex flex-wrap items-center gap-2">
            {jadwal.times.map((jam, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <input
                  type="time"
                  value={jam}
                  onChange={(e) => ubahJam(i, e.target.value)}
                  className="h-9 rounded-xl bg-white/[0.04] hairline px-3 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50"
                />
                {jadwal.times.length > 1 && (
                  <button
                    type="button"
                    onClick={() => hapusJam(i)}
                    className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                    title="Hapus jam"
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
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Tambah Jam
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Persiapan sebelum posting (menit)</span>
            <select
              value={jadwal.prepare_minutes}
              onChange={(e) => setJadwal({ ...jadwal, prepare_minutes: parseInt(e.target.value, 10) })}
              className="mt-1 h-10 rounded-xl bg-white/[0.04] hairline px-3 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 cursor-pointer"
            >
              {PREPARE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt} menit</option>
              ))}
            </select>
          </label>
        </div>

        {/* Cookies FB */}
        <div className="mt-4">
          <label className="block">
            <span className="text-xs text-[#9C9C9C] flex items-center gap-1.5">
              <Cookie className="w-3.5 h-3.5" aria-hidden="true" /> Cookies Akun Facebook (JSON)
            </span>
            <textarea
              value={cookies}
              onChange={(e) => setCookies(e.target.value)}
              rows={5}
              className="mt-1 w-full rounded-xl bg-white/[0.04] hairline px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] font-mono resize-y"
              placeholder='{"c_user": "...", "xs": "...", "datr": "..."}'
            />
            <span className="mt-1 block text-[11px] leading-4 text-[#6f6f6f]">
              Tempelkan JSON cookies FB di sini. Otomatis dimuat dari cookies.json di GitHub jika ada.
            </span>
          </label>
        </div>

        {jadwal.terakhir_diubah && jadwal.terakhir_diubah !== '-' && (
          <p className="text-[11px] text-[#6f6f6f] mt-3">Terakhir diubah: {jadwal.terakhir_diubah} WIB</p>
        )}

        {/* Tombol Simpan Gabungan */}
        <div className="mt-4">
          <button
            type="button"
            onClick={simpanJadwalCookies}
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
                <Save className="w-4 h-4" aria-hidden="true" /> Simpan Jadwal, Cookies &amp; Sinkron ke Bot
              </>
            )}
          </button>
        </div>
      </div>

      {/* ===== 4. RIWAYAT POST ===== */}
      <div className={KARTU}>
        <h3 className={JUDUL}>
          <History className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" /> Riwayat Berhasil Post ke Facebook
        </h3>
        <p className="text-[13px] text-[#9C9C9C] mt-2">
          Dibaca otomatis dari <span className="text-[#C9A96E] font-mono">riwayat_post.json</span> tiap kali dasbor dibuka &amp; tiap 30
          detik. Post baru → toast hijau + kartu laptop jadi <span className="text-emerald-300">&quot;Sudah Diposting&quot;</span> di Katalog.
        </p>
        {riwayat.length === 0 ? (
          <p className="text-sm text-[#8A8A8A] mt-4">Belum ada riwayat posting. Bot menulis file ini setiap kali berhasil post.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {riwayat.map((e, i) => (
              <li key={String(e.id) || i} className="hairline rounded-xl bg-white/[0.03] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <Facebook className="w-4 h-4 text-[#4d8bff]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm text-[#F5F5F5] truncate">{e.merek || e.judul_post || '-'}</p>
                  <p className="text-[11px] text-[#8A8A8A]">
                    {e.waktu || '-'} WIB · tayang: &ldquo;{e.judul_post || '-'}&rdquo;
                  </p>
                </div>
                <span className="text-[10px] bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 rounded-full px-2 py-0.5">
                  berhasil
                </span>
                {e.jadwal_berikutnya && (
                  <span className="text-[11px] text-[#C9A96E] ml-auto tabular-nums">post berikutnya: {e.jadwal_berikutnya} WIB</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}