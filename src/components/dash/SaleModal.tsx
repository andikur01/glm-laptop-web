'use client'

/**
 * SALE MODAL — catat penjualan ("laku") SATU unit laptop, satu langkah:
 *  a. HARGA LAKU TERJUAL : terisi harga katalog sebagai nilai awal, bebas diubah
 *                           (pembeli menawar lebih murah / menambah).
 *  b. NAMA PEMBELI       : wajib, diketik manual (kebanyakan transaksi lewat WA).
 *  c. OPSIONAL           : hubungkan akun pelanggan (IP + sidik jari perangkat).
 *                           Default: "Pembeli Langsung WA (Tanpa Akun / Tanpa IP)".
 *  d. KONFIRMASI LAKU    : unit fisik ditandai TERJUAL (keluar dari etalase & stok.json
 *                           GitHub), lalu langsung membuka halaman Struk Pembelian.
 * Tanpa jumlah massal — 1 klik "Laku" = 1 unit fisik dengan ID sendiri di backend.
 */
import { useEffect, useMemo, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { ShoppingBag, UserRound, Check, Loader2, Search, Smartphone } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/lib/store'
import { api, rupiah, waktuLengkap } from '@/lib/format'
import type { AccountRow, Product } from '@/lib/types'

type Buyer = AccountRow & { deviceIp?: string | null }

const inputCls =
  'h-10 w-full rounded-lg bg-white/[0.04] hairline px-3 text-sm text-[#F5F5F5] placeholder:text-[#6f6f6f] outline-none focus:border-[#C9A96E]/50'

export default function SaleModal() {
  const target = useApp((s) => s.saleModal)
  const close = useApp((s) => s.closeSaleModal)
  const products = useApp((s) => s.products)

  const [product, setProduct] = useState<Product | null>(null)
  const [harga, setHarga] = useState('') // angka polos, ditampilkan ber-titik ribuan
  const [nama, setNama] = useState('')
  const [buyers, setBuyers] = useState<Buyer[]>([])
  const [cari, setCari] = useState('')
  const [buyerId, setBuyerId] = useState<string | null>(null) // null = pembeli langsung WA
  const [saving, setSaving] = useState(false)
  const [orderId, setOrderId] = useState<string | undefined>(undefined)
  const [orderText, setOrderText] = useState<string | null>(null)

  const buka = !!target

  useEffect(() => {
    if (!target) return
    setHarga('')
    setNama('')
    setBuyerId(null)
    setCari('')
    setOrderId(target.orderId)
    setOrderText(null)
    if (target.productId) {
      const local = products.find((p) => p.id === target.productId)
      if (local) {
        setProduct(local)
        setHarga(String(local.price))
      }
      api<{ items: Product[] }>('/api/products')
        .then((d) => {
          const p = d.items.find((x) => x.id === target.productId) || local
          if (p) {
            setProduct(p)
            setHarga(String(p.price))
          }
        })
        .catch(() => {})
    } else {
      setProduct(null)
    }
    api<{ items: Buyer[] }>('/api/accounts')
      .then((d) => setBuyers(d.items.filter((u) => u.role === 'CUSTOMER')))
      .catch(() => setBuyers([]))
    if (target.orderId) {
      api<{ items: Array<{ id: string; text: string; userId: string | null; buyerName: string | null; deviceIp: string | null }> }>('/api/orders')
        .then((d) => {
          const o = d.items.find((x) => x.id === target.orderId)
          if (o) {
            setOrderText(o.text)
            if (o.userId) {
              api<{ items: Buyer[] }>('/api/accounts')
                .then((d2) => {
                  const b = d2.items.find((u) => u.id === o.userId)
                  if (b) {
                    setBuyerId(b.id)
                    setNama(o.buyerName || b.name)
                  }
                })
                .catch(() => {})
            } else if (o.buyerName) {
              setNama(o.buyerName)
            }
          }
        })
        .catch(() => {})
    }
  }, [target, products])

  const angkaHarga = useMemo(() => parseInt(harga.replace(/\D/g, ''), 10) || 0, [harga])
  const hargaTampil = angkaHarga ? angkaHarga.toLocaleString('id-ID') : ''

  const hasilCari = buyers.filter((b) => {
    const q = cari.trim().toLowerCase()
    if (!q) return true
    return (
      (b.name || '').toLowerCase().includes(q) ||
      (b.deviceIp || '').includes(q) ||
      (b.deviceLabel || '').toLowerCase().includes(q) ||
      (b.email || '').toLowerCase().includes(q)
    )
  })

  const pilihWa = () => {
    setBuyerId(null)
    setCari('')
  }

  const pilihBuyer = (b: Buyer) => {
    setBuyerId(b.id)
    setNama(b.name)
  }

  const simpan = async () => {
    if (!product) return toast.error('Produk tidak ditemukan')
    if (!nama.trim()) return toast.error('Isi nama pembelinya dulu')
    if (angkaHarga <= 0) return toast.error('Harga laku harus lebih dari 0')
    setSaving(true)
    try {
      const r = await api<{ ok: boolean; item: { id: string; unitCode: string | null } }>('/api/purchases', {
        method: 'POST',
        json: {
          productId: product.id,
          hargaLaku: angkaHarga,
          buyerName: nama.trim(),
          buyerUserId: buyerId || undefined,
          orderId,
        },
      })
      toast.success(`Laku tercatat ✓${r.item.unitCode ? ` ID unit ${r.item.unitCode}` : ''} — membuka struk…`)
      close()
      // langsung buka halaman Struk Pembelian
      window.location.hash = `#/dasbor/struk?id=${r.item.id}`
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal menyimpan penjualan')
    } finally {
      setSaving(false)
    }
  }

  if (!buka) return null

  const buyer = buyers.find((b) => b.id === buyerId) || null

  return (
    <Dialog open={buka} onOpenChange={(v) => !v && close()}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto bg-[#111111] border-white/10 text-[#F5F5F5]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingBag className="w-4.5 h-4.5 text-[#C9A96E]" aria-hidden="true" />
            Catat Penjualan — Laku
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {orderText && (
            <div className="hairline rounded-xl bg-white/[0.03] p-3 text-[11px] text-[#9C9C9C] max-h-28 overflow-y-auto whitespace-pre-wrap">
              <span className="mb-1 block font-medium text-[#C9A96E]">Pesanan WA masuk:</span>
              {orderText}
            </div>
          )}

          {product ? (
            <div className="hairline rounded-xl bg-white/[0.03] p-3 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.image} alt={product.name} className="w-12 h-12 rounded-lg object-cover" />
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{product.name}</p>
                <p className="text-[11px] text-[#9C9C9C]">{product.brand} · katalog {rupiah(product.price)}</p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#9C9C9C]">Produk tidak ditemukan.</p>
          )}

          {/* a. Harga laku terjual */}
          <label className="block">
            <span className="mb-1.5 block text-xs text-[#9C9C9C]">Harga laku terjual (Rp)</span>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#9C9C9C]">Rp</span>
              <input
                value={hargaTampil}
                inputMode="numeric"
                onChange={(e) => setHarga(e.target.value.replace(/\D/g, '').slice(0, 12))}
                placeholder="0"
                className={`${inputCls} pl-10 text-base font-semibold tabular-nums`}
              />
            </div>
            <span className="mt-1 block text-[10px] text-[#6f6f6f]">
              Terisi otomatis dari harga katalog — bebas diubah kalau pembeli menawar.
            </span>
          </label>

          {/* b. Nama pembeli */}
          <label className="block">
            <span className="mb-1.5 block text-xs text-[#9C9C9C]">Nama pembeli (wajib)</span>
            <input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="misal: Budi — dari WhatsApp"
              className={inputCls}
            />
          </label>

          {/* c. Opsional: hubungkan akun pelanggan */}
          <div className="hairline rounded-xl bg-white/[0.02] p-3">
            <p className="text-xs text-[#9C9C9C] mb-2">
              Hubungkan akun / IP &amp; ID perangkat pembeli <span className="text-[#6f6f6f]">(opsional)</span>
            </p>
            <button
              type="button"
              onClick={pilihWa}
              className={`w-full px-3 py-2.5 rounded-lg text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                !buyerId ? 'bg-[#C9A96E]/12 border border-[#C9A96E]/35' : 'hairline hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="min-w-0 inline-flex items-center gap-2">
                <UserRound className="w-4 h-4 shrink-0 text-[#C9A96E]" aria-hidden="true" />
                <span className="text-sm truncate">Pembeli Langsung WA (Tanpa Akun / Tanpa IP)</span>
              </span>
              {!buyerId && <Check className="w-4 h-4 shrink-0 text-[#C9A96E]" aria-hidden="true" />}
            </button>

            <div className="mt-2.5">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6f6f6f]" aria-hidden="true" />
                <input
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari nama akun, IP, atau ID perangkat..."
                  className={`${inputCls} pl-9`}
                />
              </div>
              <div className="mt-2 max-h-44 overflow-y-auto hairline rounded-xl divide-y divide-white/6">
                {hasilCari.length === 0 && <p className="p-3 text-xs text-[#6f6f6f]">Tidak ada akun pelanggan.</p>}
                {hasilCari.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => pilihBuyer(b)}
                    className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      buyerId === b.id ? 'bg-[#C9A96E]/12' : 'hover:bg-white/5'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm truncate">{b.name}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[10px] text-[#8A8A8A] tabular-nums">
                        <Smartphone className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{b.deviceLabel || 'perangkat pelanggan'}</span>
                        <span className="text-[#C9A96E] shrink-0">IP {b.deviceIp || 'belum ada'}</span>
                      </span>
                    </span>
                    {buyerId === b.id && <Check className="w-4 h-4 shrink-0 text-[#C9A96E]" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ringkasan */}
          <div className="hairline rounded-xl bg-[#C9A96E]/8 p-3 text-[11px] text-[#9C9C9C]">
            1 unit <span className="text-[#E8D5AE]">{product?.name}</span> untuk{' '}
            <span className="text-[#C9A96E]">{nama.trim() || '…'}</span>
            {buyer ? (
              <span> — akun {buyer.name} (IP {buyer.deviceIp || 'belum ada'})</span>
            ) : (
              <span> — pembeli langsung WA</span>
            )}
            {' · '}total <span className="font-semibold text-[#E8D5AE] tabular-nums">{rupiah(angkaHarga)}</span>
            {' · '}{waktuLengkap(new Date().toISOString())}
          </div>

          <DialogFooter>
            <button type="button" onClick={close} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">
              Batal
            </button>
            <button
              type="button"
              disabled={saving || !product}
              onClick={simpan}
              className="btn-gold h-10 px-5 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ShoppingBag className="w-4 h-4" aria-hidden="true" />}
              {saving ? 'Menyimpan…' : 'Konfirmasi Laku'}
            </button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
