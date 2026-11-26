/**
 * PARSER STOK LOKAL (heuristik, tanpa layanan luar):
 * - Membaca hasil ekspor chat WhatsApp (.txt) atau daftar stok biasa.
 * - Memisahkan chat ADMIN (daftar unit) dari chat PEMBELI (pertanyaan/reply)
 *   → hanya chat admin yang jadi kandidat produk, sisanya masuk "Teks / Chat Diabaikan".
 * - Mengenali nama/merek, CPU, RAM, penyimpanan, GPU, layar, harga (Rp / jt / juta /
 *   k / rb), dan minus/kondisi unit dari pola tulisan yang umum di tokolaptop.
 */

export type KandidatProduk = {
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
  sumber: string
}

type Pesan = { pengirim: string; teks: string }

const BRANDS: [RegExp, string][] = [
  [/asus/i, 'ASUS'], [/rog\b/i, 'ASUS'], [/tuf\b/i, 'ASUS'], [/vivobook|zenbook/i, 'ASUS'],
  [/acer\b|predator|nitro|aspire|swift/i, 'Acer'],
  [/lenovo|legion|thinkpad|ideapad|loq\b|yoga\b/i, 'Lenovo'],
  [/hp\b|omen|pavilion|victus|elitebook|zbook/i, 'HP'],
  [/dell\b|xps\b|vostro|latitude|alienware|inspiron/i, 'Dell'],
  [/msi\b|katana|gf63|bravo|stealth|raider|sword|cyborg|modern\b/i, 'MSI'],
  [/razer|blade\b/i, 'Razer'],
  [/macbook|apple\b|mba\b|mbp\b/i, 'Apple'],
  [/axioo|advan|chuwi|fuji\b|samsung|huawei|honor|lg gram|toshiba|gigabyte|microsoft/i, 'Lainnya'],
]

const RE_GPU = /(rtx\s*\d{3,4}\s*(?:ti|super)?)|(gtx\s*\d{3,4}\s*(?:ti)?)|(mx\s*\d{3})|(arc\s*[a-z]?\d*?)|(radeon\s*(?:rx)?\s*\w{3,8})|(iris\s*xe)/i
const RE_CPU =
  /((?:intel\s*)?core\s*(?:ultra\s*[579]|i[3579])\s*[-]?\s*\d{3,5}\s*[A-Z]{0,4})|((?:amd\s*)?ryzen\s*(?:ai\s*)?[3579]\s*(?:pro\s*)?\d{3,5}\s*[A-Z]{0,4})|(apple\s*(?:m[1234]\s*(?:pro|max|ultra)?)|m[1234]\s*(?:pro|max))/i
const RE_RAM = /(?:ram\s*)?(\d{1,3})\s*gb\s*(?:ram|ddr[4-5x]?|lpddr[45x]?)/i
const RE_GB_UMUM = /(\d{1,3})\s*gb(?!\s*(?:ssd|nvme|hdd|disk))/gi
const RE_STORAGE = /(\d{1,4})\s*(gb|tb)\s*(ssd|nvme|hdd|disk)/i
const RE_SCREEN = /(\d{2}(?:[.,]\d)?)\s*(?:inch|inc|''|")/i

// ---------------- pesan WA ----------------
const RE_BARIS_WA =
  /^\u200e?\[?(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})[,.]?\s+(\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s*[ap]\.?m\.?)?)\]?\s*[-\u2013]?\s*([^:]{1,60}?):\s?/m

function pecahPesanWA(teks: string): Pesan[] {
  const baris = teks.split(/\r?\n/)
  const pesan: Pesan[] = []
  let aktif: Pesan | null = null
  for (const b of baris) {
    const m = b.match(RE_BARIS_WA)
    if (m) {
      if (aktif) pesan.push(aktif)
      aktif = { pengirim: m[3].trim(), teks: b.slice(m[0].length).trim() }
    } else if (aktif && b.trim()) {
      aktif.teks += ' ' + b.trim()
    }
  }
  if (aktif) pesan.push(aktif)
  return pesan.filter((p) => p.teks && !/dilindungi enkripsi|end-to-end encrypted|changed their|musnid|created group/i.test(p.teks))
}

function pesanWA(kah: string): boolean {
  const reGlobal = new RegExp(RE_BARIS_WA.source, 'gm')
  return (kah.match(reGlobal) || []).length >= 3
}

