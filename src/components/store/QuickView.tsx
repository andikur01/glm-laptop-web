'use client'

import { useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Cpu, MemoryStick, HardDrive, Monitor, ShieldCheck, Plus } from 'lucide-react'
import { useApp } from '@/lib/store'
import { api } from '@/lib/format'
import { WaGate } from './Footer'
import { rupiah } from '@/lib/format'
import { CATEGORY_LABELS } from '@/lib/types'
import { toast } from 'sonner'

export default function QuickView() {
  const product = useApp((s) => s.quickView)
  const setQuickView = useApp((s) => s.setQuickView)
  const kategoriStore = useApp((s) => s.categories)
  const kategoriDb = kategoriStore.length
    ? kategoriStore
    : [
        { key: 'gaming', label: 'Gaming' },
        { key: 'kantor', label: 'Kerja / Office' },
        { key: 'desain', label: 'Desain' },
        { key: 'ultrabook', label: 'Ultrabook' },
      ]
  const addToCart = useApp((s) => s.addToCart)
  const open = !!product

  // views: quickview dibuka → +1 (sekali per buka)
  const lacakRef = useRef<string | null>(null)
  useEffect(() => {
    if (product?.id && lacakRef.current !== product.id) {
      lacakRef.current = product.id
      api('/api/views', { method: 'POST', json: { type: 'product', ids: [product.id] } }).catch(() => {})
    }
  }, [product?.id])

  if (!product) return null
  const p = product

  const close = (v: boolean) => {
    if (!v) setQuickView(null)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-3xl bg-[#111111] border-white/10 text-[#F5F5F5] p-0 overflow-hidden max-h-[90vh]">
        <DialogTitle className="sr-only">{p.name}</DialogTitle>
        <div className="grid md:grid-cols-2 overflow-y-auto max-h-[90vh]">
          <div className="relative bg-[#0d0d0d] p-6 grid place-items-center min-h-[240px]">
            <div className="absolute inset-8 rounded-full blur-[70px] bg-[#C9A96E]/10" aria-hidden="true" />
            { }
            <img
              src={p.image}
              alt={p.name}
              width={560}
              height={420}
              className="relative max-h-64 object-contain rounded-xl"
            />
          </div>

          <div className="p-6 md:p-7 flex flex-col">
            <p className="text-xs text-[#8A8A8A]">{p.brand} | {kategoriDb.find((k) => k.key === p.category)?.label || p.category}</p>
            <h3 className="font-display mt-1.5 text-2xl font-semibold leading-tight">{p.name}</h3>

            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-2xl font-semibold">{rupiah(p.price)}</span>
              {p.oldPrice && p.oldPrice > p.price && (
                <span className="text-sm text-[#6f6f6f] line-through">{rupiah(p.oldPrice)}</span>
              )}
            </div>

            <p className="mt-3 text-sm text-[#9C9C9C] leading-relaxed">{p.desc}</p>

            <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
              {[
                { icon: Cpu, text: p.cpu },
                { icon: MemoryStick, text: p.ram },
                { icon: HardDrive, text: p.storage },
                { icon: Monitor, text: `${p.screen}` },
              ].map(({ icon: Icon, text }, i) => (
                <li key={i} className="hairline rounded-xl bg-white/[0.03] px-3 py-2.5 flex items-center gap-2.5 text-[#D9D9D9]">
                  <Icon className="w-4 h-4 text-[#C9A96E] shrink-0" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>

            <p className="mt-4 inline-flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Garansi resmi {p.brand}
            </p>

            <div className="mt-6 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  // TAMU: masuk dulu (cukup username) — pesanan butuh akun
                  if (!useApp.getState().user) {
                    useApp.getState().setCustLoginOpen(true)
                    toast.info('Masuk dulu ya — cukup username, tanpa sandi.')
                    return
                  }
                  addToCart(p)
                  toast.success(`${p.name} masuk keranjang`)
                  close(false)
                }}
                className={`h-11 px-5 rounded-xl text-sm font-medium inline-flex items-center gap-2 ${
                  'btn-gold cursor-pointer'
                }`}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tambah ke Keranjang
              </button>
              <WaGate
                className="btn-outline h-11 px-5 rounded-xl inline-flex items-center text-sm text-[#EDEDED]"
                ariaLabel="Tanya admin via WhatsApp"
                message={`Halo GLM Laptop Store!\nSaya tertarik dengan laptop ${p.name} — ${rupiah(p.price)}.\nSpesifikasi: CPU ${p.cpu} | RAM ${p.ram} | GPU ${p.gpu} | Storage ${p.storage} | Layar ${p.screen}.\nBoleh info ketersediaannya?`}
              >
                Tanya via WhatsApp
              </WaGate>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
