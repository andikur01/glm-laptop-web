'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Plus, Trash2, ShieldCheck, ShieldAlert, Laptop, CalendarClock, BadgeCheck, ReceiptText,
} from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, rupiah, waktuLengkap } from '@/lib/format'
import { useApp } from '@/lib/store'
import { ScanLine, MapPin } from 'lucide-react'
import type { Product, PurchaseRow } from '@/lib/types'
import { toast } from 'sonner'

type Entry = PurchaseRow
type Remaining = { d: number; h: number; m: number; s: number }

function warrantyEnd(p: Entry): Date {
  return new Date(new Date(p.purchasedAt).getTime() + p.warrantyMonths * 30 * 24 * 3600 * 1000)
}
function isActive(p: Entry): boolean {
  return warrantyEnd(p).getTime() > Date.now()
}

/** hitung mundur hidup sampai target (detik-ke-detik) */
function useCountdown(target: Date | null): Remaining | null {
  const [left, setLeft] = useState<Remaining | null>(null)
  useEffect(() => {
    if (!target) return
    const tick = () => {
      const diff = target.getTime() - Date.now()
      if (diff <= 0) {
        setLeft({ d: 0, h: 0, m: 0, s: 0 })
        return
      }
      setLeft({
        d: Math.floor(diff / 86400000),
        h: Math.floor((diff % 86400000) / 3600000),
        m: Math.floor((diff % 3600000) / 60000),
        s: Math.floor((diff % 60000) / 1000),
      })
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [target])
  return left
}

function CountBox({ v, l }: { v: number; l: string }) {
  return (
    <div className="hairline rounded-xl bg-black/40 px-3 py-2 w-[62px] text-center">
      <div className="font-display text-lg font-bold text-[#C9A96E] tabular-nums">
        {String(v).padStart(2, '0')}
      </div>
      <div className="text-[9px] text-[#8A8A8A] uppercase tracking-wider">{l}</div>
    </div>
  )
}

export default function PurchasesPage() {
  const me = useApp((s) => s.user)
  const products = useApp((s) => s.products)
  const setProducts = useApp((s) => s.setProducts)
  const isOwner = me?.role === 'OWNER'
  const adminish = me?.role === 'OWNER' || me?.role === 'STAFF'
  const setBlink = useApp((s) => s.setBlinkAccountId)

  // konteks dasbor belum tentu pernah memuat katalog — muat bila kosong
  useEffect(() => {
    if (products.length === 0) {
      api<{ items: Product[] }>('/api/products')
        .then((d) => setProducts(d.items))
        .catch(() => {})
    }
  }, [products.length, setProducts])

  const [rows, setRows] = useState<Entry[]>([])
  const [retentionDays, setRetentionDays] = useState(30)
  const [loaded, setLoaded] = useState(false)
  const [detail, setDetail] = useState<Entry | null>(null)
  const [adding, setAdding] = useState(false)

  const load = () =>
    api<{ items: Entry[]; retentionDays: number }>('/api/purchases')
      .then((d) => {
        setRows(d.items)
        setRetentionDays(d.retentionDays)
      })
      .catch(() => {})
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
  }, [])

  const active = rows.filter(isActive)
  const expired = rows.filter((p) => !isActive(p))

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#8A8A8A]">
          {isOwner
            ? 'Catat pembelian pelanggan/tim agar garansi & riwayatnya otomatis terpantau.'
            : 'Garansi aktif kamu dengan hitungan mundur, plus riwayat pembelian.'}
        </p>
        {adminish && (
          <button type="button" onClick={() => setAdding(true)} className="btn-gold h-10 px-4 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer">
            <Plus className="w-4 h-4" aria-hidden="true" /> Catat Pembelian
          </button>
        )}
      </div>

      {!adminish && (
        <>
          {/* ====== GARANSI AKTIF ====== */}
          <section aria-label="Garansi aktif">
            <h2 className="font-display text-base font-semibold text-[#F5F5F5] inline-flex items-center gap-2">
              <ShieldCheck className="w-4.5 h-4.5 text-[#C9A96E]" aria-hidden="true" /> Garansi Aktif
            </h2>
            {loaded && active.length === 0 ? (
              <p className="mt-4 text-sm text-[#8A8A8A] hairline rounded-2xl bg-[#111111] p-6 text-center">
                Belum ada garansi aktif. Pembelian kamu yang dicatat admin toko akan muncul di sini.
              </p>
            ) : (
              <div className="mt-4 grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
                {active.map((p) => (
                  <WarrantyCard key={p.id} p={p} onClick={() => setDetail(p)} />
                ))}
              </div>
            )}
          </section>

          {/* ====== RIWAYAT PEMBELIAN ====== */}
          <section aria-label="Riwayat pembelian">
            <h2 className="font-display text-base font-semibold text-[#F5F5F5] inline-flex items-center gap-2">
              <CalendarClock className="w-4.5 h-4.5 text-[#C9A96E]" aria-hidden="true" /> Riwayat Pembelian
            </h2>
            <p className="mt-1 text-xs text-[#8A8A8A]">
              Riwayat otomatis dihapus setelah {retentionDays} hari agar perangkat tetap ringan. Yang paling lama dihapus duluan.
            </p>

            <div className="mt-4 hairline rounded-2xl bg-[#111111] overflow-hidden">
              {loaded && rows.length === 0 ? (
                <p className="px-5 py-10 text-sm text-[#8A8A8A] text-center">Belum ada riwayat pembelian.</p>
              ) : (
                <ul className="divide-y divide-white/6">
                  {rows.map((p) => (
                    <li key={p.id} className="px-4 md:px-5 py-3.5 flex items-center gap-3.5">
                      <img src={p.productImage} alt="" width={56} height={42} loading="lazy" className="w-14 h-10.5 rounded-lg object-cover bg-black/40 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-[#F5F5F5] truncate">{p.brand ? p.brand + ' ' : ''}{p.productName}</p>
                        <p className="text-[11px] text-[#6f6f6f]">
                          Dibeli {waktuLengkap(p.purchasedAt)} | {rupiah(p.price)}
                        </p>
                      </div>
                      {isActive(p) ? (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded-full px-2.5 py-1">
                          <BadgeCheck className="w-3 h-3" aria-hidden="true" /> garansi jalan
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-[#8A8A8A] border border-white/12 rounded-full px-2.5 py-1">
                          <ShieldAlert className="w-3 h-3" aria-hidden="true" /> garansi habis
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      {/* ====== ADMIN/KARYAWAN: riwayat beli semua pelanggan ====== */}
      {adminish && (
        <div className="hairline rounded-2xl bg-[#111111] overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-[#8A8A8A] border-b border-white/8">
                <th className="px-5 py-3 font-medium">Pembeli</th>
                <th className="px-3 py-3 font-medium">Laptop</th>
                <th className="px-3 py-3 font-medium">Qty</th>
                <th className="px-3 py-3 font-medium">Harga beli</th>
                <th className="px-3 py-3 font-medium">IP perangkat</th>
                <th className="px-3 py-3 font-medium">Dibeli</th>
                <th className="px-3 py-3 font-medium">Garansi s/d</th>
                <th className="px-3 py-3 font-medium">Bukti</th>
                <th className="px-5 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {loaded && rows.length === 0 ? (
                <tr><td colSpan={9} className="px-5 py-10 text-center text-[#8A8A8A]">Belum ada pembelian tercatat.</td></tr>
              ) : (
                rows.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3.5">
                      <span className="block text-[#F5F5F5]">{p.userName || p.buyerName || '-'}</span>
                      <span className="block text-[11px] text-[#6f6f6f]">
                        {p.userName ? p.userEmail || '' : 'pembeli langsung WA (tanpa akun)'}
                      </span>
                      {p.recordedBy && <span className="block text-[10px] text-[#6f6f6f]">dicatat: {p.recordedBy}</span>}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="inline-flex items-center gap-2.5">
                        <img src={p.productImage} alt="" width={48} height={36} loading="lazy" className="w-12 h-9 rounded-lg object-cover bg-black/40" />
                        <span>
                          <span className="block text-[#D9D9D9]">{p.brand && !p.productName.toLowerCase().startsWith(p.brand.toLowerCase()) ? p.brand + ' ' : ''}{p.productName}</span>
                          <span className="block text-[11px] font-mono tracking-wider text-[#C9A96E]">{p.unitCode || p.productCode}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-[#D9D9D9] tabular-nums">{p.qty || 1}×</td>
                    <td className="px-3 py-3.5 text-[#C9A96E] font-medium">{rupiah(p.price)}</td>
                    <td className="px-3 py-3.5">
                      {p.deviceIp && p.userId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setBlink(p.userId)
                            window.location.hash = '#/dasbor/akun'
                            toast.info('IP disorot di Kelola Akun — kedip 5 detik.')
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[#C9A96E] hover:underline cursor-pointer tabular-nums"
                          title="Buka Kelola Akun & tandai akun ini"
                        >
                          <MapPin className="w-3 h-3" aria-hidden="true" /> {p.deviceIp}
                        </button>
                      ) : (
                        <span className="text-[#6f6f6f] text-[11px]">-</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-[11px] text-[#8A8A8A]">{waktuLengkap(p.purchasedAt)}</td>
                    <td className="px-3 py-3.5">
                      {isActive(p) ? (
                        <span className="text-emerald-400 text-[12px]">{waktuLengkap(warrantyEnd(p))}</span>
                      ) : (
                        <span className="text-[#6f6f6f] text-[12px]">habis</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      {p.proofImage ? (
                        <button
                          type="button"
                          onClick={() => setDetail(p)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#C9A96E] hover:underline cursor-pointer"
                          title="Lihat bukti transaksi"
                        >
                          <ScanLine className="w-3.5 h-3.5" aria-hidden="true" /> ada
                        </button>
                      ) : (
                        <span className="text-[#6f6f6f] text-[11px]">-</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          window.location.hash = `#/dasbor/struk?id=${p.id}`
                        }}
                        className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:bg-white/5 transition-colors cursor-pointer"
                        aria-label={`Buka struk ${p.productName}`}
                        title="Struk Pembelian (berisi ID unit)"
                      >
                        <ReceiptText className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetail(p)}
                        className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:bg-white/5 transition-colors cursor-pointer"
                        aria-label={`Detail pembelian ${p.productName}`}
                      >
                        <CalendarClock className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (me?.role !== 'OWNER') {
                            toast.error('Hanya pemilik toko yang bisa menghapus riwayat.')
                            return
                          }
                          try {
                            await api(`/api/purchases?id=${p.id}`, { method: 'DELETE' })
                            toast.success('Catatan pembelian dihapus')
                            load()
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Gagal menghapus')
                          }
                        }}
                        className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                        aria-label={`Hapus pembelian ${p.productName}`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* dialog detail garansi */}
      <WarrantyDetail p={detail} onClose={() => setDetail(null)} />
      <AddPurchaseDialog
        open={adding}
        onClose={() => setAdding(false)}
        onDone={() => {
          setAdding(false)
          load()
        }}
        products={products}
      />
    </div>
  )
}

/** Kartu garansi: gambar laptop di ATAS kartu, harga di BAWAH kartu, countdown hidup di dalam. */
function WarrantyCard({ p, onClick }: { p: Entry; onClick: () => void }) {
  const end = useMemo(() => warrantyEnd(p), [p])
  const left = useCountdown(end)

  return (
    <div className="flex flex-col items-center">
      {/* gambar laptop di luar kartu */}
      <img
        src={p.productImage}
        alt={p.productName}
        width={280}
        height={210}
        loading="lazy"
        className="w-40 h-28 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.55)]"
      />
      <button
        type="button"
        onClick={onClick}
        className="mt-3 w-full hairline rounded-2xl bg-[#111111] p-4.5 text-left hover:border-[#C9A96E]/45 transition-colors cursor-pointer"
        aria-label={`Detail garansi ${p.productName}`}
      >
        <p className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded-full px-2.5 py-0.5">
          <ShieldCheck className="w-3 h-3" aria-hidden="true" /> garansi aktif
        </p>
        <p className="mt-2.5 text-sm font-medium text-[#F5F5F5] truncate">{p.brand ? p.brand + ' ' : ''}{p.productName}</p>
        <p className="text-[11px] text-[#6f6f6f] mt-0.5">sisa garansi:</p>
        <div className="mt-2 flex gap-1.5" role="timer" aria-label="Sisa garansi">
          <CountBox v={left?.d ?? 0} l="Hari" />
          <CountBox v={left?.h ?? 0} l="Jam" />
          <CountBox v={left?.m ?? 0} l="Menit" />
          <CountBox v={left?.s ?? 0} l="Detik" />
        </div>
      </button>
      {/* harga beli di bawah kartu */}
      <p className="mt-2.5 text-xs text-[#8A8A8A]">
        Harga beli: <span className="text-[#C9A96E] font-semibold">{rupiah(p.price)}</span>
      </p>
    </div>
  )
}

/** Popup detail: sampai kapan garansi (tanggal lengkap) + hitungan mundur. */
function WarrantyDetail({ p, onClose }: { p: Entry | null; onClose: () => void }) {
  const end = useMemo(() => (p ? warrantyEnd(p) : null), [p])
  const left = useCountdown(end)

  return (
    <Dialog open={!!p} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md bg-[#111111] border-white/10 text-[#F5F5F5]">
        {p && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display">Detail Garansi</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col items-center text-center">
              <img src={p.productImage} alt="" width={240} height={180} className="w-36 h-26 object-contain" />
              <p className="mt-2 font-medium">{p.brand ? p.brand + ' ' : ''}{p.productName}</p>
              <p className="text-xs text-[#6f6f6f]">{p.productCode}</p>
            </div>

            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between hairline rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-xs text-[#8A8A8A]">Pembeli</span>
                <span className="text-[#D9D9D9]">{p.userName || '-'}{p.deviceIp ? ` · ${p.deviceIp}` : ''}</span>
              </div>
              <div className="flex items-center justify-between hairline rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-xs text-[#8A8A8A]">Jumlah</span>
                <span className="text-[#D9D9D9]">{p.qty || 1} unit</span>
              </div>
              <div className="flex items-center justify-between hairline rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-xs text-[#8A8A8A]">Harga beli</span>
                <span className="text-[#C9A96E] font-semibold">{rupiah(p.price)}</span>
              </div>
              <div className="flex items-center justify-between hairline rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-xs text-[#8A8A8A]">Dibeli pada</span>
                <span className="text-[#D9D9D9]">{waktuLengkap(p.purchasedAt)}</span>
              </div>
              <div className="flex items-center justify-between hairline rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-xs text-[#8A8A8A]">Garansi berakhir</span>
                <span className="text-[#D9D9D9]">
                  {end?.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </div>
            </div>

            {left && (left.d > 0 || left.h > 0 || left.m > 0 || left.s > 0) ? (
              <div className="mt-4">
                <p className="text-center text-[11px] text-[#8A8A8A] uppercase tracking-wider">Sisa waktu garansi</p>
                <div className="mt-2.5 flex justify-center gap-2">
                  <CountBox v={left.d} l="Hari" />
                  <CountBox v={left.h} l="Jam" />
                  <CountBox v={left.m} l="Menit" />
                  <CountBox v={left.s} l="Detik" />
                </div>
              </div>
            ) : (
              <p className="mt-4 text-center text-sm text-[#8A8A8A]">Garansi untuk unit ini sudah berakhir.</p>
            )}

            {p.recordedBy && <p className="mt-2 text-[11px] text-[#6f6f6f] text-center">Dicatat oleh: {p.recordedBy}</p>}
            {p.proofImage && (
              <div className="mt-4" style={{ perspective: 800 }}>
                <p className="text-[11px] text-[#8A8A8A] uppercase tracking-wider text-center mb-2 inline-flex items-center gap-1.5">
                  <ScanLine className="w-3.5 h-3.5 text-[#C9A96E]" aria-hidden="true" /> Bukti transaksi
                </p>
                <div
                  className="mx-auto max-w-64 rounded-md bg-white p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
                  style={{ transform: 'rotateX(5deg) rotateZ(-1deg)' }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.proofImage} alt="Bukti transaksi" className="w-full rounded-sm max-h-44 object-cover" style={{ filter: 'contrast(1.18) brightness(1.06) saturate(0.9)' }} />
                  <div className="mt-2 border-t border-dashed border-black/25 pt-1.5 text-[9px] leading-relaxed text-black/80">
                    <p className="font-bold">GLM LAPTOP STORE — NOTA</p>
                    <p>{p.brand ? p.brand + ' ' : ''}{p.productName} · {p.qty || 1} unit</p>
                    <p>{rupiah(p.price)} · garansi {p.warrantyMonths} bulan</p>
                    <p>{p.userName || ''} {p.deviceIp ? `· ${p.deviceIp}` : ''}</p>
                  </div>
                </div>
              </div>
            )}
            {p.note && <p className="mt-3 text-[12px] text-[#6f6f6f] text-center">{p.note}</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Dialog owner: catat pembelian baru. */
function AddPurchaseDialog({
  open, onClose, onDone, products,
}: {
  open: boolean
  onClose: () => void
  onDone: () => void
  products: Product[]
}) {
  const [users, setUsers] = useState<{ id: string; name: string; email: string }[]>([])
  const [userId, setUserId] = useState('')
  const [productId, setProductId] = useState('')
  const [price, setPrice] = useState('')
  const [qty, setQty] = useState('1')
  const [note, setNote] = useState('')
  const [months, setMonths] = useState('12')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    api<{ items: { id: string; name: string; email: string }[] }>('/api/accounts')
      .then((d) => setUsers(d.items))
      .catch(() => {})
  }, [open])

  const product = products.find((p) => p.id === productId)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!product) {
      toast.error('Pilih laptopnya dulu')
      return
    }
    setSaving(true)
    try {
      // tanggal & jam TIDAK diisi manual — server otomatis mencatat waktu sekarang
      await api('/api/purchases', {
        method: 'POST',
        json: {
          userId,
          productId: product.id,
          price: parseInt(price, 10) || 0,
          qty: Math.min(99, Math.max(1, parseInt(qty, 10) || 1)),
          months: parseInt(months, 10) || 12,
          note: note.trim() || undefined,
        },
      })
      toast.success('Pembelian tercatat — waktu otomatis pakai jam sekarang')
      setUserId(''); setProductId(''); setPrice(''); setQty('1'); setNote(''); setMonths('12')
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  const inputCls =
    'mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 [color-scheme:dark]'

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md bg-[#111111] border-white/10 text-[#F5F5F5]">
        <DialogHeader>
          <DialogTitle className="font-display">Catat Pembelian</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3.5">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Akun pembeli</span>
            <select value={userId} onChange={(e) => setUserId(e.target.value)} required className={`${inputCls} cursor-pointer`}>
              <option value="">— pilih akun —</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Laptop</span>
            <select
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value)
                const p = products.find((x) => x.id === e.target.value)
                if (p) setPrice(String(p.price))
              }}
              required
              className={`${inputCls} cursor-pointer`}
            >
              <option value="">— pilih laptop —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.code} | {p.name}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">Harga dibayar (Rp)</span>
              <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ''))} required inputMode="numeric" className={inputCls} placeholder="cth: 24499000" />
            </label>
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">Jumlah unit</span>
              <input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className={inputCls} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">Garansi (bulan)</span>
              <input value={months} onChange={(e) => setMonths(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className={inputCls} />
            </label>
            <div className="block">
              <span className="text-xs text-[#9C9C9C]">Waktu beli</span>
              <p className="mt-1.5 h-10 inline-flex items-center w-full rounded-xl bg-white/[0.03] hairline px-3.5 text-xs text-[#C9A96E]">
                Otomatis — jam sekarang
              </p>
            </div>
          </div>
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Catatan pembeli (opsional)</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="cth: minta kirim hari Sabtu, sudah bayar DP 2 juta..."
              className={`${inputCls} mt-1.5 h-auto py-2.5 resize-none`}
            />
          </label>
          <button type="submit" disabled={saving} className="btn-gold h-10 rounded-xl w-full text-sm cursor-pointer disabled:opacity-60">
            {saving ? 'Menyimpan...' : 'Simpan Pembelian'}
          </button>
          <p className="text-[11px] text-[#6f6f6f] flex items-center gap-1.5">
            <Laptop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Pembeli langsung melihat kartu garansi + hitungan mundur di dasbornya.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  )
}
