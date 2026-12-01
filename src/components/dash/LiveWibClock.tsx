'use client'

import { useEffect, useRef, useState } from 'react'

type JadwalState = {
  enabled: boolean
  times: string[]
  prepareMinutes: number
}

type ApiResponse = {
  jadwal?: {
    enabled?: boolean
    aktif?: boolean
    times?: string[]
    jam_dasar?: string[]
    prepare_minutes?: number
  } | null
}

type WibTime = {
  date: string
  hh: string
  mm: string
  ss: string
  secondsOfDay: number
}

const EMPTY_SCHEDULE: JadwalState = {
  enabled: true,
  times: [],
  prepareMinutes: 15,
}

function getWibTime(): WibTime {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '00'

  const year = get('year')
  const month = get('month')
  const day = get('day')
  const hh = get('hour')
  const mm = get('minute')
  const ss = get('second')

  return {
    date: `${year}-${month}-${day}`,
    hh,
    mm,
    ss,
    secondsOfDay: Number(hh) * 3600 + Number(mm) * 60 + Number(ss),
  }
}

function normalizeTime(value: unknown): string | null {
  const match = /^(\d{1,2})[.:](\d{1,2})$/.exec(String(value ?? '').trim())
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2])
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function normalizeTimes(value: unknown): string[] {
  if (!Array.isArray(value)) return []

  return value
    .map(normalizeTime)
    .filter((time): time is string => time !== null)
}

function scheduleFromApi(data: ApiResponse): JadwalState | null {
  if (!data.jadwal) return null

  const rawTimes = data.jadwal.times ?? data.jadwal.jam_dasar ?? []
  const times = normalizeTimes(rawTimes)

  return {
    enabled: data.jadwal.enabled ?? data.jadwal.aktif ?? true,
    times,
    prepareMinutes: Math.max(
      0,
      Number(data.jadwal.prepare_minutes ?? 15) || 0,
    ),
  }
}

