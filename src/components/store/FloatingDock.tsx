'use client'

/**
 * DOCK MENGAMBANG (pojok kanan bawah) — bisa digeser (tekan tahan, geser, lepas).
 * - Di toko: bubble chat WA (bisa jadi target drop kartu produk → catat "laku").
 * - Di dasbor: tombol "Kembali ke toko" (tanpa keluar) + "Keluar" khusus admin/karyawan.
 * Kartu produk di katalog bisa ditekan lalu digeser ke dock ini untuk langsung
 * membuka catatan penjualan (milih laku sama siapa via IP perangkatnya).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle, Store, LogOut, ShoppingBag } from 'lucide-react'
import { useApp } from '@/lib/store'
import { api } from '@/lib/format'
import { WaGate } from './Footer'

const POS_KEY = 'glm_dock_pos'

export default function FloatingDock() {
  const user = useApp((s) => s.user)
  const openSaleModal = useApp((s) => s.openSaleModal)
  const [inDash, setInDash] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const dragging = useRef(false)
  const moved = useRef(false)
  const start = useRef({ px: 0, py: 0, x: 0, y: 0 })

  useEffect(() => {
    const onHash = () => setInDash(window.location.hash.replace(/^#\/?/, '').startsWith('dasbor'))
    onHash()
    window.addEventListener('hashchange', onHash)
    try {
      const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null')
      if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') setPos(saved)
    } catch {}
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(8, x), window.innerWidth - 64),
    y: Math.min(Math.max(8, y), window.innerHeight - 64),
  })

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    const cur = pos || { x: window.innerWidth - 76, y: window.innerHeight - 76 }
    dragging.current = true
    moved.current = false
    start.current = { px: e.clientX, py: e.clientY, x: cur.x, y: cur.y }
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  }, [pos])

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return
    const dx = e.clientX - start.current.px
    const dy = e.clientY - start.current.py
    if (Math.abs(dx) + Math.abs(dy) > 6) moved.current = true
    setPos(clamp(start.current.x + dx, start.current.y + dy))
  }, [])

  const onPointerUp = useCallback(() => {
    dragging.current = false
    if (moved.current && pos) {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(pos))
      } catch {}
    }
  }, [pos])

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      const pid = e.dataTransfer.getData('text/glm-product')
      if (!pid) return
      if (!user || !['OWNER', 'STAFF'].includes(user.role)) {
        setHint('Catat laku hanya untuk admin/karyawan')
        setTimeout(() => setHint(null), 2600)
        return
      }
      openSaleModal({ productId: pid })
    },
    [user, openSaleModal]
  )

  const kembali = () => {
    window.location.hash = '#/'
  }
  const keluar = async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch {}
    window.location.hash = '#/'
    window.location.reload()
  }

  const style = pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined

  return (
    <div
      data-dock="1"
      className={`fixed z-[70] flex flex-col items-end gap-2.5 transition-shadow ${dragOver ? 'ring-2 ring-[#C9A96E] rounded-3xl' : ''}`}
      style={style || { bottom: '1.25rem', right: '1.25rem' }}
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      {hint && (
        <span className="rounded-lg bg-black/85 px-3 py-2 text-[11px] text-[#E8D5AE] hairline max-w-52 text-right">{hint}</span>
      )}
      {dragOver && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A96E] px-3 py-1.5 text-[11px] font-medium text-black">
          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" /> Lepas di sini untuk catat laku
        </span>
      )}

      {inDash && (
        <>
          {user && ['OWNER', 'STAFF'].includes(user.role) && (
            <button
              type="button"
              onClick={keluar}
              className="h-9 rounded-full hairline bg-[#111111]/90 px-3.5 text-[11px] text-[#e5484d] hover:bg-[#e5484d]/10 transition-colors inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-sm"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Keluar
            </button>
          )}
          <button
            type="button"
            onClick={kembali}
            className="h-9 rounded-full hairline bg-[#111111]/90 px-3.5 text-[11px] text-[#D9D9D9] hover:text-[#C9A96E] transition-colors inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-sm"
          >
            <Store className="w-3.5 h-3.5" aria-hidden="true" /> Kembali ke toko
          </button>
        </>
      )}

      <WaGate
        className={`w-13 h-13 md:w-14 md:h-14 rounded-full btn-gold grid place-items-center ${pos ? '' : 'pulse-ring'} ${dragging.current ? 'opacity-80' : ''} touch-none select-none`}
        ariaLabel="Chat admin via WhatsApp"
        message="Halo GLM Laptop Store! Saya mau tanya stok laptop."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <MessageCircle className="w-6 h-6 pointer-events-none" aria-hidden="true" />
      </WaGate>
    </div>
  )
}
