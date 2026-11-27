'use client'

/**
 * KELOLA KATEGORI (dasbor katalog) — admin (pemilik) & karyawan:
 * - tambah kategori baru
 * - hapus kategori yang ada (boleh sampai habis semua)
 * Setiap perubahan langsung tampil di website toko (chip filter & pilihan form).
 */

import { useState } from 'react'
import { Plus, Tags, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/format'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'

function slug(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export default function KelolaKategori({ onSelesai }: { onSelesai?: () => void }) {
  const [open, setOpen] = useState(false)
  const categories = useApp((s) => s.categories)
  const setCategories = useApp((s) => s.setCategories)
  const [label, setLabel] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const muatUlang = () =>
    api<{ items: { key: string; label: string }[] }>('/api/categories')
      .then((d) => setCategories(d.items))
      .then(() => onSelesai?.())
      .catch(() => {})

  const tambah = async () => {
    if (!label.trim()) {
      toast.error('Tulis nama kategorinya dulu')
      return
    }
    setSibuk(true)
    try {
      await api('/api/categories', { method: 'POST', json: { label: label.trim() } })
      toast.success(`Kategori "${label.trim()}" ditambahkan`)
      setLabel('')
      await muatUlang()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah kategori')
    } finally {
      setSibuk(false)
    }
  }

  const hapus = async (key: string, nama: string) => {
    setSibuk(true)
    try {
      await api(`/api/categories?key=${encodeURIComponent(key)}`, { method: 'DELETE' })
      toast.success(`Kategori "${nama}" dihapus — filter di toko langsung ikut hilang`)
      await muatUlang()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus kategori')
    } finally {
      setSibuk(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-10 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm text-[#D9D9D9] hover:border-[#C9A96E]/40"
        aria-label="Kelola kategori"
        title="Tambah / hapus kategori"
      >
        <Tags className="w-4 h-4" aria-hidden="true" />
        Kelola kategori
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md bg-[#141414] border-white/12 text-[#F5F5F5]">
          <DialogTitle className="text-lg font-semibold">Kelola Kategori</DialogTitle>
          <p className="text-xs text-[#8A8A8A]">
            Tambah atau hapus kategori — semua perubahan otomatis hilang/tampil di dashboard umum & dasbor.
          </p>

          {/* daftar kategori aktif */}
          <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
            {categories.length === 0 && (
              <p className="rounded-xl border border-dashed border-white/15 px-3 py-4 text-center text-xs text-[#6f6f6f]">
                Semua kategori sudah dihapus — tambah lagi di bawah.
              </p>
            )}
            {categories.map((c) => (
              <div key={c.key} className="flex items-center gap-2 rounded-xl bg-white/[0.04] hairline px-3 py-2">
                <span className="flex-1 truncate text-sm text-[#F5F5F5]">{c.label}</span>
                <span className="text-[10px] uppercase tracking-wide text-[#6f6f6f]">{c.key}</span>
                <button
                  type="button"
                  onClick={() => hapus(c.key, c.label)}
                  disabled={sibuk}
                  className="cursor-pointer rounded-lg p-1.5 text-[#9C9C9C] hover:bg-red-400/10 hover:text-red-400 disabled:opacity-50"
                  aria-label={`Hapus kategori ${c.label}`}
                  title="Hapus kategori"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          {/* tambah baru */}
          <div className="mt-3 flex gap-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  tambah()
                }
              }}
              maxLength={40}
              placeholder="Nama kategori baru (misal: Refurbish)"
              aria-label="Nama kategori baru"
              className="h-10 flex-1 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
            />
            <button
              type="button"
              onClick={tambah}
              disabled={sibuk}
              className="btn-gold inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-sm disabled:opacity-60"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-1 inline-flex cursor-pointer items-center gap-1 text-xs text-[#8A8A8A] hover:text-[#C9A96E]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" /> Selesai
          </button>
        </DialogContent>
      </Dialog>
    </>
  )
}
