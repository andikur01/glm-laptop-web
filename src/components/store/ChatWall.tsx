'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft, Award, Heart, MessageCircle, Send, Sparkles, Star, ThumbsUp, Zap,
} from 'lucide-react'
import { api } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { Testimonial } from '@/lib/types'
import { toast } from 'sonner'

/**
 * CHAT PELANGGAN (#/chat) — halaman "lihat semua pesan" dari marquee chat:
 * 1. Semua pesan (ulasan pelanggan + pesan resmi tim toko) tampil penuh dari
 *    ujung kiri ke ujung kanan layar dalam kotak-kotak kartu.
 * 2. Tiap pesan lengkap dengan WAKTU: hari, tanggal, tahun, jam & menit.
 * 3. Kartu muncul dengan animasi saat di-scroll; latar aurora bergerak pelan.
 * 4. Yang bisa MENULIS pesan chat hanya tim toko (pemilik & admin) — server
 *    juga menolak. Pelanggan menulis testimoni di halaman mading (#/testimoni).
 */

const FLOAT_ICONS = [
  { Icon: MessageCircle, x: '5%', y: '10%', size: 30 },
  { Icon: Heart, x: '90%', y: '14%', size: 24 },
  { Icon: Sparkles, x: '12%', y: '48%', size: 22 },
  { Icon: Zap, x: '86%', y: '52%', size: 26 },
  { Icon: ThumbsUp, x: '20%', y: '82%', size: 22 },
  { Icon: Award, x: '76%', y: '86%', size: 24 },
]

function waktuLengkap(iso: string): string {
  try {
    const d = new Date(iso)
    const tgl = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    return `${tgl} · ${jam}`
  } catch {
    return ''
  }
}