// ---------------- klasifikasi ----------------
const SINYAL_PEMBELI =
  /(berapa|masih ada|ready\?|masih\?|ready nggak|available|bisa cod|cod\b|nego|minat|ga?s min|bang|bro\b|gan\b|lokasi mana|lokasinya|alamat|bisa kirim|kirim ke|respon|dikit lagi|terakhir|akhir banget|paling|rekomendasi|saran|boleh|bisa tukar|trade|bocor|warung|jam berapa|buka)/i
const SINYAL_ADMIN = /(admin|owner|toko|cs\b|sales|store|glm)/i
const SINYAL_SOPAN_TANPA_UNIT = /(terima kasih|thanks|makasih|silakan ditonton|bahagia|selamat|mohon|mohon maaf|ditunggu|oke|siap|noted|list\b|stok ready hari)/i

function kayakPembeli(p: Pesan): boolean {
  if (SINYAL_PEMBELI.test(p.teks) && !/\brp|juta|jt\b|kondisi|minus/i.test(p.teks.split('?')[0])) return true
  if (p.teks.includes('?') && p.teks.length < 120 && !RE_HARGA_MENTAH.test(p.teks)) return true
  return false
}

function kayakAdmin(p: Pesan): boolean {
  if (SINYAL_ADMIN.test(p.pengirim)) return true
  return RE_HARGA_MENTAH.test(p.teks) && (BRANDS.some(([re]) => re.test(p.teks)) || RE_GPU.test(p.teks) || !!RE_CPU.test(p.teks))
}

// ---------------- harga ----------------
const RE_HARGA_MENTAH = /\brp\s*[\d.,]+\s*(?:juta|jt|ribu|rb|k)?|(\d{1,3}(?:[.,]\d{1,2})?)\s*(juta|jt)|\b\d{1,4}(?:[.,]\d{3})+\b|\b\d{1,4}\s*(?:ribu|rb|k)\b/i

function parseHarga(teks: string): number {
  const bersih = teks.replace(/\u00a0/g, ' ')
  // 1) Rp 12.500.000 / Rp 12,500,000
  let m = bersih.match(/rp\s*([\d.,]+)/i)
  if (m) {
    const n = normalisasiAngka(m[1])
    if (n >= 100_000) return n
    // "Rp 12,5" → juta tercantum setelahnya
    const juta = bersih.match(/rp\s*([\d.,]+)\s*(juta|jt|ribu|rb|k)/i)
    if (juta) return hargaSkala(parseFloat(juta[1].replace(',', '.')), juta[2].toLowerCase())
  }
  // 2) 12,5 juta / 12.5jt / 12 juta
  m = bersih.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(juta|jt)/i)
  if (m) return hargaSkala(parseFloat(m[1].replace(',', '.')), m[2].toLowerCase())
  // 3) 12.500.000 / 12,500,000 (tanpa rp)
  m = bersih.match(/\b(\d{1,3}(?:[.,]\d{3})+)\b/)
  if (m) {
    const n = normalisasiAngka(m[1])
    if (n >= 500_000 && n <= 200_000_000) return n
  }
  // 4) 8500k / 8.5rb / 750 ribu
  m = bersih.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(ribu|rb|k)\b/i)
  if (m) return hargaSkala(parseFloat(m[1].replace(',', '.')), m[2].toLowerCase())
  return 0
}

function hargaSkala(n: number, satuan: string): number {
  if (satuan.startsWith('ju') || satuan === 'jt') return Math.round(n * 1_000_000)
  return Math.round(n * 1000)
}

function normalisasiAngka(s: string): number {
  // 12.500.000 (titik ribuan) atau 12,500,000 (koma ribuan)
  const komaDesimal = /,\d{1,2}$/.test(s) && !/\.\d{3}$/.test(s)
  if (komaDesimal) return Math.round(parseFloat(s.replace(/\./g, '').replace(',', '.')))
  return parseInt(s.replace(/[.,]/g, ''), 10) || 0
}

