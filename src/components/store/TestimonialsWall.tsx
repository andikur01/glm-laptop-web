'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft, Brain, Camera, Check, Circle, Pencil, Pin, Send, Square, Star,
  Trash2, Triangle, Upload, X, Eye, MessagesSquare } from 'lucide-react'
import { api } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { Testimonial } from '@/lib/types'
import { toast } from 'sonner'
import CustomerLoginDialog from './CustomerLoginDialog'

/**
 * MADING PELANGGAN (#/testimoni) — PAPAN TEMPEL FULL LAYAR:
 * 1. Papan penuh layar berisi tempelan TEKS & FOTO berbentuk kotak, polaroid,
 *    segitiga, bintang, lingkaran — dipasang tim toko.
 * 2. Tim toko (pemilik, admin, dan sesi karyawan berkedok admin) bisa MENAMBAH
 *    bentuk dari toolbar kaca yang muncul dari bawah (gaya Glass Surface),
 *    MENGGESER tempelan, MENGUBAH UKURAN, dan men-klik tempelan kosong untuk
 *    mengisi teks atau upload foto — sampai klik "Selesai".
 * 3. Tombol MENGAMBANG pojok kanan atas (logo otak) = merapikan seluruh papan
 *    otomatis jadi tata letak yang rapi.
 * 4. Pengunjung biasa hanya melihat; form testimoni pelanggan tetap di bawah.
 */

type Pin = {
  id: string
  bentuk: string
  tipe: string
  text: string
  imageUrl: string
  caption: string
  x: number
  y: number
  w: number
  h: number
  rotate: number
  createdBy?: string
  views?: number
}

const BENTUK_LIST = [
  { key: 'kotak', label: 'Kotak', Icon: Square },
  { key: 'polaroid', label: 'Polaroid', Icon: Camera },
  { key: 'segitiga', label: 'Segitiga', Icon: Triangle },
  { key: 'bintang', label: 'Bintang', Icon: Star },
  { key: 'lingkaran', label: 'Lingkaran', Icon: Circle },
]

