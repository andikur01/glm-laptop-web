'use client'

import { useEffect, useRef } from 'react'

/** Thin gold scroll progress bar pinned to the very top. */
export function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const update = () => {
      const h = document.documentElement
      const max = h.scrollHeight - h.clientHeight
      const p = max > 0 ? h.scrollTop / max : 0
      if (ref.current) ref.current.style.transform = `scaleX(${p})`
      raf = 0
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])
  return (
    <div className="fixed top-0 left-0 right-0 h-[2px] z-[80] pointer-events-none">
      <div
        ref={ref}
        className="h-full w-full origin-left bg-gradient-to-r from-[#C9A96E]/40 via-[#C9A96E] to-[#C9A96E]/40"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  )
}

/** Small dot + trailing ring cursor. Disabled on touch and reduced motion. */
export function CustomCursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!fine || reduced) return

    let x = -100, y = -100, rx = -100, ry = -100
    let raf = 0
    let grow = false

    const move = (e: MouseEvent) => {
      x = e.clientX
      y = e.clientY
      const t = e.target as HTMLElement | null
      grow = !!t?.closest?.('a, button, [role="button"], input, textarea, select, [data-cursor]')
    }
    const loop = () => {
      rx += (x - rx) * 0.16
      ry += (y - ry) * 0.16
      if (dot.current) dot.current.style.transform = `translate(${x - 3}px, ${y - 3}px)`
      if (ring.current) {
        ring.current.style.transform = `translate(${rx - 16}px, ${ry - 16}px) scale(${grow ? 1.7 : 1})`
        ring.current.style.borderColor = grow ? 'rgba(201,169,110,0.85)' : 'rgba(245,245,245,0.35)'
      }
      raf = requestAnimationFrame(loop)
    }
    window.addEventListener('mousemove', move, { passive: true })
    raf = requestAnimationFrame(loop)
    return () => {
      window.removeEventListener('mousemove', move)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div className="hidden [@media(pointer:fine)]:block" aria-hidden="true">
      <div
        ref={dot}
        className="fixed top-0 left-0 w-1.5 h-1.5 rounded-full bg-[#C9A96E] z-[95] pointer-events-none"
      />
      <div
        ref={ring}
        className="fixed top-0 left-0 w-8 h-8 rounded-full border z-[95] pointer-events-none transition-[border-color] duration-300"
        style={{ borderColor: 'rgba(245,245,245,0.35)' }}
      />
    </div>
  )
}

export function NoiseOverlay() {
  return <div className="noise-overlay" aria-hidden="true" />
}

/**
 * Floating soft bubbles across the store background. A compact canvas
 * implementation (the classic particles-style effect) kept light: transform
 * only, pauses under reduced motion.
 */
export function Bubbles({ density = 26 }: { density?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = (canvas.width = canvas.offsetWidth)
    let h = (canvas.height = canvas.offsetHeight)
    let raf = 0

    type B = { x: number; y: number; r: number; vy: number; vx: number; o: number; gold: boolean }
    const bubbles: B[] = Array.from({ length: density }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.8 + Math.random() * 1.9,
      vy: 0.06 + Math.random() * 0.16,
      vx: (Math.random() - 0.5) * 0.06,
      o: 0.04 + Math.random() * 0.1,
      gold: Math.random() < 0.3,
    }))

    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      for (const b of bubbles) {
        b.y -= b.vy
        b.x += b.vx
        if (b.y < -10) {
          b.y = h + 10
          b.x = Math.random() * w
        }
        if (b.x < -10) b.x = w + 10
        if (b.x > w + 10) b.x = -10
        ctx.beginPath()
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        ctx.fillStyle = b.gold
          ? `rgba(201,169,110,${b.o})`
          : `rgba(245,245,245,${b.o * 0.6})`
        ctx.fill()
      }
      if (!reduced) raf = requestAnimationFrame(draw)
    }

    const onResize = () => {
      w = canvas.width = canvas.offsetWidth
      h = canvas.height = canvas.offsetHeight
    }
    window.addEventListener('resize', onResize)

    draw()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [density])

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />
}
