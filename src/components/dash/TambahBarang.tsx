'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, Camera, Check, FileText, ImagePlus, Info, Keyboard, MessagesSquare,
  Plus, Trash2, Upload, X,
} from 'lucide-react'
import { api, rupiah } from '@/lib/format'
import { useApp } from '@/lib/store'
import { CATEGORY_LABELS, LOCAL_IMAGES, type Product } from '@/lib/types'
import { toast } from 'sonner'

/**
 * "+ Tambah Barang" untuk dasbor OWNER/STAFF — tiga metode:
 *   1. Input Manual (form + upload foto)
 *   2. Impor Ekspor Chat WhatsApp (.zip dengan media)
 *   3. Impor Teks Massal / Dokumen (.txt / .pdf)
 * Semua modal memakai latar blur, ikon panduan di sisi kiri tombol X, dan
 * metode 2/3 berakhir di overlay konfirmasi dua kolom:
 *   kanan = Produk Terdeteksi Valid (hijau, bisa edit cepat / dihapus),
 *   kiri  = Teks / Chat Diabaikan (daftar virtualized, ringan).
 */

type Kandidat = {
  name: string
  brand: string
  category: string
  cpu: string
  ram: string
  storage: string
  gpu: string
  screen: string
  price: number
  minus: string
  image: string
  stock?: number
  desc?: string
  sumber?: string
}

type Metode = 'pilih' | 'manual' | 'zip' | 'teks' | null

type Progres = { pct: number; tahap: string; detil?: string }

/** Unggah FormData dengan progres kirim (XHR — fetch tidak punya upload.onprogress). */
const apiUploadDenganProgres = <T,>(path: string, fd: FormData, onPct: (p: number) => void) =>
  new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', path)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onPct(e.loaded / e.total)
    }
    xhr.onload = () => {
      let data: { error?: string } = {}
      try {
        data = JSON.parse(xhr.responseText || '{}')
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T)
      else {
        if (xhr.status === 401) {
          // sama seperti api(): sesi mati → keluar dengan pesan jelas
          import('@/lib/store')
            .then(({ useApp }) => {
              useApp.getState().setUser(null)
              sessionStorage.setItem('glm_sesi_habis', '1')
              window.location.hash = '#/masuk'
            })
            .catch(() => {})
          reject(Object.assign(new Error('Sesi habis — silakan masuk lagi.'), { status: 401 }))
          return
        }
        reject(Object.assign(new Error(data.error || 'Gagal mengunggah'), { status: xhr.status }))
      }
    }
    xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah'))
    xhr.send(fd)
  })

const gabungPotongan = (arr: Uint8Array[]) => {
  const total = arr.reduce((s, a) => s + a.length, 0)
  const out = new Uint8Array(total)
  let o = 0
  for (const a of arr) {
    out.set(a, o)
    o += a.length
  }
  return out
}

