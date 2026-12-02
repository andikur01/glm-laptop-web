'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowRight,
  ChevronDown,
  HelpCircle,
  MailCheck,
  MailX,
  MapPin,
  Navigation,
  Save,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, waktuLengkap } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { OutboxRow, Settings } from '@/lib/types'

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

const TEXTAREA_CLASS =
  'mt-1.5 w-full rounded-xl bg-white/[0.04] hairline px-3.5 py-2.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] resize-none font-mono text-[13px]'

export default function SettingsPage() {
  const settings = useApp((state) => state.settings)
  const setSettings = useApp((state) => state.setSettings)

  const [draft, setDraft] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [outbox, setOutbox] = useState<OutboxRow[]>([])
  const [outboxOpen, setOutboxOpen] = useState(false)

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

  useEffect(() => {
    api<SmtpView>('/api/settings/smtp')
      .then((result) => {
        setSmtp(result)
        setSmtpHost(result.host)
        setSmtpPort(String(result.port))
        setSmtpUser(result.user)
        setSmtpFromName(result.fromName)
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (settings?.email && !testTo) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTestTo(settings.email)
    }
  }, [settings?.email, testTo])

  useEffect(() => {
    if (settings && !draft) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft({
        ...settings,
        brands: [...settings.brands],
        driftWallImages: [...settings.driftWallImages],
        heroStats: settings.heroStats.map((stat) => ({ ...stat })),
      })
    }
  }, [settings, draft])

  useEffect(() => {
    api<{ items: OutboxRow[] }>('/api/outbox')
      .then((result) => setOutbox(result.items))
      .catch(() => undefined)
  }, [])

  const detectStoreLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Perangkat ini tidak mendukung deteksi lokasi')
      return
    }

    setLocating(true)
    toast.loading('Meminta izin lokasi — pilih "Izinkan" di perangkat kamu', {
      id: 'geolok',
      duration: 6000,
    })

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords

        try {
          toast.loading('Lokasi ditemukan, mencari alamat lengkap...', {
            id: 'geolok',
          })

          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=id`,
            { headers: { Accept: 'application/json' } },
          )
          const data = (await response.json()) as {
            address?: Record<string, string | undefined>
            display_name?: string
          }

          const addressParts = data.address ?? {}
          const desa =
            addressParts.village ||
            addressParts.kelurahan ||
            addressParts.suburb ||
            addressParts.neighbourhood ||
            addressParts.hamlet ||
            ''
          const kecamatan =
            addressParts.city_district ||
            addressParts.subdistrict ||
            addressParts.district ||
            addressParts.county ||
            ''
          const kota =
            addressParts.city ||
            addressParts.town ||
            addressParts.regency ||
            addressParts.municipality ||
            ''
          const provinsi = addressParts.state || addressParts.province || ''
          const address =
            [desa, kecamatan, kota, provinsi].filter(Boolean).join(', ') ||
            String(data.display_name || '')
              .split(', ')
              .slice(0, 4)
              .join(', ')

          const patch = {
            address,
            addrDesa: desa,
            addrKecamatan: kecamatan,
            addrKota: kota,
            addrProvinsi: provinsi,
            addrLat: latitude.toFixed(6),
            addrLon: longitude.toFixed(6),
          }

          const result = await api<{ settings: Settings }>('/api/settings', {
            method: 'PUT',
            json: patch,
          })

          setSettings(result.settings)
          setDraft((current) => (current ? { ...current, ...patch } : current))
          toast.success(
            `Lokasi toko diperbarui: ${address} — website publik otomatis ikut berganti`,
            { id: 'geolok', duration: 8000 },
          )
        } catch {
          toast.error(
            'Gagal menerjemahkan titik lokasi jadi alamat — coba lagi',
            { id: 'geolok' },
          )
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
        toast.error(
          'Izin lokasi ditolak — aktifkan layanan lokasi perangkat lalu coba lagi',
          { id: 'geolok' },
        )
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    )
  }

  const saveSmtp = async () => {
    setSmtpSaving(true)

    try {
      const result = await api<{
        ok: boolean
        configured: boolean
        passMasked: string
      }>('/api/settings/smtp', {
        method: 'PUT',
        json: {
          host: smtpHost,
          port: Number.parseInt(smtpPort, 10) || 465,
          user: smtpUser,
          fromName: smtpFromName,
          pass: smtpPass,
        },
      })

      setSmtp((current) =>
        current
          ? {
              ...current,
              host: smtpHost,
              port: Number.parseInt(smtpPort, 10) || 465,
              user: smtpUser,
              fromName: smtpFromName,
              configured: result.configured,
              passMasked: result.passMasked,
            }
          : current,
      )
      setSmtpPass('')
      toast.success(
        result.configured
          ? 'Pengaturan email tersimpan — sekarang kode & PIN terkirim beneran'
          : 'Tersimpan, tapi App Password masih kosong sehingga email belum terkirim',
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Gagal menyimpan SMTP',
      )
    } finally {
      setSmtpSaving(false)
    }
  }

  const sendTest = async () => {
    setTesting(true)

    try {
      const result = await api<{ ok: boolean; message: string }>(
        '/api/settings/smtp/test',
        {
          method: 'POST',
          json: { to: testTo },
        },
      )
      toast.success(result.message, { duration: 8000 })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Gagal kirim email tes',
        { duration: 8000 },
      )
    } finally {
      setTesting(false)
      api<{ items: OutboxRow[] }>('/api/outbox')
        .then((result) => setOutbox(result.items))
        .catch(() => undefined)
    }
  }

  const save = async () => {
    if (!draft) return

    setSaving(true)
    try {
      const result = await api<{ settings: Settings }>('/api/settings', {
        method: 'PUT',
        json: draft,
      })

      setSettings(result.settings)
      setDraft({
        ...result.settings,
        brands: [...result.settings.brands],
        driftWallImages: [...result.settings.driftWallImages],
        heroStats: result.settings.heroStats.map((stat) => ({ ...stat })),
      })
      toast.success('Pengaturan tersimpan dan langsung tampil di website')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  if (!draft) {
    return (
      <div className="hairline rounded-2xl bg-[#111111] h-64 animate-pulse" />
    )
  }

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((current) =>
      current ? { ...current, [key]: value } : current,
    )
  }

  return (
    <div className="space-y-6 pb-16">
      <Section
        title="Identitas & Intro"
        desc="Nama toko, logo, dan teks pembuka di hero website."
      >
        <Grid>
          <Field
            label="Nama toko"
            value={draft.siteName}
            onChange={(value) => set('siteName', value)}
          />
          <Field
            label="Teks logo (mis. GLM)"
            value={draft.logoText}
            onChange={(value) => set('logoText', value)}
          />
          <Field
            label="URL logo (opsional, kosong = teks)"
            value={draft.logoUrl}
            onChange={(value) => set('logoUrl', value)}
            span
          />
          <Field
            label="Teks intro besar di hero (baris pertama)"
            value={draft.introText}
            onChange={(value) => set('introText', value)}
            span
          />
          <Field
            label="URL video intro (opsional, diputar di halaman buka)"
            value={draft.introVideoUrl}
            onChange={(value) => set('introVideoUrl', value)}
            span
          />
        </Grid>
      </Section>

      <Section
        title="Kontak & WhatsApp"
        desc="Nomor tujuan checkout, alamat, dan sosial media."
      >
        <Grid>
          <Field
            label="Nomor WhatsApp (format 62...)"
            value={draft.waNumber}
            onChange={(value) =>
              set('waNumber', value.replace(/[^0-9]/g, ''))
            }
          />
          <Field
            label="Email toko"
            value={draft.email}
            onChange={(value) => set('email', value)}
          />

          <div className="sm:col-span-2">
            <span className="text-xs text-[#9C9C9C]">
              Alamat toko (muncul di footer, peta, dan navigasi)
            </span>
            <div className="mt-1.5 flex gap-2">
              <input
                value={draft.address}
                onChange={(event) => set('address', event.target.value)}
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
                    <Navigation
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    Mencari...
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    Pakai Lokasi Saya
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-5 text-[#6f6f6f]">
              Klik <b>Pakai Lokasi Saya</b> di HP atau laptop yang ada di tempat
              toko. Perangkat akan meminta izin lokasi, lalu desa/kelurahan,
              kecamatan, kota, provinsi, koordinat, dan peta di footer terisi
              otomatis dan langsung tersimpan.
            </p>
          </div>

          <Field
            label="Desa / Kelurahan"
            value={draft.addrDesa}
            onChange={(value) => set('addrDesa', value)}
          />
          <Field
            label="Kecamatan"
            value={draft.addrKecamatan}
            onChange={(value) => set('addrKecamatan', value)}
          />
          <Field
            label="Kota / Kabupaten"
            value={draft.addrKota}
            onChange={(value) => set('addrKota', value)}
          />
          <Field
            label="Provinsi"
            value={draft.addrProvinsi}
            onChange={(value) => set('addrProvinsi', value)}
          />
          <Field
            label="Link Instagram (opsional)"
            value={draft.instagram}
            onChange={(value) => set('instagram', value)}
          />
          <Field
            label="Link TikTok (opsional)"
            value={draft.tiktok}
            onChange={(value) => set('tiktok', value)}
          />
        </Grid>
      </Section>

      <Section
        title="Statistik Hero"
        desc="Angka count-up di halaman depan. Isi angka yang benar-benar kamu miliki."
      >
        <div className="grid sm:grid-cols-3 gap-3">
          {draft.heroStats.map((stat, index) => (
            <div
              key={`hero-stat-${index}`}
              className="hairline rounded-xl bg-white/[0.03] p-3.5 space-y-2.5"
            >
              <Field
                label={`Angka ${index + 1}`}
                value={String(stat.value)}
                onChange={(value) => {
                  const heroStats = [...draft.heroStats]
                  heroStats[index] = {
                    ...stat,
                    value: Number.parseInt(value, 10) || 0,
                  }
                  set('heroStats', heroStats)
                }}
                type="number"
              />
              <Field
                label="Satuan (+, %)"
                value={stat.suffix}
                onChange={(value) => {
                  const heroStats = [...draft.heroStats]
                  heroStats[index] = {
                    ...stat,
                    suffix: value.slice(0, 3),
                  }
                  set('heroStats', heroStats)
                }}
              />
              <Field
                label="Label"
                value={stat.label}
                onChange={(value) => {
                  const heroStats = [...draft.heroStats]
                  heroStats[index] = { ...stat, label: value }
                  set('heroStats', heroStats)
                }}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Riwayat Pembelian & Google"
        desc="Batas simpan riwayat pembelian sebelum otomatis dihapus, plus kredensial Google opsional."
      >
        <Grid>
          <Field
            label="Hapus riwayat setelah (hari)"
            value={String(draft.purchaseRetentionDays ?? 30)}
            onChange={(value) =>
              set(
                'purchaseRetentionDays',
                Math.min(
                  365,
                  Math.max(
                    1,
                    Number.parseInt(value.replace(/[^0-9]/g, ''), 10) || 30,
                  ),
                ),
              )
            }
            type="number"
          />
          <Field
            label="Google Client ID (kosong = tombol Google simulasi)"
            value={draft.googleClientId}
            onChange={(value) => set('googleClientId', value.trim())}
            span
            placeholder="xxxxxxxx.apps.googleusercontent.com"
          />
        </Grid>
        <p className="mt-3 text-[11px] leading-5 text-[#6f6f6f]">
          Isi Google Client ID dari console.cloud.google.com (OAuth Client ID
          tipe Web) agar tombol “Masuk dengan Google” menjadi tombol resmi
          Google dan foto profil serta nama asli langsung terpakai. Tambahkan
          domain preview ini ke Authorized JavaScript origins.
        </p>
      </Section>

      <Section
        title="Merek di Marquee"
        desc="Merek yang berjalan di strip bawah hero. Satu per baris."
      >
        <textarea
          value={draft.brands.join('\n')}
          onChange={(event) =>
            set('brands', event.target.value.split('\n'))
          }
          rows={4}
          className={TEXTAREA_CLASS}
          aria-label="Daftar merek"
        />
      </Section>

      <Section
        title="Dinding Foto Testimoni"
        desc="Foto yang melayang di dinding atas seksi testimoni. Satu URL per baris."
      >
        <textarea
          value={draft.driftWallImages.join('\n')}
          onChange={(event) =>
            set(
              'driftWallImages',
              event.target.value
                .split('\n')
                .map((value) => value.trim())
                .filter(Boolean),
            )
          }
          rows={4}
          className={TEXTAREA_CLASS}
          aria-label="Daftar foto dinding testimoni"
        />
      </Section>

      <Section
        title="Keamanan"
        desc="Kontrol pendaftaran akun baru."
      >
        <label className="inline-flex items-center gap-3 text-sm text-[#D9D9D9] cursor-pointer">
          <input
            type="checkbox"
            checked={draft.registerEnabled}
            onChange={(event) =>
              set('registerEnabled', event.target.checked)
            }
            className="w-4 h-4 accent-[#C9A96E]"
          />
          Izinkan pendaftaran mandiri (halaman Daftar + Google)
        </label>
      </Section>

      <Section
        title="Pengaturan Bot"
        desc="Jadwal posting dan cookies Facebook dikelola terpusat di halaman Auto-Post FB."
      >
        <button
          type="button"
          onClick={() => {
            window.location.hash = '#/dasbor/autopost'
          }}
          className="btn-gold inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm"
        >
          Buka Auto-Post FB
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </Section>

      <Section
        title="Email Keluar (SMTP)"
        desc="Wajib diisi agar kode verifikasi pendaftaran dan PIN perangkat baru benar-benar terkirim ke email pelanggan."
      >
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          {smtp?.configured ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[12px] text-emerald-400">
              <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Terhubung — email dikirim sungguhan
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-3 py-1 text-[12px] text-[#C9A96E]">
              <MailX className="h-3.5 w-3.5" aria-hidden="true" />
              Mode demo — email belum terkirim, kode hanya tampil di layar
            </span>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['gmail', 'Preset Gmail'],
                ['outlook', 'Preset Outlook'],
                ['yahoo', 'Preset Yahoo'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSmtpHost(SMTP_PRESETS[key].host)
                  setSmtpPort(String(SMTP_PRESETS[key].port))
                }}
                className="h-8 rounded-full border border-white/10 px-3 text-[12px] text-[#9C9C9C] hover:border-[#C9A96E]/50 hover:text-[#F5F5F5] cursor-pointer transition-colors"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <Grid>
          <Field
            label="SMTP Host"
            value={smtpHost}
            onChange={setSmtpHost}
            placeholder="smtp.gmail.com"
          />
          <Field
            label="Port (465 = SSL, 587 = STARTTLS)"
            value={smtpPort}
            onChange={(value) => setSmtpPort(value.replace(/[^0-9]/g, ''))}
            type="number"
          />
          <Field
            label="Email pengirim (alamat Gmail kamu)"
            value={smtpUser}
            onChange={setSmtpUser}
            placeholder="tokokamu@gmail.com"
          />
          <Field
            label="Nama pengirim (muncul di kotak masuk)"
            value={smtpFromName}
            onChange={setSmtpFromName}
            placeholder="GLM Laptop Store"
          />
          <label className="block sm:col-span-2">
            <span className="text-xs text-[#9C9C9C]">
              App Password{' '}
              {smtp?.passMasked
                ? '(sudah tersimpan — isi lagi hanya jika ingin mengganti)'
                : '(16 huruf dari Google, bukan kata sandi biasa)'}
            </span>
            <input
              type="password"
              value={smtpPass}
              onChange={(event) => setSmtpPass(event.target.value)}
              placeholder={smtp?.passMasked || 'abcd efgh ijkl mnop'}
              autoComplete="new-password"
              className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 tabular-nums"
            />
          </label>
        </Grid>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void saveSmtp()}
            disabled={smtpSaving}
            className="btn-gold h-10 rounded-xl px-5 text-[13px] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {smtpSaving ? 'Menyimpan...' : 'Simpan Email'}
          </button>

          <div className="inline-flex items-center gap-2">
            <input
              type="email"
              value={testTo}
              onChange={(event) => setTestTo(event.target.value)}
              placeholder="email tujuan tes"
              aria-label="Email tujuan tes"
              className="h-10 w-56 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50"
            />
            <button
              type="button"
              onClick={() => void sendTest()}
              disabled={testing || !testTo}
              className="h-10 rounded-xl border border-[#C9A96E]/40 px-4 text-[13px] text-[#C9A96E] inline-flex items-center gap-2 hover:bg-[#C9A96E]/10 cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {testing ? 'Mengirim...' : 'Kirim Email Tes'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHelpOpen((open) => !open)}
          aria-expanded={helpOpen}
          className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
          Cara mendapat App Password Gmail
          <ChevronDown
            className={`h-4 w-4 transition-transform ${
              helpOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {helpOpen && (
          <ol className="mt-3 space-y-2 rounded-xl bg-white/[0.03] hairline p-4 text-[13px] leading-6 text-[#C9C9C9] list-decimal list-inside">
            <li>
              Buka <b>myaccount.google.com</b> dengan akun Gmail yang akan
              dipakai mengirim.
            </li>
            <li>
              Menu <b>Keamanan</b> → aktifkan <b>Verifikasi 2 Langkah</b>.
            </li>
            <li>
              Buka <b>myaccount.google.com/apppasswords</b>.
            </li>
            <li>
              Buat nama aplikasi baru, misalnya <b>GLM Store</b>, lalu klik{' '}
              <b>Buat</b>.
            </li>
            <li>
              Salin 16 huruf sandi yang muncul dan tempel di kolom{' '}
              <b>App Password</b>.
            </li>
            <li>
              Klik <b>Simpan Email</b>, lalu <b>Kirim Email Tes</b> ke email
              kamu sendiri.
            </li>
          </ol>
        )}
      </Section>

      <div className="sticky bottom-4 flex justify-end pointer-events-none">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="btn-gold pointer-events-auto h-11 px-6 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" aria-hidden="true" />
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      <Section
        title="Riwayat Email Keluar"
        desc="Semua email yang dipicu website. Status menunjukkan apakah email terkirim, gagal, atau masih mode demo."
      >
        <button
          type="button"
          onClick={() => setOutboxOpen((open) => !open)}
          className="inline-flex items-center gap-2 text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
          aria-expanded={outboxOpen}
        >
          {outbox.length} email
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              outboxOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {outboxOpen && (
          <ul className="mt-4 space-y-2">
            {outbox.length === 0 ? (
              <li className="text-sm text-[#8A8A8A]">Belum ada email.</li>
            ) : (
              outbox.map((item) => (
                <li
                  key={item.id}
                  className="hairline rounded-xl bg-white/[0.03] px-4 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[#F5F5F5]">{item.subjek}</span>
                    <span className="text-[#9C9C9C]">ke {item.to}</span>
                    {item.kode && (
                      <code className="text-xs text-[#C9A96E] bg-[#C9A96E]/8 rounded px-2 py-0.5">
                        kode: {item.kode}
                      </code>
                    )}
                    <span
                      className={`ml-auto text-[11px] ${
                        item.status === 'sent'
                          ? 'text-emerald-400'
                          : item.status === 'failed'
                            ? 'text-red-400'
                            : 'text-[#8A8A8A]'
                      }`}
                    >
                      {item.status === 'sent'
                        ? 'terkirim'
                        : item.status === 'failed'
                          ? 'gagal'
                          : 'demo'}{' '}
                      | {waktuLengkap(item.at)}
                    </span>
                  </div>
                  {item.status === 'failed' && item.error && (
                    <p className="mt-1.5 text-[12px] leading-5 text-red-400/80 break-words">
                      {item.error}
                    </p>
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

function Section({
  title,
  desc,
  children,
}: {
  title: string
  desc: string
  children: ReactNode
}) {
  return (
    <section className="hairline rounded-2xl bg-[#111111] p-5 md:p-6">
      <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
        {title}
      </h2>
      <p className="text-xs text-[#8A8A8A] mt-1 mb-4">{desc}</p>
      {children}
    </section>
  )
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid sm:grid-cols-2 gap-3.5">{children}</div>
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  span = false,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  span?: boolean
  placeholder?: string
}) {
  return (
    <label className={`block ${span ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 tabular-nums"
      />
    </label>
  )
}
