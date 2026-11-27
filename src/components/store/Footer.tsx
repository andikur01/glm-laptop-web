'use client'

import { useState } from 'react'
import { MessageCircle, Instagram, Music2, Mail, MapPin, Send, Check, Lock, Navigation } from 'lucide-react'
import { useApp } from '@/lib/store'
import { api } from '@/lib/format'
import { toast } from 'sonner'

function NewsletterForm() {
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  // TAMU: tidak bisa mengirim pesan — wajib login dulu (pesanan bos)
  if (!user) {
    return (
      <div className="max-w-sm">
        <button
          type="button"
          onClick={() => setCustLoginOpen(true)}
          className="w-full h-11 rounded-xl hairline bg-white/[0.03] px-4 text-sm text-[#9C9C9C] inline-flex items-center justify-center gap-2 hover:border-[#C9A96E]/40 hover:text-[#F5F5F5] transition-colors cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5 text-[#C9A96E]" aria-hidden="true" />
          Masuk dulu untuk kirim pesan
        </button>
        <p className="mt-1.5 text-[11px] text-[#6f6f6f]">Khusus akun terdaftar — cukup username.</p>
      </div>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    setLoading(true)
    try {
      await api('/api/newsletter', { method: 'POST', json: { email } })
      setDone(true)
      toast.success('Terima kasih! Kamu akan dapat kabar promo terbaru.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mendaftar')
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <p className="inline-flex items-center gap-2 text-sm text-emerald-400">
        <Check className="w-4 h-4" aria-hidden="true" /> Email kamu sudah terdaftar.
      </p>
    )
  }

  return (
    <form onSubmit={submit} className="flex gap-2 max-w-sm">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="email@kamu.com"
        aria-label="Email untuk newsletter"
        className="flex-1 h-11 rounded-xl bg-white/[0.04] hairline px-4 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
      />
      <button
        type="submit"
        disabled={loading}
        className="btn-gold h-11 w-11 rounded-xl grid place-items-center cursor-pointer disabled:opacity-60"
        aria-label="Daftar newsletter"
      >
        <Send className="w-4 h-4" aria-hidden="true" />
      </button>
    </form>
  )
}

export function Footer() {
  const s = useApp((st) => st.settings)
  const logoText = s?.logoText || 'GLM'

  const nav = [
    { label: 'Beranda', href: '#beranda' },
    { label: 'Produk', href: '#produk' },
    { label: 'Testimoni (Mading)', href: '#/testimoni' },
    { label: 'Kata Pelanggan', href: '#/kata-pelanggan' },
    { label: 'Chat Tim', href: '#/chat' },
    { label: 'Keunggulan', href: '#keunggulan' },
    { label: 'Kontak', href: '#kontak' },
  ]

  // ---- lokasi toko: ikut alamat terstruktur dari dasbor admin ----
  const lat = parseFloat(s?.addrLat || '')
  const lon = parseFloat(s?.addrLon || '')
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon)
  const address = s?.address || 'Jakarta, Indonesia'
  const barisUtama = [s?.addrDesa, s?.addrKota].filter(Boolean).join(', ') || address
  const barisWilayah = [
    s?.addrKecamatan ? `Kec. ${s.addrKecamatan}` : '',
    s?.addrProvinsi || '',
  ]
    .filter(Boolean)
    .join(' · ')
  // peta menempel pada titik toko kalau koordinat sudah ada (dari tombol lokasi admin)
  const d = 0.004
  const mapSrc = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${(lon - d).toFixed(6)},${(lat - d).toFixed(6)},${(lon + d).toFixed(6)},${(lat + d).toFixed(6)}&layer=mapnik&marker=${lat},${lon}`
    : `https://maps.google.com/maps?q=${encodeURIComponent(address)}&output=embed`
  const navHref = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
    : `https://www.google.com/maps/search/${encodeURIComponent(address)}`

  return (
    <footer id="kontak" className="relative border-t border-white/5 overflow-hidden" aria-label="Kontak dan informasi toko">
      <div className="mx-auto max-w-7xl px-4 md:px-8 pt-20 pb-8">
        <div className="grid md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <p className="font-display text-xl font-bold tracking-[0.2em] text-[#F5F5F5]">
              {logoText}<span className="text-[#C9A96E]">.</span>
            </p>
            <p className="mt-4 text-sm text-[#9C9C9C] leading-relaxed max-w-sm">
              Toko laptop premium dengan unit original bergaransi resmi. Belanja mudah, konsultasi gratis,
              dan pesanan langsung ditangani admin lewat WhatsApp.
            </p>
            <div className="mt-6 space-y-2.5 text-sm text-[#9C9C9C]">
              <p className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#C9A96E] shrink-0" aria-hidden="true" />
                {s?.address || 'Jakarta, Indonesia'}
              </p>
              <a href={`mailto:${s?.email || ''}`} className="flex items-center gap-2.5 hover:text-[#F5F5F5] transition-colors">
                <Mail className="w-4 h-4 text-[#C9A96E] shrink-0" aria-hidden="true" />
                {s?.email || ''}
              </a>
            </div>
            <div className="mt-6 flex gap-2.5">
              <WaGate
                className="w-10 h-10 rounded-xl hairline grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:border-[#C9A96E]/40 transition-colors"
                ariaLabel="WhatsApp toko"
              >
                <MessageCircle className="w-4.5 h-4.5" aria-hidden="true" />
              </WaGate>
              {s?.instagram && (
                <a
                  href={s.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-xl hairline grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:border-[#C9A96E]/40 transition-colors"
                  aria-label="Instagram toko"
                >
                  <Instagram className="w-4.5 h-4.5" aria-hidden="true" />
                </a>
              )}
              {s?.tiktok && (
                <a
                  href={s.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-xl hairline grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:border-[#C9A96E]/40 transition-colors"
                  aria-label="TikTok toko"
                >
                  <Music2 className="w-4.5 h-4.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <nav className="md:col-span-2" aria-label="Navigasi footer">
            <h3 className="text-xs uppercase tracking-[0.2em] text-[#6f6f6f]">Jelajah</h3>
            <ul className="mt-4 space-y-2.5">
              {nav.map((n) => (
                <li key={n.href}>
                  <a href={n.href} className="text-sm text-[#9C9C9C] hover:text-[#F5F5F5] transition-colors">
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:col-span-2">
            <h3 className="text-xs uppercase tracking-[0.2em] text-[#6f6f6f]">Jam Toko</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#9C9C9C]">
              <li>Senin - Sabtu: 09.00 - 21.00</li>
              <li>Minggu: 10.00 - 17.00</li>
              <li className="text-[#6f6f6f]">Chat WhatsApp dibalas lebih cepat</li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs uppercase tracking-[0.2em] text-[#6f6f6f]">Kabar Promo</h3>
            <p className="mt-4 text-sm text-[#9C9C9C]">Dapat kabar stok baru dan harga promo lebih dulu.</p>
            <div className="mt-4">
              <NewsletterForm />
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#6f6f6f]">
          <p>© {new Date().getFullYear()} {s?.siteName || logoText}. Semua unit original bergaransi.</p>
          <div className="flex items-center gap-4">
            <a
              href={navHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#C9A96E] transition-colors"
            >
              Lihat lokasi di Google Maps
            </a>
            {/* pintu tim TIDAK ditampilkan di sini — hanya lewat 5x klik logo (rahasia) */}
          </div>
        </div>
      </div>

      {/* ---- SEKSI PETA PALING BAWAH: alamat terstruktur + peta + navigasi ---- */}
      <div className="mx-auto max-w-7xl px-4 md:px-8 pb-16" id="lokasi">
        <div className="hairline rounded-3xl bg-[#111111] overflow-hidden">
          <div className="px-6 md:px-10 pt-8 pb-6">
            <p className="text-xs tracking-[0.22em] uppercase text-[#C9A96E]">Lokasi Toko</p>
            <p className="mt-3 font-display text-2xl md:text-3xl font-bold text-[#F5F5F5] leading-snug">
              {barisUtama}
            </p>
            {barisWilayah && (
              <p className="mt-1.5 text-sm text-[#9C9C9C]">{barisWilayah}</p>
            )}
            <p className="mt-2 text-xs text-[#6f6f6f]">
              Klik peta di bawah untuk buka navigasi (Google Maps) ke lokasi toko.
            </p>
          </div>
          <div className="relative">
            <iframe
              title="Peta lokasi toko GLM"
              src={mapSrc}
              loading="lazy"
              className="w-full h-[190px] sm:h-[240px] md:h-[340px] border-0 block"
            />
            {/* seluruh peta diklik → langsung ke navigasi tempat toko */}
            <a
              href={navHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buka navigasi ke lokasi toko"
              className="absolute inset-0 z-10 group"
            >
              <span className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-[#0A0A0A]/90 hairline px-5 py-2.5 text-sm text-[#C9A96E] shadow-2xl shadow-black/60 group-hover:bg-[#C9A96E] group-hover:text-[#0A0A0A] transition-colors">
                <Navigation className="w-4 h-4" aria-hidden="true" /> Petunjuk Arah ke Toko
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* oversized wordmark */}
      <div
        className="font-display font-bold text-center leading-none select-none pointer-events-none text-[22vw] -mb-[0.16em] text-transparent"
        style={{ WebkitTextStroke: '1px rgba(201,169,110,0.16)' }}
        aria-hidden="true"
      >
        {logoText}
      </div>
    </footer>
  )
}

/** Gerbang WA: tamu WAJIB masuk dulu — tidak bisa kirim pesan sebelum login. */
export function WaGate({
  className,
  ariaLabel,
  message,
  children,
  ...rest
}: {
  className: string
  ariaLabel: string
  message?: string
  children: React.ReactNode
  onPointerDown?: (e: React.PointerEvent) => void
  onPointerMove?: (e: React.PointerEvent) => void
  onPointerUp?: (e: React.PointerEvent) => void
}) {
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)
  const waNumber = useApp((s) => s.settings?.waNumber || '')

  if (user) {
    return (
      <a
        href={`https://wa.me/${waNumber}?text=${encodeURIComponent(message || 'Halo GLM Laptop Store!')}`}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        aria-label={ariaLabel}
        {...rest}
      >
        {children}
      </a>
    )
  }
  return (
    <button
      type="button"
      onClick={() => {
        setCustLoginOpen(true)
        toast.info('Masuk dulu ya — baru bisa kirim pesan ke admin.')
      }}
      className={className}
      aria-label={`${ariaLabel} (perlu masuk)`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function WAFloat() {
  return (
    <div className="fixed bottom-5 right-5 z-[65]">
      <WaGate
        className="w-13 h-13 md:w-14 md:h-14 rounded-full btn-gold grid place-items-center pulse-ring"
        ariaLabel="Chat admin via WhatsApp"
        message="Halo GLM Laptop Store! Saya mau tanya stok laptop."
      >
        <MessageCircle className="w-6 h-6" aria-hidden="true" />
      </WaGate>
    </div>
  )
}
