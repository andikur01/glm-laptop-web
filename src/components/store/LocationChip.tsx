'use client'

import { useEffect, useState } from 'react'
import { MapPin, Navigation } from 'lucide-react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'

const LOC_KEY = 'glm_lokasi'

/**
 * Chip "Lokasi Anda Saat Ini" di kanan atas.
 * - Default: alamat toko dari pengaturan (mis. "Jakarta Pusat, Indonesia").
 * - Klik ikon maps → browser meminta izin lokasi (beda tiap perangkat).
 * - Kalau diizinkan: nama kota/area terdeteksi otomatis (reverse geocoding
 *   OpenStreetMap Nominatim — gratis, tanpa API key) dan tersimpan di perangkat.
 */
export default function LocationChip() {
  const address = useApp((s) => s.settings?.address || 'Jakarta Pusat, Indonesia')
  const [label, setLabel] = useState(address)
  const [locating, setLocating] = useState(false)
  const [custom, setCustom] = useState('')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LOC_KEY)
      if (saved) setCustom(saved)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    setLabel(custom || address)
  }, [custom, address])

  const detect = () => {
    if (!navigator.geolocation) {
      toast.error('Perangkat ini tidak mendukung deteksi lokasi')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=14&accept-language=id`,
            { headers: { Accept: 'application/json' } }
          )
          const data = await res.json()
          const a = data?.address || {}
          const kota = a.city || a.town || a.village || a.regency || a.county || ''
          const prov = a.state || a.province || ''
          const area = [kota, prov].filter(Boolean).join(', ')
          const text = area || data?.display_name?.split(',').slice(0, 2).join(',') || `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`
          setCustom(text)
          try {
            window.localStorage.setItem(LOC_KEY, text)
          } catch {
            /* ignore */
          }
          toast.success(`Lokasi terdeteksi: ${text}`)
        } catch {
          setCustom(`${latitude.toFixed(3)}, ${longitude.toFixed(3)}`)
          toast.info('Lokasi terdeteksi (koordinat) — nama kota gagal dimuat')
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
        toast.error('Izin lokasi ditolak — memakai alamat toko')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    )
  }

  return (
    <div
      className="glass hairline rounded-full h-9 pl-3 pr-1.5 flex items-center gap-2 max-w-[220px] sm:max-w-none"
      aria-label="Lokasi anda saat ini"
      title="Lokasi Anda Saat Ini — klik ikon untuk deteksi otomatis"
    >
      <MapPin className="w-3.5 h-3.5 text-[#C9A96E] shrink-0" aria-hidden="true" />
      <span className="text-[12px] text-[#D9D9D9] truncate">{label}</span>
      <button
        type="button"
        onClick={detect}
        disabled={locating}
        aria-label="Deteksi lokasi saya"
        className="w-6.5 h-6.5 shrink-0 rounded-full bg-white/5 hover:bg-[#C9A96E]/20 grid place-items-center transition-colors cursor-pointer disabled:opacity-60"
      >
        <Navigation
          className={`w-3 h-3 text-[#C9A96E] ${locating ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}