export default function ChatWall() {
  const user = useApp((s) => s.user)
  const [items, setItems] = useState<Testimonial[]>([])
  const [loaded, setLoaded] = useState(false)

  const [chatText, setChatText] = useState('')
  const [sending, setSending] = useState(false)
  const [kedip, setKedip] = useState<string | null>(null) // id pesan yang baru berhasil dikirim

  // tim toko = pemilik & admin: satu-satunya yang boleh menulis pesan di sini
  const isTeam = !!user && (user.role === 'OWNER' || user.role === 'STAFF')

  const load = () =>
    api<{ items: Testimonial[] }>('/api/testimonials?all=1&kind=semua')
      .then((d) => setItems(d.items))
      .catch(() => {})
      .finally(() => setLoaded(true))

  // mulai dari atas halaman — pengunjung datang dari halaman utama yang sedang di-scroll jauh
  useEffect(() => {
    const lenis = (window as unknown as { __lenis?: { scrollTo: (t: number, o?: { immediate?: boolean }) => void } }).__lenis
    if (lenis) lenis.scrollTo(0, { immediate: true })
    else window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    if (user) load()
  }, [user?.id])

  // geser halaman ke pesan baru, kedipannya mati sendiri setelah 5 detik
  useEffect(() => {
    if (!kedip) return
    const el = document.getElementById(`chat-${kedip}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = setTimeout(() => setKedip(null), 5000)
    return () => clearTimeout(t)
  }, [kedip])

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isTeam) return
    if (chatText.trim().length < 10) {
      toast.error('Pesan minimal 10 karakter ya')
      return
    }
    setSending(true)
    try {
      const r = await api<{ item?: Testimonial }>('/api/testimonials', {
        method: 'POST',
        json: { text: chatText.trim(), kind: 'chat' },
      })
      toast.success('Pesan resmi terkirim!')
      setChatText('')
      await load()
      // daftar langsung GESER mengarah ke pesan yang barusan masuk + KEDIP 5 detik
      if (r.item?.id) setKedip(r.item.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim pesan')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0A0A0A]">
      {/* ===== LATAR AURORA + IKON MELAYANG ===== */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="aurora-a absolute -top-40 left-[8%] h-[480px] w-[480px] rounded-full bg-[#C9A96E]/12 blur-[120px]" />
        <div className="aurora-b absolute bottom-[-160px] right-[4%] h-[520px] w-[520px] rounded-full bg-[#4C6FFF]/10 blur-[130px]" />
        <div className="aurora-a absolute top-[38%] left-[45%] h-[380px] w-[380px] rounded-full bg-[#7A5CFF]/8 blur-[110px]" style={{ animationDelay: '-7s' }} />
        {FLOAT_ICONS.map(({ Icon, x, y, size }, i) => (
          <motion.span
            key={i}
            className="absolute text-[#C9A96E]/20"
            style={{ left: x, top: y }}
            animate={{ y: [0, -16, 0], rotate: [0, i % 2 === 0 ? 9 : -9, 0] }}
            transition={{ duration: 6 + (i % 4), repeat: Infinity, ease: 'easeInOut', delay: i * 0.5 }}
          >
            <Icon style={{ width: size, height: size }} strokeWidth={1.5} />
          </motion.span>
        ))}
      </div>

      {/* ===== BAR ATAS ===== */}
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-3 pt-6 md:px-6">
        <button
          type="button"
          onClick={() => {
            window.location.hash = '#/'
          }}
          className="btn-outline inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm text-[#D9D9D9] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke toko
        </button>
        <span className="font-display text-lg font-bold tracking-[0.22em] text-[#F5F5F5]">
          GLM<span className="text-[#C9A96E]">.</span>
        </span>
      </header>

      {/* ===== JUDUL ===== */}
      <div className="relative z-10 mx-auto max-w-3xl px-4 pt-12 text-center md:pt-16">
        <p className="text-xs uppercase tracking-[0.24em] text-[#C9A96E]">Papan Pesan</p>
        <h1 className="font-display mt-3 text-2xl font-bold text-[#F5F5F5] md:text-6xl">
          Chat Pelanggan
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#9C9C9C]">
          Semua pesan yang masuk — ulasan pelanggan dan balasan resmi tim toko.
          Scroll santai aja, tiap pesan lengkap dengan hari, tanggal, jam, dan menitnya.
        </p>
      </div>

      {/* ===== DINDING PESAN: FULL DARI UJUNG KE UJUNG LAYAR ===== */}
      <main className="relative z-10 w-full px-3 pb-24 pt-12 md:px-6">
        {loaded && items.length === 0 && (
          <div className="py-20 text-center">
            <MessageCircle className="mx-auto h-8 w-8 text-[#C9A96E]/60" aria-hidden="true" />
            <p className="mt-4 font-medium text-[#F5F5F5]">Belum ada pesan sama sekali</p>
            <p className="mt-1.5 text-sm text-[#8A8A8A]">
              Ulasan pertama ditulis di halaman Kata Pelanggan (#/kata-pelanggan).
            </p>
          </div>
        )}

        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4 [&>*]:mb-4">
          {items.map((m, i) => {
            const resmi = m.kind === 'chat'
            return (
              <motion.article
                key={m.id}
                id={`chat-${m.id}`}
                initial={{ opacity: 0, y: 26, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.5, delay: (i % 4) * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className={`hairline relative break-inside-avoid rounded-2xl p-5 ${
                  resmi ? 'bg-[#C9A96E]/[0.07] !border-[#C9A96E]/25' : 'bg-[#111111]/90'
                } ${kedip === m.id ? 'chat-kedip' : ''}`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${
                      resmi ? 'bg-[#C9A96E] text-[#0A0A0A]' : 'bg-[#C9A96E]/15 text-[#C9A96E]'
                    }`}
                  >
                    {m.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-[#F5F5F5]">
                      <span className="truncate">{m.name}</span>
                      {resmi && (
                        <span className="shrink-0 rounded-full bg-[#C9A96E]/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#C9A96E]">
                          Tim Toko
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-[#6f6f6f]">{m.city || 'akun terdaftar'}</p>
                  </div>
                </div>

                {m.rating > 0 && (
                  <div className="mt-3 flex gap-0.5" aria-label={`Rating ${m.rating} dari 5`}>
                    {Array.from({ length: m.rating }).map((_, n) => (
                      <Star key={n} className="h-3.5 w-3.5 fill-[#C9A96E] text-[#C9A96E]" aria-hidden="true" />
                    ))}
                  </div>
                )}

                <p className="mt-3 text-[14px] leading-relaxed text-[#E0DCD2]">{m.text}</p>

                <footer className="mt-4 flex items-center justify-between border-t border-white/8 pt-3">
                  <span className="flex items-center gap-1.5 text-[11px] text-[#8A8A8A]" title={waktuLengkap(m.createdAt)}>
                    <Sparkles className="h-3 w-3 text-[#C9A96E]/70" aria-hidden="true" />
                    {waktuLengkap(m.createdAt)}
                  </span>
                  <span className="shrink-0 text-[10px] uppercase tracking-wider text-[#6f6f6f]">
                    {resmi ? 'pesan resmi' : 'ulasan'}
                  </span>
                </footer>
              </motion.article>
            )
          })}
        </div>

        {/* ===== KOTAK TULIS PESAN — KHUSUS TIM TOKO ===== */}
        <section className="mx-auto mt-14 max-w-2xl" aria-label="Tulis pesan resmi">
          {isTeam ? (
            <div className="hairline rounded-3xl bg-[#111111]/85 p-4 md:p-6">
              <p className="text-xs uppercase tracking-[0.22em] text-[#C9A96E]">Pesan Resmi Tim Toko</p>
              <form onSubmit={sendChat} className="mt-3">
                <textarea
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  rows={3}
                  placeholder="Tulis pesan resmi tim toko..."
                  maxLength={400}
                  className="w-full resize-none rounded-xl bg-white/[0.04] hairline px-3.5 py-3 text-sm text-[#F5F5F5] outline-none transition-colors placeholder:text-[#6f6f6f] focus:border-[#C9A96E]/50"
                />
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-[11px] text-[#6f6f6f]">{chatText.length}/400 karakter</span>
                  <button
                    type="submit"
                    disabled={sending}
                    className="btn-gold inline-flex h-10 items-center gap-2 rounded-xl px-5 text-sm cursor-pointer disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {sending ? 'Mengirim...' : 'Kirim Pesan Resmi'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="hairline rounded-3xl bg-[#111111]/85 px-6 py-6 text-center">
              <p className="text-sm text-[#9C9C9C]">
                Pesan resmi di chat ini ditulis langsung oleh tim toko.
              </p>
              <a
                href="#/kata-pelanggan"
                className="btn-gold mt-4 inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm"
              >
                Tulis testimoni di Kata Pelanggan
              </a>
              <p className="mt-2 text-[11px] text-[#6f6f6f]">Masuk dulu kalau belum — cukup username, tanpa email.</p>
            </div>
          )}
        </section>

        <p className="mt-14 text-center text-[11px] text-[#6f6f6f]">
          GLM Store — chat pelanggan, semua pesan tampil lengkap dengan waktunya.
        </p>
      </main>
    </div>
  )
}
