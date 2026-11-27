'use client'

import { useEffect, useState } from 'react'
import { Smartphone, Globe } from 'lucide-react'
import { api, waktuLengkap, waktuRelatif } from '@/lib/format'
import type { MonitorData } from '@/lib/types'

export default function DevicesPage() {
  const [devices, setDevices] = useState<MonitorData['devices']>([])
  const [loaded, setLoaded] = useState(false)

  const load = () =>
    api<MonitorData>('/api/monitor')
      .then((d) => setDevices(d.devices))
      .catch(() => {})
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
    const t = setInterval(load, 20000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="space-y-5">
      <p className="text-sm text-[#8A8A8A]">
        Semua perangkat yang pernah membuka link website ini tercatat di sini, bukan hanya yang login.
        Setiap perangkat punya <span className="text-[#C9A96E]">IP perangkat</span> — kunci internal
        berformat IP (10.x.x.x) yang stabil per perangkat — bukan IP internet asli. Dengan ini dua
        orang bernama sama tetap terlihat terpisah: HP dan laptop milik orang yang sama dihitung dua
        perangkat dengan keranjang masing-masing.
      </p>

      <div className="hairline rounded-2xl bg-[#111111] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
          <h2 className="text-sm font-medium text-[#F5F5F5]">Perangkat terakhir</h2>
          <span className="ml-auto text-xs text-[#8A8A8A]">{devices.length} perangkat teratas</span>
        </div>

        {loaded && devices.length === 0 ? (
          <p className="px-5 py-10 text-sm text-[#8A8A8A] text-center">
            Belum ada perangkat tercatat. Begitu ada yang membuka website, datanya muncul di sini.
          </p>
        ) : (
          <ul className="divide-y divide-white/6">
            {devices.map((d) => (
              <li key={d.id} className="px-5 py-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                {d.online ? (
                  <span className="inline-flex items-center gap-2 text-xs text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 blink-dot" aria-hidden="true" /> Online
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 text-xs text-[#6f6f6f]">
                    <span className="w-2 h-2 rounded-full bg-white/15" aria-hidden="true" /> Offline
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm text-[#F5F5F5] inline-flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-[#8A8A8A]" aria-hidden="true" /> {d.label}
                  </p>
                  <p className="text-[11px] text-[#6f6f6f] mt-0.5">
                    IP perangkat: <span className="text-[#C9A96E] tabular-nums">{d.ip}</span>
                    {d.user && <> · terakhir masuk: <span className="text-[#9C9C9C]">{d.user.name}</span> ({d.user.role === 'CUSTOMER' ? 'pelanggan' : d.user.role === 'STAFF' ? 'admin' : 'pemilik'})</>}
                  </p>
                </div>
                <span className="text-xs text-[#9C9C9C]">{d.visits} kunjungan</span>
                <span className="text-xs text-[#8A8A8A] ml-auto" title={waktuLengkap(d.lastSeenAt)}>
                  aktif {waktuRelatif(d.lastSeenAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
