'use client'

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

interface SchedState {
  enabled: boolean
  times: string[]
  prep: number
}

function getWibParts() {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const g = (k: string) => p.find((x) => x.type === k)?.value || '00'
  const hh = g('hour')
  const mm = g('minute')
  const ss = g('second')
  return {
    hh,
    mm,
    ss,
    sec: Number(hh) * 3600 + Number(mm) * 60 + Number(ss),
  }
}

const emptySubscribe = () => () => {}

function RollingDigit({ value }: { value: string }) {
  return (
    <span className="relative inline-flex h-[1.25em] w-[0.65em] overflow-hidden justify-center items-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: '85%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '-85%', opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 flex items-center justify-center tabular-nums"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export default function LiveWibClock() {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const [now, setNow] = useState(getWibParts)
  const [sched, setSched] = useState<SchedState>({ enabled: true, times: [], prep: 15 })
  const schedRef = useRef<SchedState>(sched)
  const firedRef = useRef<string>('')

  useEffect(() => {
    schedRef.current = sched
  }, [sched])

  useEffect(() => {
    let active = true
    const fetchSched = () => {
      fetch('/api/github', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d: { jadwal?: { enabled?: boolean; aktif?: boolean; times?: string[]; jam_dasar?: string[]; prepare_minutes?: number } }) => {
          if (!active || !d?.jadwal) return
          const raw = d.jadwal.times ?? d.jadwal.jam_dasar ?? []
          setSched({
            enabled: d.jadwal.enabled ?? d.jadwal.aktif ?? true,
            times: Array.isArray(raw) ? raw.map((x) => String(x).replace(':', '.')) : [],
            prep: Number(d.jadwal.prepare_minutes ?? 15),
          })
        })
        .catch(() => {})
    }

    fetchSched()

    const onUpd = (e: Event) => {
      const dt = (e as CustomEvent<{ enabled?: boolean; times?: string[]; prepare_minutes?: number }>).detail
      if (dt) {
        firedRef.current = ''
        setSched({
          enabled: dt.enabled ?? true,
          times: Array.isArray(dt.times) ? dt.times : [],
          prep: Number(dt.prepare_minutes ?? 15),
        })
      } else {
        fetchSched()
      }
    }

    window.addEventListener('glm-jadwal-updated', onUpd)

    const t1 = setInterval(() => {
      const cur = getWibParts()
      setNow(cur)
      const st = schedRef.current
      if (!st.enabled) return
      for (const s of st.times) {
        const [h, m] = String(s).replace('.', ':').split(':')
        const diff = Number(h || 0) * 3600 + Number(m || 0) * 60 - cur.sec
        if (diff <= Math.max(0, st.prep * 60) && diff >= -120) {
          if (firedRef.current !== s) {
            firedRef.current = s
            fetch('/api/github', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'picu-bot' }),
            }).catch(() => {})
          }
          break
        }
      }
    }, 1000)

    const t2 = setInterval(fetchSched, 30000)
    return () => {
      active = false
      window.removeEventListener('glm-jadwal-updated', onUpd)
      clearInterval(t1)
      clearInterval(t2)
    }
  }, [])

  let badge = ''
  if (mounted && sched.enabled) {
    for (const s of sched.times) {
      const [h, m] = String(s).replace('.', ':').split(':')
      const diff = Number(h || 0) * 3600 + Number(m || 0) * 60 - now.sec
      if (diff <= Math.max(0, sched.prep * 60) && diff >= -120) {
        badge = diff > 0 ? `Warm-up ${Math.floor(diff / 60)}m ${diff % 60}d -> ${s}` : `POSTING (${s})`
        break
      }
    }
  }

  const digits = `${now.hh}:${now.mm}:${now.ss}`.split('')

  return (
    <div className="inline-flex items-center gap-1.5">
      {badge && (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 animate-pulse">
          {badge}
        </span>
      )}
      <div
        title="Jam Real-Time WIB tersinkron ke Auto-Post FB"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/12 text-xs font-mono text-[#F5F5F5]"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 blink-dot" aria-hidden="true" />
        <span className="inline-flex items-center tracking-tight">
          {mounted ? (
            digits.map((ch, i) =>
              ch === ':' ? (
                <span key={i} className="px-[1px] text-[#C9A96E] animate-pulse">:</span>
              ) : (
                <RollingDigit key={i} value={ch} />
              )
            )
          ) : (
            <span>--:--:--</span>
          )}
        </span>
        <span className="text-[10px] font-sans font-medium text-[#C9A96E]">WIB</span>
      </div>
    </div>
  )
}