export default function TestimonialsWall() {
  const user = useApp((s) => s.user)
  const custLoginOpen = useApp((s) => s.custLoginOpen)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)

  const [pins, setPins] = useState<Pin[]>([])
  const [loaded, setLoaded] = useState(false)
  const [topId, setTopId] = useState<string | null>(null)

  // editor papan — hanya tim toko (termasuk karyawan berkedok admin via impersonasi)
  const isTeam = !!user && (user.role === 'OWNER' || user.role === 'STAFF')
  const [edit, setEdit] = useState(false)
  const [selected, setSelected] = useState<Pin | null>(null)
  const [draftText, setDraftText] = useState('')
  const [draftCaption, setDraftCaption] = useState('')
  const [samaran, setSamaran] = useState(false)
  const [namaAlias, setNamaAlias] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [tidying, setTidying] = useState(false)

  // HP (<640px): tempelan DISUSUN KE BAWAH dalam grid alir — bukan posisi absolut
  // ala desktop, supaya tidak numpuk, melebar, atau terpotong di layar kecil.
  const [mobile, setMobile] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const upd = () => setMobile(mq.matches)
    upd()
    mq.addEventListener('change', upd)
    return () => mq.removeEventListener('change', upd)
  }, [])

  // form testimoni pelanggan (tetap ada, di bawah papan)

  const boardRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    id: string; mode: 'move' | 'resize'; px: number; py: number
    bx: number; by: number; bw: number; bh: number; boardW: number; moved: boolean
  } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadBoard = () =>
    api<{ items: Pin[] }>('/api/board')
      .then((d) => setPins(d.items))
      .catch(() => {})
      .finally(() => setLoaded(true))

  useEffect(() => {
    loadBoard()
  }, [])

  // views: mading dibuka → tiap tempelan dihitung sekali per buka
  const lacakRef = useRef(false)
  useEffect(() => {
    if (loaded && pins.length && !lacakRef.current) {
      lacakRef.current = true
      api('/api/views', { method: 'POST', json: { type: 'board', ids: pins.map((p) => p.id) } }).catch(() => {})
    }
  }, [loaded, pins])

  // ===== tambah bentuk dari toolbar kaca =====
  const tambahBentuk = async (bentuk: string) => {
    try {
      const d = await api<{ item: Pin }>('/api/board', {
        method: 'POST',
        json: {
          bentuk,
          x: 30 + Math.random() * 30,
          y: 180 + Math.random() * 120,
          rotate: Math.round((Math.random() * 6 - 3) * 10) / 10,
        },
      })
      setPins((p) => [...p, d.item])
      setEdit(true)
      setTopId(d.item.id)
      bukaEditor(d.item)
      toast.success(`${BENTUK_LIST.find((b) => b.key === bentuk)?.label || 'Tempelan'} ditempel — geser & atur ukurannya`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menempel')
    }
  }

  const bukaEditor = (p: Pin) => {
    setSelected(p)
    setDraftText(p.text || '')
    setDraftCaption(p.caption || '')
    setSamaran(false)
    setNamaAlias('')
  }

  // ===== simpan isi tempelan (teks / caption / foto) =====
  const simpanPin = async (patch: Partial<Pin>, pesan = 'Tempelan tersimpan') => {
    if (!selected) return
    setSaving(true)
    try {
      const d = await api<{ item: Pin }>(`/api/board?id=${selected.id}`, { method: 'PATCH', json: patch })
      setPins((p) => p.map((x) => (x.id === d.item.id ? d.item : x)))
      setSelected(d.item)
      toast.success(pesan)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  const uploadFoto = async (file: File) => {
    if (!selected) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const d = await api<{ url: string }>('/api/upload', { method: 'POST', form: fd })
      await simpanPin({ imageUrl: d.url }, 'Foto terpasang!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal upload foto')
    } finally {
      setUploading(false)
    }
  }

  const hapusPin = async () => {
    if (!selected) return
    try {
      await api(`/api/board?id=${selected.id}`, { method: 'DELETE' })
      setPins((p) => p.filter((x) => x.id !== selected.id))
      setSelected(null)
      toast.success('Tempelan dilepas dari papan')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus')
    }
  }

  // ===== TOMBOL OTAK: rapikan seluruh papan jadi grid rapi =====
  const rapikan = async () => {
    if (!pins.length) return
    setTidying(true)
    try {
      const board = boardRef.current?.getBoundingClientRect()
      const boardW = board?.width || 1280
      const boardH = board?.height || 840
      const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(pins.length))))
      const rows = Math.ceil(pins.length / cols)
      const cellW = (boardW * 0.88) / cols
      const cellH = (boardH - 80) / rows
      const updated: Pin[] = []
      for (let i = 0; i < pins.length; i++) {
        const col = i % cols
        const row = Math.floor(i / cols)
        const p = pins[i]
        const w = Math.min(p.w, Math.floor(cellW * 0.8))
        const h = Math.min(p.h, Math.floor(cellH * 0.72))
        const xPct = ((boardW * 0.06 + col * cellW + (cellW - w) / 2) / boardW) * 100
        const y = Math.round(60 + row * cellH + (cellH - h) / 2)
        const rotate = (col + row) % 2 === 0 ? -2 : 2
        const d = await api<{ item: Pin }>(`/api/board?id=${p.id}`, {
          method: 'PATCH',
          json: { x: Math.round(xPct * 10) / 10, y, w, h, rotate },
        })
        updated.push(d.item)
      }
      setPins(updated)
      toast.success('Papan dirapikan otomatis!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal merapikan papan')
    } finally {
      setTidying(false)
    }
  }

  // ===== geser & resize tempelan (pointer events) =====
  const onPinDown = (e: React.PointerEvent, p: Pin, mode: 'move' | 'resize') => {
    if (!edit) return
    const board = boardRef.current?.getBoundingClientRect()
    if (!board) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragRef.current = {
      id: p.id, mode, px: e.clientX, py: e.clientY,
      bx: p.x, by: p.y, bw: p.w, bh: p.h,
      boardW: board.width, moved: false,
    }
    setTopId(p.id)
  }

  const onPinMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.px
    const dy = e.clientY - d.py
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true
    setPins((prev) =>
      prev.map((p) => {
        if (p.id !== d.id) return p
        if (d.mode === 'move') {
          return {
            ...p,
            x: Math.min(98 - (p.w / d.boardW) * 100, Math.max(0, d.bx + (dx / d.boardW) * 100)),
            y: Math.min(760, Math.max(0, Math.round(d.by + dy))),
          }
        }
        return {
          ...p,
          w: Math.min(800, Math.max(110, Math.round(d.bw + dx))),
          h: Math.min(800, Math.max(80, Math.round(d.bh + dy))),
        }
      })
    )
  }

  const onPinUp = (p: Pin) => {
    const d = dragRef.current
    dragRef.current = null
    if (!d) {
      // HP mode alir: tidak pernah drag — klik langsung buka editor (kalau edit)
      if (edit) bukaEditor(p)
      return
    }
    if (!d.moved) {
      if (edit) bukaEditor(p)
      return
    }
    const now = pins.find((x) => x.id === p.id)
    if (!now) return
    const patch = d.mode === 'move' ? { x: Math.round(now.x * 10) / 10, y: now.y } : { w: now.w, h: now.h }
    api(`/api/board?id=${p.id}`, { method: 'PATCH', json: patch }).catch(() => {})
  }

  // papan MEMBESAR sendiri: makin banyak tempelan makin panjang — bukan mengecil
  const [tinggiPapan, setTinggiPapan] = useState(680)
  useEffect(() => {
    const bawah = pins.reduce((m, p) => Math.max(m, p.y + p.h), 0)
    setTinggiPapan(Math.max(680, Math.round(bawah + 150)))
  }, [pins])

  // ================= RENDER =================
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0A0A0A]">
      {/* ===== BAR ATAS ===== */}
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-4 pt-6 md:px-8">
        <button
          type="button"
          onClick={() => {
            window.location.hash = '#/'
          }}
          className="btn-outline inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm text-[#D9D9D9]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke toko
        </button>
        <span className="font-display text-lg font-bold tracking-[0.22em] text-[#F5F5F5]">
          GLM<span className="text-[#C9A96E]">.</span>
        </span>
      </header>

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 md:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs uppercase tracking-[0.24em] text-[#C9A96E]">Papan Pengumuman</p>
          <button
            type="button"
            onClick={() => {
              window.location.hash = '#/kata-pelanggan'
            }}
            className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs text-[#EDEDED]"
            aria-label="Buka halaman Kata Pelanggan"
          >
            <MessagesSquare className="h-3.5 w-3.5 text-[#C9A96E]" aria-hidden="true" />
            Kata Pelanggan
          </button>
        </div>
        <h1 className="font-display mt-2 text-2xl font-bold text-[#F5F5F5] md:text-5xl">Mading Pelanggan</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#9C9C9C]">
          Tempelan teks & foto dari tim toko — {isTeam ? 'geser, ubah ukurannya, dan klik untuk mengisi.' : 'pengumuman resmi yang menempel di papan.'}
        </p>
      </div>

      {/* ===== KANVAS PAPAN FULL LAYAR ===== */}
      <main className="relative z-10 mx-auto max-w-[1600px] px-3 pb-16 pt-8 md:px-6">
        <div
          ref={boardRef}
          className="hairline relative min-h-[680px] w-full overflow-hidden overflow-y-auto rounded-[28px]"
          style={{
            height: mobile ? 'auto' : tinggiPapan,
            background:
              'radial-gradient(1200px 500px at 20% 0%, rgba(201,169,110,0.09), transparent 60%), linear-gradient(180deg, #16130E, #100E0B)',
            boxShadow: 'inset 0 0 90px rgba(0,0,0,0.55)',
          }}
          onPointerMove={onPinMove}
        >
          {/* garis papan halus */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(180deg, transparent 0px, transparent 39px, rgba(201,169,110,0.09) 39px, rgba(201,169,110,0.09) 40px), radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1.5px)',
              backgroundSize: '100% 40px, 26px 26px',
            }}
            aria-hidden="true"
          />
          {/* garis margin kertas + lubang jilid */}
          <div
            className="pointer-events-none absolute inset-y-0 left-10 w-px"
            style={{ background: 'rgba(224,90,71,0.22)' }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-y-0 left-4 flex flex-col justify-evenly py-6"
            aria-hidden="true"
          >
            {Array.from({ length: Math.max(6, Math.floor(tinggiPapan / 90)) }).map((_, i) => (
              <span key={i} className="h-3.5 w-3.5 rounded-full bg-black/60 shadow-[inset_0_1px_2px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.06)]" />
            ))}
          </div>

          {loaded && pins.length === 0 && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <Pin className="mx-auto h-8 w-8 text-[#C9A96E]/60" aria-hidden="true" />
                <p className="mt-4 font-medium text-[#F5F5F5]">Papan masih kosong</p>
                <p className="mt-1.5 text-sm text-[#8A8A8A]">
                  {isTeam ? 'Pilih bentuk di toolbar bawah untuk menempel pertama!' : 'Tim toko akan menempel pengumuman di sini.'}
                </p>
              </div>
            </div>
          )}

          {mobile ? (
            /* HP: papan jadi grid alir 2 kolom — susun ke bawah, ukuran seragam */
            <div className="relative z-10 grid grid-cols-2 gap-3 py-6 pl-12 pr-4">
              {pins.map((p) => (
                <PaperPin
                  key={p.id}
                  p={p}
                  z={0}
                  edit={edit}
                  editing={selected?.id === p.id}
                  onDown={() => {}}
                  onUp={onPinUp}
                  mobile
                />
              ))}
            </div>
          ) : (
            pins.map((p, i) => (
              <PaperPin
                key={p.id}
                p={p}
                z={p.id === topId ? 60 : 10 + i}
                edit={edit}
                editing={selected?.id === p.id}
                onDown={onPinDown}
                onUp={onPinUp}
              />
            ))
          )}
        </div>

        {/* ===== TULIS TESTIMONI (semua akun) ===== */}
        <p className="mt-14 text-center text-[11px] text-[#6f6f6f]">
          GLM Store — mading pelanggan, tempelan resmi dari tim toko.
        </p>
      </main>

      {/* ===== TOMBOL OTAK MENGAMBANG (pojok kanan atas) ===== */}
      {isTeam && (
        <button
          type="button"
          onClick={rapikan}
          disabled={tidying}
          title="Rapikan seluruh papan otomatis"
          aria-label="Rapikan papan"
          className="glass-pill fixed right-4 top-16 z-[70] grid h-12 w-12 cursor-pointer place-items-center rounded-full border border-white/15 text-[#E8D5AE] transition-transform hover:scale-105 disabled:opacity-60 md:right-6"
        >
          <Brain className="h-5.5 w-5.5" aria-hidden="true" />
        </button>
      )}

      {/* ===== TOOLBAR KACA BENTUK (muncul dari bawah, gaya Glass Surface) ===== */}
      {isTeam && (
        <GlassToolbar
          edit={edit}
          onBentuk={tambahBentuk}
          onSelesai={() => {
            setEdit(false)
            setSelected(null)
            toast.success('Selesai — tempelan terkunci di papan')
          }}
          onEdit={() => setEdit(true)}
        />
      )}

      {/* ===== MODAL ISI TEMPELAN ===== */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={{ y: 26, scale: 0.97, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 12, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-lg rounded-3xl border border-white/12 bg-[#141414]/95 p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.22em] text-[#C9A96E]">
                  Isi {BENTUK_LIST.find((b) => b.key === selected.bentuk)?.label || 'Tempelan'}
                </p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="cursor-pointer rounded-lg p-1.5 text-[#8A8A8A] hover:bg-white/5"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* nama: terkunci dari akun — bisa pakai nama samaran */}
              <div className="mt-4">
                <span className="text-xs text-[#9C9C9C]">Nama</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    value={samaran ? namaAlias : user?.name || ''}
                    disabled={!samaran}
                    onChange={(e) => setNamaAlias(e.target.value)}
                    maxLength={60}
                    placeholder={samaran ? 'Tulis nama samaran...' : ''}
                    aria-label={samaran ? 'Nama samaran' : 'Nama akun (terkunci)'}
                    className={`h-10 flex-1 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 ${
                      samaran ? 'text-[#F5F5F5]' : 'cursor-not-allowed text-[#8A8A8A] opacity-70'
                    }`}
                  />
                  <label className="inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 text-[11px] text-[#9C9C9C]">
                    <input
                      type="checkbox"
                      checked={samaran}
                      onChange={(e) => {
                        setSamaran(e.target.checked)
                        if (!e.target.checked) setNamaAlias('')
                      }}
                      className="h-4 w-4 accent-[#C9A96E]"
                    />
                    Gunakan samaran
                  </label>
                </div>
              </div>

              {/* latar foto: semua bentuk bisa pakai gambar atau tanpa gambar */}
              <div className="mt-4">
                {selected.imageUrl ? (
                  <img src={selected.imageUrl} alt="Foto tempelan" className="h-40 w-full rounded-xl border border-white/10 object-cover" />
                ) : (
                  <div className="grid h-40 w-full place-items-center rounded-xl border border-dashed border-white/20 bg-white/[0.03] text-[#6f6f6f]">
                    <Camera className="h-7 w-7" aria-hidden="true" />
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="btn-outline inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm text-[#EDEDED] disabled:opacity-60"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {uploading ? 'Mengunggah...' : selected.imageUrl ? 'Ganti gambar' : 'Pakai gambar (latar)'}
                  </button>
                  {selected.imageUrl && (
                    <button
                      type="button"
                      onClick={() => simpanPin({ imageUrl: '' }, 'Latar gambar dihapus')}
                      className="btn-outline inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm text-[#D9D9D9]"
                      aria-label="Hapus gambar latar"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Tanpa gambar
                    </button>
                  )}
                </div>
                {selected.imageUrl && (
                  <input
                    value={draftCaption}
                    onChange={(e) => setDraftCaption(e.target.value)}
                    maxLength={80}
                    placeholder="Keterangan gambar (opsional)"
                    className="mt-3 w-full rounded-xl bg-white/[0.04] hairline px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none placeholder:text-[#6f6f6f] focus:border-[#C9A96E]/50"
                  />
                )}
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  rows={3}
                  maxLength={300}
                  placeholder="Tulis isi tempelan (opsional — boleh gambar saja)..."
                  className="mt-3 w-full resize-none rounded-xl bg-white/[0.04] hairline px-3.5 py-3 text-sm text-[#F5F5F5] outline-none placeholder:text-[#6f6f6f] focus:border-[#C9A96E]/50"
                />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/8 pt-4">
                <button
                  type="button"
                  onClick={hapusPin}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm text-red-400/90 hover:bg-red-400/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Lepas
                </button>
                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() =>
                    simpanPin({
                      text: draftText,
                      caption: draftCaption,
                      createdBy: samaran && namaAlias.trim() ? namaAlias.trim().slice(0, 60) : user?.name || '',
                    })
                  }
                  className="btn-gold inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-5 text-sm disabled:opacity-60"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) uploadFoto(f)
                  e.target.value = ''
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* dialog login pelanggan */}
      <CustomerLoginDialog open={custLoginOpen} onClose={() => setCustLoginOpen(false)} />
    </div>
  )
}

