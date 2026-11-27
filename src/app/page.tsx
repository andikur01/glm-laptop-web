'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '@/lib/store'
import { api } from '@/lib/format'
import { toast } from 'sonner'
import type { AuthUser, Settings } from '@/lib/types'
import StoreApp from '@/components/store/StoreApp'
import AuthApp from '@/components/auth/AuthApp'
import DashApp from '@/components/dash/DashApp'
import TestimonialsWall from '@/components/store/TestimonialsWall'
import KataPelanggan from '@/components/store/KataPelanggan'
import FloatingDock from '@/components/store/FloatingDock'
import SaleModal from '@/components/dash/SaleModal'
import ChatWall from '@/components/store/ChatWall'

type View = 'store' | 'masuk' | 'daftar' | 'setup' | 'dasbor' | 'testimoni' | 'chat' | 'kata'

function viewFromHash(): View {
  const h = window.location.hash.replace(/^#\/?/, '')
  if (h.startsWith('dasbor')) return 'dasbor'
  if (h.startsWith('masuk')) return 'masuk'
  if (h.startsWith('daftar')) return 'daftar'
  if (h.startsWith('setup')) return 'setup'
  if (h.startsWith('testimoni')) return 'testimoni'
  if (h.startsWith('kata-pelanggan')) return 'kata'
  if (h.startsWith('chat')) return 'chat'
  return 'store'
}

export default function Page() {
  const [view, setView] = useState<View>(() => (typeof window === 'undefined' ? 'store' : viewFromHash()))
  const [ready, setReady] = useState(false)
  const setUser = useApp((s) => s.setUser)
  const setSettings = useApp((s) => s.setSettings)

  // kategori dinamis: daftar chip filter toko & dasbor dari database.
  // Muat ulang setiap tab toko kembali fokus — perubahan kategori di dasbor
  // (tab lain) langsung ikut di toko, tidak lagi tampil kategori lama.
  useEffect(() => {
    const muat = () =>
      api<{ items: { key: string; label: string }[] }>('/api/categories')
        .then((d) => useApp.getState().setCategories(d.items))
        .catch(() => {})
    muat()
    const onFokus = () => {
      if (document.visibilityState === 'visible') muat()
    }
    window.addEventListener('focus', onFokus)
    document.addEventListener('visibilitychange', onFokus)
    return () => {
      window.removeEventListener('focus', onFokus)
      document.removeEventListener('visibilitychange', onFokus)
    }
  }, [])

  useEffect(() => {
    const onHash = () => setView(viewFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // kunjungan: kirim path setiap pindah halaman (dedupe 2 menit ada di server)
  useEffect(() => {
    const kirim = () => {
      const path = window.location.hash.replace(/^#/, '') || '/'
      fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }) }).catch(() => {})
    }
    kirim()
    window.addEventListener('hashchange', kirim)
    return () => window.removeEventListener('hashchange', kirim)
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [status, me] = await Promise.all([
          api<{ needsSetup: boolean; registerEnabled: boolean }>('/api/status'),
          api<{ user: AuthUser | null; impersonating?: boolean; impersonatorName?: string | null }>('/api/auth/me'),
        ])
        if (!alive) return
        if (me.user) setUser({ ...me.user, provider: me.user.provider, hasPin: me.user.hasPin })
        useApp.setState({ impersonating: !!me.impersonating, impersonatorName: me.impersonatorName ?? null })
        if (status.needsSetup) {
          api<Settings>('/api/settings').then((s) => setSettings(s)).catch(() => {})
          window.location.hash = '#/setup'
          setView('setup')
        } else {
          api<Settings>('/api/settings').then((s) => setSettings(s)).catch(() => {})
        }
      } catch {
        // offline: still render the store shell
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
     
  }, [])

  // info sesi habis: api() memaksa keluar saat 401 — tampilkan pesannya sekali di halaman masuk
  useEffect(() => {
    const info = () => {
      if (window.location.hash.startsWith('#/masuk') && sessionStorage.getItem('glm_sesi_habis')) {
        sessionStorage.removeItem('glm_sesi_habis')
        toast.info('Sesi Anda berakhir — silakan masuk lagi.')
      }
    }
    info()
    window.addEventListener('hashchange', info)
    return () => window.removeEventListener('hashchange', info)
  }, [])

  // guard: dasbor needs a session
  useEffect(() => {
    if (!ready) return
    const user = useApp.getState().user
    if (view === 'dasbor' && !user) {
      window.location.hash = '#/masuk'
      setView('masuk')
    }
  }, [view, ready])

  if (!ready) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-[#0A0A0A]">
        <div className="font-display text-3xl tracking-[0.35em] text-[#C9A96E]">GLM</div>
      </div>
    )
  }

  const utama = (
    <AnimatePresence mode="wait">
      <motion.div
        key={view}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        {view === 'store' && <StoreApp />}
        {view === 'masuk' && <AuthApp screen="masuk" />}
        {view === 'daftar' && <AuthApp screen="daftar" />}
        {view === 'setup' && <AuthApp screen="setup" />}
        {view === 'dasbor' && <DashApp />}
        {view === 'testimoni' && <TestimonialsWall />}
        {view === 'kata' && <KataPelanggan />}
        {view === 'chat' && <ChatWall />}
      </motion.div>
    </AnimatePresence>
  )

  return (
    <>
      {utama}
      <FloatingDock />
      <SaleModal />
    </>
  )
}
