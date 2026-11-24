'use client'

import { useEffect, useRef, useState } from 'react'
import { Search, ShoppingCart, Menu, X, LogIn } from 'lucide-react'
import { useApp } from '@/lib/store'
import CustomerLoginDialog from './CustomerLoginDialog'
import { api } from '@/lib/format'
import type { AuthUser } from '@/lib/types'
import { toast } from 'sonner'

const LINKS = [
  { label: 'Beranda', href: '#beranda' },
  { label: 'Produk', href: '#produk' },
  { label: 'Testimoni', href: '#testimoni' },
  { label: 'Keunggulan', href: '#keunggulan' },
  { label: 'Kontak', href: '#kontak' },
]

/**
 * Glass navbar that hides on scroll down and returns on scroll up.
 * TAMU: cuma logo, menu, cari, dan tombol "Masuk" — tanpa keranjang,
 * tanpa ikon orang, tanpa "Belanja Sekarang", tanpa alamat toko di atas.
 *
 * PINTU RAHASIA TIM: klik logo LIMA kali (tanpa jeda lama) → halaman Masuk
 * tim (#/masuk, dilindungi kata sandi + PIN perangkat). Tidak ada petunjuk
 * visual di mana pun — pengunjung biasa tidak tahu pintu ini ada.
 */
