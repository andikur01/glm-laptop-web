'use client'

import { useEffect, useState } from 'react'

/**
 * Opening curtain: big GLM wordmark, a 0 to 100 counter, then the panel
 * lifts away to reveal the hero. Skipped fast for reduced motion and only
 * shown once per browser session.
 */
export default function Preloader({ logoText }: { logoText: string }) {
  const [pct, setPct] = useState(0)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || sessionStorage.getItem('glm-loaded')) {
      const t = requestAnimationFrame(() => setGone(true))
      return () => cancelAnimationFrame(t)
    }
    sessionStorage.setItem('glm-loaded', '1')
    document.body.style.overflow = 'hidden'

    const start = performance.now()
    const dur = 1500
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur)
      setPct(Math.round(p * 100))
      if (p < 1) raf = requestAnimationFrame(tick)
      else setTimeout(() => {
        setGone(true)
        document.body.style.overflow = ''
      }, 220)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      document.body.style.overflow = ''
    }
  }, [])

  if (gone) return null

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#0A0A0A] flex flex-col items-center justify-center"
      style={{
        transition: 'transform 0.9s cubic-bezier(0.76, 0, 0.24, 1)',
        transform: pct >= 100 ? 'translateY(-100%)' : 'translateY(0)',
      }}
      aria-hidden="true"
    >
      <div className="font-display text-6xl md:text-8xl font-bold tracking-[0.18em] text-[#F5F5F5] select-none">
        {logoText}
      </div>
      <div className="mt-6 h-px w-44 bg-white/10 overflow-hidden">
        <div
          className="h-full bg-[#C9A96E] transition-[width] duration-100"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-4 text-sm text-[#8A8A8A] tabular-nums">{pct}%</div>
    </div>
  )
}
