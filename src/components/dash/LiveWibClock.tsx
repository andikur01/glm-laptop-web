'use client'

import React, { useEffect, useState } from 'react'

interface ScheduleInfo {
  enabled: boolean
  times: string[]
  prepare_minutes: number
}

function getWibNow() {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00'
  const hh = Number(get('hour'))
  const mm = Number(get('minute'))
  const ss = Number(get('second'))
  return {
    text: `${get('hour')}:${get('minute')}:${get('second')} WIB`,
    totalSec: hh * 3600 + mm * 60 + ss,
  }
}

export default function LiveWibClock() {
  const [clock, setClock] = useState(() => getWibNow())
  const [sched, setSched] = useState<ScheduleInfo>({ enabled: true, times: [], prepare_minutes: 15 })
  const [triggeredSlot, setTriggeredSlot] = useState('')

  const loadSchedule = async () => {
    try {
      const r = await fetch('/api/github', { cache: 'no-store' })
      const d = await r.json()
      if (d?.jadwal) {
        const rawT = d.jadwal.times ?? d.jadwal.jam_dasar ?? []
        setSched({
          enabled: d.jadwal.enabled ?? d.jadwal.aktif ?? true,
          times: Array.isArray(rawT) ? rawT.map((x: string) => String(x).replace(':', '.')) : [],
          prepare_minutes: Number(d.jadwal.prepare_minutes ?? 15),
        })
      }
    } catch {}
  }

  useEffect(() => {
    loadSchedule()
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail) {
        setSched({
          enabled: detail.enabled ?? true,
          times: Array.isArray(detail.times) ? detail.times : [],
          prepare_minutes: Number(detail.prepare_minutes ?? 15),
        })
        setTriggeredSlot('')
      } else {
        loadSchedule()
      }
    }
    window.addEventListener('glm-jadwal-updated', onUpdated)
    const tick = setInterval(() => setClock(getWibNow()), 1000)
    const syncTimer = setInterval(loadSchedule, 30000)
    return () => {
      window.removeEventListener('glm-jadwal-updated', onUpdated)
      clearInterval(tick)
      clearInterval(syncTimer)
    }
  }, [])

  // Evaluasi apakah jam real-time WIB sudah masuk jendela post / sisa waktu mepet
  let activeLabel = ''
  let activeSlot = ''
  if (sched.enabled && sched.times.length > 0) {
    for (const slot of sched.times) {
      const [hStr, mStr] = String(slot).replace('.', ':').split(':')
      const targetSec = Number(hStr || 0) * 3600 + Number(mStr || 0) * 60
      const leadSec = Math.max(0, sched.prepare_minutes * 60)
      const diff = targetSec - clock.totalSec
      if (diff <= leadSec && diff >= -120) {
        activeSlot = slot
        if (diff > 0) {
          const mLeft = Math.floor(diff / 60)
          const sLeft = diff % 60
          activeLabel = `Warm-up ${mLeft}m ${sLeft}d -> Post ${slot}`
        } else {
          activeLabel = `POSTING AKTIF (${slot})`
        }
        break
      }
    }
  }

  useEffect(() => {
    if (activeSlot && triggeredSlot !== activeSlot) {
      setTriggeredSlot(activeSlot)
      fetch('/api/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'picu-bot' }),
      }).catch(() => {})
    }
  }, [activeSlot, triggeredSlot])

  return (
    <div className="flex items-center gap-2">
      {activeLabel && (
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 animate-pulse">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          {activeLabel}
        </span>
      )}
      <div
        title="Jam Real-Time WIB tersinkron ke Auto-Post FB"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161616] border border-[#C9A96E]/35 text-[#F5F5F5] text-xs font-mono tracking-tight"
      >
        <span className="w-2 h-2 rounded-full bg-[#C9A96E] animate-ping" />
        <span>{clock.text}</span>
      </div>
    </div>
  )
}
