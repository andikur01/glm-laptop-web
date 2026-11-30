'use client'

import { useEffect, useState } from 'react'
import { Save, ChevronDown, Send, MailCheck, MailX, HelpCircle, MapPin, Navigation } from 'lucide-react'
import { api } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { Settings, OutboxRow } from '@/lib/types'
import { toast } from 'sonner'
import { waktuLengkap } from '@/lib/format'

type SmtpView = {
  enabled: boolean
  configured: boolean
  host: string
  port: number
  secure: boolean
  user: string
  fromName: string
  passMasked: string
}

const SMTP_PRESETS: Record<string, { host: string; port: number }> = {
  gmail: { host: 'smtp.gmail.com', port: 465 },
  outlook: { host: 'smtp-mail.outlook.com', port: 587 },
  yahoo: { host: 'smtp.mail.yahoo.com', port: 465 },
}

export default function SettingsPage() {
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const [draft, setDraft] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [outbox, setOutbox] = useState<OutboxRow[]>([])
  const [outboxOpen, setOutboxOpen] = useState(false)

  // SMTP configuration
  const [smtp, setSmtp] = useState<SmtpView | null>(null)
  const [smtpHost, setSmtpHost] = useState('')
  const [smtpPort, setSmtpPort] = useState('465')
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpFromName, setSmtpFromName] = useState('')
  const [smtpPass, setSmtpPass] = useState('')
  const [smtpSaving, setSmtpSaving] = useState(false)
  const [testTo, setTestTo] = useState('')
  const [testing, setTesting] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [locating, setLocating] = useState(false)

  // New UI states
  const [addingSchedule, setAddingSchedule] = useState(false)
  const [newScheduleTime, setNewScheduleTime] = useState('')

  /**
   * TOMBAK IKON MAP di sebelah alamat: minta izin lokasi perangkat (iPhone/Android/
   * laptop apa pun), lalu alamat toko (desa, kecamatan, kota, provinsi, koordinat)
   * diisi otomatis dan LANGSUNG DISIMPAN — website publik otomatis ikut berganti.
   */
  const detectStoreLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Perangkat ini tidak mendukung deteksi lokasi')
      return
    }
    setLocating(true)
    toast.loading('Meminta izin lokasi — pilih "Izinkan" di perangkat kamu', { id: 'geolok', duration: 6000 })
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        try {
          toast.loading('Lokasi ditemukan, mencari alamat lengkap...', { id: 'geolok' })
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=id`,
            { headers: { Accept: 'application/json' } }
          )
          const data = await res.json()
          const a = data?.address || {}
          const desa = a.village || a.kelurahan || a.suburb || a.neighbourhood || a.hamlet || ''
          const kec = a.city_district || a.subdistrict || a.district || a.county || ''
          const kota = a.city || a.town || a.regency || a.municipality || ''
          const prov = a.state || a.province || ''
          const address =
            [desa, kec, kota, prov].filter(Boolean).join(', ') ||
            String(data?.display_name || '').split(', ').slice(0, 4).join(', ')
          const patch = {
            address,
            addrDesa: desa,
            addrKecamatan: kec,
            addrKota: kota,
            addrProvinsi: prov,
            addrLat: latitude.toFixed(6),
            addrLon: longitude.toFixed(6),
          }
          const r = await api<{ settings: Settings }>('/api/settings', { method: 'PUT', json: patch })
          setSettings(r.settings)
          setDraft((d) => (d ? { ...d, ...patch } : d))
          toast.success(`Lokasi toko diperbarui: ${address} — website publik otomatis ikut berganti`, { id: 'geolok', duration: 8000 })
        } catch {
          toast.error('Gagal menerjemahkan titik lokasi jadi alamat — coba lagi', { id: 'geolok' })
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
        toast.error('Izin lokasi ditolak — aktifkan layanan lokasi perangkat lalu coba lagi', { id: 'geolok' })
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  useEffect(() => {
    api<SmtpView>('/api/settings/smtp')
      .then((s) => {
        setSmtp(s)
        setSmtpHost(s.host)
        setSmtpPort(String(s.port))
        setSmtpUser(s.user)
        setSmtpFromName(s.fromName)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (settings?.email && !testTo) setTestTo(settings.email)
  }, [settings?.email, testTo])

  const saveSmtp = async () => {
    setSmtpSaving(true)
    try {
      const r = await api<{ ok: boolean; configured: boolean; passMasked: string }>('/api/settings/smtp', {
        method: 'PUT',
        json: {
          host: smtpHost,
          port: parseInt(smtpPort, 10) || 465,
          user: smtpUser,
          fromName: smtpFromName,
          pass: smtpPass,
        },
      })
      setSmtp((s) => (s ? { ...s, host: smtpHost, port: parseInt(smtpPort, 10) || 465, user: smtpUser, configured: r.configured, passMasked: r.passMasked } : s))
      setSmtpPass('')
      toast.success(r.configured ? 'Pengaturan email tersimpan — sekarang kode & PIN terkirim beneran' : 'Tersimpan, tapi App Password masih kosong sehingga email belum terkirim')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan SMTP')
    } finally {
      setSmtpSaving(false)
    }
  }

  const sendTest = async () => {
    setTesting(true)
    try {
      const r = await api<{ ok: boolean; message: string }>('/api/settings/smtp/test', {
        method: 'POST',
        json: { to: testTo },
      })
      toast.success(r.message, { duration: 8000 })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal kirim email tes', { duration: 8000 })
    } finally {
      setTesting(false)
      api<{ items: OutboxRow[] }>('/api/outbox').then((d) => setOutbox(d.items)).catch(() => {})
    }
  }

  useEffect(() => {
    if (settings && !draft) setDraft({ ...settings, brands: [...settings.brands], driftWallImages: [...settings.driftWallImages], heroStats: settings.heroStats.map((h) => ({ ...h })) })
  }, [settings, draft])

  useEffect(() => {
    api<{ items: OutboxRow[] }>('/api/outbox').then((d) => setOutbox(d.items)).catch(() => {})
  }, [])

  const save = async () => {
    if (!draft) return
    setSaving(true)
    try {
      const r = await api<{ settings: Settings }>('/api/settings', { method: 'PUT', json: draft })
      setSettings(r.settings)
      setDraft({ ...r.settings, brands: [...r.settings.brands], driftWallImages: [...r.settings.driftWallImages], heroStats: r.settings.heroStats.map((h) => ({ ...h })) })
      toast.success('Pengaturan tersimpan dan langsung tampil di website')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  if (!draft) {
    return <div className="hairline rounded-2xl bg-[#111111] h-64 animate-pulse" />
  }

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft({ ...draft, [k]: v })

  return (
    <div className="space-y-6 pb-16">
      <Section title="Identitas & Intro" desc="Nama toko, logo, dan teks pembuka di hero website.">
        <Grid>
          <Field label="Nama toko" value={draft.siteName} onChange={(v) => set('siteName', v)} />
          <Field label="Teks logo (mis. GLM)" value={draft.logoText} onChange={(v) => set('logoText', v)} />
          <Field label="URL logo (opsional, kosong = teks)" value={draft.logoUrl} onChange={(v) => set('logoUrl', v)} span />
          <Field label="Teks intro besar di hero (baris pertama)" value={draft.introText} onChange={(v) => set('introText', v)} span />
          <Field label="URL video intro (opsional, diputar di halaman buka)" value={draft.introVideoUrl} onChange={(v) => set('introVideoUrl', v)} span />
        </Grid>
      </Section>

      <Section title="Kontak & WhatsApp" desc="Nomor tujuan checkout, alamat, dan sosial media.">
        <Grid>
          <Field label="Nomor WhatsApp (format 62...)" value={draft.waNumber} onChange={(v) => set('waNumber', v.replace(/[^0-9]/g, ''))} />
          <Field label="Email toko" value={draft.email} onChange={(v) => set('email', v)} />
          <div className="sm:col-span-2">
            <span className="text-xs text-[#9C9C9C]">Alamat toko (muncul di footer, peta, dan navigasi)</span>
            <div className="mt-1.5 flex gap-2">
              <input
                value={draft.address}
                onChange={(e) => set('address', e.target.value)}
                className="flex-1 h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50"
                placeholder="Desa, Kecamatan, Kota, Provinsi"
              />
              <button
                type="button"
                onClick={detectStoreLocation}
                disabled={locating}
                title="Ambil lokasi perangkat ini → alamat, peta, dan navigasi toko terisi otomatis"
                aria-label="Deteksi lokasi toko dari perangkat ini"
                className="btn-gold h-10 w-40 shrink-0 rounded-xl text-[12px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {locating ? (
                  <>
                    <Navigation className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Mencari...
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> Pakai Lokasi Saya
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-5 text-[#6f6f6f]">
              Klik <b>Pakai Lokasi Saya</b> di HP/laptop yang ada di tempat toko: perangkat akan meminta
              izin lokasi, lalu desa/kelurahan, kecamatan, kota, provinsi, koordinat, dan peta di footer
              terisi otomatis dan langsung tersimpan — tanpa perlu mengetik.
            </p>
          </div>
          <Field label="Desa / Kelurahan" value={draft.addrDesa} onChange={(v) => set('addrDesa', v)} />
          <Field label="Kecamatan" value={draft.addrKecamatan} onChange={(v) => set('addrKecamatan', v)} />
          <Field label="Kota / Kabupaten" value={draft.addrKota} onChange={(v) => set('addrKota', v)} />
          <Field label="Provinsi" value={draft.addrProvinsi} onChange={(v) => set('addrProvinsi', v)} />
          <Field label="Link Instagram (opsional)" value={draft.instagram} onChange={(v) => set('instagram', v)} />
          <Field label="Link TikTok (opsional)" value={draft.tiktok} onChange={(v) => set('tiktok', v)} />
        </Grid>
      </Section>

      <Section title="Statistik Hero" desc="Angka count-up di halaman depan. Isi angka yang benar-benar kamu miliki.">
        <div className="grid sm:grid-cols-3 gap-3">
          {draft.heroStats.map((h, i) => (
            <div key={i} className="hairline rounded-xl bg-white/[0.03] p-3.5 space-y-2.5">
              <Field label={`Angka ${i + 1}`} value={String(h.value)} onChange={(v) => { const s = [...draft.heroStats]; s[i] = { ...h, value: parseInt(v, 10) || 0 }; set('heroStats', s) }} type="number" />
              <Field label="Satuan (+, %)" value={h.suffix} onChange={(v) => { const s = [...draft.heroStats]; s[i] = { ...h, suffix: v.slice(0, 3) }; set('heroStats', s) }} />
              <Field label="Label" value={h.label} onChange={(v) => { const s = [...draft.heroStats]; s[i] = { ...h, label: v }; set('heroStats', s) }} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Riwayat Pembelian & Google" desc="Batas simpan riwayat pembelian sebelum otomatis dihapus, plus kredensial Google opsional.">
        <Grid>
          <Field
            label="Hapus riwayat setelah (hari)"
            value={String(draft.purchaseRetentionDays ?? 30)}
            onChange={(v) => set('purchaseRetentionDays', Math.min(365, Math.max(1, parseInt(v.replace(/[^0-9]/g, ''), 10) || 30)))}
            type="number"
          />
          <Field
            label="Google Client ID (kosong = tombol Google simulasi)"
            value={draft.googleClientId}
            onChange={(v) => set('googleClientId', v.trim())}
            span
            placeholder="xxxxxxxx.apps.googleusercontent.com"
          />
        </Grid>
        <p className="mt-3 text-[11px] leading-5 text-[#6f6f6f]">
          Isi Google Client ID dari console.cloud.google.com (OAuth Client ID tipe Web) agar tombol
          "Masuk dengan Google" menjadi tombol resmi Google dan foto profil + nama asli langsung terpakai.
          Tambahkan domain preview ini ke Authorized JavaScript origins.
        </p>
      </Section>

      <Section title="Merek di Marquee" desc="Merek yang berjalan di strip bawah hero. Satu per baris.">
        <textarea
          value={draft.brands.join('\n')}
          onChange={(e) => set('brands', e.target.value.split('\n'))}
          rows={4}
          className={taCls}
          aria-label="Daftar merek"
        />
      </Section>

      <Section title="Dinding Foto Testimoni" desc="Foto yang melayang di dinding atas seksi testimoni (halaman utama). Satu URL per baris, maks 12 — misal /laptops/rog.jpg atau URL gambar lain.">
        <textarea
          value={draft.driftWallImages.join('\n')}
          onChange={(e) => set('driftWallImages', e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))}
          rows={4}
          className={taCls}
          aria-label="Daftar foto dinding testimoni"
        />
      </Section>

      <Section title="Keamanan" desc="Kontrol pendaftaran akun baru.">
        <label className="inline-flex items-center gap-3 text-sm text-[#D9D9D9] cursor-pointer">
          <input
            type="checkbox"
            checked={draft.registerEnabled}
            onChange={(e) => set('registerEnabled', e.target.checked)}
            className="w-4 h-4 accent-[#C9A96E]"
          />
          Izinkan pendaftaran mandiri (halaman Daftar + Google)
        </label>
      </Section>

      {/* New Bot Settings Section */}
      <Section title="Pengaturan Bot" desc="Masukkan cookies akun Facebook dalam format JSON untuk otomisasi.">
        <textarea
          value={draft.fb_cookies || ''}
          onChange={(e) => set('fb_cookies', e.target.value)}
          rows={4}
          className={taCls}
          aria-label="Cookies Akun Facebook (JSON)"
        />
      </Section>

      {/* New Automation Settings Section */}
      <Section title="Pengaturan Otomatis" desc="Persiapan sebelum posting dan jadwal otomatis.">
        <div className="mb-4">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Persiapan sebelum posting (menit)</span>
            <select
              value={draft.prepare_minutes?.toString() ?? '0'}
              onChange={(e) => set('prepare_minutes', parseInt(e.target.value, 10) || 0)}
              className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50"
            >
              <option value="0">0 menit</option>
              <option value="5">5 menit</option>
              <option value="10">10 menit</option>
              <option value="15">15 menit</option>
              <option value="30">30 menit</option>
            </select>
          </label>
        </div>

        <div className="mb-4">
          <h3 className="text-sm text-[#F5F5F5] mb-2">Jadwal Otomatis</h3>
          {draft.schedule && draft.schedule.length > 0 && (
            <ul className="mb-2 space-y-1">
              {draft.schedule.map((t: string, idx: number) => (
                <li key={idx} className="flex items-center gap-2 text-sm text-[#C9C9C9]">
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          )}
          {addingSchedule ? (
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={newScheduleTime}
                onChange={(e) => setNewScheduleTime(e.target.value)}
                className="h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50"
              />
              <button
                type="button"
                onClick={() => {
                  if (newScheduleTime) {
                    const updated = draft.schedule ? [...draft.schedule, newScheduleTime] : [newScheduleTime]
                    set('schedule', updated as any)
                    setNewScheduleTime('')
                    setAddingSchedule(false)
                  }
                }}
                className="btn-gold h-10 rounded-xl px-3 text-sm"
              >
                Tambahkan
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewScheduleTime('')
                  setAddingSchedule(false)
                }}
                className="h-10 rounded-xl border border-[#C9A96E]/40 px-3 text-sm text-[#C9A96E] hover:bg-[#C9A96E]/10"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingSchedule(true)}
              className="btn-gold h-10 rounded-xl px-4 text-sm"
            >
              + Tambah Jadwal
            </button>
          )}
        </div>
      </Section>

      <Section title="Email Keluar (SMTP)" desc="Wajib diisi agar kode verifikasi pendaftaran dan PIN perangkat baru benar-benar terkirim ke email pelanggan.">
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          {smtp?.configured ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[12px] text-emerald-400">
              <MailCheck className="h-3.5 w-3.5" aria-hidden="true" /> Terhubung — email dikirim sungguhan
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-3 py-1 text-[12px] text-[#C9A96E]">
              <MailX className="h-3.5 w-3.5" aria-hidden="true" /> Mode demo — email belum terkirim, kode hanya tampil di layar
            </span>
          )}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['gmail', 'Preset Gmail'],
                ['outlook', 'Preset Outlook'],
                ['yahoo', 'Preset Yahoo'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setSmtpHost(SMTP_PRESETS[k].host)
                  setSmtpPort(String(SMTP_PRESETS[k].port))
                }}
                className="h-8 rounded-full border border-white/10 px-3 text-[12px] text-[#9C9C9C] hover:border-[#C9A96E]/50 hover:text-[#F5F5F5] cursor-pointer transition-colors"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <Grid>
          <Field label="SMTP Host" value={smtpHost} onChange={setSmtpHost} placeholder="smtp.gmail.com" />
          <Field label="Port (465 = SSL, 587 = STARTTLS)" value={smtpPort} onChange={(v) => setSmtpPort(v.replace(/[^0-9]/g, ''))} type="number" />
          <Field label="Email pengirim (alamat Gmail kamu)" value={smtpUser} onChange={setSmtpUser} placeholder="tokokamu@gmail.com" />
          <Field label="Nama pengirim (muncul di kotak masuk)" value={smtpFromName} onChange={setSmtpFromName} placeholder="GLM Laptop Store" />
          <label className="block sm:col-span-2">
            <span className="text-xs text-[#9C9C9C]">App Password {smtp?.passMasked ? '(sudah tersimpan — isi lagi hanya jika ingin mengganti)' : '(16 huruf dari Google, bukan kata sandi biasa)'}</span>
            <input
              type="password"
              value={smtpPass}
              onChange={(e) => setSmtpPass(e.target.value)}
              placeholder={smtp?.passMasked || 'abcd efgh ijkl mnop'}
              autoComplete="new-password"
              className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 tabular-nums"
            />
          </label>
        </Grid>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={saveSmtp}
            disabled={smtpSaving}
            className="btn-gold h-10 rounded-xl px-5 text-[13px] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" /> {smtpSaving ? 'Menyimpan...' : 'Simpan Email'}
          </button>
          <div className="inline-flex items-center gap-2">
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="email tujuan tes"
              aria-label="Email tujuan tes"
              className="h-10 w-56 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50"
            />
            <button
              type="button"
              onClick={sendTest}
              disabled={testing || !testTo}
              className="h-10 rounded-xl border border-[#C9A96E]/40 px-4 text-[13px] text-[#C9A96E] inline-flex items-center gap-2 hover:bg-[#C9A96E]/10 cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" /> {testing ? 'Mengirim...' : 'Kirim Email Tes'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHelpOpen(!helpOpen)}
          aria-expanded={helpOpen}
          className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" aria-hidden="true" /> Cara mendapat App Password Gmail
          <ChevronDown className={`h-4 w-4 transition-transform ${helpOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {helpOpen && (
          <ol className="mt-3 space-y-2 rounded-xl bg-white/[0.03] hairline p-4 text-[13px] leading-6 text-[#C9C9C9] list-decimal list-inside">
            <li>
              Buka <b>myaccount.google.com</b> dengan akun Gmail yang mau dipakai mengirim.
            </li>
            <li>
              Menu <b>Keamanan</b> → aktifkan <b>Verifikasi 2 Langkah</b> (wajib, App Password tidak muncul tanpa ini).
            </li>
            <li>
              Buka <b>myaccount.google.com/apppasswords</b>.
            </li>
            <li>
              Buat nama aplikasi baru, misal <b>GLM Store</b> → klik <b>Buat</b>.
            </li>
            <li>
              Salin 16 huruf sandi yang muncul (format: abcd efgh ijkl mnop) → tempel di kolom <b>App Password</b> di atas.
            </li>
            <li>
              Klik <b>Simpan Email</b>, lalu <b>Kirim Email Tes</b> ke email kamu sendiri. Kalau masuk, berarti semua fitur email (kode daftar + PIN perangkat baru) sudah jalan.
            </li>
          </ol>
        )}
      </Section>

      <div className="sticky bottom-4 flex justify-end pointer-events-none">
        <button type="button" onClick={save} disabled={saving} className="btn-gold pointer-events-auto h-11 px-6 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-2xl shadow-black/50">
          <Save className="w-4 h-4" aria-hidden="true" /> {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      <Section title="Riwayat Email Keluar" desc="Semua email yang dipicu website. Status 'terkirim' = benar-benar masuk SMTP; 'gagal' = SMTP menolak (lihat alasannya); 'demo' = hanya disimpan di sini karena SMTP belum aktif.">
        <button
          type="button"
          onClick={() => setOutboxOpen(!outboxOpen)}
          className="inline-flex items-center gap-2 text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
          aria-expanded={outboxOpen}
        >
          {outbox.length} email <ChevronDown className={`w-4 h-4 transition-transform ${outboxOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {outboxOpen && (
          <ul className="mt-4 space-y-2">
            {outbox.length === 0 ? (
              <li className="text-sm text-[#8A8A8A]">Belum ada email.</li>
            ) : (
              outbox.map((o) => (
                <li key={o.id} className="hairline rounded-xl bg-white/[0.03] px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[#F5F5F5]">{o.subjek}</span>
                    <span className="text-[#9C9C9C]">ke {o.to}</span>
                    {o.kode && <code className="text-xs text-[#C9A96E] bg-[#C9A96E]/8 rounded px-2 py-0.5">kode: {o.kode}</code>}
                    <span
                      className={`ml-auto text-[11px] ${
                        o.status === 'sent' ? 'text-emerald-400' : o.status === 'failed' ? 'text-red-400' : 'text-[#8A8A8A]'
                      }`}
                    >
                      {o.status === 'sent' ? 'terkirim' : o.status === 'failed' ? 'gagal' : 'demo'} | {waktuLengkap(o.at)}
                    </span>
                  </div>
                  {o.status === 'failed' && o.error && (
                    <p className="mt-1.5 text-[12px] leading-5 text-red-400/80 break-words">{o.error}</p>
                  )}
                </li>
              ))
            )}
          </ul>
        )}
      </Section>
    </div>
  )
}

const taCls =
  'mt-1.5 w-full rounded-xl bg-white/[0.04] hairline px-3.5 py-2.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] resize-none font-mono text-[13px]'

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="hairline rounded-2xl bg-[#111111] p-5 md:p-6">
      <h2 className="font-display text-base font-semibold text-[#F5F5F5]">{title}</h2>
      <p className="text-xs text-[#8A8A8A] mt-1 mb-4">{desc}</p>
      {children}
    </section>
  )
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid sm:grid-cols-2 gap-3.5">{children}</div>
}

function Field({ label, value, onChange, type = 'text', span }: { label: string; value: string; onChange: (v: string) => void; type?: string; span?: boolean }) {
  return (
    <label className={`block ${span ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 tabular-nums"
      />
    </label>
  )
}