export default function TambahBarang({ onSelesai }: { onSelesai: () => void }) {
  const kategoriStore = useApp((s) => s.categories)
  const kategoriDb = kategoriStore.length
    ? kategoriStore
    : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label }))
  const user = useApp((s) => s.user)
  const [metode, setMetode] = useState<Metode>(null)
  const [kandidat, setKandidat] = useState<Kandidat[]>([])
  const [diabaikan, setDiabaikan] = useState<string[]>([])
  const [konfirmasi, setKonfirmasi] = useState(false)
  const [memproses, setMemproses] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [progres, setProgres] = useState<Progres | null>(null)

  const buka = (m: Exclude<Metode, null>) => setMetode(m)
  const tutup = () => setMetode(null)

  if (!user || (user.role !== 'OWNER' && user.role !== 'STAFF')) return null

  const prosesFile = async (file: File | null, teksTempel: string) => {
    setMemproses(true)
    try {
      let hasil: { produk: Kandidat[]; diabaikan: string[] }
      if (file && file.name.toLowerCase().endsWith('.zip')) {
        // ZIP dibongkar DI BROWSER dengan PROGRES REALTIME, TANPA MENUMPUK RAM:
        //   - file zip dibaca dari disk per potongan 8 MB (bukan seluruhnya —
        //     zip 200-500 MB tidak membuat tab kehabisan memori & mati diam)
        //   - foto dikirim per batch kecil (≤8 foto/≤5 MB) SELAMA pembongkaran:
        //     tidak pernah diakumulasi di RAM; video/audio/dokumen dilewati
        //     tanpa dibongkar (fflate melewati isinya)
        //   - batch gagal diulang otomatis 3×; foto terkirim tersimpan server
        //   - 95-100% teks chat dikirim + server menyusun kandidat
        const BATAS = 1024 * 1024 * 1024 // 1 GB
        if (file.size > BATAS) throw new Error('ZIP melebihi 1 GB — pisahkan beberapa zip atau kompres ulang (kualitas foto/video turunkan).')
        setProgres({ pct: 1, tahap: 'Membaca & membongkar ZIP…', detil: '0%' })
        const { strFromU8, Unzip, UnzipInflate, UnzipPassThrough } = await import('fflate')
        const MEDIA = /\.(jpe?g|png|webp)$/i
        const idImpor = crypto.randomUUID().replace(/-/g, '')
        let totalEntri = 0
        let videoDilewati = 0
        let lainDilewati = 0
        let fotoDiambil = 0
        const teksFile: Record<string, Uint8Array> = {}
        // antrian foto kecil — tiap batas potongan 8 MB langsung dikirim sebagai
        // batch ke /import/chunk (foto TIDAK ditumpuk di memori)
        const antri: { nama: string; data: Uint8Array }[] = []
        let byteAntri = 0
        const unggahBatch = async (pot: { nama: string; data: Uint8Array }[], label: string) => {
          if (!pot.length) return
          const fd = new FormData()
          for (const f of pot)
            fd.append(
              'fotos',
              new File([f.data.buffer as ArrayBuffer], f.nama, { type: f.nama.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg' }),
            )
          let jadi = false
          for (let coba = 0; coba < 3 && !jadi; coba++) {
            try {
              await apiUploadDenganProgres<{ ok: boolean }>(`/api/products/import/chunk?id=${idImpor}`, fd, () => {})
              jadi = true
            } catch (e) {
              if ((e as { status?: number }).status === 401) throw e
              if (coba === 2)
                throw new Error(
                  `Koneksi terputus saat mengunggah foto (${label}) — cek internet lalu coba lagi. Foto yang sudah terkirim tersimpan, tidak diulang dari nol`,
                )
              await new Promise((r) => setTimeout(r, 1200 * (coba + 1)))
            }
          }
        }
        const uz = new Unzip()
        uz.register(UnzipPassThrough) // file tersimpan tanpa kompresi
        uz.register(UnzipInflate) // file deflate
        uz.onfile = (f) => {
          totalEntri++
          const dasar = f.name.split('/').pop() || ''
          const foto = !!dasar && MEDIA.test(dasar)
          const ekstrak =
            !!dasar && !dasar.startsWith('.') && (foto || /\.txt$/i.test(dasar)) && (f.originalSize ?? 0) < 20 * 1024 * 1024
          if (!ekstrak) {
            if (/\.(mp4|mov|avi|mkv|3gp|webm)$/i.test(dasar)) videoDilewati++
            else lainDilewati++
            return // tidak di-start → isinya dilewati tanpa memakai RAM
          }
          const potongan: Uint8Array[] = []
          f.ondata = (err, data, final) => {
            if (err || !data) return
            potongan.push(data)
            if (final) {
              const keluar = gabungPotongan(potongan)
              potongan.length = 0
              if (foto) {
                // thumbnail sampah <2KB dibuang; masuk antrian upload —
                // bukan disimpan lama di memori (penyebab tab mati di 80%)
                if (keluar.length >= 2048 && fotoDiambil < 300) {
                  fotoDiambil++
                  antri.push({ nama: dasar, data: keluar })
                  byteAntri += keluar.length
                }
              } else {
                teksFile[f.name] = keluar
              }
            }
          }
          f.start()
        }
        const CH = 8 * 1024 * 1024
        for (let o = 0; o < file.size; o += CH) {
          const habis = o + CH >= file.size
          const pot = new Uint8Array(await file.slice(o, habis ? file.size : o + CH).arrayBuffer())
          uz.push(pot, habis)
          if (antri.length >= 8 || byteAntri >= 5 * 1024 * 1024 || habis) {
            const diproses = fotoDiambil - (habis ? 0 : antri.length)
            setProgres({
              pct: 15 + Math.round((o / Math.max(1, file.size)) * 57),
              tahap: `Membongkar & mengunggah… ${diproses} foto terkirim`,
              detil: `${totalEntri} file ditemukan · ${videoDilewati} video & ${lainDilewati} file lain dilewati`,
            })
            await unggahBatch(antri.splice(0), 'saat membongkar zip')
            byteAntri = 0
          }
          if (!habis) await new Promise((r) => setTimeout(r, 0))
        }
        const txtNama = Object.keys(teksFile)
          .filter((n) => n.toLowerCase().endsWith('.txt'))
          .sort((a, b) => teksFile[b].length - teksFile[a].length)[0]
        if (!txtNama) throw new Error('Di dalam zip tidak ada file chat .txt — pastikan ekspor WA "dengan media"')
        setProgres({ pct: 78, tahap: `Teks chat siap — ${fotoDiambil} foto sudah terunggah`, detil: 'menyusun kandidat…' })
        await new Promise((r) => setTimeout(r, 120))
        setProgres({ pct: 95, tahap: 'Server menyusun kandidat produk…' })
        hasil = await api<{ produk: Kandidat[]; diabaikan: string[] }>('/api/products/import/finish', {
          method: 'POST',
          json: { id: idImpor, text: strFromU8(teksFile[txtNama]) },
        })
        setProgres({ pct: 99, tahap: 'Server menyusun kandidat produk…' })
        await new Promise((r) => setTimeout(r, 150))
        setProgres({ pct: 100, tahap: 'Selesai!' })
        await new Promise((r) => setTimeout(r, 350))
        setProgres(null)
        if (videoDilewati > 0 || lainDilewati > 0) {
          toast.info(`${videoDilewati} video & ${lainDilewati} file lain di dalam zip dilewati — hanya teks & foto yang diimpor`)
        }
      } else if (file) {
        const fd = new FormData()
        fd.append('file', file)
        hasil = await api<{ produk: Kandidat[]; diabaikan: string[] }>('/api/products/import', { method: 'POST', form: fd })
      } else {
        hasil = await api<{ produk: Kandidat[]; diabaikan: string[] }>('/api/products/import', {
          method: 'POST',
          json: { text: teksTempel },
        })
      }
      setKandidat(hasil.produk)
      setDiabaikan(hasil.diabaikan)
      setMetode(null)
      if (hasil.produk.length === 0) {
        toast.error('Tidak ada unit yang terdeteksi. Semua teks masuk panel diabaikan — cek formatnya ya.')
        return
      }
      setKonfirmasi(true)
      toast.success(`${hasil.produk.length} unit terdeteksi — periksa sebelum disimpan`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses file')
    } finally {
      setMemproses(false)
      setProgres(null)
    }
  }

  const simpanKatalog = async () => {
    if (!kandidat.length) return
    setMenyimpan(true)
    try {
      const d = await api<{ jumlah: number }>('/api/products/bulk', { method: 'POST', json: { produk: kandidat } })
      toast.success(`${d.jumlah} unit masuk katalog!`)
      setKonfirmasi(false)
      setKandidat([])
      setDiabaikan([])
      onSelesai()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan ke katalog')
    } finally {
      setMenyimpan(false)
    }
  }

  return (
    <>
      {/* TOMBOL UTAMA — pojok kanan atas area daftar barang */}
      <button
        type="button"
        onClick={() => buka('pilih')}
        className="btn-gold h-10 px-4 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer"
      >
        <Plus className="w-4 h-4" aria-hidden="true" /> Tambah Barang
      </button>

      {/* ===== MODAL PILIH METODE ===== */}
      {metode === 'pilih' && (
        <Overlay onClose={tutup} className="max-w-xl">
          <HeaderModal judul="Tambah Barang" sub="Pilih cara menambahkan unit ke katalog" teksInfo={null} onClose={tutup} />
          <div className="grid gap-3 mt-4">
            <Pilihan
              icon={Keyboard}
              judul="Input Manual"
              desc="Isi nama, spesifikasi, harga, minus, dan upload foto unit satu per satu."
              onClick={() => buka('manual')}
            />
            <Pilihan
              icon={MessagesSquare}
              judul="Impor Ekspor Chat WhatsApp (.zip)"
              desc="Unggah hasil ekspor chat WA dengan media — foto otomatis terpasang, chat admin dipisah dari chat pembeli."
              onClick={() => buka('zip')}
            />
            <Pilihan
              icon={FileText}
              judul="Impor Teks Massal / Dokumen (.txt / .pdf)"
              desc="Tempel banyak daftar stok sekaligus, atau unggah file daftar stok."
              onClick={() => buka('teks')}
            />
          </div>
        </Overlay>
      )}

      {/* ===== MODAL INPUT MANUAL ===== */}
      {metode === 'manual' && (
        <ModalManual
          onClose={tutup}
          onSelesai={() => {
            tutup()
            onSelesai()
          }}
        />
      )}

      {/* ===== MODAL IMPOR ZIP WA ===== */}
      {metode === 'zip' && (
        <Overlay onClose={progres ? () => {} : tutup} className="max-w-lg">
          <HeaderModal
            judul="Impor Ekspor Chat WhatsApp"
            sub="File .zip hasil ekspor chat (dengan media)"
            teksInfo={progres ? [] : [
              'Unggah file .zip hasil fitur "Ekspor chat" WhatsApp dengan opsi Sertakan media — ukuran sampai 1 GB, isi boleh apa saja.',
              'Chat admin dibaca sebagai daftar unit; chat pembeli (pertanyaan/reply) otomatis dipisah ke panel Teks / Chat Diabaikan.',
              'Foto dipasangkan ke unitnya lewat NAMA FILE yang serupa atau JAM POST terdekat (≤30 menit) di chat.',
              'Video & file lain di dalam zip dilewati otomatis — hanya teks & foto yang diimpor.',
            ]}
            onClose={progres ? () => {} : tutup}
          >
            {progres ? (
              <div className="mt-3 rounded-xl border border-[#C9A96E]/30 bg-[#141410]/80 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold text-[#E8D5AE]">{progres.tahap}</p>
                  <p className="font-display text-2xl tabular-nums text-[#C9A96E]">{progres.pct}%</p>
                </div>
                {progres.detil && <p className="mt-0.5 truncate text-xs text-[#9C9C9C]">{progres.detil}</p>}
                <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#C9A96E] to-[#E8D5AE] transition-[width] duration-150"
                    style={{ width: `${progres.pct}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#8A8A8A]">Tutup halaman akan menghentikan proses — tunggu sampai 100%.</p>
              </div>
            ) : (
              <ImporFile
                accept=".zip"
                label="Pilih file .zip Ekspor Chat WA"
                memproses={memproses}
                onFile={(f) => prosesFile(f, '')}
              />
            )}
          </HeaderModal>
        </Overlay>
      )}

      {/* ===== MODAL IMPOR TEKS MASSAL ===== */}
      {metode === 'teks' && <ModalTeks onClose={tutup} memproses={memproses} onProses={prosesFile} />}

      {/* ===== OVERLAY KONFIRMASI DUA KOLOM ===== */}
      {konfirmasi && (
        <KonfirmasiDuaKolom
          kandidat={kandidat}
          diabaikan={diabaikan}
          menyimpan={menyimpan}
          setKandidat={setKandidat}
          onBatal={() => setKonfirmasi(false)}
          onSimpan={simpanKatalog}
        />
      )}
    </>
  )
}

/* ===================== bangunan kecil ===================== */

function Overlay({ children, onClose, className = '' }: { children: React.ReactNode; onClose: () => void; className?: string }) {
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/55 p-3 md:p-6 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${className} max-h-[92vh] overflow-y-auto rounded-3xl border border-white/12 bg-[#121212]/95 p-5 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

/** header modal: judul kiri; ikon info + tombol X kanan (info di KIRI X) */
function HeaderModal({
  judul, sub, teksInfo, onClose, children,
}: {
  judul: string
  sub?: string
  teksInfo: string[] | null
  onClose: () => void
  children?: React.ReactNode
}) {
  const [buka, setBuka] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const infoRef = useRef<HTMLButtonElement>(null)

  const toggleInfo = () => {
    if (!buka) {
      const r = infoRef.current?.getBoundingClientRect()
      if (r) setPos({ top: Math.min(r.bottom + 8, window.innerHeight - 240), left: Math.max(8, Math.min(r.right - 288, window.innerWidth - 296)) })
    }
    setBuka((v) => !v)
  }
  return (
    <div className="relative">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-[#F5F5F5]">{judul}</h3>
          {sub && <p className="mt-0.5 text-xs text-[#8A8A8A]">{sub}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {teksInfo && (
            <div className="relative">
              <button
                ref={infoRef}
                type="button"
                onClick={toggleInfo}
                aria-label="Panduan penggunaan"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#C9A96E] hover:bg-white/8 transition-colors"
              >
                {buka ? <AlertCircle className="h-4.5 w-4.5" aria-hidden="true" /> : <Info className="h-4.5 w-4.5" aria-hidden="true" />}
              </button>
              {buka && pos && (
                <>
                  {/* penutup klik-luar */}
                  <button type="button" className="fixed inset-0 z-[70] cursor-default" aria-hidden="true" onClick={() => setBuka(false)} />
                  <div
                    className="fixed z-[80] w-72 rounded-2xl border border-[#C9A96E]/30 bg-[#1A1710] p-3.5 shadow-2xl"
                    style={{ top: pos.top, left: pos.left }}
                    role="tooltip"
                  >
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E8D5AE]">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> Panduan
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {teksInfo.map((t, i) => (
                        <li key={i} className="flex gap-1.5 text-[11px] leading-relaxed text-[#C9C4B8]">
                          <span className="text-[#C9A96E]">•</span> {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#8A8A8A] hover:bg-white/8 hover:text-[#F5F5F5] transition-colors"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      {children}
    </div>
  )
}

function Pilihan({ icon: Icon, judul, desc, onClick }: { icon: typeof FileText; judul: string; desc: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition-colors hover:border-[#C9A96E]/45 hover:bg-[#C9A96E]/[0.06]"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#C9A96E]/12 text-[#C9A96E]">
        <Icon className="h-5.5 w-5.5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[#F5F5F5]">{judul}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-[#8A8A8A]">{desc}</span>
      </span>
    </button>
  )
}

function ImporFile({
  accept, label, memproses, onFile,
}: {
  accept: string
  label: string
  memproses: boolean
  onFile: (f: File) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={memproses}
        className="btn-gold inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm disabled:opacity-60"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        {memproses ? 'Memproses...' : label}
      </button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}

/* ===================== input manual ===================== */

function ModalManual({ onClose, onSelesai }: { onClose: () => void; onSelesai: () => void }) {
  const kategoriStore = useApp((s) => s.categories)
  const kategoriDb = kategoriStore.length
    ? kategoriStore
    : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label }))
  const [d, setD] = useState({
    name: '', brand: '', category: 'gaming', cpu: '', ram: '', storage: '', gpu: '',
    screen: '', os: '', desc: '', minus: '', price: 0, stock: 1,
    image: LOCAL_IMAGES[0],
  })
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const uploadFoto = async (file: File) => {
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const r = await api<{ url: string }>('/api/upload', { method: 'POST', form: fd })
      setD((v) => ({ ...v, image: r.url }))
      toast.success('Foto terpasang')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal upload foto')
    } finally {
      setUploading(false)
    }
  }

  const simpan = async () => {
    if (d.name.trim().length < 2 || !d.brand.trim()) {
      toast.error('Nama dan merek wajib diisi')
      return
    }
    setSaving(true)
    try {
      await api('/api/products', { method: 'POST', json: { ...d, featured: false, active: true } })
      toast.success('Unit masuk katalog!')
      onSelesai()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Overlay onClose={onClose} className="max-w-2xl">
      <HeaderModal
        judul="Input Manual"
        sub="Isi data unit secara langsung"
        teksInfo={[
          'Isi Nama/Merek Laptop, spesifikasi (CPU, RAM, penyimpanan, GPU, layar), Harga, dan Kondisi/Minus.',
          'Upload Foto: JPG/PNG/WebP maksimal 4 MB — atau pilih dari galeri toko.',
          'Kolom minus boleh dikosongkan kalau unit mulus.',
        ]}
        onClose={onClose}
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Nama / Model laptop" span value={d.name} onChange={(v) => setD({ ...d, name: v })} placeholder="misal: ROG Strix G16" />
        <Field label="Merek" value={d.brand} onChange={(v) => setD({ ...d, brand: v })} placeholder="misal: ASUS" />
        <label className="block">
          <span className="text-xs text-[#9C9C9C]">Kategori</span>
          <select
            value={d.category}
            onChange={(e) => setD({ ...d, category: e.target.value })}
            className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3 text-sm outline-none focus:border-[#C9A96E]/50 cursor-pointer"
          >
            {kategoriDb.map((k) => (
              <option key={k.key} value={k.key}>{k.label}</option>
            ))}
          </select>
        </label>
        <Field label="Prosesor (CPU)" value={d.cpu} onChange={(v) => setD({ ...d, cpu: v })} placeholder="Core i7-13650HX" />
        <Field label="RAM" value={d.ram} onChange={(v) => setD({ ...d, ram: v })} placeholder="16GB" />
        <Field label="Penyimpanan" value={d.storage} onChange={(v) => setD({ ...d, storage: v })} placeholder="512GB SSD" />
        <Field label="GPU" value={d.gpu} onChange={(v) => setD({ ...d, gpu: v })} placeholder="RTX 4060" />
        <Field label="Layar" value={d.screen} onChange={(v) => setD({ ...d, screen: v })} placeholder="16 inch" />
        <label className="block">
          <span className="text-xs text-[#9C9C9C]">Harga (Rp)</span>
          <input
            type="number"
            min={0}
            value={d.price || ''}
            onChange={(e) => setD({ ...d, price: parseInt(e.target.value, 10) || 0 })}
            placeholder="12500000"
            className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 tabular-nums"
          />
        </label>
        <Field span label="Kondisi / Minus" value={d.minus} onChange={(v) => setD({ ...d, minus: v })} placeholder="misal: baret halus di lid atas, baterai 92%" />

        {/* upload foto + galeri */}
        <div className="sm:col-span-2">
          <p className="text-xs text-[#9C9C9C] mb-2">Foto unit</p>
          <div className="flex items-center gap-3">
            <img src={d.image} alt="Foto unit" className="h-16 w-24 rounded-lg border border-white/10 object-cover bg-black/40" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="btn-outline inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm text-[#EDEDED] disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {uploading ? 'Mengunggah...' : 'Upload Foto'}
            </button>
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
          </div>
          <div className="mt-2.5 grid grid-cols-6 gap-2">
            {LOCAL_IMAGES.map((img) => (
              <button
                key={img}
                type="button"
                onClick={() => setD({ ...d, image: img })}
                className={`rounded-lg overflow-hidden border-2 transition-colors cursor-pointer ${
                  d.image === img ? 'border-[#C9A96E]' : 'border-transparent hover:border-white/20'
                }`}
                aria-label={`Pilih galeri ${img}`}
              >
                <img src={img} alt="" width={80} height={60} loading="lazy" className="w-full aspect-[4/3] object-cover" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-2 border-t border-white/8 pt-4">
        <button type="button" onClick={onClose} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">
          Batal
        </button>
        <button type="button" onClick={simpan} disabled={saving || uploading} className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-60 inline-flex items-center gap-2">
          <Check className="h-4 w-4" aria-hidden="true" />
          {saving ? 'Menyimpan...' : 'Simpan ke Katalog'}
        </button>
      </div>
    </Overlay>
  )
}

function Field({
  label, value, onChange, span, placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  span?: boolean
  placeholder?: string
}) {
  return (
    <label className={`block ${span ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#5c5c5c]"
      />
    </label>
  )
}

/* ===================== impor teks massal ===================== */

function ModalTeks({
  onClose, memproses, onProses,
}: {
  onClose: () => void
  memproses: boolean
  onProses: (file: File | null, teks: string) => void
}) {
  const [teks, setTeks] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <Overlay onClose={onClose} className="max-w-2xl">
      <HeaderModal
        judul="Impor Teks Massal / Dokumen"
        sub="Tempel daftar stok, atau unggah .txt / .pdf"
        teksInfo={[
          'Tempel banyak daftar stok sekaligus — satu unit per baris, contoh: "ASUS ROG Strix G16 Core i7 RTX 4060 16GB 512GB SSD Rp 18.500.000 minus baret halus".',
          'File .txt berisi daftar stok, atau .pdf berisi daftar stok berupa teks (bukan hasil scan foto).',
          'Baris yang tidak terbaca sebagai unit otomatis masuk panel Teks / Chat Diabaikan untuk diperiksa.',
        ]}
        onClose={onClose}
      />

      <textarea
        value={teks}
        onChange={(e) => setTeks(e.target.value)}
        rows={9}
        placeholder={'ASUS ROG Strix G16 Core i7-13650HX RTX 4060 16GB 512GB SSD 16 inch Rp 18.500.000 minus baret halus\nLenovo Legion 5 Ryzen 7 RTX 4060 16GB 1TB SSD 15.6 inch 13 juta\nAcer Nitro V15 Core i5 RTX 3050 16GB 512GB SSD Rp 10.750.000'}
        className="mt-4 w-full resize-none rounded-xl bg-white/[0.04] hairline px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-[#C9A96E]/50 placeholder:text-[#5c5c5c]"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={memproses}
          className="btn-outline inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm text-[#EDEDED] disabled:opacity-60"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Unggah .txt / .pdf
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onProses(f, '')
            e.target.value = ''
          }}
        />
        <span className="text-[11px] text-[#6f6f6f]">atau tempel teks di atas lalu proses</span>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => onProses(null, teks)}
          disabled={memproses || teks.trim().length < 10}
          className="btn-gold h-10 cursor-pointer rounded-xl px-5 text-sm disabled:opacity-60"
        >
          {memproses ? 'Memproses...' : 'Proses Teks'}
        </button>
      </div>
    </Overlay>
  )
}

/* ===================== konfirmasi dua kolom ===================== */

function KonfirmasiDuaKolom({
  kandidat, diabaikan, menyimpan, setKandidat, onBatal, onSimpan,
}: {
  kandidat: Kandidat[]
  diabaikan: string[]
  menyimpan: boolean
  setKandidat: (v: Kandidat[]) => void
  onBatal: () => void
  onSimpan: () => void
}) {
  const kategoriStore = useApp((s) => s.categories)
  const kategoriDb = kategoriStore.length
    ? kategoriStore
    : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label }))
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [draft, setDraft] = useState<Kandidat | null>(null)

  const hapus = (i: number) => {
    setKandidat(kandidat.filter((_, x) => x !== i))
    if (editIdx === i) setEditIdx(null)
  }

  const mulaiEdit = (i: number) => {
    setEditIdx(i)
    setDraft({ ...kandidat[i] })
  }

  const simpanEdit = () => {
    if (editIdx === null || !draft) return
    setKandidat(kandidat.map((k, x) => (x === editIdx ? draft : k)))
    setEditIdx(null)
    setDraft(null)
    toast.success('Perubahan kartu tersimpan')
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-md" role="dialog" aria-modal="true">
      <div className="mx-auto flex h-full max-w-[1500px] flex-col p-3 md:p-5">
        {/* header */}
        <div className="flex flex-wrap items-center gap-3 pb-3">
          <h2 className="font-display text-lg font-bold text-[#F5F5F5] md:text-xl">Konfirmasi Impor Katalog</h2>
          <span className="rounded-full border border-[#30a46c]/40 bg-[#30a46c]/10 px-3 py-1 text-xs text-[#63d492]">
            {kandidat.length} unit valid
          </span>
          <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs text-[#9C9C9C]">
            {diabaikan.length} baris diabaikan
          </span>
          <div className="flex-1" />
          <button
            type="button"
            onClick={onBatal}
            aria-label="Tutup"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-[#8A8A8A] hover:bg-white/8 hover:text-[#F5F5F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* dua kolom */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
          {/* KIRI — teks / chat diabaikan (virtualized) */}
          <div className="order-2 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0E0E0E]/95 lg:order-1">
            <p className="border-b border-white/8 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#8A8A8A]">
              Teks / Chat Diabaikan <span className="normal-case tracking-normal">({diabaikan.length} baris)</span>
            </p>
            {diabaikan.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[#6f6f6f]">Semua baris terbaca sebagai unit — tidak ada yang diabaikan.</p>
            ) : (
              <DaftarVirtual items={diabaikan} />
            )}
          </div>

          {/* KANAN — produk valid (panel hijau) */}
          <div className="order-1 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#30a46c]/35 bg-[#0D1512]/95 lg:order-2">
            <p className="border-b border-[#30a46c]/25 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#63d492]">
              Produk Terdeteksi Valid <span className="normal-case tracking-normal">({kandidat.length} unit)</span>
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2.5">
              {kandidat.length === 0 && <p className="px-1 py-6 text-sm text-[#6f6f6f]">Semua kartu dibatalkan.</p>}
              {kandidat.map((k, i) => (
                <div key={i} className="rounded-xl border border-[#30a46c]/20 bg-[#0F1A15] p-3">
                  {editIdx === i && draft ? (
                    /* ---- edit cepat ---- */
                    <div className="grid gap-2 sm:grid-cols-2">
                      <MiniField label="Nama" value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} span />
                      <MiniField label="Merek" value={draft.brand} onChange={(v) => setDraft({ ...draft, brand: v })} />
                      <label className="block">
                        <span className="text-[10px] text-[#9C9C9C]">Kategori</span>
                        <select
                          value={draft.category}
                          onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                          className="mt-1 w-full h-9 rounded-lg bg-white/[0.05] border border-white/10 px-2.5 text-sm outline-none cursor-pointer"
                        >
                          {kategoriDb.map((k2) => (
                            <option key={k2.key} value={k2.key}>{k2.label}</option>
                          ))}
                        </select>
                      </label>
                      <MiniField label="Harga (Rp)" value={String(draft.price || '')} angka onChange={(v) => setDraft({ ...draft, price: parseInt(v, 10) || 0 })} />
                      <MiniField label="CPU" value={draft.cpu} onChange={(v) => setDraft({ ...draft, cpu: v })} />
                      <MiniField label="RAM" value={draft.ram} onChange={(v) => setDraft({ ...draft, ram: v })} />
                      <MiniField label="Penyimpanan" value={draft.storage} onChange={(v) => setDraft({ ...draft, storage: v })} />
                      <MiniField label="GPU" value={draft.gpu} onChange={(v) => setDraft({ ...draft, gpu: v })} />
                      <MiniField label="Layar" value={draft.screen} onChange={(v) => setDraft({ ...draft, screen: v })} />
                      <MiniField label="Minus" value={draft.minus} onChange={(v) => setDraft({ ...draft, minus: v })} span />
                      <MiniField
                        label="Deskripsi"
                        value={draft.desc || ''}
                        onChange={(v) => setDraft({ ...draft, desc: v })}
                        span
                      />
                      <div className="flex justify-end gap-2 sm:col-span-2">
                        <button type="button" onClick={() => setEditIdx(null)} className="h-9 px-3 rounded-lg text-xs text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">
                          Batal
                        </button>
                        <button type="button" onClick={simpanEdit} className="btn-gold h-9 cursor-pointer rounded-lg px-4 text-xs inline-flex items-center gap-1.5">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" /> Simpan Kartu
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ---- tampilan kartu ---- */
                    <div className="flex gap-3">
                      {k.image ? (
                        <img src={k.image} alt={k.name} className="h-16 w-24 shrink-0 rounded-lg border border-white/10 object-cover bg-black/40" />
                      ) : (
                        <span className="grid h-16 w-24 shrink-0 place-items-center rounded-lg border border-dashed border-white/15 bg-black/30 text-[#5c5c5c]">
                          <Camera className="h-5 w-5" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#F5F5F5]">{k.name}</p>
                        <p className="mt-0.5 text-[11px] text-[#8A8A8A]">
                          {k.brand} · {[k.cpu, k.ram, k.storage, k.gpu, k.screen].filter((x) => x && x !== '-').join(' · ') || 'spesifikasi belum terbaca'}
                        </p>
                        <p className="mt-1 text-[13px] font-semibold text-[#63d492]">{rupiah(k.price)}</p>
                        {k.minus && (
                          <p className="mt-0.5 truncate text-[11px] text-[#f0a37e]">Minus: {k.minus}</p>
                        )}
                        {(k.desc || k.sumber) && (
                          <p className="mt-1 line-clamp-2 text-[11px] italic text-[#7f8a80]" title={k.desc || k.sumber}>
                            Dari chat: {k.desc || k.sumber}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => mulaiEdit(i)}
                          className="h-8 cursor-pointer rounded-lg border border-white/12 px-2.5 text-[11px] text-[#D9D9D9] hover:border-[#C9A96E]/50 hover:text-[#E8D5AE]"
                        >
                          Edit Cepat
                        </button>
                        <button
                          type="button"
                          onClick={() => hapus(i)}
                          className="h-8 cursor-pointer rounded-lg border border-[#e5484d]/35 px-2.5 text-[11px] text-[#ff8c90] hover:bg-[#e5484d]/10 inline-flex items-center gap-1 justify-center"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" /> Hapus
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="flex flex-wrap items-center gap-3 pt-3">
          <p className="text-xs text-[#8A8A8A]">
            Periksa kartu di panel kanan — hapus unit yang salah, edit yang kurang pas, lalu simpan.
          </p>
          <div className="flex-1" />
          <button type="button" onClick={onBatal} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            onClick={onSimpan}
            disabled={menyimpan || kandidat.length === 0}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#30a46c] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2b9460] disabled:opacity-50"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {menyimpan ? 'Menyimpan...' : `Konfirmasi & Simpan ke Katalog (${kandidat.length})`}
          </button>
        </div>
      </div>
    </div>
  )
}

function MiniField({
  label, value, onChange, span, angka,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  span?: boolean
  angka?: boolean
}) {
  return (
    <label className={`block ${span ? 'sm:col-span-2' : ''}`}>
      <span className="text-[10px] text-[#9C9C9C]">{label}</span>
      <input
        value={value}
        inputMode={angka ? 'numeric' : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full h-9 rounded-lg bg-white/[0.05] border border-white/10 px-2.5 text-sm outline-none focus:border-[#C9A96E]/50"
      />
    </label>
  )
}

/** daftar virtualized: hanya baris terlihat yang dirender, seberat apa pun ukurannya */
function DaftarVirtual({ items }: { items: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [mulai, setMulai] = useState(0)
  const [tinggiView, setTinggiView] = useState(400)
  const TINGGI_BARIS = 24

  const ukur = () => {
    if (ref.current) {
      setTinggiView(ref.current.clientHeight)
      setMulai(Math.max(0, Math.floor(ref.current.scrollTop / TINGGI_BARIS) - 6))
    }
  }

  useEffect(() => {
    ukur()
    window.addEventListener('resize', ukur)
    return () => window.removeEventListener('resize', ukur)
  }, [])

  const akhir = Math.min(items.length, mulai + Math.ceil(tinggiView / TINGGI_BARIS) + 12)
  const irisan = useMemo(() => items.slice(mulai, akhir), [items, mulai, akhir])

  return (
    <div
      ref={ref}
      onScroll={() => {
        const el = ref.current
        if (!el) return
        setMulai(Math.max(0, Math.floor(el.scrollTop / TINGGI_BARIS) - 6))
      }}
      className="min-h-0 flex-1 overflow-y-auto font-mono"
      aria-label="Daftar teks yang diabaikan"
    >
      <div style={{ height: items.length * TINGGI_BARIS, position: 'relative' }}>
        <div style={{ transform: `translateY(${mulai * TINGGI_BARIS})` }}>
          {irisan.map((t, i) => (
            <div
              key={mulai + i}
              style={{ height: TINGGI_BARIS }}
              className="flex items-center gap-2 px-4 text-[11px] text-[#7c7c7c] hover:bg-white/[0.03]"
            >
              <span className="w-10 shrink-0 text-right tabular-nums text-[#4d4d4d]">{mulai + i + 1}</span>
              <span className="truncate">{t}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* jaga tipe Product tetap terpakai bila dibutuhkan pengembangan lanjutan */
export type { Product }