/** tempelan di papan: kotak / polaroid / segitiga / bintang / lingkaran.
 *  Mode `mobile`: tidak absolut — mengalir di sel grid, tinggi seragam, teks kecil. */
function PaperPin({
  p, z, edit, editing, onDown, onUp, mobile = false,
}: {
  p: Pin
  z: number
  edit: boolean
  editing: boolean
  onDown: (e: React.PointerEvent, p: Pin, mode: 'move' | 'resize') => void
  onUp: (p: Pin) => void
  mobile?: boolean
}) {
  const foto = p.tipe === 'foto' || !!p.imageUrl
  const clip =
    p.bentuk === 'segitiga'
      ? 'polygon(50% 0%, 100% 100%, 0% 100%)'
      : p.bentuk === 'bintang'
        ? 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)'
        : undefined
  const radius = p.bentuk === 'lingkaran' ? '9999px' : p.bentuk === 'polaroid' ? '10px' : '16px'

  return (
    <div
      className={mobile ? 'relative select-none' : 'absolute select-none'}
      style={
        mobile
          ? {
              width: '100%',
              height: 'clamp(140px, 44vw, 220px)',
              transform: `rotate(${p.rotate}deg)`,
            }
          : {
              left: `${p.x}%`,
              top: p.y,
              width: p.w,
              height: p.h,
              zIndex: z,
              transform: `rotate(${p.rotate}deg)`,
              touchAction: edit ? 'none' : 'auto',
            }
      }
    >
      <div
        onPointerDown={(e) => onDown(e, p, 'move')}
        onPointerUp={() => onUp(p)}
        className={`group relative h-full w-full ${
          edit ? 'cursor-grab active:cursor-grabbing' : ''
        } ${
          editing
            ? 'ring-2 ring-[#C9A96E]/70 rounded-2xl'
            : edit
              ? 'rounded-2xl hover:ring-2 hover:ring-[#C9A96E]/35'
              : ''
        }`}
        style={{ clipPath: clip, borderRadius: clip ? undefined : radius }}
      >
        {/* permukaan kertas / foto */}
        {foto ? (
          <div
            className="h-full w-full overflow-hidden bg-[#F5F2EA] shadow-xl shadow-black/50"
            style={{ padding: p.bentuk === 'polaroid' ? 10 : 0, clipPath: clip, borderRadius: clip ? undefined : radius }}
          >
            {p.imageUrl ? (
              <div className={`flex h-full flex-col ${p.bentuk === 'polaroid' ? 'gap-1.5' : ''}`}>
                <img
                  src={p.imageUrl}
                  alt={p.caption || 'Foto tempelan mading'}
                  className="min-h-0 w-full flex-1 rounded-sm object-cover"
                  draggable={false}
                />
                {p.bentuk === 'polaroid' && p.caption && (
                  <p className={`shrink-0 truncate pb-0.5 text-center font-semibold text-[#3B3427] ${mobile ? 'text-[10px]' : 'text-[13px]'}`}>{p.caption}</p>
                )}
              </div>
            ) : (
              <div className="grid h-full place-items-center text-[#8b7f63]">
                <Camera className="h-7 w-7" aria-hidden="true" />
              </div>
            )}
          </div>
        ) : (
          <div
            className="grid h-full w-full place-items-center bg-gradient-to-b from-[#F7F3E8] to-[#EFE8D6] shadow-xl shadow-black/50"
            style={{
              borderRadius: clip ? undefined : radius,
              clipPath: clip,
              padding: p.bentuk === 'segitiga' ? '58% 14% 9%' : p.bentuk === 'bintang' ? '0 16%' : '16px 18px',
            }}
          >
            <p className={`text-center font-medium text-[#3B3427] ${mobile ? 'text-[11px] leading-snug' : 'text-[15px] leading-relaxed'}`}>
              {p.text || (edit ? 'Klik untuk mengisi…' : '')}
            </p>
          </div>
        )}

        {/* pin emas di atas (bentuk kotak/polaroid/lingkaran) */}
        {!clip && (
          <span
            className="pointer-events-none absolute left-1/2 top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#C9A96E] shadow-[0_0_10px_2px_rgba(201,169,110,0.5)]"
            aria-hidden="true"
          />
        )}
      </div>

      {/* handle ubah ukuran (mode edit) */}
      {edit && !editing && (
        <span
          onPointerDown={(e) => onDown(e, p, 'resize')}
          onPointerUp={() => onUp(p)}
          className="absolute -bottom-1.5 -right-1.5 z-10 h-5 w-5 cursor-nwse-resize rounded-full border border-[#0A0A0A] bg-[#C9A96E] shadow-md"
          title="Tarik untuk mengubah ukuran"
          style={{ touchAction: 'none' }}
        />
      )}
    </div>
  )
}

