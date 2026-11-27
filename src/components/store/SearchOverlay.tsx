'use client'

import { useMemo, useState } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Search as SearchIcon } from 'lucide-react'
import { useApp } from '@/lib/store'
import { rupiah } from '@/lib/format'

export default function SearchOverlay() {
  const open = useApp((s) => s.searchOpen)
  const setOpen = useApp((s) => s.setSearchOpen)
  const products = useApp((s) => s.products)
  const setQuickView = useApp((s) => s.setQuickView)
  const [q, setQ] = useState('')

  const close = (v: boolean) => {
    if (!v) setQ('')
    setOpen(v)
  }

  const results = useMemo(() => {
    const query = q.trim().toLowerCase()
    if (!query) return products.slice(0, 4)
    return products
      .filter((p) =>
        [p.name, p.brand, p.code, p.cpu, p.gpu].some((f) => f.toLowerCase().includes(query))
      )
      .slice(0, 8)
  }, [q, products])

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="top-[12%] max-w-xl bg-[#111111] border-white/10 text-[#F5F5F5] p-0 overflow-hidden translate-y-0">
        <DialogTitle className="sr-only">Cari laptop</DialogTitle>
        <div className="flex items-center gap-3 px-4 h-14 border-b border-white/8">
          <SearchIcon className="w-4.5 h-4.5 text-[#8A8A8A] shrink-0" aria-hidden="true" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari merek, model, atau kode unit. Contoh: ROG, MacBook"
            className="flex-1 bg-transparent outline-none text-sm placeholder:text-[#6f6f6f]"
            aria-label="Kata kunci pencarian"
          />
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-[#8A8A8A]">
              Tidak ada unit yang cocok dengan "{q}". Coba kata kunci lain.
            </p>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setOpen(false)
                  setQuickView(p)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors text-left cursor-pointer"
              >
                { }
                <img src={p.image} alt="" width={56} height={42} loading="lazy" className="w-14 h-10 rounded-md object-cover bg-black/40" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-[#F5F5F5] truncate">{p.name}</span>
                  <span className="block text-xs text-[#8A8A8A]">{p.brand}</span>
                </span>
                <span className="text-sm text-[#C9A96E] font-medium">{rupiah(p.price)}</span>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
