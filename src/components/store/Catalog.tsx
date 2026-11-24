'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import VanillaTilt from 'vanilla-tilt'
import { Cpu, MemoryStick, HardDrive, Monitor, Plus, ChevronDown } from 'lucide-react'
import { useApp } from '@/lib/store'
import { api, rupiah } from '@/lib/format'
import { CATEGORY_LABELS, type Product } from '@/lib/types'
import { toast } from 'sonner'


function badgeFor(p: Product): string | null {
  if (p.featured) return 'Best Seller'
  const ageDays = (Date.now() - new Date(p.createdAt).getTime()) / 86400000
  if (ageDays < 14) return 'Baru'
  return null
}

function ProductCard({ p, index }: { p: Product; index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const addToCart = useApp((s) => s.addToCart)
  const setQuickView = useApp((s) => s.setQuickView)
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)
  const openSaleModal = useApp((s) => s.openSaleModal)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)
  const holdRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; x: number; y: number; aktif: boolean }>({ timer: null, x: 0, y: 0, aktif: false })

  // drag sentuhan: tekan-tahan (~0.35 dtk) lalu geser ke tombol mengambang → catat laku
  const onCardPointerDown = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement
    if (t.closest('button, a, input, select, textarea')) return
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    holdRef.current = { timer: null, x: e.clientX, y: e.clientY, aktif: false }
    holdRef.current.timer = setTimeout(() => {
      holdRef.current.aktif = true
      setGhost({ x: holdRef.current.x, y: holdRef.current.y })
    }, 350)
  }
  const onCardPointerMove = (e: React.PointerEvent) => {
    if (!holdRef.current.aktif) return
    holdRef.current.x = e.clientX
    holdRef.current.y = e.clientY
    setGhost({ x: e.clientX, y: e.clientY })
  }
  const onCardPointerUp = (e: React.PointerEvent) => {
    if (holdRef.current.timer) clearTimeout(holdRef.current.timer)
    const sedangGeser = holdRef.current.aktif
    holdRef.current.aktif = false
    setGhost(null)
    if (!sedangGeser) return
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    const diDock = !!el?.closest('[data-dock]')
    if (diDock) {
      if (user && ['OWNER', 'STAFF'].includes(user.role)) {
        openSaleModal({ productId: p.id })
      } else {
        import('sonner').then(({ toast }) => toast.info('Catat laku hanya untuk admin/karyawan'))
      }
    }
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      VanillaTilt.init(el, { max: 7, speed: 500, glare: false, scale: 1.015 })
    }
    return () => {
      const inst = (el as unknown as { vanillaTilt?: { destroy: () => void } }).vanillaTilt
      inst?.destroy()
    }
  }, [])

  const onMove = (e: React.MouseEvent) => {
    const el = ref.current
    const glow = glowRef.current
    if (!el || !glow) return
    const r = el.getBoundingClientRect()
    glow.style.background = `radial-gradient(240px circle at ${e.clientX - r.left}px ${e.clientY - r.top}px, rgba(201,169,110,0.09), transparent 65%)`
  }

  const badge = badgeFor(p)

  return (
    <motion.div
      initial={{ opacity: 0, y: 26, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.55, delay: (index % 4) * 0.07, ease: [0.22, 1, 0.36, 1] }}
      onPointerDown={onCardPointerDown}
      onPointerMove={onCardPointerMove}
      onPointerUp={onCardPointerUp}
      onPointerCancel={() => {
        if (holdRef.current.timer) clearTimeout(holdRef.current.timer)
        holdRef.current.aktif = false
        setGhost(null)
      }}
    >
      {ghost && (
        <div
          className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C9A96E] px-3.5 py-2 text-[11px] font-semibold text-black shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
          style={{ left: ghost.x, top: ghost.y }}
        >
          Geser ke tombol mengambang → catat laku
        </div>
      )}
      <div
        ref={ref}
        onMouseMove={onMove}
        onMouseLeave={() => glowRef.current && (glowRef.current.style.background = 'transparent')}
        className="relative hairline rounded-2xl bg-[#111111] p-2 sm:p-4 flex flex-col h-full transition-colors duration-300 hover:border-[#C9A96E]/35"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <div ref={glowRef} className="absolute inset-0 rounded-2xl pointer-events-none" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setQuickView(p)}
          className="relative block rounded-lg sm:rounded-xl overflow-hidden bg-[#0d0d0d] h-[104px] sm:h-auto sm:aspect-[4/3] cursor-pointer group"
          aria-label={`Lihat detail ${p.name}`}
        >
          { }
          <img
            src={p.image}
            alt={p.name}
            width={520}
            height={390}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          {badge && (
            <span
              className="absolute top-1 left-1 sm:top-2.5 sm:left-2.5 text-[8px] sm:text-[11px] font-semibold px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-[#C9A96E]/15 text-[#E8D5AE] border border-[#C9A96E]/30"
            >
              {badge}
            </span>
          )}
        </button>

        <div className="mt-1.5 sm:mt-3.5 flex items-start justify-between gap-2" draggable onDragStart={(e) => {
          e.dataTransfer.setData('text/glm-product', p.id)
          e.dataTransfer.effectAllowed = 'copy'
        }}>
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[11px] text-[#8A8A8A]">
              <span>{p.brand}</span>
            </p>
            <h3 className="mt-0.5 text-[11px] font-semibold text-[#F5F5F5] leading-tight line-clamp-2 sm:text-[15px] sm:font-medium sm:leading-snug sm:line-clamp-1">{p.name}</h3>
          </div>
        </div>

        {/* expandable full description (HP: detail lewat QuickView — kartu tetap padat) */}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="mt-1.5 sm:mt-2 hidden sm:flex items-center gap-1.5 text-xs text-[#9C9C9C] hover:text-[#C9A96E] transition-colors cursor-pointer w-fit"
        >
          Spesifikasi lengkap
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <ul className="mt-2.5 space-y-1.5 text-xs text-[#B3B3B3] border-l border-[#C9A96E]/25 pl-3">
                <li className="flex items-center gap-2"><Cpu className="w-3.5 h-3.5 text-[#C9A96E]/70 shrink-0" aria-hidden="true" /> {p.cpu}</li>
                <li className="flex items-center gap-2"><MemoryStick className="w-3.5 h-3.5 text-[#C9A96E]/70 shrink-0" aria-hidden="true" /> {p.ram}</li>
                <li className="flex items-center gap-2"><HardDrive className="w-3.5 h-3.5 text-[#C9A96E]/70 shrink-0" aria-hidden="true" /> {p.storage}</li>
                <li className="flex items-center gap-2"><Monitor className="w-3.5 h-3.5 text-[#C9A96E]/70 shrink-0" aria-hidden="true" /> {p.screen} | {p.gpu}</li>
                <li className="text-[#8A8A8A] leading-relaxed pt-1">{p.desc}</li>
              </ul>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-1.5 sm:mt-3 flex items-baseline gap-1.5 sm:gap-2">
          <span className="text-[13px] font-bold text-[#F5F5F5] sm:text-[15px] sm:font-semibold whitespace-nowrap">{rupiah(p.price)}</span>
          {p.oldPrice && p.oldPrice > p.price && (
            <span className="hidden sm:inline text-[10px] text-[#6f6f6f] line-through">{rupiah(p.oldPrice)}</span>
          )}
        </div>

        {p.rating !== null && p.rating !== undefined && p.rating > 0 && (
          <div className="mt-1.5 flex items-center gap-0.5" aria-label={`Rating ${p.rating} dari 5`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <svg key={i} viewBox="0 0 20 20" className={`w-3.5 h-3.5 ${i <= p.rating! ? 'text-[#C9A96E]' : 'text-white/15'}`} fill="currentColor" aria-hidden="true">
                <path d="M10 1.6l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 15l-5.3 2.7 1-5.8L1.5 7.8l5.9-.9L10 1.6z" />
              </svg>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            // TAMU: masuk dulu (cukup username) — pesanan/pembelian butuh akun
            if (!user) {
              setCustLoginOpen(true)
              toast.info('Masuk dulu ya — cukup username, tanpa sandi.')
              return
            }
            addToCart(p)
            toast.success(`${p.name} masuk keranjang`)
          }}
          className="mt-2 sm:mt-3.5 h-8 py-1 sm:h-10 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-medium inline-flex items-center justify-center gap-1 sm:gap-2 transition-all duration-300 btn-gold cursor-pointer"
        >
          <Plus className="w-3 h-3 sm:w-4 sm:h-4" aria-hidden="true" />
          Tambah ke Keranjang
        </button>
      </div>
    </motion.div>
  )
}