export default function Navbar() {
  const logoText = useApp((s) => s.settings?.logoText || 'GLM')
  const logoUrl = useApp((s) => s.settings?.logoUrl || '')
  const cartCount = useApp((s) => s.cart.reduce((a, c) => a + c.qty, 0))
  const setCartOpen = useApp((s) => s.setCartOpen)
  const setSearchOpen = useApp((s) => s.setSearchOpen)
  const mobileOpen = useApp((s) => s.mobileMenuOpen)
  const setMobileOpen = useApp((s) => s.setMobileMenuOpen)
  const user = useApp((s) => s.user)
  const setUser = useApp((s) => s.setUser)

  // AKUN TERINGAT DI PERANGKAT INI — habis logout, tinggal klik PP/username = langsung masuk
  const [chipAkun, setChipAkun] = useState<{ username: string; name: string } | null>(null)
  useEffect(() => {
    if (user) {
      setChipAkun(null)
      return
    }
    const ambil = (sisa: number) => {
      api<{ items: Array<{ username: string; name: string; role: string }> }>('/api/auth/remembered')
        .then((d) => setChipAkun(d.items[0] || null))
        .catch(() => {
          // jaringan/compile dingin — coba sekali lagi sebelum menyerah
          if (sisa > 0) setTimeout(() => ambil(sisa - 1), 2500)
          else setChipAkun(null)
        })
    }
    ambil(1)
  }, [user?.id])

  const masukCepat = async () => {
    if (!chipAkun) return
    try {
      const r = await api<{ ok: boolean; user: AuthUser }>('/api/auth/remembered', {
        method: 'POST',
        json: { username: chipAkun.username },
      })
      setUser({ ...r.user })
      toast.success(`Halo lagi, ${r.user.name}! Langsung masuk — tanpa sandi & PIN.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal masuk cepat')
      setChipAkun(null)
    }
  }

  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const custOpen = useApp((s) => s.custLoginOpen)
  const setCustOpen = useApp((s) => s.setCustLoginOpen)
  const lastY = useRef(0)
  // penghitung klik rahasia logo (pintu tim) — tidak dirender, tidak terlihat
  const logoClicks = useRef(0)
  const logoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 24)
      if (y > 140 && y > lastY.current + 4) setHidden(true)
      else if (y < lastY.current - 4 || y < 140) setHidden(false)
      lastY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const onLogoClick = () => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })

    // ---- pintu rahasia: 5 klik logo beruntun → halaman Masuk tim ----
    logoClicks.current += 1
    if (logoTimer.current) clearTimeout(logoTimer.current)
    if (logoClicks.current >= 5) {
      logoClicks.current = 0
      window.location.hash = '#/masuk'
      return
    }
    logoTimer.current = setTimeout(() => {
      logoClicks.current = 0
    }, 1600)
  }

  const go = (href: string) => {
    setMobileOpen(false)
    const el = document.querySelector(href)
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <header
      className={`fixed top-0 inset-x-0 z-[60] transition-transform duration-500 ${
        hidden ? '-translate-y-full' : 'translate-y-0'
      }`}
    >
      {/* container presisi: selalu 24px lebih sempit dari layar, di tengah, maks 1280px */}
      <div
        style={{ width: 'calc(100% - 24px)', maxWidth: 1280, marginLeft: 'auto', marginRight: 'auto' }}
        className={`transition-all duration-500 ${scrolled ? 'py-2' : 'py-3 md:py-4'}`}
      >
        <nav className="glass hairline rounded-2xl px-3 sm:px-4 md:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4" aria-label="Navigasi utama">
          <button
            type="button"
            onClick={onLogoClick}
            className="flex items-center gap-2 cursor-pointer select-none shrink-0"
            aria-label={`${logoText} beranda`}
          >
            {logoUrl ? (
              <img src={logoUrl} alt={`Logo ${logoText}`} className="h-7 w-auto" />
            ) : (
              <span className="font-display font-bold text-xl tracking-[0.22em] text-[#F5F5F5]">
                {logoText}<span className="text-[#C9A96E]">.</span>
              </span>
            )}
          </button>

          <div className="hidden md:flex items-center gap-7">
            {LINKS.map((l) => (
              <button
                key={l.href}
                type="button"
                onClick={() => go(l.href)}
                className="text-sm text-[#B3B3B3] hover:text-[#F5F5F5] transition-colors duration-300 cursor-pointer"
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-3 shrink-0">
            {/* profil / PP di pojok kanan atas — hanya yang sudah login */}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  window.location.hash =
                    user.role === 'CUSTOMER' ? '#/dasbor/pembelian' : '#/dasbor'
                }}
                title={`${user.name} — buka dasbor saya`}
                aria-label={`Profil ${user.name}`}
                className="flex items-center gap-2 h-9 pl-1 pr-2.5 rounded-full hairline hover:border-[#C9A96E]/40 transition-colors cursor-pointer"
              >
                {user.image ? (
                   
                  <img
                    src={user.image}
                    alt=""
                    width={28}
                    height={28}
                    className="w-7 h-7 rounded-full object-cover ring-1 ring-[#C9A96E]/50"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-[#C9A96E] text-[#0A0A0A] grid place-items-center text-[11px] font-bold">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:block max-w-[110px] truncate text-[12px] text-[#D9D9D9]">
                  {user.name}
                </span>
              </button>
            )}
            {!user && chipAkun && (
              <button
                type="button"
                onClick={masukCepat}
                title="Masuk cepat — akun terakhir di perangkat ini, tanpa sandi & PIN"
                className="btn-gold h-9 px-3 md:px-4 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black/30 text-[11px] font-bold">
                  {chipAkun.name.charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[9rem] truncate">{chipAkun.name}</span>
              </button>
            )}
            {!user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  setCustOpen(true)
                }}
                className="btn-outline h-9 px-3.5 md:px-4 rounded-xl text-sm text-[#EDEDED] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Masuk
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="p-2.5 rounded-xl text-[#B3B3B3] hover:text-[#F5F5F5] hover:bg-white/5 transition-colors cursor-pointer"
                aria-label="Cari laptop"
              >
                <Search className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="relative p-2.5 rounded-xl text-[#B3B3B3] hover:text-[#F5F5F5] hover:bg-white/5 transition-colors cursor-pointer"
                aria-label={`Keranjang, ${cartCount} item`}
              >
                <ShoppingCart className="w-[18px] h-[18px]" aria-hidden="true" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C9A96E] text-[#0A0A0A] text-[10px] font-bold grid place-items-center tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  go('#produk')
                }}
                className="btn-gold hidden md:inline-flex h-9 px-4 rounded-xl text-sm items-center cursor-pointer"
              >
                Belanja Sekarang
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden p-2.5 rounded-xl text-[#B3B3B3] cursor-pointer"
              aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </nav>

        {mobileOpen && (
          <div className="md:hidden glass hairline rounded-2xl mt-2 p-3 flex flex-col">
            {LINKS.map((l) => (
              <button
                key={l.href}
                type="button"
                onClick={() => go(l.href)}
                className="text-left px-4 py-3 rounded-xl text-sm text-[#D9D9D9] hover:bg-white/5 hover:text-[#F5F5F5] transition-colors cursor-pointer"
              >
                {l.label}
              </button>
            ))}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  go('#produk')
                }}
                className="btn-gold h-10 rounded-xl mt-2 text-sm cursor-pointer"
              >
                Belanja Sekarang
              </button>
            )}
          </div>
        )}
      </div>

      {/* login pelanggan ringan */}
      <CustomerLoginDialog open={custOpen} onClose={() => setCustOpen(false)} />
    </header>
  )
}
