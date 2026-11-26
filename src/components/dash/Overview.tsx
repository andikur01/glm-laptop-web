'use client'

import { useEffect, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { Activity, Users, Laptop, Globe, MousePointerClick, KeyRound, Eye, Star } from 'lucide-react'
import { api, waktuRelatif, labelAksi, warnaAksi } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { MonitorData } from '@/lib/types'
import { AreaChart, BarChart } from './Charts'

function StatCard({ icon: Icon, label, value, hint, accent }: { icon: typeof Globe; label: string; value: number | string; hint?: string; accent?: boolean }) {
  return (
    <div className={`hairline rounded-2xl p-5 ${accent ? 'bg-[#C9A96E]/8 border-[#C9A96E]/30' : 'bg-[#111111]'}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-[#8A8A8A]">{label}</span>
        <Icon className={`w-4 h-4 ${accent ? 'text-[#C9A96E]' : 'text-[#6f6f6f]'}`} aria-hidden="true" />
      </div>
      <p className="font-display mt-2 text-3xl font-semibold text-[#F5F5F5] tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-[#8A8A8A]">{hint}</p>}
    </div>
  )
}

/** Owner: live monitoring. Staff: catalog summary. */
export default function Overview() {
  const user = useApp((s) => s.user)
  const isOwner = user?.role === 'OWNER'

  if (isOwner) return <OwnerOverview />
  return <StaffOverview />
}

function OwnerOverview() {
  const [data, setData] = useState<MonitorData | null>(null)
  const [connected, setConnected] = useState(false)

  const load = () => api<MonitorData>('/api/monitor').then(setData).catch(() => {})

  useEffect(() => {
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [])

  // realtime updates through the gateway
      // @ts-ignore
  useEffect(() => {
    let socket: Socket | null = null
    try {
      socket = io('/?XTransformPort=3003', {
        path: '/',
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 8,
      })
      socket.on('connect', () => setConnected(true))
      socket.on('disconnect', () => setConnected(false))
      socket.on('glm:activity', () => load())
      socket.on('glm:presence', () => load())
      socket.on('glm:ping', () => load())
    } catch {
      // realtime offline: interval above still refreshes
    }
    return () => socket?.disconnect()
  }, [])

  if (!data) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="hairline rounded-2xl bg-[#111111] p-5 h-28 animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#8A8A8A]">Pantau toko secara live: kunjungan, login, dan aktivitas tim.</p>
        <span className={`inline-flex items-center gap-1.5 text-[11px] ${connected ? 'text-emerald-400' : 'text-[#8A8A8A]'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400 blink-dot' : 'bg-[#6f6f6f]'}`} aria-hidden="true" />
          {connected ? 'Realtime aktif' : 'Pembaruan berkala tiap 30 detik'}
        </span>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard icon={Globe} label="Total perangkat terlacak" value={data.stats.devicesTotal} hint={`${data.stats.devicesOnline} online sekarang`} accent />
        <StatCard icon={MousePointerClick} label="Kunjungan hari ini" value={data.stats.visitsToday} />
        <StatCard icon={Eye} label="Views produk" value={data.stats.productViews ?? 0} />
        <StatCard icon={Eye} label="Views mading" value={data.stats.boardViews ?? 0} />
        <StatCard icon={KeyRound} label="Login hari ini" value={data.stats.loginsToday} />
        <StatCard icon={Laptop} label="Produk di katalog" value={data.stats.productsTotal} />
        <StatCard icon={Users} label="Sesi online" value={data.online.length} hint="perangkat aktif 90 detik terakhir" />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="hairline rounded-2xl bg-[#111111] p-5">
          <AreaChart data={data.visitsChart} title="Kunjungan 24 jam terakhir" />
        </div>
        <div className="hairline rounded-2xl bg-[#111111] p-5">
          <BarChart data={data.loginsChart} title="Login 14 hari terakhir" />
        </div>
      </div>

      <div className="hairline rounded-2xl bg-[#111111] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <h2 className="text-sm font-medium text-[#F5F5F5]">Sedang online & halamannya</h2>
          <span className="text-xs text-[#8A8A8A]">{data.online.length} sesi</span>
        </div>
        {data.online.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#8A8A8A] text-center">
            Tidak ada sesi aktif sekarang. Data muncul realtime begitu ada yang masuk.
          </p>
        ) : (
          <ul className="divide-y divide-white/6">
            {data.online.map((o, i) => (
              <li key={i} className="px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                <span className="text-sm text-[#F5F5F5] font-medium min-w-32">{o.name}</span>
                <span className="text-xs text-[#8A8A8A]" title="IP perangkat (bukan IP internet asli)">{o.ip} · {o.device}</span>
                <code className="text-xs text-[#C9A96E] bg-[#C9A96E]/8 rounded px-2 py-0.5">{o.path}</code>
                <span className="text-xs text-[#6f6f6f] ml-auto">{waktuRelatif(o.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="hairline rounded-2xl bg-[#111111] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
          <h2 className="text-sm font-medium text-[#F5F5F5]">Aktivitas terbaru</h2>
        </div>
        {data.logs.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#8A8A8A] text-center">
            Belum ada aktivitas. Setiap login, perubahan katalog, dan pengaturan tercatat di sini.
          </p>
        ) : (
          <ul className="divide-y divide-white/6 max-h-[380px] overflow-y-auto">
            {data.logs.map((l) => (
              <li key={l.id} className="px-5 py-3 flex items-start gap-3">
                <span className={`text-[11px] font-medium mt-0.5 ${warnaAksi(l.action)}`}>{labelAksi(l.action)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[#EDEDED]">{l.detail}</p>
                  <p className="text-[11px] text-[#6f6f6f] mt-0.5">{l.actor} | {waktuRelatif(l.at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function StaffOverview() {
  const products = useApp((s) => s.products)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    api<{ items: typeof products }>('/api/products?all=1')
      .then((d) => {
        useApp.getState().setProducts(d.items)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))
  }, [])

  const total = products.length
  const totalViews = products.reduce((a, p) => a + (p.views || 0), 0)
  const unggulan = products.filter((p) => p.featured).length

  return (
    <div className="space-y-6">
      <p className="text-sm text-[#8A8A8A]">Ringkasan katalog kamu — semua unit langsung tampil di website toko.</p>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard icon={Laptop} label="Total produk" value={total} />
        <StatCard icon={Eye} label="Total views produk" value={totalViews} />
        <StatCard icon={Star} label="Produk unggulan" value={unggulan} />
      </div>

      {loaded && total === 0 ? (
        <div className="hairline rounded-2xl bg-[#111111] p-10 text-center">
          <p className="text-[#F5F5F5] font-medium">Katalog masih kosong</p>
          <p className="mt-2 text-sm text-[#8A8A8A]">Mulai tambahkan unit pertama dari menu Katalog Laptop.</p>
        </div>
      ) : (
        <p className="text-xs text-[#6f6f6f]">Total views dihitung dari semua unit katalog — bertambah tiap ada pengunjung yang melihat.</p>
      )}
    </div>
  )
}
