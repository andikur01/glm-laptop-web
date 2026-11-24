'use client'

import { useEffect, useRef, useState } from 'react'
import Typed from 'typed.js'
import { ChevronDown } from 'lucide-react'
import { useApp } from '@/lib/store'
import { rupiah } from '@/lib/format'
import type { HeroStat } from '@/lib/types'
import { Bubbles } from './fx'

const BRANDS = [
  { text: 'ASUS ROG.', image: '/laptops/rog.jpg', glow: 'rgba(255,77,61,0.5)', caption: 'ASUS ROG Strix G16', from: 28499000 },
  { text: 'MacBook Pro.', image: '/laptops/macbook-pro.jpg', glow: 'rgba(226,232,240,0.45)', caption: 'MacBook Pro 14 M3 Pro', from: 29999000 },
  { text: 'Lenovo Legion.', image: '/laptops/legion.jpg', glow: 'rgba(77,124,254,0.5)', caption: 'Lenovo Legion 5', from: 19999000 },
  { text: 'Acer Predator.', image: '/laptops/predator.jpg', glow: 'rgba(55,229,242,0.45)', caption: 'Predator Helios Neo 16', from: 18799000 },
  { text: 'HP Omen.', image: '/laptops/omen.jpg', glow: 'rgba(226,59,59,0.5)', caption: 'HP Omen 16', from: 21999000 },
  { text: 'MSI Titan.', image: '/laptops/msi.jpg', glow: 'rgba(255,59,59,0.45)', caption: 'MSI Katana 15', from: 15499000 },
]

function CountUp({ value, suffix, label }: { value: number; suffix: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      requestAnimationFrame(() => setN(value))
      return
    }
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return
        io.disconnect()
        const start = performance.now()
        const dur = 1600
        const tick = (t: number) => {
          const p = Math.min(1, (t - start) / dur)
          const eased = 1 - Math.pow(1 - p, 3)
          setN(Math.round(value * eased))
          if (p < 1) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      },
      { threshold: 0.4 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [value])

  return (
    <div ref={ref} className="text-center md:text-left">
      <div className="font-display text-2xl md:text-3xl font-semibold text-[#F5F5F5] tabular-nums">
        {new Intl.NumberFormat('id-ID').format(n)}
        <span className="text-[#C9A96E]">{suffix}</span>
      </div>
      <div className="text-xs text-[#8A8A8A] mt-1">{label}</div>
    </div>
  )
}

const EMPTY_STATS: HeroStat[] = []

