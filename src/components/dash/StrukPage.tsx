'use client'

/**
 * STRUK PEMBELIAN — bukti sah transaksi satu unit laptop.
 * ID UNIT tampil KECIL gaya struk umum (baris biasa, bukan kotak besar) —
 * tetap bisa dipakai cek keaslian unit. Ke bawah ada LAMPIRAN: foto bukti /
 * testimoni pelanggan bisa diunggah langsung ke struk (tersimpan permanen).
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ImagePlus, Printer, ShieldCheck, Trash2 } from 'lucide-react'
import { api, rupiah, waktuLengkap } from '@/lib/format'
import type { PurchaseRow } from '@/lib/types'
import { toast } from 'sonner'

function garansiAkhir(iso: string, months: number) {
  const d = new Date(new Date(iso).getTime())
  d.setMonth(d.getMonth() + months)
  return d
}

export default function StrukPage() {
  const [p, setP] = useState<PurchaseRow | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [bisaEdit, setBisaEdit] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const id = new URLSearchParams(window.location.hash.split('?')[1] || '').get('id')
    if (!id) {
      setNotFound(true)
      return
    }
    api<{ items: PurchaseRow[] }>(`/api/purchases?id=${id}`)
      .then((d) => {
        if (d.items[0]) setP(d.items[0])
        else setNotFound(true)
      })
      .catch(() => setNotFound(true))
    api<{ user?: { role?: string } | null }>('/api/auth/me')
      .then((m) => setBisaEdit(m.user?.role === 'OWNER' || m.user?.role === 'STAFF'))
      .catch(() => {})
  }, [])

  const lampirkan = async (file: File) => {
    if (!p) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const d = await api<{ url: string }>('/api/upload', { method: 'POST', form: fd })
      const r = await api<{ item: PurchaseRow }>(`/api/purchases`, {
        method: 'PATCH',
        json: { id: p.id, proofImage: d.url },
      })
      setP((x) => (x ? { ...x, proofImage: r.item.proofImage } : x))
      toast.success('Foto terlampir di struk — ikut tersimpan permanen')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal melampirkan foto')
    } finally {
      setUploading(false)
    }
  }

  const hapusLampiran = async () => {
    if (!p) return
    try {
      await api('/api/purchases', { method: 'PATCH', json: { id: p.id, proofImage: '' } })
      setP((x) => (x ? { ...x, proofImage: null } : x))
      toast.success('Lampiran foto dilepas dari struk')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal melepas lampiran')
    }
  }

  if (notFound) {
    return (
      <div className="hairline rounded-2xl bg-[#111111] p-10 text-center">
        <p className="text-sm text-[#F5F5F5] font-medium">Struk tidak ditemukan.</p>
        <button
          type="button"
          onClick={() => (window.location.hash = '#/dasbor/pembelian')}
          className="mt-4 btn-gold h-10 px-5 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Ke Pembelian &amp; Garansi
        </button>
      </div>
    )
  }

  if (!p) {
    return (
      <div className="hairline rounded-2xl bg-[#111111] p-10 text-center">
        <p className="text-sm text-[#8A8A8A]">Memuat struk…</p>
      </div>
    )
  }

  // hindari merek dobel: "HP" + "HP Omen 16" → cukup "HP Omen 16"
  const namaLengkap =
    p.brand && !p.productName.toLowerCase().startsWith(p.brand.toLowerCase())
      ? `${p.brand} ${p.productName}`
      : p.productName
  const garansiSelesai = garansiAkhir(p.purchasedAt, p.warrantyMonths || 12).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const baris = (label: string, nilai: React.ReactNode, mono = false) => (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-[11px] uppercase tracking-wider text-[#8A8A8A] shrink-0 pt-0.5">{label}</span>
      <span className={`text-right text-sm text-[#F5F5F5] ${mono ? 'font-mono tracking-wider' : ''}`}>{nilai}</span>
    </div>
  )

  return (
    <div className="max-w-md mx-auto">
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={() => (window.location.hash = '#/dasbor/pembelian')}
          className="h-9 px-3 rounded-lg hairline text-xs text-[#9C9C9C] hover:text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Pembelian &amp; Garansi
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="h-9 px-3 rounded-lg hairline text-xs text-[#E8D5AE] hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" /> Cetak
        </button>
      </div>

      {/* kertas struk */}
      <div className="hairline rounded-2xl bg-[#111111] overflow-hidden">
        <div className="border-b border-dashed border-white/15 px-6 pt-6 pb-4 text-center">
          <p className="font-display text-base font-bold tracking-[0.25em] text-[#F5F5F5]">GLM LAPTOP STORE</p>
          <p className="text-[10px] uppercase tracking-[0.3em] text-[#C9A96E] mt-1">Struk Pembelian</p>
          <p className="text-[10px] text-[#6f6f6f] mt-1">No. {p.id.slice(-8).toUpperCase()} · {waktuLengkap(p.purchasedAt)}</p>
        </div>

        <div className="px-5 py-4">
          <div className="divide-y divide-dashed divide-white/10">
            {/* ID UNIT — baris kecil gaya struk umum, bukan kotak besar di tengah */}
            {baris('ID Unit', <span className="font-mono text-[12px] font-semibold text-[#E8D5AE]">{p.unitCode || '-'}</span>, true)}
            {baris('Laptop', <span className="font-medium">{namaLengkap}</span>)}
            {p.specText && baris('Spesifikasi', <span className="text-[12px] leading-relaxed text-[#D9D9D9]">{p.specText}</span>)}
            {baris('Harga laku', <span className="font-semibold text-[#C9A96E] tabular-nums">{rupiah(p.price)}</span>)}
            {baris('Nama pembeli', <span className="font-medium">{p.buyerName || '-'}</span>)}
            {p.userName && baris('Akun terhubung', <span>{p.userName}<span className="block text-[10px] text-[#6f6f6f]">{p.userEmail}</span></span>)}
            {p.deviceIp && baris('IP perangkat', <span className="font-mono text-[12px]">{p.deviceIp}</span>)}
            {baris('Tanggal transaksi', waktuLengkap(p.purchasedAt))}
            {baris('Dilayani oleh', p.recordedBy || '-')}
            {baris('Garansi', (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 text-[13px]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> {p.warrantyMonths} bulan · s/d {garansiSelesai}
              </span>
            ))}
          </div>
        </div>

        {/* ===== LAMPIRAN: foto bukti / testimoni pelanggan — bisa diunggah langsung ===== */}
        <div className="border-t border-dashed border-white/15 px-5 py-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8A8A8A]">Lampiran Foto / Testimoni</p>
          {p.proofImage ? (
            <figure className="mt-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.proofImage}
                alt="Lampiran foto pembeli / testimoni pada struk"
                className="w-full max-h-80 object-contain rounded-xl border border-white/10 bg-black/30"
              />
              {bisaEdit && (
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="btn-outline h-8 px-3 rounded-lg text-[11px] text-[#EDEDED] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" /> {uploading ? 'Mengunggah…' : 'Ganti foto'}
                  </button>
                  <button
                    type="button"
                    onClick={hapusLampiran}
                    className="h-8 px-3 rounded-lg text-[11px] text-red-400/90 hover:bg-red-400/10 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Lepas
                  </button>
                </div>
              )}
            </figure>
          ) : bisaEdit ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="mt-2.5 w-full h-20 rounded-xl border border-dashed border-white/20 bg-white/[0.03] text-xs text-[#8A8A8A] hover:border-[#C9A96E]/45 hover:text-[#C9A96E] transition-colors grid place-items-center cursor-pointer disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
                {uploading ? 'Mengunggah…' : 'Unggah foto pembeli / testimoni ke struk ini'}
              </span>
            </button>
          ) : (
            <p className="mt-2 text-[11px] text-[#6f6f6f]">Belum ada lampiran.</p>
          )}
        </div>

        <div className="border-t border-dashed border-white/15 px-6 py-4 text-center">
          <p className="text-[10px] text-[#6f6f6f] leading-relaxed">
            Simpan struk ini sebagai bukti pembelian resmi.<br />
            Cek keaslian unit: cocokkan ID Unit di atas dengan arsip toko.
          </p>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) lampirkan(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}
