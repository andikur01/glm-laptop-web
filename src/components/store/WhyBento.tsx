'use client'

import { useEffect, useRef, useState } from 'react'
import { ShieldCheck, Wallet, Truck, RefreshCw, Headphones, Wrench } from 'lucide-react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { RevealTitle, ScrubParagraph } from './Reveals'

/**
 * Bento grid of store services. Boxes vary by span because the content does:
 * the two strongest selling points (garansi, pembayaran bersih) get the wide tiles.
 */
export default function WhyBento() {
  const gridRef = useRef<HTMLDivElement>(null)
  const waNumber = useApp((s) => s.settings?.waNumber || '')
  const user = useApp((s) => s.user)
  const setCustLoginOpen = useApp((s) => s.setCustLoginOpen)

  const boxes = [
    {
      icon: ShieldCheck,
      title: 'Garansi Resmi',
      desc: 'Semua unit bergaransi resmi distributor atau brand. Klaim dibantu sampai beres.',
      span: 'md:col-span-3',
    },
    {
      icon: Wallet,
      title: 'Harga Bersih & Transparan',
      desc: 'Bayar penuh di depan — tunai atau transfer. Harga sudah bersih tanpa biaya tersembunyi, dan semua bisa dikonfirmasi langsung ke admin.',
      span: 'md:col-span-2',
    },
    {
      icon: Truck,
      title: 'Gratis Ongkir',
      desc: 'Packing kayu aman, dikirim ke seluruh Indonesia.',
      span: 'md:col-span-2',
    },
    {
      icon: RefreshCw,
      title: 'Tukar Tambah',
      desc: 'Laptop lama kamu bisa jadi potongan harga unit baru. Penilaian transparan.',
      span: 'md:col-span-3',
    },
    {
      icon: Headphones,
      title: 'Konsultasi 24/7',
      desc: 'Bingung pilih spek? Tim toko bantu sesuai budget dan kebutuhan, kapan pun.',
      span: 'md:col-span-3',
      href: `https://wa.me/${waNumber}`,
    },
    {
      icon: Wrench,
      title: 'Rakit & Upgrade',
      desc: 'Upgrade RAM, SSD, atau thermal paste, dikerjakan teknisi berpengalaman.',
      span: 'md:col-span-2',
    },
  ]

  return (
    <section id="keunggulan" className="py-24 md:py-32" aria-label="Keunggulan toko">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <RevealTitle
          text="Kenapa beli di GLM"
          className="font-display text-3xl md:text-5xl font-bold text-[#F5F5F5] max-w-xl leading-tight"
        />
        <ScrubParagraph
          text="Kami bukan cuma jual laptop. Kami bantu kamu memilih unit yang benar-benar pas, memastikan garansinya jalan, dan menemani sampai laptop itu terpakai maksimal setiap hari."
          className="mt-5 max-w-xl text-[15px] leading-relaxed"
        />

        <div ref={gridRef} className="mt-12 grid grid-cols-1 md:grid-cols-5 gap-4">
          {boxes.map(({ icon: Icon, title, desc, span, href }) => {
            const inner = (
              <>
                <div className="w-11 h-11 rounded-xl bg-[#C9A96E]/10 border border-[#C9A96E]/20 grid place-items-center mb-4">
                  <Icon className="w-5 h-5 text-[#C9A96E]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{title}</h3>
                <p className="mt-2 text-sm text-[#9C9C9C] leading-relaxed">{desc}</p>
              </>
            )
            const cls = `group relative hairline rounded-2xl bg-[#111111] p-6 transition-colors duration-300 hover:border-[#C9A96E]/40 ${span} ${href ? 'cursor-pointer' : ''}`
            if (href) {
              // TAMU wajib masuk dulu — tidak bisa kirim pesan sebelum login
              const guarded = !user
              return (
                <div
                  key={title}
                  role={guarded ? 'button' : undefined}
                  tabIndex={guarded ? 0 : undefined}
                  onClick={() => {
                    if (guarded) {
                      setCustLoginOpen(true)
                      toast.info('Masuk dulu ya — baru bisa kirim pesan ke admin.')
                      return
                    }
                    window.open(href, '_blank', 'noopener,noreferrer')
                  }}
                  onKeyDown={(e) => {
                    if (guarded && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault()
                      setCustLoginOpen(true)
                      toast.info('Masuk dulu ya — baru bisa kirim pesan ke admin.')
                    }
                  }}
                  className={cls}
                >
                  {inner}
                </div>
              )
            }
            return (
              <div key={title} className={cls}>
                {inner}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
