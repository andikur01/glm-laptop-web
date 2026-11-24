'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Trash2, Search, Star, ShoppingBag, CheckCircle2, AlertTriangle } from 'lucide-react'
import TambahBarang from './TambahBarang'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { useApp } from '@/lib/store'
import { api, rupiah, waktuLengkap } from '@/lib/format'
import { CATEGORY_LABELS, LOCAL_IMAGES, type Product } from '@/lib/types'
import KelolaKategori from './KelolaKategori'
import { toast } from 'sonner'


const EMPTY: Partial<Product> = {
  name: '', brand: '', category: 'gaming', cpu: '', ram: '', storage: '', gpu: '',
  screen: '', os: '', desc: '', price: 0, oldPrice: null, stock: 0,
  image: LOCAL_IMAGES[0], featured: false, active: true, rating: null,
}

export default function CatalogPage() {
  const products = useApp((s) => s.products)
  const openSaleModal = useApp((s) => s.openSaleModal)
  const me = useApp((s) => s.user)
  const [loaded, setLoaded] = useState(false)
  const kategoriStore = useApp((s) => s.categories)
  const kategoriDb = kategoriStore.length
    ? kategoriStore
    : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label }))
  const [q, setQ] = useState('')
  const [kedip, setKedip] = useState<string | null>(null)
  const kedipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // tempel / ketik ID unit di kolom cari → langsung ngarah ke laptopnya & kedip 5 detik
  const cariId = (teks: string) => {
    const t = teks.trim().toLowerCase()
    if (!t) return
    const p = products.find((x) => x.code.toLowerCase() === t || x.id.toLowerCase() === t)
    if (!p) return
    setQ(p.code)
    setCat('semua')
    setKedip(p.id)
    if (kedipTimer.current) clearTimeout(kedipTimer.current)
    setTimeout(() => {
      document.querySelector(`[data-unit="${p.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
    kedipTimer.current = setTimeout(() => setKedip(null), 5000)
  }
  const [cat, setCat] = useState('semua')
  const [editing, setEditing] = useState<Partial<Product> | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)

  const load = () =>
    api<{ items: Product[] }>('/api/products?all=1')
      .then((d) => {
        useApp.getState().setProducts(d.items)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))

  useEffect(() => {
    load()
  }, [])

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase()
    return products.filter(
      (p) =>
        (cat === 'semua' || p.category === cat) &&
        (!query || `${p.name} ${p.brand} ${p.code}`.toLowerCase().includes(query))
    )
  }, [products, q, cat])

  const save = async () => {
    if (!editing) return
    setSaving(true)
    try {
      if (isNew) await api('/api/products', { method: 'POST', json: editing })
      else await api(`/api/products/${editing.id}`, { method: 'PATCH', json: editing })
      toast.success(isNew ? 'Produk ditambahkan' : 'Perubahan tersimpan')
      setEditing(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await api(`/api/products/${deleting.id}`, { method: 'DELETE' })
      toast.success(`${deleting.name} dihapus`)
      setDeleting(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus')
    }
  }

  const toggleActive = async (p: Product) => {
    try {
      await api(`/api/products/${p.id}`, { method: 'PATCH', json: { active: !p.active } })
      load()
    } catch {
      toast.error('Gagal mengubah status')
    }
  }

  const [hapusSemua, setHapusSemua] = useState(false)
  const [hapusSemuaSibuk, setHapusSemuaSibuk] = useState(false)

  const hapusSemuaProduk = async () => {
    setHapusSemuaSibuk(true)
    try {
      const r = await api<{ jumlah: number }>('/api/products/bulk', { method: 'DELETE', json: { all: true } })
      toast.success(`Semua laptop terhapus (${r.jumlah} produk) — katalog bersih`)
      setHapusSemua(false)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus semua produk')
    } finally {
      setHapusSemuaSibuk(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6f6f6f]" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); cariId(e.target.value) }}
            onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t) cariId(t) }}
            placeholder="Cari nama, merek, atau tempel ID unit"
            aria-label="Cari produk"
            className="w-full h-10 rounded-xl bg-white/[0.04] hairline pl-9 pr-3 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
          />
        </div>
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          aria-label="Filter kategori"
          className="h-10 rounded-xl bg-white/[0.04] hairline px-3 text-sm outline-none focus:border-[#C9A96E]/50 cursor-pointer"
        >
          <option value="semua">Semua kategori</option>
          {kategoriDb.map((k) => (
            <option key={k.key} value={k.key}>{k.label}</option>
          ))}
        </select>
        <KelolaKategori onSelesai={load} />
        <TambahBarang onSelesai={load} />
        {me?.role === 'OWNER' && (
          <button
            type="button"
            onClick={() => setHapusSemua(true)}
            disabled={products.length === 0}
            className="h-10 inline-flex cursor-pointer items-center gap-2 rounded-xl hairline px-3.5 text-sm text-red-400/90 hover:bg-red-400/10 disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Hapus semua produk"
            title="Hapus SEMUA laptop dari katalog sekaligus"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Hapus semua
          </button>
        )}
      </div>

      {/* konfirmasi hapus semua produk */}
      <Dialog open={hapusSemua} onOpenChange={(v) => !v && !hapusSemuaSibuk && setHapusSemua(false)}>
        <DialogContent className="max-w-sm bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-4.5 h-4.5 text-red-400" aria-hidden="true" />
              Hapus semua laptop?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-[#9C9C9C]">
            Semua <b className="text-[#F5F5F5]">{products.length} produk</b> beserta unit fisiknya akan dihapus
            sekaligus dari katalog. Riwayat pembelian &amp; garansi tetap aman. Tindakan ini tidak bisa dibatalkan.
          </p>
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setHapusSemua(false)}
              disabled={hapusSemuaSibuk}
              className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={hapusSemuaProduk}
              disabled={hapusSemuaSibuk}
              className="h-10 px-4 rounded-xl text-sm bg-red-500/90 text-white hover:bg-red-500 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              {hapusSemuaSibuk ? 'Menghapus…' : 'Ya, hapus semua'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HP: list ringkas 1 kolom · tablet 2 kolom · desktop lebar 3 kolom */}
      {loaded && shown.length === 0 ? (
        <div className="hairline rounded-2xl bg-[#111111] p-10 text-center">
          <p className="text-[#F5F5F5] font-medium">{products.length === 0 ? 'Katalog masih kosong' : 'Tidak ada yang cocok dengan filter'}</p>
          <p className="mt-2 text-sm text-[#8A8A8A]">
            {products.length === 0 ? 'Tambah produk pertama supaya tampil di website toko.' : 'Coba ubah kata kunci atau kategori.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {shown.map((p) => (
            <div key={p.id} data-unit={p.id} className={`hairline rounded-2xl bg-[#111111] overflow-hidden ${!p.active ? 'opacity-55' : ''} ${kedip === p.id ? 'kedip-id' : ''}`}>
              <div className="flex gap-2.5 sm:gap-3 p-2.5 sm:p-3">
                { }
                <img src={p.image} alt={p.name} width={88} height={66} loading="lazy" className="w-20 h-14 sm:w-22 sm:h-16 rounded-lg object-cover bg-black/40 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] sm:text-[11px] text-[#8A8A8A]">{p.brand}</p>
                  <p className="text-[13px] sm:text-sm font-medium text-[#F5F5F5] truncate">{p.name}</p>
                  <p className="text-[13px] text-[#C9A96E] font-semibold mt-0.5">
                    {rupiah(p.price)}
                  </p>
                </div>
              </div>

              <div className="px-2.5 sm:px-3 pb-2 sm:pb-3 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px]">
                <span className="rounded-full px-2 py-0.5 border border-white/12 text-[#9C9C9C]">
                  {kategoriDb.find((k) => k.key === p.category)?.label || p.category}
                </span>
                {p.featured && (
                  <span className="rounded-full px-2 py-0.5 border border-[#C9A96E]/35 text-[#E8D5AE] inline-flex items-center gap-1">
                    <Star className="w-3 h-3" aria-hidden="true" /> Unggulan
                  </span>
                )}
                {p.reservedBy && (
                  <span className="rounded-full px-2 py-0.5 border border-[#e5484d]/40 bg-[#e5484d]/10 text-[#ff8a8a] inline-flex items-center gap-1 max-w-full">
                    DIPESAN: {p.reservedBy}
                  </span>
                )}
                {p.fbStatus === 'sudah' && (
                  <span className="rounded-full px-2 py-0.5 border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Sudah Diposting{p.fbPostedAt ? ` · ${p.fbPostedAt}` : ''}
                  </span>
                )}
                <span className="ml-auto hidden sm:inline text-[#6f6f6f]">{waktuLengkap(p.updatedAt)}</span>
              </div>

              <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3 flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => toggleActive(p)}
                  className="text-[11px] sm:text-xs px-2.5 sm:px-3 h-9 sm:h-8 rounded-lg border border-white/12 text-[#9C9C9C] hover:text-[#F5F5F5] hover:border-white/25 transition-colors cursor-pointer"
                >
                  {p.active ? 'Sembunyikan dari toko' : 'Tampilkan di toko'}
                </button>
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => openSaleModal({ productId: p.id })}
                  className="h-9 sm:h-8 px-2.5 sm:px-3 rounded-lg btn-gold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                  aria-label={`Catat laku ${p.name}`}
                  title="Catat penjualan (laku) — harga, nama pembeli, opsional akun/IP"
                >
                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" /> Laku
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(p)
                    setIsNew(false)
                  }}
                  className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:bg-white/5 transition-colors cursor-pointer"
                  aria-label={`Ubah ${p.name}`}
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(p)}
                  className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                  aria-label={`Hapus ${p.name}`}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* editor dialog */}
      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle className="font-display">{isNew ? 'Tambah Produk' : `Ubah ${editing?.name}`}</DialogTitle>
          </DialogHeader>

          {editing && (
            <div className="grid sm:grid-cols-2 gap-3.5">
              <Txt label="Nama unit" value={editing.name || ''} onChange={(v) => setEditing({ ...editing, name: v })} span />
              <div className="grid grid-cols-2 gap-3.5 sm:col-span-2">
                <Txt label="Merek" value={editing.brand || ''} onChange={(v) => setEditing({ ...editing, brand: v })} />
                <Sel
                  label="Kategori"
                  value={editing.category || 'gaming'}
                  onChange={(v) => setEditing({ ...editing, category: v })}
                  options={kategoriDb.map((k) => [k.key, k.label])}
                />
              </div>
              <Txt label="Prosesor (CPU)" value={editing.cpu || ''} onChange={(v) => setEditing({ ...editing, cpu: v })} />
              <Txt label="RAM" value={editing.ram || ''} onChange={(v) => setEditing({ ...editing, ram: v })} />
              <Txt label="Penyimpanan" value={editing.storage || ''} onChange={(v) => setEditing({ ...editing, storage: v })} />
              <Txt label="GPU" value={editing.gpu || ''} onChange={(v) => setEditing({ ...editing, gpu: v })} />
              <Txt label="Layar" value={editing.screen || ''} onChange={(v) => setEditing({ ...editing, screen: v })} />
              <Txt label="Sistem operasi (opsional)" value={editing.os || ''} onChange={(v) => setEditing({ ...editing, os: v })} />
              <Num label="Harga (Rp)" value={editing.price ?? 0} onChange={(v) => setEditing({ ...editing, price: v })} />
              <Num label="Harga coret (opsional, Rp)" value={editing.oldPrice ?? 0} onChange={(v) => setEditing({ ...editing, oldPrice: v || null })} />
              <Num label="Rating bintang (1-5, kosong = sembunyi)" value={editing.rating ?? 0} onChange={(v) => setEditing({ ...editing, rating: v || null })} />
              <div className="sm:col-span-2">
                <label className="block">
                  <span className="text-xs text-[#9C9C9C]">Deskripsi singkat</span>
                  <textarea
                    value={editing.desc || ''}
                    onChange={(e) => setEditing({ ...editing, desc: e.target.value })}
                    rows={3}
                    className="mt-1.5 w-full rounded-xl bg-white/[0.04] hairline px-3.5 py-2.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] resize-none"
                  />
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="block">
                  <span className="text-xs text-[#9C9C9C]">Kondisi / Minus unit (opsional)</span>
                  <input
                    value={editing.minus || ''}
                    onChange={(e) => setEditing({ ...editing, minus: e.target.value })}
                    placeholder="misal: baret halus di lid, baterai 92%"
                    className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
                  />
                </label>
              </div>

              <div className="sm:col-span-2">
                <p className="text-xs text-[#9C9C9C] mb-2">Foto unit (pilih dari galeri toko)</p>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {LOCAL_IMAGES.map((img) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => setEditing({ ...editing, image: img })}
                      className={`rounded-lg overflow-hidden border-2 transition-colors cursor-pointer ${
                        editing.image === img ? 'border-[#C9A96E]' : 'border-transparent hover:border-white/20'
                      }`}
                      aria-label={`Pilih foto ${img}`}
                    >
                      { }
                      <img src={img} alt="" width={80} height={60} loading="lazy" className="w-full aspect-[4/3] object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-4">
                <Chk
                  label="Tandai sebagai Best Seller"
                  checked={!!editing.featured}
                  onChange={(v) => setEditing({ ...editing, featured: v })}
                />
                <Chk label="Tampil di toko (aktif)" checked={editing.active !== false} onChange={(v) => setEditing({ ...editing, active: v })} />
              </div>
            </div>
          )}

          <DialogFooter className="mt-2">
            <button type="button" onClick={() => setEditing(null)} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">
              Batal
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-60">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* delete confirm */}
      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent className="max-w-sm bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle>Hapus {deleting?.name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-[#9C9C9C]">
            {deleting?.name} akan hilang dari katalog dan website. Tindakan ini tidak bisa dibatalkan.
          </p>
          <DialogFooter>
            <button type="button" onClick={() => setDeleting(null)} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">
              Batal
            </button>
            <button type="button" onClick={remove} className="h-10 px-5 rounded-xl text-sm bg-[#e5484d] text-white hover:bg-[#d03a3f] transition-colors cursor-pointer">
              Hapus
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Txt({ label, value, onChange, span }: { label: string; value: string; onChange: (v: string) => void; span?: boolean }) {
  return (
    <label className={`block ${span ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50"
      />
    </label>
  )
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <input
        type="number"
        min={0}
        value={value ?? 0}
        onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
        className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 tabular-nums"
      />
    </label>
  )
}

function Sel({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3 text-sm outline-none focus:border-[#C9A96E]/50 cursor-pointer"
      >
        {options.map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
    </label>
  )
}

function Chk({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-2.5 text-sm text-[#D9D9D9] cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-[#C9A96E]" />
      {label}
    </label>
  )
}
