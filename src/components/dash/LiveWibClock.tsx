'use client'
import React, { useEffect, useState } from 'react'

function wibNow() {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const g = (k: string) => p.find((x) => x.type === k)?.value || '00'
  const hh = Number(g('hour'))
  const mm = Number(g('minute'))
  const ss = Number(g('second'))
  return {
    label: `${g('hour')}:${g('minute')}:${g('second')} WIB`,
    sec: hh * 3600 + mm * 60 + ss,
  }
}

export default function LiveWibClock() {
  const [now, setNow] = useState(wibNow)
  const [sched, setSched] = useState<{ enabled: boolean; times: string[]; prep: number }>({
    enabled: true,
    times: [],
    prep: 15,
  })
  const [fired, setFired] = useState('')

  const load = async () => {
    try {
      const d = await (await fetch('/api/github', { cache: 'no-store' })).json()
      if (d?.jadwal) {
        const raw = d.jadwal.times ?? d.jadwal.jam_dasar ?? []
        setSched({
          enabled: d.jadwal.enabled ?? d.jadwal.aktif ?? true,
          times: Array.isArray(raw) ? raw.map((x: string) => String(x).replace(':', '.')) : [],
          prep: Number(d.jadwal.prepare_minutes ?? 15),
        })
      }
    } catch {}
  }

  useEffect(() => {
    load()
    const onUpd = (e: Event) => {
      const dt = (e as CustomEvent).detail
      if (dt) {
        setSched({
          enabled: dt.enabled ?? true,
          times: Array.isArray(dt.times) ? dt.times : [],
          prep: Number(dt.prepare_minutes ?? 15),
        })
        setFired('')
      } else {
        load()
      }
    }
    window.addEventListener('glm-jadwal-updated', onUpd)
    const t1 = setInterval(() => setNow(wibNow()), 1000)
    const t2 = setInterval(load, 25000)
    return () => {
      window.removeEventListener('glm-jadwal-updated', onUpd)
      clearInterval(t1)
      clearInterval(t2)
    }
  }, [])

  let badge = ''
  let slotHit = ''
  if (sched.enabled) {
    for (const s of sched.times) {
      const [h, m] = String(s).replace('.', ':').split(':')
      const diff = Number(h || 0) * 3600 + Number(m || 0) * 60 - now.sec
      if (diff <= Math.max(0, sched.prep * 60) && diff >= -120) {
        slotHit = s
        badge = diff > 0 ? `Warm-up ${Math.floor(diff / 60)}m ${diff % 60}d -> ${s}` : `POSTING (${s})`
        break
      }
    }
  }

  useEffect(() => {
    if (slotHit && fired !== slotHit) {
      setFired(slotHit)
      fetch('/api/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'picu-bot' }),
      }).catch(() => {})
    }
  }, [slotHit, fired])

  return (
    <div className="flex items-center gap-1.5">
      {badge && (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 animate-pulse">
          {badge}
        </span>
      )}
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161616] border border-[#C9A96E]/45 text-[#F5F5F5] text-xs font-mono">
        <span className="w-2 h-2 rounded-full bg-[#C9A96E] animate-ping" />
        {now.label}
      </span>
    </div>
  )
}