export default function Hero() {
  const introText = useApp((s) => s.settings?.introText || 'Laptop Impian Kamu,')
  const heroStats = useApp((s) => s.settings?.heroStats ?? EMPTY_STATS)
  const sectionRef = useRef<HTMLElement>(null)
  const spotlightRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const typedRef = useRef<Typed | null>(null)

  // typewriter synced with the laptop showcase
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const el = document.getElementById('typed-brand')
    if (!el) return

    if (reduced) {
      el.textContent = BRANDS[0].text
      let i = 0
      const t = setInterval(() => {
        i = (i + 1) % BRANDS.length
        el.textContent = BRANDS[i].text
        setActive(i)
      }, 4000)
      return () => clearInterval(t)
    }

    typedRef.current = new Typed(el, {
      strings: BRANDS.map((b) => b.text),
      typeSpeed: 65,
      backSpeed: 38,
      backDelay: 1900,
      startDelay: 600,
      loop: true,
      onStringTyped: (pos: number) => setActive(pos),
    })
    return () => typedRef.current?.destroy()
  }, [])

  // cursor spotlight
  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const onMove = (e: MouseEvent) => {
      const r = section.getBoundingClientRect()
      if (spotlightRef.current) {
        spotlightRef.current.style.background = `radial-gradient(560px circle at ${e.clientX - r.left}px ${
          e.clientY - r.top
        }px, rgba(201,169,110,0.07), transparent 65%)`
      }
    }
    section.addEventListener('mousemove', onMove, { passive: true })
    return () => section.removeEventListener('mousemove', onMove)
  }, [])

  // magnetic gold button
  const magRef = useRef<HTMLAnchorElement>(null)
  const onMagnet = (e: React.MouseEvent) => {
    const el = magRef.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const r = el.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    el.style.transform = `translate(${dx * 0.22}px, ${dy * 0.28}px)`
  }
  const offMagnet = () => {
    if (magRef.current) magRef.current.style.transform = 'translate(0,0)'
  }

  const b = BRANDS[active] ?? BRANDS[0]

  return (
    <section
      ref={sectionRef}
      id="beranda"
      className="relative min-h-screen flex flex-col overflow-hidden"
      aria-label="Pembuka"
    >
      {/* backdrop: soft gradients + brand bubbles + cursor spotlight */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(900px 480px at 82% 28%, rgba(201,169,110,0.08), transparent 60%), radial-gradient(700px 420px at 8% 78%, rgba(255,255,255,0.035), transparent 60%)',
        }}
        aria-hidden="true"
      />
      <div className="absolute inset-0 opacity-60" aria-hidden="true">
        <Bubbles density={14} />
      </div>
      <div ref={spotlightRef} className="absolute inset-0 pointer-events-none" aria-hidden="true" />

      <div className="relative flex-1 mx-auto max-w-7xl w-full px-4 md:px-8 grid lg:grid-cols-2 gap-10 lg:gap-6 items-center pt-24 sm:pt-32 pb-12 sm:pb-16">
        {/* LEFT: copy */}
        <div ref={contentRef} className="order-2 lg:order-1 text-center lg:text-left">
          <p className="inline-flex items-center gap-2 text-[10px] sm:text-xs md:text-sm text-[#9C9C9C] tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C9A96E] blink-dot" aria-hidden="true" />
            GLM Laptop Store, Resmi & Bergaransi
          </p>

          <h1 className="font-display mt-3 sm:mt-5 text-lg sm:text-3xl md:text-5xl lg:text-6xl xl:text-[4.4rem] font-bold leading-[1.12] sm:leading-[1.06] text-[#F5F5F5]">
            {introText}
            <br />
            <span id="typed-brand" className="text-[#C9A96E]" />
          </h1>

          <p className="mt-3 sm:mt-5 text-xs sm:text-sm md:text-base text-[#9C9C9C] max-w-md mx-auto lg:mx-0 leading-relaxed">
            Kurasi laptop original bergaransi resmi, dari gaming sampai kerja. Cek stok live, konsultasi
            gratis, dan checkout langsung lewat WhatsApp.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-3">
            <a
              ref={magRef}
              href="#produk"
              onMouseMove={onMagnet}
              onMouseLeave={offMagnet}
              className="btn-gold h-12 px-7 rounded-xl inline-flex items-center text-[15px] transition-transform duration-300 will-change-transform"
            >
              Lihat Stok Ready
            </a>
            <a
              href="#kontak"
              className="btn-outline h-12 px-7 rounded-xl inline-flex items-center text-[15px] text-[#EDEDED]"
            >
              Konsultasi Gratis
            </a>
          </div>

          <div className="mt-12 grid grid-cols-3 gap-4 max-w-sm mx-auto lg:mx-0">
            {heroStats.map((s, i) => (
              <CountUp key={`${s.label}-${i}`} value={s.value} suffix={s.suffix} label={s.label} />
            ))}
          </div>
        </div>

        {/* RIGHT: floating laptop showcase synced to the typewriter (px-3 agar gambar tak menempel tepi HP) */}
        <div className="order-1 lg:order-2 relative h-[240px] sm:h-[380px] md:h-[460px] px-3 sm:px-0" aria-label={`${b.caption}, mulai ${rupiah(b.from)}`}>
          <div
            className="absolute inset-6 md:inset-10 rounded-full blur-[90px] transition-[background] duration-1000"
            style={{ background: b.glow }}
            aria-hidden="true"
          />
          {BRANDS.map((br, i) => (
             
            <img
              key={br.text}
              src={br.image}
              alt={br.caption}
              width={640}
              height={480}
              fetchPriority={i === 0 ? 'high' : 'low'}
              className={`absolute inset-0 m-auto max-h-full w-auto max-w-full rounded-3xl object-contain ring-1 ring-white/10 shadow-2xl shadow-black/60 transition-all duration-700 ${
                i === active ? 'opacity-100 scale-100 rotate-0' : 'opacity-0 scale-90 rotate-3'
              } ${i === active ? 'floaty' : ''}`}
            />
          ))}

          <div className="absolute bottom-0 inset-x-0 px-3 flex flex-col items-center gap-2">
            <p className="text-xs sm:text-base text-[#D9D9D9] text-center leading-snug max-w-full">
              <span className="text-[#F5F5F5] font-medium">{b.caption}</span>
              <span className="text-[#8A8A8A]"> - Mulai {rupiah(b.from)}</span>
            </p>
            <div className="flex gap-1.5" aria-hidden="true">
              {BRANDS.map((_, i) => (
                <span
                  key={i}
                  className={`h-[3px] rounded-full transition-all duration-500 ${
                    i === active ? 'w-6 bg-[#C9A96E]' : 'w-2 bg-white/20'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* scroll hint */}
      <div className="relative pb-8 flex justify-center">
        <div className="flex flex-col items-center gap-2 text-[#6f6f6f]">
          <span className="text-[11px] tracking-[0.25em] uppercase">Scroll</span>
          <div className="w-[22px] h-[34px] rounded-full hairline flex justify-center pt-2">
            <div className="w-1 h-1.5 rounded-full bg-[#C9A96E] scroll-wheel" aria-hidden="true" />
          </div>
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