// ---------------- ekstrak unit ----------------
function potongNama(teks: string): string {
  /* PATCHED_FULL_MODEL */
  const baris = teks.split(/\r?\n/).map(b => b.trim()).filter(Boolean);
  for (const b of baris) {
    let bersih = b
      .replace(/^[-*•#>\d.)\s]+/, "")
      .replace(/\b(?:rp\.?\s*)?\d+[.,\d]*\s*(?:juta|jt|ribu|rb|k)\b.*/i, "")
      .replace(/[,|\-–—]\s*(?:bisa\s*nego|nego|bergaransi|garansi|mulus|minus|fullset|unit\s*only|charger|ori|original|second|bekas|baru).*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (bersih.length >= 4 && !/^(?:spek|spesifikasi|ram|ssd|hdd|vga|gpu|layar|screen|harga|minus|kelengkapan|kondisi)\b/i.test(bersih)) {
      return bersih.slice(0, 80);
    }
  }
  return "";
}
function _potongNamaLama(teks: string): string {
  // potong sebelum kata harga/spesifikasi/minus
  const batas = teks.search(
    /(\brp\b|\d+\s*(juta|jt|ribu|rb|k)\b|core\s*(i|ultra)|ryzen|rtx|gtx|\d+\s*gb|\d+\s*ssd|ssd\b|minus|kondisi|\d{2}\s*(inch|inc|")|layar|baterai|gw|gua|saya|ready|stok)/i
  )
  const kasar = (batas > 0 ? teks.slice(0, batas) : teks)
    .replace(/[;:,|]+.*$/, '')
    .replace(/[-\u2013\u2014\s]+$/, '')
    .replace(/^\s*[-\u2013\u2014]\s*/, '')
    .trim()
  const kata = kasar.split(/\s+/).filter((k) => k && !/^[-–—]+$/.test(k)).slice(0, 6)
  return kata.join(' ').replace(/[()]/g, '').trim()
}

function cariMinus(teks: string): string {
  const m = teks.match(/minus\s*[:\-–]?\s*([^;]+)(?=\;|$)/i)
  if (m) return bersihMinus(m[1])
  const k = teks.match(/kondisi\s*[:\-–]?\s*([^;.]+)/i)
  if (k && !/mulus|bagus|baik\b|99%|95%/i.test(k[1])) return bersihMinus(k[1])
  const frag = teks.split(/[;]|(?:\s-\s)/).find((f) => /minus|baret|baret halus|ngelotok|los|baterai (lemah|drop|awet)|keyboard (rusak|kurang)|hilang (charger|adapter)|dents|pen\b|second|bekas/i.test(f))
  if (frag) return bersihMinus(frag)
  return ''
}

function bersihMinus(s: string): string {
  return s
    .replace(/^\s*(?:minus|kondisi)\s*[:\-–]?\s*/i, '')
    .replace(/[\w\-]+\.(?:jpe?g|png|webp)\b.*$/i, '') // buang nama file media yang ikut kejaring
    .replace(/\(file attached\)/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*rp[\d.,]+.*$/i, '')
    .trim()
    .slice(0, 220)
}

function tebakKategori(t: string, brand: string, gpu: string): string {
  if (/macbook/i.test(t)) return 'desain'
  if (/desain|editing|render|color|content/i.test(t)) return 'desain'
  if (/ultrabook|tipis|slim|kerja|kantor|office|meeting|kuliah/i.test(t) && !gpu) return 'kantor'
  if (/swift|zenbook|xps|thinkpad|yoga|gram/i.test(t) && !gpu) return 'ultrabook'
  if (gpu) return 'gaming'
  if (brand === 'Apple') return 'desain'
  return /core\s*i3|ryzen\s*3/i.test(t) ? 'kantor' : 'gaming'
}

function kapitalBrand(brand: string): string {
  const peta: Record<string, string> = {
    asus: 'ASUS', acer: 'Acer', lenovo: 'Lenovo', hp: 'HP', dell: 'Dell', msi: 'MSI',
    razer: 'Razer', apple: 'Apple', lainnya: 'Lainnya',
  }
  return peta[brand.toLowerCase()] || brand
}

function ekstrakUnit(teks: string): Omit<KandidatProduk, 'image' | 'sumber'> | null {
  const harga = parseHarga(teks)
  if (!harga || harga < 500_000 || harga > 150_000_000) return null

  let brand = ''
  for (const [re, nama] of BRANDS) {
    if (re.test(teks)) {
      brand = nama
      break
    }
  }

  const cpu = (teks.match(RE_CPU)?.[0] || '').replace(/\s+/g, ' ').trim()
  const gpu = (teks.match(RE_GPU)?.[0] || '').replace(/\s+/g, ' ').trim()
  const ramM = teks.match(RE_RAM)
  let ram = ramM ? `${ramM[1]}GB` : (teks.match(/ram\s*(\d{1,3})\s*gb/i)?.[1] ? `${teks.match(/ram\s*(\d{1,3})\s*gb/i)![1]}GB` : '')
  if (!ram) {
    // fallback: angka GB pertama yang bukan penyimpanan/layar (misal "16GB 512GB SSD")
    for (const m of teks.matchAll(RE_GB_UMUM)) {
      const n = parseInt(m[1], 10)
      if (n >= 2 && n <= 128 && !/inch|inc/i.test(teks.slice(m.index!, m.index! + 14))) {
        ram = `${n}GB`
        break
      }
    }
  }
  const stM = teks.match(RE_STORAGE)
  const storage = stM ? `${stM[1]}${stM[2].toUpperCase()} ${stM[3].toUpperCase()}` : ''
  const scM = teks.match(RE_SCREEN)
  const screen = scM ? `${scM[1].replace(',', '.')} inch` : ''
  const minus = cariMinus(teks)

  const nama = potongNama(teks)
  if (!nama || nama.length < 3) return null

  // buang sisa harga yang nempel di nama
  const name = nama.replace(/\brp\b.*$|\d+\s*(juta|jt|ribu|rb|k)\b.*$/i, '').trim() || nama
  const punyaIdentitas = brand || cpu || gpu || /rog|tuf|legion|nitro|predator|victus|katana|thinkpad|macbook|vivobook|ideapad|aspire|xps/i.test(name)

  return {
    name: name.slice(0, 80),
    brand: kapitalBrand(brand || name.split(' ')[0]),
    category: tebakKategori(teks, brand, gpu),
    cpu: cpu || '-',
    ram: ram || '-',
    storage: storage || '-',
    gpu: gpu || '-',
    screen: screen || '-',
    price: harga,
    minus: minus || '',
  }
}

// ---------------- pintu utama ----------------
export function parseStok(teksMentah: string, fotoMap?: Map<string, string>): { produk: KandidatProduk[]; diabaikan: string[] } {
  const teks = teksMentah.replace(/\u200e/g, '').trim()
  if (!teks) return { produk: [], diabaikan: [] }
  const hasil: KandidatProduk[] = []
  const diabaikan: string[] = []

  if (pesanWA(teks)) {
    const pesanList = pecahPesanWA(teks)
    const fotoAntri: string[] = []
    const kandidatList: KandidatProduk[] = []

    for (const p of pesanList) {
      // pesan foto murni (hanya nama file + "(file attached)") → antrean foto admin
      const namaFileFoto = p.teks.match(/([\w\-]+\.(?:jpe?g|png|webp))/i)?.[1]
      const sisaTeks = p.teks
        .replace(/[\w\-]+\.(?:jpe?g|png|webp)/gi, '')
        .replace(/\(file attached\)|<attached[^>]*>/gi, '')
        .replace(/\s/g, '').length
      const adalahFoto = !!namaFileFoto && sisaTeks < 6
      if (adalahFoto && kayakAdmin(p)) {
        const url = fotoMap?.get(namaFileFoto!.toLowerCase())
        if (url) fotoAntri.push(url)
        continue
      }

      if (kayakPembeli(p)) {
        diabaikan.push(`${p.pengirim}: ${p.teks}`)
        continue
      }

      const unit = ekstrakUnit(p.teks)
      if (unit && !SINYAL_SOPAN_TANPA_UNIT.test(p.teks.slice(0, 40))) {
        const urlFoto = (namaFileFoto && fotoMap?.get(namaFileFoto.toLowerCase())) || ''
        kandidatList.push({ ...unit, image: urlFoto, sumber: p.teks })
        // foto yang menempel di pesan admin dipakai, kalau pesan sebelumnya antre foto → lepas satu
        if (!urlFoto && fotoAntri.length) {
          kandidatList[kandidatList.length - 1].image = fotoAntri.shift()!
        }
      } else {
        diabaikan.push(`${p.pengirim}: ${p.teks}`)
      }
    }

    // sisa foto admin belum kepakai → berikan berurutan ke unit tanpa foto
    for (const u of kandidatList) {
      if (!u.image && fotoAntri.length) u.image = fotoAntri.shift()!
    }
    hasil.push(...kandidatList)
  } else {
    // daftar stok biasa: per baris
    for (const baris of teks.split(/\r?\n/)) {
      const b = baris.trim()
      if (!b) continue
      if (b.length < 6 || /^\W+$/.test(b)) {
        diabaikan.push(b)
        continue
      }
      const unit = ekstrakUnit(b)
      if (unit && !SINYAL_SOPAN_TANPA_UNIT.test(b.slice(0, 40))) hasil.push({ ...unit, image: '', sumber: b })
      else diabaikan.push(b)
    }
  }

  return { produk: hasil.slice(0, 500), diabaikan: diabaikan.slice(0, 60_000) }
}