export default function Catalog() {
  const products = useApp((s) => s.products)
  const kategoriDb = useApp((s) => s.categories)
  const [filter, setFilter] = useState('semua')

  // kategori dinamis: chip filter ikut database — hapus/tambah di dasbor langsung berubah di sini
  const FILTERS = [
    { key: 'semua', label: 'Semua' },
    ...(kategoriDb.length
      ? kategoriDb
      : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label }))),
  ]
  const [ready, setReady] = useState(false)

  useEffect(() => {
    api<{ items: Product[] }>('/api/products')
      .then((d) => {
        useApp.getState().setProducts(d.items)
        setReady(true)
      })
      .catch(() => setReady(true))
  }, [])

  const shown = products.filter((p) => filter === 'semua' || p.category === filter)

  return (
    <section id="produk" className="relative py-14 sm:py-24 md:py-32" aria-label="Stok laptop">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="inline-flex items-center gap-2 text-xs text-[#9C9C9C]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 blink-dot" aria-hidden="true" />
              <span className="text-emerald-400">Live</span>, diperbarui langsung dari toko
            </p>
            <h2 className="font-display mt-3 text-xl sm:text-3xl md:text-5xl font-bold text-[#F5F5F5]">
              Stok Ready <span className="text-[#C9A96E]">Hari Ini</span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter kategori">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`h-9 px-4 rounded-full text-[13px] transition-all duration-300 cursor-pointer border ${
                  filter === f.key
                    ? 'bg-[#C9A96E] text-[#0A0A0A] font-semibold border-[#C9A96E]'
                    : 'text-[#9C9C9C] border-white/10 hover:border-[#C9A96E]/40 hover:text-[#EDEDED]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {!ready ? (
          <div className="mt-6 sm:mt-12 grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="hairline rounded-2xl bg-[#111111] p-2 sm:p-4 animate-pulse">
                <div className="h-[104px] sm:h-auto sm:aspect-[4/3] rounded-lg sm:rounded-xl bg-white/5" />
                <div className="h-4 bg-white/5 rounded mt-4 w-3/4" />
                <div className="h-4 bg-white/5 rounded mt-2 w-1/2" />
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="mt-6 sm:mt-12 hairline rounded-2xl bg-[#111111] p-12 text-center">
            <p className="font-display text-lg text-[#F5F5F5]">
              {products.length === 0 ? 'Katalog masih kosong' : 'Tidak ada di kategori ini'}
            </p>
            <p className="mt-2 text-sm text-[#8A8A8A]">
              {products.length === 0
                ? 'Stok akan muncul di sini begitu tim toko menambah produk.'
                : 'Coba kategori lain untuk melihat unit yang tersedia.'}
            </p>
          </div>
        ) : (
          <div className="mt-6 sm:mt-12 grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
            {shown.map((p, i) => (
              <ProductCard key={p.id} p={p} index={i} />
            ))}
          </div>
        )}

        <p className="mt-8 text-xs text-[#6f6f6f] text-center">
          Semua unit bergaransi resmi dan sudah melewati pemeriksaan kualitas sebelum dikirim. Kalau ada yang mau ditanyakan, admin dengan senang hati membantu.
        </p>
      </div>
    </section>
  )
}

export { badgeFor }
