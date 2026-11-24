'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Star, MessagesSquare, ArrowRight } from 'lucide-react'
import { api } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { Testimonial } from '@/lib/types'

/**
 * TESTIMONI DI DASHBOARD UMUM — ALUR NORMAL (bukan full layar, bukan sticky):
 *
 *   1. Garis pemisah (biar jelas misah dari bagian katalog/stok laptop).
 *   2. Tulisan "Testimoni" di tengah → KARTU BESAR (bukan full layar) berisi
 *      foto-foto yang berjalan NAIK-TURUN. Kartu ini bisa DIKLIK → masuk
 *      halaman Mading (#/testimoni) yang full layar di sana.
 *   3. Scroll agak jauh → judul besar "Kata Pelanggan" di tengah.
 *   4. Di bawahnya: chat pelanggan berjalan ke kiri + ajakan menulis testimoni.
 */

const DRIFT_DEFAULT = [
  '/laptops/rog.jpg',
  '/laptops/macbook-pro.jpg',
  '/laptops/legion.jpg',
  '/laptops/omen.jpg',
  '/laptops/predator.jpg',
  '/laptops/thinkpad.jpg',
  '/laptops/xps.jpg',
  '/laptops/razer.jpg',
]

export default function CustomerVoices() {
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)
  const driftImages = useApp((s) => s.settings?.driftWallImages)
  const [items, setItems] = useState<Testimonial[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    api<{ items: Testimonial[] }>('/api/testimonials')
      .then((d) => setItems(d.items))
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [])

  if (!loaded) return null

  // susun bergilir per orang: pesan dari orang yang sama tidak pernah berdampingan
  const interleave = (source: Testimonial[]) => {
    const byName = new Map<string, Testimonial[]>()
    for (const t of source) {
      const k = t.name.toLowerCase()
      if (!byName.has(k)) byName.set(k, [])
      byName.get(k)!.push(t)
    }
    const groups = [...byName.values()]
    const out: Testimonial[] = []
    let added = true
    while (added) {
      added = false
      for (const g of groups) {
        if (g.length) {
          out.push(g.shift()!)
          added = true
        }
      }
    }
    return out
  }

  const enough = (source: Testimonial[], min: number) => {
    const base = interleave(source)
    if (base.length === 0) return []
    const out: Testimonial[] = []
    while (out.length < min) out.push(...base)
    return out
  }
  const row = enough(items, 12)

  const card = (t: Testimonial, i: number) => (
    <figure
      key={`${t.id}-${i}`}
      className="w-[320px] md:w-[380px] shrink-0 hairline rounded-2xl bg-[#111111] p-6"
    >
      <div className="flex gap-1" aria-label={`Rating ${t.rating} dari 5`}>
        {Array.from({ length: t.rating }).map((_, n) => (
          <Star key={n} className="w-3.5 h-3.5 text-[#C9A96E] fill-[#C9A96E]" aria-hidden="true" />
        ))}
      </div>
      <blockquote className="mt-3 text-sm leading-relaxed text-[#D9D9D9] line-clamp-4">
        &ldquo;{t.text}&rdquo;
      </blockquote>
      <figcaption className="mt-4 flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-full bg-[#C9A96E]/15 text-[#C9A96E] grid place-items-center text-xs font-bold shrink-0">
          {t.name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block text-sm text-[#F5F5F5] truncate">{t.name}</span>
          <span className="block text-[11px] text-[#6f6f6f] truncate">
            akun terdaftar{t.city ? ` · ${t.city}` : ''}
          </span>
        </span>
      </figcaption>
    </figure>
  )

  // ===== kartu drift: KOLOM foto yang berjalan naik-turun (bukan kiri-kanan) =====
  const fotos = driftImages && driftImages.length > 0 ? driftImages.slice(0, 8) : DRIFT_DEFAULT
  const kolomDrift = (keyPrefix: string, offset: number, naik: boolean, durasi: number) => {
    const list = [...fotos.slice(offset), ...fotos.slice(0, offset)]
    return (
      <div
        key={keyPrefix}
        className={`drift-col flex flex-col gap-3 ${naik ? 'drift-up' : 'drift-down'}`}
        style={{ animationDuration: `${durasi}s` }}
      >
        {[...list, ...list].map((src, i) => (
          <img
            key={`${keyPrefix}-${i}`}
            src={src}
            alt=""
            loading="lazy"
            className="h-32 w-44 shrink-0 rounded-xl border border-white/10 object-cover md:h-40 md:w-56"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.visibility = 'hidden'
            }}
          />
        ))}
      </div>
    )
  }

  const tombolTulis = user ? (
    <a href="#/kata-pelanggan" className="btn-gold h-10 px-5 rounded-xl text-sm inline-flex items-center gap-2">
      Tulis testimoni
      <ArrowRight className="w-4 h-4" aria-hidden="true" />
    </a>
  ) : (
    <button
      type="button"
      onClick={() => setCustLoginOpen(true)}
      className="btn-gold h-10 px-5 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer"
    >
      Masuk & tulis testimoni <ArrowRight className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  return (
    <section id="testimoni" aria-label="Komentar pelanggan">
      {/* GARIS PEMISAH — biar jelas misah dari bagian stok laptop */}
      <div className="mx-auto max-w-7xl px-4 md:px-8 pt-16">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-white/14 to-transparent" aria-hidden="true" />
      </div>

      {/* ===== TULISAN TENGAH "TESTIMONI" + KARTU BESAR FOTO NAIK-TURUN ===== */}
      <div className="mx-auto max-w-7xl px-4 md:px-8 pt-14">
        <motion.p
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.8 }}
          transition={{ duration: 0.5 }}
          className="text-center text-xs uppercase tracking-[0.3em] text-[#C9A96E]"
        >
          Testimoni
        </motion.p>

        <motion.a
          href="#/testimoni"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="group relative mt-8 block h-[400px] overflow-hidden rounded-[28px] hairline md:h-[540px]"
          style={{
            background: 'linear-gradient(180deg, #101010, #0B0B0A)',
            boxShadow: 'inset 0 0 80px rgba(0,0,0,0.5)',
          }}
          aria-label="Buka mading testimoni full layar"
        >
          {/* kolom foto naik-turun */}
          <div className="absolute inset-[-70px] flex justify-center gap-3 px-4">
            {kolomDrift('k1', 0, true, 26)}
            {kolomDrift('k2', 2, false, 32)}
            {kolomDrift('k3', 4, true, 22)}
            {kolomDrift('k4', 5, false, 29)}
          </div>

          {/* pudar menyatu dengan latar kartu */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0D0D0C] to-transparent" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#0D0D0C] to-transparent" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#0D0D0C] to-transparent" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0D0D0C] to-transparent" aria-hidden="true" />

          {/* ajakan klik di tengah bawah */}
        </motion.a>
      </div>

      {/* ===== SCROLL AGAK JAUH — JUDUL BESAR "KATA PELANGGAN" DI TENGAH ===== */}
      <div className="mx-auto max-w-7xl px-4 pt-28 md:px-8 md:pt-36">
        <div className="text-center">
          <motion.h2
            initial={{ opacity: 0, y: 34 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="font-display mt-3 text-3xl font-bold leading-none text-[#F5F5F5] md:text-7xl"
          >
            Kata Pelanggan<span className="text-[#C9A96E]">.</span>
          </motion.h2>
        </div>

        {/* chat pelanggan berjalan ke kiri */}
        {items.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="relative mt-12"
          >
            <div className="marquee-track flex w-max gap-5 px-2.5" style={{ animationDuration: '50s' }}>
              {row.map((t, i) => card(t, i))}
            </div>
          </motion.div>
        ) : (
          <div className="mt-12">
            <p className="hairline rounded-2xl bg-[#111111] px-6 py-6 text-center text-sm text-[#8A8A8A]">
              Belum ada komentar pelanggan. Jadi yang pertama menulis testimoni!
            </p>
          </div>
        )}

        {/* ajakan menulis */}
        <div className="hairline mt-10 flex flex-wrap items-center gap-4 rounded-2xl bg-white/[0.02] px-6 py-4">
          <MessagesSquare className="h-5 w-5 shrink-0 text-[#C9A96E]" aria-hidden="true" />
          <p className="min-w-56 flex-1 text-sm text-[#9C9C9C]">
            Punya pengalaman belanja di sini? Testimoni kamu tampil di halaman ini dengan nama akunmu.
          </p>
          {tombolTulis}
        </div>
      </div>
    </section>
  )
}