/** toolbar kaca gaya React Bits "Glass Surface" — kilau mengikuti mouse, muncul dari bawah */
function GlassToolbar({
  edit, onBentuk, onSelesai, onEdit,
}: {
  edit: boolean
  onBentuk: (b: string) => void
  onSelesai: () => void
  onEdit: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [glow, setGlow] = useState<{ x: number; y: number } | null>(null)

  return (
    <motion.div
      initial={{ y: 96, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      className="fixed bottom-4 left-1/2 z-[75] -translate-x-1/2 md:bottom-6"
    >
      <div
        ref={ref}
        onMouseMove={(e) => {
          const r = ref.current?.getBoundingClientRect()
          if (r) setGlow({ x: e.clientX - r.left, y: e.clientY - r.top })
        }}
        onMouseLeave={() => setGlow(null)}
        className="relative flex items-center gap-1 overflow-hidden rounded-full border border-white/16 px-2.5 py-2 shadow-[0_18px_50px_rgba(0,0,0,0.55)]"
        style={{
          background: 'rgba(255,255,255,0.07)',
          backdropFilter: 'blur(16px) saturate(1.3)',
          WebkitBackdropFilter: 'blur(16px) saturate(1.3)',
        }}
      >
        {/* kilau kaca mengikuti mouse */}
        {glow && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(90px 60px at ${glow.x}px ${glow.y}px, rgba(232,213,174,0.22), transparent 70%)`,
            }}
            aria-hidden="true"
          />
        )}
        {/* pita cahaya di tepi atas kaca */}
        <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" aria-hidden="true" />

        {edit ? (
          <>
            {BENTUK_LIST.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => onBentuk(key)}
                title={`Tempel ${label}`}
                aria-label={`Tempel ${label}`}
                className="relative z-10 grid h-10 w-10 cursor-pointer place-items-center rounded-full text-[#E8D5AE] transition-colors hover:bg-white/10"
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </button>
            ))}
            <span className="relative z-10 mx-1 h-6 w-px bg-white/15" aria-hidden="true" />
            <button
              type="button"
              onClick={onSelesai}
              className="btn-gold relative z-10 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Selesai
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="btn-gold relative z-10 inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-5 text-sm"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit Papan
          </button>
        )}
      </div>
    </motion.div>
  )
}
