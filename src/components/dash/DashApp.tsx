'use client'
import LiveWibClock from './LiveWibClock'

import { useEffect, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import {
  LayoutDashboard, Laptop, Activity, Smartphone, Users, Settings as SettingsIcon,
  UserCog, LogOut, Menu, X, Eye, ShoppingBag, ShieldCheck, Github, Facebook,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { useApp } from '@/lib/store'
import { api, waktuLengkap } from '@/lib/format'
import type { ActivityLog } from '@prisma/client'
import Overview from './Overview'
import CatalogPage from './CatalogPage'
import ActivityPage from './ActivityPage'
import DevicesPage from './DevicesPage'
import AccountsPage from './AccountsPage'
import SettingsPage from './SettingsPage'
import MyAccountPage from './MyAccountPage'
import PurchasesPage from './PurchasesPage'
import StrukPage from './StrukPage'
import AutoPostPage from './AutoPostPage'

type Sub =
  | 'ringkasan'
  | 'katalog'
  | 'aktivitas'
  | 'perangkat'
  | 'akun'
  | 'pembelian'
  | 'pengaturan'
  | 'autopost'
  | 'akun-saya'
  | 'struk'

/** keep hash mutations out of component scope for the react compiler */
function setHash(h: string) {
  window.location.hash = h
}

function subFromHash(): Sub {
  const h = window.location.hash.replace(/^#\/dasbor\/?/, '').split('?')[0] // struk?id=… → struk
  const valid: Sub[] = ['ringkasan', 'katalog', 'aktivitas', 'perangkat', 'akun', 'pembelian', 'pengaturan', 'autopost', 'akun-saya', 'struk']
  return (valid.includes(h as Sub) ? h : 'ringkasan') as Sub
}

const TITLES: Record<Sub, string> = {
  ringkasan: 'Ringkasan',
  katalog: 'Katalog Laptop',
  aktivitas: 'Log Aktivitas',
  perangkat: 'Perangkat Pengunjung',
  akun: 'Manajemen Akun',
  pembelian: 'Pembelian & Garansi',
  pengaturan: 'Pengaturan Situs',
  autopost: 'Auto-Post FB',
  'akun-saya': 'Akun Saya',
  struk: 'Struk Pembelian',
}

export default function DashApp() {
  const user = useApp((s) => s.user)
  const setUser = useApp((s) => s.setUser)
  const impersonating = useApp((s) => s.impersonating)
  const impersonatorName = useApp((s) => s.impersonatorName)
  const logoText = useApp((s) => s.settings?.logoText || 'GLM')
  const [sub, setSub] = useState<Sub>(() =>
    typeof window === 'undefined' ? 'ringkasan' : subFromHash()
  )
  const [menuOpen, setMenuOpen] = useState(false)
  const [liveLog, setLiveLog] = useState<ActivityLog | null>(null)
  const isOwner = user?.role === 'OWNER'

  useEffect(() => {
    const onHash = () => setSub(subFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // halaman aktif setelah disesuaikan dengan role (turunan render, bukan efek)
  const ROLE_PAGES: Record<string, Sub[]> = {
    OWNER: ['ringkasan', 'katalog', 'pembelian', 'struk', 'aktivitas', 'perangkat', 'akun', 'pengaturan', 'autopost', 'akun-saya'],
    STAFF: ['ringkasan', 'katalog', 'pembelian', 'struk', 'akun', 'akun-saya'],
    CUSTOMER: ['pembelian', 'akun-saya'],
  }
  const roleOk = user ? ROLE_PAGES[user.role] || ROLE_PAGES.CUSTOMER : null
  const activeSub: Sub =
    roleOk && !roleOk.includes(sub)
      ? user?.role === 'CUSTOMER'
        ? 'pembelian'
        : 'ringkasan'
      : sub

  const go = (s: Sub) => {
    setHash(`#/dasbor/${s}`)
    setSub(s)
    setMenuOpen(false)
  }

  // presence heartbeat: the owner always knows where this session is
  useEffect(() => {
    if (!user) return
    const beat = () => api('/api/auth/heartbeat', { method: 'POST', json: { path: `#/dasbor/${sub}` } }).catch(() => {})
    beat()
    const t = setInterval(beat, 25000)
    return () => clearInterval(t)
  }, [user, sub])

  // POLL RIWAYAT POST FB (GitHub riwayat_post.json) — buka dasbor + tiap 30 detik:
  // entri baru → toast hijau "Berhasil Post ke Facebook Marketplace" + jadwal berikutnya
  useEffect(() => {
    if (!user || user.role === 'CUSTOMER') return
    let hidup = true
    let lihat: Set<string>
    try {
      lihat = new Set<string>(JSON.parse(localStorage.getItem('glm_fb_seen') || '[]') as string[])
    } catch {
      lihat = new Set<string>()
    }
    const poll = async () => {
      try {
        const r = await api<{
          configured: boolean
          semua: { id?: string | number; waktu?: string; merek?: string; judul_post?: string }[]
          jadwal: { jadwal_berikutnya?: string } | null
        }>('/api/github', { method: 'POST', json: { action: 'poll' } })
        if (!hidup || !r?.configured) return
        for (const e of r.semua) {
          const kunci = `${String(e.id)}|${e.waktu}`
          if (lihat.has(kunci)) continue
          lihat.add(kunci)
          toast.success(`Berhasil Post ke Facebook Marketplace: ${e.merek || e.judul_post || '-'}`, {
            description: `Tayang ${e.waktu || '-'} WIB${r.jadwal?.jadwal_berikutnya ? ` · Post berikutnya: ${r.jadwal.jadwal_berikutnya} WIB` : ''}`,
            duration: 9000,
          })
        }
        localStorage.setItem('glm_fb_seen', JSON.stringify([...lihat].slice(-200)))
      } catch {
        // GitHub belum terhubung — diamkan
      }
    }
    poll()
    const t = setInterval(poll, 30000)
    return () => {
      hidup = false
      clearInterval(t)
    }
  }, [user])

  // live activity toast for owners (catalog changes by staff, logins, etc.)
  useEffect(() => {
    if (!user || !isOwner) return
    let socket: Socket | null = null
    try {
      socket = io('/?XTransformPort=3003', {
        path: '/',
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
      })
      socket.on('glm:activity', (entry: { id: string; actor: string; action: string; detail: string; at: string }) => {
        setLiveLog(entry)
      })
    } catch {
      // realtime offline
    }
    return () => socket?.disconnect()
  }, [user, isOwner])

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
    useApp.setState({ impersonating: false, impersonatorName: null })
    setHash('#/')
  }

  const exitImpersonation = async () => {
    await api('/api/impersonate', { method: 'DELETE' }).catch(() => {})
    useApp.setState({ impersonating: false, impersonatorName: null })
    await api<{ user: typeof user | null }>('/api/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => {})
    setHash('#/dasbor/ringkasan')
    setSub('ringkasan')
  }

  if (!user) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#0A0A0A]">
        <p className="text-sm text-[#8A8A8A]">Sesi tidak ditemukan. Mengalihkan...</p>
      </div>
    )
  }

  const NAV: { key: Sub; label: string; icon: typeof Laptop; roles: string[] }[] = [
    { key: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard, roles: ['OWNER', 'STAFF'] },
    { key: 'katalog', label: 'Katalog Laptop', icon: Laptop, roles: ['OWNER', 'STAFF'] },
    { key: 'pembelian', label: 'Pembelian & Garansi', icon: ShoppingBag, roles: ['OWNER', 'STAFF', 'CUSTOMER'] },
    { key: 'aktivitas', label: 'Log Aktivitas', icon: Activity, roles: ['OWNER'] },
    { key: 'perangkat', label: 'Perangkat', icon: Smartphone, roles: ['OWNER'] },
    { key: 'akun', label: 'Manajemen Akun', icon: Users, roles: ['OWNER', 'STAFF'] },
    { key: 'pengaturan', label: 'Pengaturan Situs', icon: SettingsIcon, roles: ['OWNER'] },
    { key: 'autopost', label: 'Auto-Post FB', icon: Github, roles: ['OWNER'] },
    { key: 'akun-saya', label: 'Akun Saya', icon: UserCog, roles: ['OWNER', 'STAFF', 'CUSTOMER'] },
  ]

  const nav = NAV.filter((n) => n.roles.includes(user.role))
  const initial = user.name.trim().charAt(0).toUpperCase()

  // Label role yang terlihat di pojok kanan atas. Karyawan tampil sebagai "Admin"
  // agar yakin sedang memegang kendali penuh; pemilik tetap tampil sebagai "Pemilik".
  const roleChip = user.role === 'OWNER' ? 'Pemilik' : user.role === 'STAFF' ? 'ADMIN' : 'Pelanggan'

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex" style={{ minHeight: '100dvh' }}>
      {/* sidebar (desktop) */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-white/8 bg-[#0D0D0D] p-4 sticky top-0 h-screen">
        <div className="font-display text-xl font-bold tracking-[0.2em] text-[#F5F5F5] px-2 py-3">
          {logoText}<span className="text-[#C9A96E]">.</span>
        </div>
        <nav className="mt-4 space-y-1 flex-1" aria-label="Menu dasbor">
          {nav.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => go(key)}
              aria-current={activeSub === key ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 h-10 rounded-xl text-sm transition-colors cursor-pointer ${
                activeSub === key
                  ? 'bg-[#C9A96E]/12 text-[#C9A96E] border border-[#C9A96E]/25'
                  : 'text-[#9C9C9C] hover:text-[#F5F5F5] hover:bg-white/4 border border-transparent'
              }`}
            >
              <Icon className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="hairline rounded-2xl bg-white/[0.03] p-3.5 mt-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#C9A96E] text-[#0A0A0A] grid place-items-center font-bold text-sm">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#F5F5F5] truncate">{user.name}</p>
              <p className="text-[11px] text-[#8A8A8A] truncate">{user.email}</p>
              <p className="text-[10px] uppercase tracking-wider text-[#C9A96E] mt-0.5">{roleChip}</p>
            </div>
          </div>
          {user.role !== 'CUSTOMER' && (
            <button
              type="button"
              onClick={logout}
              className="mt-3 w-full h-9 rounded-lg hairline text-xs text-[#9C9C9C] hover:text-[#e5484d] hover:border-[#e5484d]/40 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Keluar
            </button>
          )}
        </div>
      </aside>

      {/* main */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* impersonation banner */}
        {impersonating && (
          <div className="sticky top-0 z-40 bg-[#C9A96E] text-[#0A0A0A] px-4 md:px-8 h-10 flex items-center justify-between gap-3">
            <p className="text-[13px] font-medium inline-flex items-center gap-2 truncate">
              <Eye className="w-4 h-4" aria-hidden="true" />
              Melihat sebagai {user.name}
              {impersonatorName ? ` (masuk oleh ${impersonatorName})` : ''}
            </p>
            <button type="button" onClick={exitImpersonation} className="text-[13px] font-semibold hover:underline cursor-pointer shrink-0">
              Kembali ke akunku
            </button>
          </div>
        )}

        <header className="flex items-center gap-3 px-4 md:px-8 h-16 border-b border-white/8">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="md:hidden p-2 text-[#9C9C9C] cursor-pointer"
            aria-label="Buka menu"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-display text-lg font-semibold text-[#F5F5F5]">{TITLES[activeSub]}</h1>
          <div className="flex-1" />
          <LiveWibClock />
            <span
            className={`inline-flex items-center gap-1.5 text-[11px] rounded-full px-2.5 py-1 border ${
              user.role === 'CUSTOMER'
                ? 'border-white/12 text-[#9C9C9C] bg-white/[0.04]'
                : 'border-[#C9A96E]/40 text-[#E8D5AE] bg-[#C9A96E]/8'
            }`}
            title={user.role === 'STAFF' ? 'Akses admin toko' : undefined}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {roleChip}
          </span>
          <span className="hidden sm:inline-flex items-center gap-2 text-xs text-[#8A8A8A]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 blink-dot" aria-hidden="true" /> Live
          </span>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={sub}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeSub === 'ringkasan' && <Overview />}
              {activeSub === 'katalog' && <CatalogPage />}
              {activeSub === 'pembelian' && <PurchasesPage />}
              {activeSub === 'struk' && <StrukPage />}
              {activeSub === 'aktivitas' && <ActivityPage />}
              {activeSub === 'perangkat' && isOwner && <DevicesPage />}
              {activeSub === 'akun' && <AccountsPage />}
              {activeSub === 'pengaturan' && isOwner && <SettingsPage />}
              {activeSub === 'autopost' && isOwner && <AutoPostPage />}
              {activeSub === 'akun-saya' && <MyAccountPage />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* mobile drawer */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 md:hidden"
            onClick={() => setMenuOpen(false)}
          >
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-y-0 left-0 w-64 bg-[#0D0D0D] border-r border-white/8 p-4 flex flex-col"
            >
              <div className="flex items-center justify-between px-2 py-3">
                <span className="font-display text-xl font-bold tracking-[0.2em]">{logoText}<span className="text-[#C9A96E]">.</span></span>
                <button type="button" onClick={() => setMenuOpen(false)} className="p-2 text-[#9C9C9C] cursor-pointer" aria-label="Tutup menu">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="mt-2 space-y-1" aria-label="Menu dasbor">
                {nav.map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => go(key)}
                    className={`w-full flex items-center gap-3 px-3.5 h-10 rounded-xl text-sm transition-colors cursor-pointer ${
                      sub === key ? 'bg-[#C9A96E]/12 text-[#C9A96E]' : 'text-[#9C9C9C] hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5" aria-hidden="true" /> {label}
                  </button>
                ))}
              </nav>
              {user.role !== 'CUSTOMER' && (
                <button
                  type="button"
                  onClick={logout}
                  className="mt-auto h-10 rounded-xl hairline text-sm text-[#e5484d] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" /> Keluar
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* live activity whisper (owner only) */}
      <AnimatePresence>
        {liveLog && isOwner && (
          <motion.div
            key={liveLog.id}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onAnimationComplete={() => setTimeout(() => setLiveLog(null), 3800)}
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 glass hairline rounded-2xl px-5 py-3.5 max-w-[92vw] shadow-2xl shadow-black/60"
            role="status"
          >
            <p className="text-xs text-[#C9A96E]">{liveLog.actor}</p>
            <p className="text-sm text-[#F5F5F5]">{liveLog.detail}</p>
            <p className="text-[10px] text-[#8A8A8A] mt-0.5">{waktuLengkap(liveLog.at)}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
