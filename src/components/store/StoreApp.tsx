'use client'

import { useEffect, useRef } from 'react'
import { useApp } from '@/lib/store'
import { api } from '@/lib/format'
import Preloader from './Preloader'
import Navbar from './Navbar'
import Hero from './Hero'
import BrandMarquee from './BrandMarquee'
import Catalog from './Catalog'
import CustomerVoices from './CustomerVoices'
import WhyBento from './WhyBento'
import { Footer } from './Footer'
import CartDrawer from './CartDrawer'
import SearchOverlay from './SearchOverlay'
import QuickView from './QuickView'
import { ScrollProgress, CustomCursor } from './fx'

export default function StoreApp() {
  const logoText = useApp((s) => s.settings?.logoText || 'GLM')
  const heroExit = useRef<HTMLDivElement>(null)

  // record the device visit (admin sees real traffic only, nothing seeded)
  useEffect(() => {
    api('/api/track', { method: 'POST', json: { path: '/' } }).catch(() => {})
  }, [])

  // Lenis smooth scroll + GSAP hero parallax exit
  useEffect(() => {
    let killed = false
    let ctx: { revert: () => void } | null = null
    type LenisLike = { destroy: () => void; raf: (t: number) => void; on: (e: string, cb: () => void) => void }
    let lenis: LenisLike | null = null
    let ticker: ((time: number) => void) | null = null
    let gsapMod: { ticker: { remove: (fn: (time: number) => void) => void } } | null = null

    ;(async () => {
      const [{ default: LenisCtor }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import('lenis'),
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ])
      if (killed) return
      gsapMod = gsap
      gsap.registerPlugin(ScrollTrigger)

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      lenis = new LenisCtor({
        duration: reduced ? 0.1 : 1.15,
        smoothWheel: !reduced,
        wheelMultiplier: 1,
        touchMultiplier: 1.4,
      }) as unknown as LenisLike
      ;(window as unknown as { __lenis?: unknown }).__lenis = lenis

      const onScroll = () => ScrollTrigger.update()
      lenis?.on('scroll', onScroll)
      ticker = (time: number) => lenis?.raf(time * 1000)
      gsap.ticker.add(ticker)
      gsap.ticker.lagSmoothing(0)

      if (!reduced && heroExit.current) {
        ctx = gsap.context(() => {
          gsap.to(heroExit.current, {
            opacity: 0.25,
            scale: 0.94,
            y: -60,
            ease: 'none',
            scrollTrigger: {
              trigger: heroExit.current,
              start: 'top top',
              end: 'bottom 20%',
              scrub: 0.5,
            },
          })
        }, heroExit)
      }
    })()

    return () => {
      killed = true
      ctx?.revert()
      if (ticker && gsapMod) gsapMod.ticker.remove(ticker)
      lenis?.destroy()
    }
  }, [])

  return (
    <div className="relative min-h-screen bg-[#0A0A0A]">
      <ScrollProgress />
      <CustomCursor />
      <Preloader logoText={logoText} />
      <Navbar />

      <main>
        <div ref={heroExit}>
          <Hero />
        </div>
        <BrandMarquee />
        <Catalog />
        <CustomerVoices />
        <WhyBento />
      </main>

      <Footer />
      <CartDrawer />
      <SearchOverlay />
      <QuickView />
    </div>
  )
}
