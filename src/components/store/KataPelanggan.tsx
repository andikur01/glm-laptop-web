'use client'

/**
 * KATA PELANGGAN (#/kata-pelanggan) — halaman baru berisi semua ulasan teks:
 * - Semua tampil sebagai teks, TANPA animasi jalan (statis, enak dibaca).
 * - Tombol melayang di pojok kanan bawah: klik → muncul filter bintang,
 *   pilih mau nampilin ulasan berapa bintang (semua / 5 / 4 / 3 / 2 / 1).
 */

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Star, SlidersHorizontal, X, BadgeCheck, Send } from 'lucide-react'
import { api } from '@/lib/format'
import { toast } from 'sonner'
import { useApp } from '@/lib/store'
import type { Testimonial } from '@/lib/types'

const BINTANG = [5, 4, 3, 2, 1]

function KartuUlasan({ m }: { m: Testimonial }) {
  const resmi = m.kind === 'chat'
  return (
    <div className={`hairline rounded-2xl bg-[#111111] p-5 ${resmi ? 'border-[#C9A96E]/30' : ''}`}>
      <div className="flex items-center gap-3">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold ${
            resmi ? 'bg-[#C9A96E] text-black' : 'bg-white/8 text-[#EDEDED]'
          }`}
        >
          {m.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-[#F5F5F5]">
            {m.name}
            {resmi && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#C9A96E]" aria-hidden="true" />}
          </p>
          {m.rating ? (
            <span className="mt-0.5 flex items-center gap-0.5" aria-label={`${m.rating} bintang`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  className={`h-3 w-3 ${i <= (m.rating || 0) ? 'fill-[#C9A96E] text-[#C9A96E]' : 'text-white/15'}`}
                  aria-hidden="true"
                />
              ))}
            </span>
          ) : (
            <p className="mt-0.5 text-[11px] text-[#6f6f6f]">Pesan resmi tim toko</p>
          )}
        </div>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-[#B3B3B3]">{m.text}</p>
    </div>
  )
}

export default function KataPelanggan() {
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)
  const [items, setItems] = useState<Testimonial[]>([])
  const [loaded, setLoaded] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [bintang, setBintang] = useState<number | null>(null) // null = semua

  // tulis ulasan — halaman sendiri, bukan di mading
  const [text, setText] = useState('')
  const [rating, setRating] = useState(5)
  const [sending, setSending] = useState(false)

  const muatUlang = () =>
    api<{ items: Testimonial[] }>('/api/testimonials')
      .then((d) => setItems(d.items))
      .catch(() => {})

  useEffect(() => {
    muatUlang()
    .finally(() => setLoaded(true))
  }, [])

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) {
      setCustLoginOpen(true)
      toast.info('Masuk dulu ya — cukup username, tanpa email.')
      return
    }
    if (text.trim().length < 10) {
      toast.error('Ulasan minimal 10 karakter ya')
      return
    }
    setSending(true)
    try {
      await api('/api/testimonials', { method: 'POST', json: { text: text.trim(), rating, kind: 'review' } })
      toast.success('Testimoni kamu sudah masuk!')
      setText('')
      setRating(5)
      await muatUlang()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim testimoni')
    } finally {
      setSending(false)
    }
  }

  const shown = bintang === null ? items : items.filter((m) => m.rating === bintang)
  const hitung = (n: number | null) => (n === null ? items.length : items.filter((m) => m.rating === n).length)

  return (
    <div className="relative min-h-screen bg-[#0A0A0A]">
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
        <p className="text-xs uppercase tracking-[0.24em] text-[#C9A96E]">Cerita Pembeli</p>
        <h1 className="font-display mt-2 text-2xl font-bold text-[#F5F5F5] md:text-5xl">Kata Pelanggan</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#9C9C9C]">
          Semua ulasan pelanggan dalam teks — statis dan rapi, tanpa kartu berjalan.
          Klik tombol filter di pojok kanan buat nampilin bintang tertentu.
        </p>
      </div>

      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-28 pt-10 md:px-8">
        {/* ===== PUNYA PENGALAMAN BELANJA DI SINI? — halaman sendiri ===== */}
        <section aria-label="Tulis testimoni" className="hairline mb-10 rounded-3xl bg-[#111111]/85 p-5 md:p-7">
          <div className="text-center">
            <p className="text-xs uppercase tracking-[0.24em] text-[#C9A96E]">Tulis Testimoni</p>
            <h2 className="font-display mt-2 text-2xl font-bold text-[#F5F5F5] md:text-3xl">Punya pengalaman belanja di sini?</h2>
            <p className="mx-auto mt-2.5 max-w-md text-sm text-[#9C9C9C]">
              Testimoni tampil di halaman utama &amp; chat pelanggan — pakai nama akunmu.
              Kata-kata kasar otomatis diblokir sistem.
            </p>
            {!user && (
              <button
                type="button"
                onClick={() => setCustLoginOpen(true)}
                className="btn-outline mt-4 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm text-[#EDEDED]"
              >
                Masuk dulu
              </button>
            )}
          </div>
          {user ? (
            <form
              onSubmit={kirim}
              className="mt-5"
            >
              <div className="flex items-center gap-1.5" aria-label="Pilih bintang">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`${n} bintang`}
                    className="cursor-pointer p-0.5"
                  >
                    <Star
                      className={`h-6 w-6 transition-colors ${
                        n <= rating ? 'fill-[#C9A96E] text-[#C9A96E]' : 'text-white/25'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs text-[#8A8A8A]">{rating}/5</span>
              </div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                placeholder="Tulis pengalaman kamu belanja di sini..."
                maxLength={400}
                className="mt-2.5 w-full resize-none rounded-xl bg-white/[0.04] hairline px-3.5 py-3 text-sm text-[#F5F5F5] outline-none transition-colors placeholder:text-[#6f6f6f] focus:border-[#C9A96E]/50"
              />
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-[11px] text-[#6f6f6f]">{text.length}/400 karakter</span>
                <button
                  type="submit"
                  disabled={sending}
                  className="btn-gold inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-5 text-sm disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {sending ? 'Mengirim...' : 'Kirim Testimoni'}
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-5 rounded-xl border border-dashed border-white/15 px-4 py-4 text-center text-sm text-[#8A8A8A]">
              Masuk dulu buat nulis testimoni — cukup username, tanpa email.
            </p>
          )}
        </section>

        {loaded && shown.length === 0 ? (
          <div className="hairline rounded-2xl bg-[#111111] p-10 text-center">
            <p className="text-[#F5F5F5] font-medium">
              {items.length === 0 ? 'Belum ada ulasan' : `Tidak ada ulasan ${bintang} bintang`}
            </p>
            <p className="mt-2 text-sm text-[#8A8A8A]">
              {items.length === 0
                ? 'Ulasan dari pembeli akan tampil di sini.'
                : 'Coba pilih jumlah bintang yang lain lewat tombol filter.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {shown.map((m) => (
              <KartuUlasan key={m.id} m={m} />
            ))}
          </div>
        )}
      </main>

      {/* ===== TOMBOL MELAYANG FILTER BINTANG (pojok kanan bawah) ===== */}
      <div className="fixed bottom-24 right-5 z-40 flex flex-col items-end gap-3">
        <AnimatePresence>
          {filterOpen && (
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="hairline w-56 rounded-2xl bg-[#141414] p-3 shadow-2xl shadow-black/60"
              role="dialog"
              aria-label="Filter bintang ulasan"
            >
              <div className="flex items-center justify-between px-1 pb-2">
                <p className="text-xs font-semibold text-[#F5F5F5]">Tampilin bintang</p>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="cursor-pointer rounded-lg p-1 text-[#8A8A8A] hover:bg-white/5"
                  aria-label="Tutup filter"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setBintang(null)}
                className={`flex h-9 w-full cursor-pointer items-center justify-between rounded-xl px-3 text-sm transition-colors ${
                  bintang === null ? 'bg-[#C9A96E]/15 text-[#E8D5AE]' : 'text-[#D9D9D9] hover:bg-white/5'
                }`}
              >
                Semua bintang <span className="text-[11px] text-[#6f6f6f]">{hitung(null)}</span>
              </button>
              {BINTANG.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setBintang(n)}
                  className={`flex h-9 w-full cursor-pointer items-center justify-between rounded-xl px-3 text-sm transition-colors ${
                    bintang === n ? 'bg-[#C9A96E]/15 text-[#E8D5AE]' : 'text-[#D9D9D9] hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 fill-[#C9A96E] text-[#C9A96E]" aria-hidden="true" /> {n}
                  </span>
                  <span className="text-[11px] text-[#6f6f6f]">{hitung(n)}</span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <button
          type="button"
          onClick={() => setFilterOpen((v) => !v)}
          aria-expanded={filterOpen}
          aria-label="Filter ulasan per bintang"
          className="btn-gold inline-flex h-12 cursor-pointer items-center gap-2 rounded-full px-5 text-sm shadow-xl shadow-black/50"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filter bintang
        </button>
      </div>
    </div>
  )
}
