'use client'

import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'
import { api, waktuLengkap, labelAksi, warnaAksi } from '@/lib/format'
import { useApp } from '@/lib/store'

type LogRow = { id: string; actor: string; action: string; detail: string; at: string }

export default function ActivityPage() {
  const me = useApp((s) => s.user)
  const [rows, setRows] = useState<LogRow[]>([])
  const [loaded, setLoaded] = useState(false)
  const [filter, setFilter] = useState('semua')
  const isStaff = me?.role === 'STAFF'

  const load = () =>
    api<{ logs: LogRow[] }>('/api/monitor')
      .then((d) => setRows(d.logs))
      .catch(() => {})
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [])

  const actions = ['semua', 'LOGIN', 'PRODUK', 'AKUN', 'PENGATURAN']
  const shown = rows.filter((r) => filter === 'semua' || r.action.startsWith(filter))

  return (
    <div className="space-y-5">
      {isStaff && (
        <p className="text-[13px] text-[#8A8A8A] hairline rounded-xl bg-[#C9A96E]/8 border border-[#C9A96E]/25 px-4 py-3">
          Kamu melihat log aktivitas kamu sendiri saja. Log rekan kerja dan pemilik toko tidak diizinkan.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {actions.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setFilter(a)}
            className={`h-9 px-4 rounded-full text-[13px] border transition-colors cursor-pointer ${
              filter === a
                ? 'bg-[#C9A96E] text-[#0A0A0A] font-semibold border-[#C9A96E]'
                : 'text-[#9C9C9C] border-white/10 hover:border-[#C9A96E]/40'
            }`}
          >
            {a === 'semua' ? 'Semua' : labelAksi(a) === a ? a : a === 'PRODUK' ? 'Produk' : a === 'AKUN' ? 'Akun' : labelAksi(a)}
          </button>
        ))}
        <span className="ml-auto text-xs text-[#8A8A8A] inline-flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5" aria-hidden="true" /> diperbarui tiap 15 detik
        </span>
      </div>

      <div className="hairline rounded-2xl bg-[#111111] overflow-hidden">
        {loaded && shown.length === 0 ? (
          <p className="px-5 py-10 text-sm text-[#8A8A8A] text-center">
            Belum ada aktivitas pada kategori ini. Setiap aksi tim di dasbor dan website tercatat otomatis.
          </p>
        ) : (
          <ul className="divide-y divide-white/6">
            {shown.map((l) => (
              <li key={l.id} className="px-5 py-3.5 flex items-start gap-4">
                <span className={`text-[11px] font-semibold w-28 shrink-0 mt-0.5 ${warnaAksi(l.action)}`}>{labelAksi(l.action)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[#EDEDED] leading-snug">{l.detail}</p>
                  <p className="text-[11px] text-[#6f6f6f] mt-0.5">oleh {l.actor}</p>
                </div>
                <span className="text-[11px] text-[#6f6f6f] whitespace-nowrap">{waktuLengkap(l.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