function RollingDigit({ value }: { value: string }) {
  return (
    <span className="relative inline-flex h-[1.25em] w-[0.62em] items-center justify-center overflow-hidden">
      <span
        key={value}
        className="inline-flex items-center justify-center tabular-nums"
        style={{
          animation: 'glmWibDigitRoll 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        aria-hidden="true"
      >
        {value}
      </span>
    </span>
  )
}

export default function LiveWibClock() {
  const [now, setNow] = useState<WibTime>({
    date: '',
    hh: '00',
    mm: '00',
    ss: '00',
    secondsOfDay: 0,
  })
  const [schedule, setSchedule] = useState<JadwalState>(EMPTY_SCHEDULE)
  const scheduleRef = useRef<JadwalState>(EMPTY_SCHEDULE)
  const firedRef = useRef<Set<string>>(new Set())
  const localScheduleUpdatedAtRef = useRef(0)

  useEffect(() => {
    let active = true

    const applySchedule = (nextSchedule: JadwalState) => {
      scheduleRef.current = nextSchedule
      setSchedule(nextSchedule)
    }

    const fetchSchedule = async () => {
      if (Date.now() - localScheduleUpdatedAtRef.current < 20_000) return

      try {
        const response = await fetch('/api/github', { cache: 'no-store' })
        if (!response.ok) return

        const data = (await response.json()) as ApiResponse
        if (!active) return

        const nextSchedule = scheduleFromApi(data)
        if (nextSchedule) applySchedule(nextSchedule)
      } catch {
        // Jadwal yang sudah tersimpan di state tetap digunakan saat offline.
      }
    }

    const onScheduleUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          enabled?: boolean
          aktif?: boolean
          times?: string[]
          jam_dasar?: string[]
          prepare_minutes?: number
        }>
      ).detail

      if (!detail) {
        void fetchSchedule()
        return
      }

      const times = normalizeTimes(detail.times ?? detail.jam_dasar ?? [])
      const nextSchedule: JadwalState = {
        enabled: detail.enabled ?? detail.aktif ?? true,
        times,
        prepareMinutes: Math.max(
          0,
          Number(detail.prepare_minutes ?? 15) || 0,
        ),
      }

      localScheduleUpdatedAtRef.current = Date.now()
      applySchedule(nextSchedule)
    }

    void fetchSchedule()
    window.addEventListener('glm-jadwal-updated', onScheduleUpdated)

    const clockTimer = setInterval(() => {
      const current = getWibTime()
      setNow(current)

      const currentSchedule = scheduleRef.current
      if (!currentSchedule.enabled || currentSchedule.times.length === 0) {
        return
      }

      for (const time of currentSchedule.times) {
        const [hourText, minuteText] = time.split(':')
        const targetSeconds =
          Number(hourText) * 3600 + Number(minuteText) * 60
        const difference = targetSeconds - current.secondsOfDay

        // Trigger hanya setelah waktu target tercapai, bukan selama warm-up.
        // Set ini mencegah pemanggilan berulang untuk jadwal yang sama pada hari itu.
        if (difference <= 0 && difference >= -120) {
          const key = `${current.date}|${time}`
          if (firedRef.current.has(key)) continue

          firedRef.current.add(key)
          void fetch('/api/github', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'picu-bot' }),
          }).catch(() => {
            // Jangan mengulang pemicu secara otomatis; hindari request ganda.
          })
        }
      }
    }, 1_000)

    const scheduleTimer = setInterval(() => {
      void fetchSchedule()
    }, 30_000)

    return () => {
      active = false
      window.removeEventListener('glm-jadwal-updated', onScheduleUpdated)
      clearInterval(clockTimer)
      clearInterval(scheduleTimer)
    }
  }, [])

  let badge = ''

  if (schedule.enabled) {
    for (const time of schedule.times) {
      const [hourText, minuteText] = time.split(':')
      const targetSeconds = Number(hourText) * 3600 + Number(minuteText) * 60
      const difference = targetSeconds - now.secondsOfDay

      if (
        difference > 0 &&
        difference <= schedule.prepareMinutes * 60
      ) {
        const minutesLeft = Math.floor(difference / 60)
        const secondsLeft = difference % 60
        badge = `Warm-up ${minutesLeft}m ${String(secondsLeft).padStart(2, '0')}s → ${time}`
        break
      }

      if (difference <= 0 && difference >= -120) {
        badge = `POSTING (${time})`
        break
      }
    }
  }

  const digits = `${now.hh}:${now.mm}:${now.ss}`.split('')

  return (
    <div className="inline-flex min-w-0 items-center gap-1.5">
      <style>
        {`
          @keyframes glmWibDigitRoll {
            0% { transform: translateY(80%); opacity: 0; }
            100% { transform: translateY(0%); opacity: 1; }
          }
        `}
      </style>

      {badge && (
        <span
          className="hidden sm:inline-flex max-w-[42vw] truncate rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300"
          title={badge}
          role="status"
        >
          {badge}
        </span>
      )}

      <div
        title="Jam real-time zona waktu Asia/Jakarta"
        aria-label={`Jam WIB ${now.hh}:${now.mm}:${now.ss}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2 py-1 font-mono text-[11px] text-[#F5F5F5] sm:gap-1.5 sm:px-2.5 sm:text-xs"
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
          aria-hidden="true"
        />
        <span className="inline-flex items-center tracking-tight" aria-hidden="true">
          {digits.map((digit, index) =>
            digit === ':' ? (
              <span
                key={`separator-${index}`}
                className="px-[1px] text-[#C9A96E]"
              >
                :
              </span>
            ) : (
              <RollingDigit key={`digit-${index}`} value={digit} />
            ),
          )}
        </span>
        <span className="font-sans text-[9px] font-medium text-[#C9A96E] sm:text-[10px]">
          WIB
        </span>
      </div>

      {badge && (
        <span
          className="inline-flex max-w-[35vw] truncate rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-medium text-emerald-300 sm:hidden"
          title={badge}
          role="status"
        >
          {badge}
        </span>
      )}
    </div>
  )
}
