import { useEffect, useState } from 'react'
import {
  Github, RefreshCw, Save, Send, UploadCloud, Clock, CheckCircle2, XCircle,
  Plus, X, Facebook, History, ChevronRight, ChevronDown, Cookie, Loader2, Pencil,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/format'

/**
 * PANEL AUTO-POST FB (dashboard admin / OWNER):
 * - Koneksi GitHub (repo andikur01/bot-auto-fb, branch main, token ghp_...).
 * - "Sinkronkan Stok Sekarang" → seluruh katalog web diunggah ke stok.json (+ foto ke images/).
 * - "Panggil Bot Sekarang" → jadwal_berikutnya = sekarang; BOT LOKAL (pantau jadwal.json tiap 2 menit) langsung posting.
 * - Panel "Jadwal Auto-Post" → baca/tulis jadwal.json (aktif, jam dasar; menit diacak oleh bot lokal).
 * - Riwayat post dari riwayat_post.json (toast hijau "Berhasil Post" dikirim DashApp tiap 30 detik).
 */

type Jadwal = {
  aktif: boolean
  jam_dasar: string[]
  jadwal_berikutnya: string
  terakhir_diubah: string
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
  aktif: true,
  jam_dasar: ['05:00', '14:00', '19:30'],
  jadwal_berikutnya: '-',
  terakhir_diubah: '-',
}

export default function AutoPostPage() {
  const [repo, setRepo] = useState('andikur01/bot-auto-fb')
  const [branch, setBranch] = useState('main')
  const [token, setToken] = useState('')
  const [tokenSet, setTokenSet] = useState(false)
  const [status, setStatus] = useState<{ ok?: boolean; pesan?: string } | null>(null)
  const [jadwal, setJadwal] = useState<Jadwal>(JADWAL_DEFAULT)
  const [riwayat, setRiwayat] = useState<Riwayat[]>([])
  const [stokJumlah, setStokJumlah] = useState<number | null>(null)
  const [busy, setBusy] = useState('')
  const [cookiesOpen, setCookiesOpen] = useState(false)
  const [cookiesEdit, setCookiesEdit] = useState(false)
  const [cookiesVal, setCookiesVal] = useState('')
  const [cookiesCount, setCookiesCount] = useState(0)

  const muatSemua = async () => {
    try {
      const cfg = await api<{ ok: boolean; repo: string; branch: string; tokenSet: boolean; jadwal: Jadwal | null }>('/api/github')
      setRepo(cfg.repo || 'andikur01/bot-auto-fb')
      setBranch(cfg.branch || 'main')
      setTokenSet(!!cfg.tokenSet)
      if (cfg.jadwal) setJadwal({ ...JADWAL_DEFAULT, ...cfg.jadwal })
      if (cfg.tokenSet) {
        const [rw, st] = await Promise.all([
          api<{ ok: boolean; data: Riwayat[] | null }>('/api/github?file=riwayat'),
          api<{ ok: boolean; data: { id: string; merek: string }[] | null }>('/api/github?file=stok'),
        ])
        setRiwayat(Array.isArray(rw.data) ? rw.data : [])
        setStokJumlah(Array.isArray(st.data) ? st.data.length : null)
        const ck = await api<{ ok: boolean; cookies: string; count: number }>('/api/github/cookies').catch(() => null)
        if (ck) {
          setCookiesVal(ck.cookies || '')
          setCookiesCount(ck.count || 0)
        }
      }
    } catch {
      // token belum ada / offline — panel tetap tampil
    }
  }

  useEffect(() => {
    muatSemua()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const simpanKoneksi = async () => {
    setBusy('simpan')
    try {
      await api('/api/github', { method: 'PUT', json: { repo, branch, token } })
      setTokenSet(true)
      const t = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', json: { action: 'test' } })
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
      const r = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', json: { action: 'sync-stok' } })
      toast.success(r.pesan || 'Stok tersinkron ke GitHub.')
      await muatSemua()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sinkron gagal')
    }
    setBusy('')
  }

  const postSekarang = async () => {
    setBusy('dispatch')
    try {
      const r = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', json: { action: 'picu-bot' } })
      if (r.ok) toast.success(r.pesan)
      else toast.error(r.pesan)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Pemicu gagal')
    }
    setBusy('')
  }

  const tarikStok = async () => {
    setBusy('tarik')
    try {
      const r = await api<{ ok: boolean; pesan: string }>('/api/github', { method: 'POST', json: { action: 'sinkron-balik' } })
      toast.success(r.pesan || 'Stok tersinkron dari GitHub.')
      await muatSemua()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tarik stok gagal')
    }
    setBusy('')
  }

  const simpanJadwal = async () => {
    setBusy('jadwal')
    try {
      const r = await api<{ ok: boolean; jadwal: Jadwal; pesan: string }>('/api/github', {
        method: 'POST',
        json: { action: 'save-jadwal', aktif: jadwal.aktif, jam_dasar: jadwal.jam_dasar },
      })
      setJadwal({ ...JADWAL_DEFAULT, ...r.jadwal })
      toast.success(r.pesan || 'Jadwal tersimpan di GitHub.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan jadwal')
    }
    setBusy('')
  }

  const ubahJam = (idx: number, nilai: string) => {
    const jam = [...jadwal.jam_dasar]
    jam[idx] = nilai
    setJadwal({ ...jadwal, jam_dasar: jam })
  }
  const hapusJam = (idx: number) => {
    setJadwal({ ...jadwal, jam_dasar: jadwal.jam_dasar.filter((_, i) => i !== idx) })
  }
  const tambahJam = () => {
    setJadwal({ ...jadwal, jam_dasar: [...jadwal.jam_dasar, '20:00'] })
  }

  const simpanCookies = async () => {
    setBusy('cookies')
    try {
      const r = await api<{ ok: boolean; pesan: string }>('/api/github/cookies', {
        method: 'POST',
        json: { cookies: cookiesVal },
      })
      toast.success(r.pesan || 'Cookies FB tersimpan!')
      setCookiesEdit(false)
      setCookiesOpen(false)
      await muatSemua()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan cookies')
    }
    setBusy('')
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

      {/* ===== COOKIES FACEBOOK (LIPAT > / v + EDIT / SAVE) ===== */}
      <div className={KARTU}>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCookiesOpen((v) => !v)}
            className="flex items-center gap-2 text-left cursor-pointer group"
          >
            {cookiesOpen ? (
              <ChevronDown className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
            )}
            <Cookie className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#F5F5F5] group-hover:text-[#C9A96E] transition-colors">
              Cookies Akun Facebook
            </span>
            {cookiesVal ? (
              <span className="ml-1 text-[10px] bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 rounded-full px-2 py-0.5">
                tersimpan ({cookiesCount || "aktif"})
              </span>
            ) : (
              <span className="ml-1 text-[10px] bg-white/[0.06] text-[#9C9C9C] border border-white/10 rounded-full px-2 py-0.5">
                belum diisi
              </span>
            )}
          </button>

          {!cookiesEdit ? (
            <button
              type="button"
              onClick={() => {
                setCookiesOpen(true)
                setCookiesEdit(true)
              }}
              disabled={!tokenSet}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#C9A96E]/40 text-xs font-medium text-[#C9A96E] hover:bg-[#C9A96E]/10 cursor-pointer disabled:opacity-50"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit Cookies
            </button>
          ) : (
            <button
              type="button"
              onClick={simpanCookies}
              disabled={busy === "cookies"}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl btn-gold text-xs font-semibold text-[#1a1a1a] cursor-pointer disabled:opacity-60"
            >
              {busy === "cookies" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Menyimpan...
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save
                </>
              )}
            </button>
          )}
        </div>

        {cookiesOpen && (
          <div className="mt-3.5">
            <textarea
              rows={5}
              readOnly={!cookiesEdit}
              value={cookiesVal}
              onChange={(e) => setCookiesVal(e.target.value)}
              placeholder="Tempel JSON cookies dari Cookie-Editor (atau format c_user=...; xs=...) di sini..."
              className={`w-full rounded-xl bg-white/[0.04] hairline p-3 text-xs font-mono text-[#F5F5F5] outline-none placeholder:text-[#6f6f6f] ${
                cookiesEdit ? "border-[#C9A96E]/60 focus:border-[#C9A96E]" : "opacity-80 cursor-default"
              }`}
            />
            <p className="mt-1.5 text-[11px] text-[#8A8A8A]">
              Tersimpan permanen di <span className="text-[#C9A96E] font-mono">cookies.json</span> pada repo bot. Klik panah di judul untuk melipat tampilan.
            </p>
          </div>
        )}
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

      {/* ===== 3. JADWAL AUTO-POST & ANTI-BAN ===== */}
      <div className={KARTU}>
        <h3 className={JUDUL}>
          <Clock className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" /> Jadwal Auto-Post &amp; Anti-Ban
        </h3>
        <div className="mt-3 hairline rounded-xl bg-[#C9A96E]/8 border border-[#C9A96E]/25 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1.5">
          <div>
            <p className="text-[11px] text-[#9C9C9C] uppercase tracking-wider">Post berikutnya</p>
            <p className="text-lg font-semibold text-[#C9A96E] tabular-nums">{jadwal.jadwal_berikutnya || '-'} <span className="text-xs text-[#9C9C9C]">WIB</span></p>
          </div>
          <div>
            <p className="text-[11px] text-[#9C9C9C] uppercase tracking-wider">Status</p>
            <p className={`text-sm font-semibold ${jadwal.aktif ? 'text-emerald-300' : 'text-[#ff8a8a]'}`}>
              {jadwal.aktif ? 'AKTIF — bot posting otomatis' : 'MATI — auto-post dinonaktifkan'}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setJadwal({ ...jadwal, aktif: !jadwal.aktif })}
            className={`inline-flex items-center gap-2 h-9 px-4 rounded-xl text-sm cursor-pointer border ${
              jadwal.aktif ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-white/12 text-[#9C9C9C]'
            }`}
          >
            {jadwal.aktif ? <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> : <XCircle className="w-4 h-4" aria-hidden="true" />}
            {jadwal.aktif ? 'Auto-post AKTIF (klik untuk matikan)' : 'Auto-post MATI (klik untuk nyalakan)'}
          </button>
        </div>

        <div className="mt-4">
          <p className="text-xs text-[#9C9C9C] mb-2">Jam dasar posting (menitnya diacak otomatis oleh bot lokal):</p>
          <div className="flex flex-wrap items-center gap-2">
            {jadwal.jam_dasar.map((jam, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <input
                  type="time"
                  value={jam}
                  onChange={(e) => ubahJam(i, e.target.value)}
                  className="h-9 rounded-xl bg-white/[0.04] hairline px-3 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50"
                />
                {jadwal.jam_dasar.length > 1 && (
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
          {jadwal.terakhir_diubah && jadwal.terakhir_diubah !== '-' && (
            <p className="text-[11px] text-[#6f6f6f] mt-2.5">Terakhir diubah: {jadwal.terakhir_diubah} WIB</p>
          )}
        </div>

        <div className="mt-4">
          <button type="button" onClick={simpanJadwal} disabled={!!busy || !tokenSet} className={`${BTN} btn-gold text-[#1a1a1a] font-semibold`}>
            <Save className="w-4 h-4" aria-hidden="true" /> {busy === 'jadwal' ? 'Menyimpan...' : 'Simpan Jadwal ke GitHub'}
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
