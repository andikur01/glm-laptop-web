'use client'

import { useApp } from '@/lib/store'

/** Infinite brand strip, pauses on hover, dims until hovered. */
const EMPTY_BRANDS: string[] = []

export default function BrandMarquee() {
  const brands = useApp((s) => s.settings?.brands ?? EMPTY_BRANDS)

  if (!brands.length) return null
  const row = [...brands, ...brands]

  return (
    <section className="relative py-8 border-y border-white/5 overflow-hidden" aria-label="Merek yang tersedia">
      <div className="marquee-track flex w-max items-center gap-14 px-7">
        {row.map((b, i) => (
          <span
            key={`${b}-${i}`}
            className="font-display text-xl md:text-2xl font-semibold tracking-[0.14em] text-white/25 hover:text-[#F5F5F5] transition-colors duration-300 select-none whitespace-nowrap"
          >
            {b.toUpperCase()}
          </span>
        ))}
      </div>
      <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0A0A0A] to-transparent pointer-events-none" aria-hidden="true" />
      <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#0A0A0A] to-transparent pointer-events-none" aria-hidden="true" />
    </section>
  )
}
