'use client'

import { useEffect, useRef } from 'react'

/** Text reveal per word, plus a paragraph that lightens word by word on scroll. */
export function RevealTitle({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const words = text.split(' ')
    el.innerHTML = words
      .map((w) => `<span class="inline-block overflow-hidden align-bottom"><span class="inline-block will-change-transform">${w}&nbsp;</span></span>`)
      .join('')

    let st: ScrollTrigger | null = null
    ;(async () => {
      const { gsap } = await import('gsap')
      const { ScrollTrigger } = await import('gsap/ScrollTrigger')
      gsap.registerPlugin(ScrollTrigger)
      const spans = el.querySelectorAll('span > span')
      gsap.set(spans, { yPercent: 110 })
      const tween = gsap.to(spans, {
        yPercent: 0,
        duration: 0.9,
        stagger: 0.07,
        ease: 'power4.out',
        paused: true,
      })
      st = ScrollTrigger.create({
        trigger: el,
        start: 'top 85%',
        onEnter: () => tween.play(),
      })
    })()
    return () => st?.kill()
  }, [text])

  return (
    <h2 ref={ref} className={className}>
      {text}
    </h2>
  )
}

/** Paragraph whose color scrubs from grey to near-white as you scroll. */
export function ScrubParagraph({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const words = text.split(' ')
    el.innerHTML = words.map((w) => `<span class="inline-block" style="color:#6f6f6f">${w}&nbsp;</span>`).join('')

    let st: ScrollTrigger | null = null
    ;(async () => {
      const { gsap } = await import('gsap')
      const { ScrollTrigger } = await import('gsap/ScrollTrigger')
      gsap.registerPlugin(ScrollTrigger)
      const spans = el.querySelectorAll('span')
      st = ScrollTrigger.create({
        trigger: el,
        start: 'top 80%',
        end: 'bottom 45%',
        scrub: 0.6,
        onUpdate: (self) => {
          const n = Math.floor(self.progress * spans.length)
          spans.forEach((s, i) => {
            ;(s as HTMLElement).style.color = i < n ? '#EDEDED' : '#6f6f6f'
          })
        },
      })
    })()
    return () => st?.kill()
  }, [text])

  return (
    <p ref={ref} className={className}>
      {text}
    </p>
  )
}
