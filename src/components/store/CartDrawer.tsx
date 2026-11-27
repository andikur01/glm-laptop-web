'use client'

import { useState } from 'react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ChevronDown, Minus, Plus, Trash2, MessageCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '@/lib/store'
import { rupiah } from '@/lib/format'
import { toast } from 'sonner'

/**
 * Keranjang: daftar item dengan deskripsi yang bisa dibuka per item
 * (tanda panah ke bawah), lalu checkout mengirim ringkasan ID + merek +
 * spesifikasi penting ke WhatsApp toko.
 */
export default function CartDrawer() {
  const open = useApp((s) => s.cartOpen)
  const setOpen = useApp((s) => s.setCartOpen)
  const cart = useApp((s) => s.cart)
  const setQty = useApp((s) => s.setQty)
  const removeFromCart = useApp((s) => s.removeFromCart)
  const clearCart = useApp((s) => s.clearCart)
  const waNumber = useApp((s) => s.settings?.waNumber || '')
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)
  const [expanded, setExpanded] = useState<string | null>(null)

  const total = cart.reduce((a, c) => a + c.price * c.qty, 0)

  const buildWaMessage = () => {
    const lines: string[] = ['Halo GLM Laptop Store!', '']
    lines.push(`Saya mau pesan (${cart.reduce((a, c) => a + c.qty, 0)} unit):`)
    lines.push('')
    cart.forEach((c, i) => {
      lines.push(`${i + 1}. ${c.brand} ${c.name.replace(c.brand, '').trim()}`)
      lines.push(`   CPU: ${c.cpu}`)
      lines.push(`   RAM: ${c.ram}`)
      lines.push(`   GPU: ${c.gpu}`)
      lines.push(`   Storage: ${c.storage}`)
    })
    lines.push('')
    lines.push(`Estimasi total: ${rupiah(total)}`)
    lines.push('Mohon info ketersediaan dan garansinya. Terima kasih!')
    return lines.join('\n')
  }

  const checkout = async () => {
    if (!cart.length) return
    // TAMU tidak bisa mengirim pesanan — wajib masuk dulu (pesanan bos)
    if (!user) {
      setCustLoginOpen(true)
      toast.info('Masuk dulu ya — baru bisa kirim pesanan ke admin.')
      return
    }
    // pesanan disimpan dulu ke dasbor (biar tidak hilang); server ikut MENAHAN laptop
    // (hilang dari etalase umum, tetap di Kelola) dan memberi IP laptop untuk pesan WA
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: buildWaMessage(),
          items: cart.map((c) => ({ id: c.productId, name: c.name, qty: c.qty })),
          buyerName: user?.name,
        }),
      })
      const r = (await res.json().catch(() => ({}))) as { deviceIp?: string | null }
      const pesan = r.deviceIp
        ? [
            buildWaMessage(),
            '',
            `— Akun: ${user?.name || '-'}`,
            `— IP Laptop: ${r.deviceIp}`,
            '(Laptop otomatis ditahan dari etalase sampai admin konfirmasi)',
          ].join('\n')
        : buildWaMessage()
      const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(pesan)}`
      window.open(url, '_blank', 'noopener,noreferrer')
      toast.success('Pesanan terkirim! Laptop ditahan menunggu konfirmasi admin ya.')
      clearCart()
      setOpen(false)
    } catch {
      toast.error('Gagal mengirim pesanan — coba lagi ya.')
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="bg-[#0e0e0e] border-white/10 text-[#F5F5F5] w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="p-5 pb-3 border-b border-white/8">
          <SheetTitle className="font-display text-lg text-[#F5F5F5]">
            Keranjang <span className="text-[#C9A96E]">({cart.reduce((a, c) => a + c.qty, 0)})</span>
          </SheetTitle>
        </SheetHeader>

        {cart.length === 0 ? (
          <div className="flex-1 grid place-items-center p-8">
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl bg-white/5 grid place-items-center mx-auto">
                <MessageCircle className="w-6 h-6 text-[#C9A96E]" aria-hidden="true" />
              </div>
              <p className="mt-4 text-[#F5F5F5] font-medium">Keranjang masih kosong</p>
              <p className="mt-1.5 text-sm text-[#8A8A8A] leading-relaxed">
                Pilih laptop favoritmu dari katalog, lalu kirim pesanannya lewat WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  document.querySelector('#produk')?.scrollIntoView({ behavior: 'smooth' })
                }}
                className="btn-gold h-10 px-5 rounded-xl mt-5 text-sm cursor-pointer"
              >
                Lihat Katalog
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cart.map((c) => (
                <div key={c.productId} className="hairline rounded-2xl bg-[#131313] p-3">
                  <div className="flex gap-3">
                    { }
                    <img src={c.image} alt={c.name} width={80} height={60} loading="lazy" className="w-20 h-15 rounded-lg object-cover bg-black/40" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[#8A8A8A]">{c.brand}</p>
                      <p className="text-sm font-medium leading-snug line-clamp-2">{c.name}</p>
                      <p className="text-sm text-[#C9A96E] font-semibold mt-0.5">{rupiah(c.price)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(c.productId)}
                      className="p-2 h-fit rounded-lg text-[#8A8A8A] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                      aria-label={`Hapus ${c.name} dari keranjang`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setQty(c.productId, c.qty - 1)}
                        className="w-8 h-8 rounded-lg hairline grid place-items-center hover:bg-white/5 cursor-pointer"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-sm tabular-nums">{c.qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty(c.productId, c.qty + 1)}
                        className="w-8 h-8 rounded-lg hairline grid place-items-center hover:bg-white/5 cursor-pointer"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpanded(expanded === c.productId ? null : c.productId)}
                      aria-expanded={expanded === c.productId}
                      className="inline-flex items-center gap-1.5 text-xs text-[#9C9C9C] hover:text-[#C9A96E] transition-colors cursor-pointer"
                    >
                      Detail unit
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${expanded === c.productId ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {expanded === c.productId && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-2.5 pt-2.5 border-t border-white/8 text-xs text-[#B3B3B3] space-y-1">
                          <p>CPU: {c.cpu}</p>
                          <p>RAM: {c.ram}</p>
                          <p>GPU: {c.gpu}</p>
                          <p>Storage: {c.storage}</p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>

            <div className="border-t border-white/8 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#9C9C9C]">Estimasi total</span>
                <span className="font-display text-xl font-semibold text-[#F5F5F5] tabular-nums">{rupiah(total)}</span>
              </div>
              <p className="text-[11px] text-[#6f6f6f] leading-relaxed">
                Pesanan dikirim ke admin toko lewat WhatsApp berisi kode unit, merek, dan spesifikasi inti. Finalisasi
                harga dan garansi dilakukan di chat.
              </p>
              <button type="button" onClick={checkout} className="btn-gold h-12 rounded-xl w-full text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer">
                <MessageCircle className="w-4.5 h-4.5" aria-hidden="true" />
                Pesan via WhatsApp
              </button>
              <button
                type="button"
                onClick={clearCart}
                className="w-full text-xs text-[#8A8A8A] hover:text-[#e5484d] transition-colors cursor-pointer"
              >
                Kosongkan keranjang
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
