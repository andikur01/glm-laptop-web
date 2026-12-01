import { db } from '@/lib/db'
import { encryptSecret, decryptSecret } from '@/lib/pin'
import { emitRealtime } from '@/lib/realtime'
import fs from 'fs/promises'
import path from 'path'

/**
 * Integrasi dua arah dengan repo GitHub `andikur01/bot-auto-fb` (branch main)
 * lewat GitHub REST API. Semua sinkronisasi jalan di server (token tidak pernah
 * dikirim ke browser — tersimpan terenkripsi AES-256-GCM di database).
 *
 * File di repo:
 * - stok.json          → daftar laptop dari katalog web (sumber posting bot)
 * - jadwal.json        → jadwal auto-post acak anti-ban (bisa diubah dari web)
 * - riwayat_post.json  → hasil posting bot (dibaca web untuk notifikasi "Berhasil Post")
 * - images/            → foto unit yang diunggah dari web
 */

const GH_SETTING_KEY = 'github'
export const GH_REPO_DEFAULT = 'andikur01/bot-auto-fb'
export const GH_BRANCH_DEFAULT = 'main'
const API = 'https://api.github.com'
const WIB_MS = 7 * 60 * 60 * 1000



export type GhConfig = { repo: string; branch: string; token: string }
export type StokItem = {
  id: string
  merek: string
  spek: string
  harga: string
  minus: string
  foto: string
  status_fb: string
  waktu_post_fb: string
}
export type RiwayatEntri = {
  id?: string | number
  waktu?: string
  unit_id?: string
  merek?: string
  judul_post?: string
  harga?: string | number
  status?: string
  jadwal_berikutnya?: string
}

type ProdukMinim = {
  id: string
  code: string
  name: string
  cpu: string
  ram: string
  gpu: string
  storage: string
  screen: string
  price: number
  minus: string
  image: string
  fbStatus?: string | null
  fbPostedAt?: string | null
}

/** ---- KONFIGURASI (key 'github' di tabel Setting — tidak pernah ikut getSettings publik) ---- */
export async function getGhConfig(): Promise<GhConfig | null> {
  const row = await db.setting.findUnique({ where: { key: GH_SETTING_KEY } })
  let token = ''
  let repo = GH_REPO_DEFAULT
  let branch = GH_BRANCH_DEFAULT
  if (row) {
    try {
      const parsed = JSON.parse(row.value) as { repo?: string; branch?: string; tokenEnc?: string }
      repo = parsed.repo || GH_REPO_DEFAULT
      branch = parsed.branch || GH_BRANCH_DEFAULT
      if (parsed.tokenEnc) token = decryptSecret(parsed.tokenEnc) || ''
    } catch {
      // nilai korup → pakai default
    }
  }
  if (!token) token = process.env.GITHUB_TOKEN || ''
  if (!token) return null
  return { repo, branch, token }
}

export async function saveGhConfig(patch: { repo?: string; branch?: string; token?: string }): Promise<void> {
  const current = await getGhConfig()
  const repo = (patch.repo || current?.repo || GH_REPO_DEFAULT).trim()
  const branch = (patch.branch || current?.branch || GH_BRANCH_DEFAULT).trim()
  const token = (patch.token || '').trim() || current?.token || ''
  const value = JSON.stringify({ repo, branch, tokenEnc: token ? encryptSecret(token) : '' })
  await db.setting.upsert({ where: { key: GH_SETTING_KEY }, update: { value }, create: { key: GH_SETTING_KEY, value } })
}

/** ---- REST API dasar ---- */
function ghHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'glm-laptop-store',
  }
}

/** Baca file dari repo — sha null & text null kalau file belum ada (404). */
export async function ghGet(cfg: GhConfig, filePath: string): Promise<{ sha: string | null; text: string | null }> {
  const res = await fetch(`${API}/repos/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`, {
    headers: ghHeaders(cfg.token),
    cache: 'no-store',
  })
  if (res.status === 404) return { sha: null, text: null }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(`GitHub ${res.status}: ${err.message || res.statusText}`)
  }
  const data = (await res.json()) as { sha: string; content: string; encoding: string }
  const text = data.encoding === 'base64' ? Buffer.from(data.content, 'base64').toString('utf-8') : data.content
  return { sha: data.sha, text }
}

/** Tulis/buat file (commit) — data string (utf-8) atau Buffer (biner/foto). */
export async function ghPut(cfg: GhConfig, filePath: string, data: string | Buffer, message: string, sha?: string | null): Promise<{ commit: string }> {
  const body = {
    message,
    content: (typeof data === 'string' ? Buffer.from(data, 'utf-8') : data).toString('base64'),
    branch: cfg.branch,
    ...(sha ? { sha } : {}),
  }
  const res = await fetch(`${API}/repos/${cfg.repo}/contents/${filePath}`, {
    method: 'PUT',
    headers: ghHeaders(cfg.token),
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(`GitHub ${res.status}: ${err.message || res.statusText}`)
  }
  const out = (await res.json()) as { commit: { sha: string } }
  return { commit: out.commit.sha }
}

/** Pemicu BOT LOKAL (tanpa GitHub Actions): tulis jadwal.json dengan jadwal_berikutnya =
 * WAKTU SEKARANG (WIB) + aktif true — bot yang memantau jadwal.json tiap 2 menit langsung posting. */
export async function picuJadwalSekarang(cfg?: GhConfig): Promise<{ ok: boolean; jadwal: Jadwal }> {
  const c = cfg || (await getGhConfig())
  if (!c) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  const { sha, text } = await ghGet(c, 'jadwal.json')
  const lama =
    (text ? safeParseObj<Jadwal>(text) : null) ||
    ({ aktif: true, jam_dasar: (input.jam_dasar?.length ? input.jam_dasar : input.times?.length ? input.times : ['05:00', '06:30', '19:30']).map((j) => String(j).replace('.', ':')), '14:00', '19:30'], jadwal_berikutnya: hitungJadwalBerikutnyaWIB(input.jam_dasar ?? ['05:00', '06:30', '19:30']), terakhir_diubah: '' } as Jadwal)
  const jadwal: Jadwal = {
    aktif: true,
    jam_dasar: lama.jam_dasar?.length ? lama.jam_dasar : ['05:00', '14:00', '19:30'],
    jadwal_berikutnya: fmtWib(Date.now() + WIB_MS),
    terakhir_diubah: fmtWib(Date.now() + WIB_MS, true),
  }
  await ghPut(c, 'jadwal.json', JSON.stringify(jadwal, null, 2), `Pemicu bot lokal — posting sekarang (${jadwal.jadwal_berikutnya} WIB)`, sha)
  return { ok: true, jadwal }
}

/** Info repo untuk tombol "Uji Koneksi". */
export async function ghRepoInfo(cfg: GhConfig): Promise<{ ok: boolean; pesan: string; repo?: string }> {
  const res = await fetch(`${API}/repos/${cfg.repo}`, { headers: ghHeaders(cfg.token), cache: 'no-store' })
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string }
    return { ok: false, pesan: err.message || `HTTP ${res.status}` }
  }
  const d = (await res.json()) as { full_name: string; permissions?: Record<string, boolean> }
  const bisaPush = d.permissions?.push ? 'push OK' : 'TANPA izin push!'
  return { ok: true, pesan: `Terhubung ke ${d.full_name} (branch ${cfg.branch}, ${bisaPush})`, repo: d.full_name }
}

/** ---- DATA STOK ---- */
export function stokDariProduk(p: ProdukMinim, foto: string): StokItem {
  return {
    id: p.id,
    merek: p.name,
    spek: `CPU ${p.cpu}, RAM ${p.ram}, GPU ${p.gpu}, Storage ${p.storage}, Layar ${p.screen}`,
    harga: String(p.price),
    minus: p.minus || 'Normal siap pakai',
    foto,
    status_fb: p.fbStatus === 'sudah' ? 'sudah' : 'belum',
    waktu_post_fb: p.fbPostedAt || '',
  }
}

// cache foto yang sudah diunggah dalam proses ini → tidak upload ulang tiap sinkron
const fotoTerkirim = new Map<string, string>()

/** Foto produk → path di repo bot: URL http diteruskan; file lokal/base64 diunggah ke images/. */
async function fotoProduk(cfg: GhConfig, p: ProdukMinim): Promise<string> {
  const img = (p.image || '').trim()
  if (!img) return ''
  if (img.startsWith('http')) return img
  if (fotoTerkirim.has(img)) return fotoTerkirim.get(img) as string
  try {
    let bytes: Buffer
    let nama: string
    if (img.startsWith('data:')) {
      const koma = img.indexOf(',')
      bytes = Buffer.from(img.slice(koma + 1), 'base64')
      const ext = /image\/(\w+)/.exec(img.slice(0, koma))?.[1] || 'jpg'
      nama = `${p.code || p.id}.${ext === 'jpeg' ? 'jpg' : ext}`
    } else {
      const rel = img.startsWith('/') ? img.slice(1) : img
      bytes = await fs.readFile(path.join(process.cwd(), 'public', rel))
      nama = path.basename(rel)
    }
    if (!bytes.length) return img
    const target = `images/${nama}`
    const ada = await ghGet(cfg, target).catch(() => ({ sha: null as string | null, text: null }))
    if (!ada.sha || img.startsWith('data:')) {
      // belum ada di repo → buat; foto base64 → upload ulang (admin bisa mengganti foto)
      await ghPut(cfg, target, bytes, `Upload foto unit ${p.code || nama} dari web katalog`, ada.sha)
    }
    fotoTerkirim.set(img, target)
    return target
  } catch {
    return img // gagal baca/upload → kirim apa adanya (bot punya fallback)
  }
}

function parseJsonAman(text: string | null): unknown[] | null {
  if (!text) return null
  try {
    const d = JSON.parse(text)
    return Array.isArray(d) ? d : null
  } catch {
    return null
  }
}

async function tulisStok(cfg: GhConfig, stok: StokItem[]): Promise<{ commit: string }> {
  const { sha } = await ghGet(cfg, 'stok.json')
  return ghPut(cfg, 'stok.json', JSON.stringify(stok, null, 2), `Sinkron stok web: ${stok.length} unit (${new Date().toISOString().slice(0, 16)})`, sha)
}

/** SINKRONKAN STOK SEKARANG — seluruh katalog web → stok.json (+ upload foto).
 *  Unit dengan stok 0 (semua unit fisiknya sudah laku) TIDAK ikut — bot tidak akan
 *  mem-posting ulang laptop yang sudah laku/habis. */
export async function syncSemuaStok(): Promise<{ jumlah: number }> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  const produk = await db.product.findMany({ orderBy: { createdAt: 'asc' } })
  const stok: StokItem[] = []
  for (const p of produk) {
    if (p.stock <= 0) continue // habis terjual → jangan ikut daftar bot
    const foto = await fotoProduk(cfg, p)
    stok.push(stokDariProduk(p, foto))
  }
  await tulisStok(cfg, stok)
  return { jumlah: stok.length }
}

/** SETELAH UNIT LAKU — perbarui stok.json satu produk:
 *  stok habis (0) → entri DIHAPUS agar bot tidak mem-posting ulang unit yang sudah laku;
 *  masih ada sisa → entri diperbarui apa adanya. Gagal sinkron tidak memblokir penjualan. */
export async function syncStokSetelahLaku(product: {
  id: string
  code: string
  name: string
  cpu: string
  ram: string
  gpu: string
  storage: string
  screen: string
  price: number
  minus: string
  image: string
  fbStatus: string
  fbPostedAt: string | null
  stock: number
}): Promise<{ synced: boolean; dihapus: boolean }> {
  const cfg = await getGhConfig()
  if (!cfg) return { synced: false, dihapus: false }
  try {
    const { sha, text } = await ghGet(cfg, 'stok.json')
    const stok = (parseJsonAman(text) as StokItem[]) || []
    if (product.stock <= 0) {
      const sisa = stok.filter((x) => x.id !== product.id)
      if (sisa.length === stok.length) return { synced: false, dihapus: false } // memang tidak ada
      await tulisStok(cfg, sisa)
      return { synced: true, dihapus: true }
    }
    const foto = await fotoProduk(cfg, product)
    const item = stokDariProduk(product, foto)
    await tulisStok(cfg, [item, ...stok.filter((x) => x.id !== product.id)])
    return { synced: true, dihapus: false }
  } catch {
    return { synced: false, dihapus: false }
  }
}

/** Unit BARU ditambahkan di web → update stok.json + PICU autopost.yml seketika. */
export async function syncProdukBaru(p: ProdukMinim): Promise<{ synced: boolean; dispatched: boolean }> {
  const cfg = await getGhConfig()
  if (!cfg) return { synced: false, dispatched: false }
  const foto = await fotoProduk(cfg, p)
  const item = stokDariProduk(p, foto)
  const { sha, text } = await ghGet(cfg, 'stok.json')
  const stok = (parseJsonAman(text) as StokItem[]) || []
  await tulisStok(cfg, [item, ...stok.filter((x) => x.id !== p.id)]) // unit baru di PALING ATAS → bot lokal langsung ambil
  const picu = await picuJadwalSekarang(cfg)
  return { synced: true, dispatched: picu.ok }
}

/** Impor massal → gabung semua unit sekali commit + satu pemicu. */
export async function syncBanyakProduk(list: ProdukMinim[]): Promise<{ synced: boolean; dispatched: boolean; jumlah: number }> {
  const cfg = await getGhConfig()
  if (!cfg || !list.length) return { synced: false, dispatched: false, jumlah: 0 }
  const { sha, text } = await ghGet(cfg, 'stok.json')
  const stok = (parseJsonAman(text) as StokItem[]) || []
  const baru: StokItem[] = []
  for (const p of list) {
    const foto = await fotoProduk(cfg, p)
    baru.push(stokDariProduk(p, foto))
  }
  await tulisStok(cfg, [...baru.reverse(), ...stok.filter((x) => !list.some((p) => p.id === x.id))]) // unit baru di puncak
  const picu = await picuJadwalSekarang(cfg)
  return { synced: true, dispatched: picu.ok, jumlah: list.length }
}

/** Tombol "Posting ke FB Sekarang" pada kartu produk: paksa status "belum", pindahkan unit
 * ke PALING ATAS stok.json, lalu pancing bot lokal via jadwal_berikutnya = sekarang (WIB). */
export async function postUnitSekarang(id: string): Promise<{ ok: boolean; jadwal: Jadwal }> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  const p = await db.product.findUnique({ where: { id } })
  if (!p) throw new Error('Produk tidak ditemukan')
  const foto = await fotoProduk(cfg, p)
  const item: StokItem = { ...stokDariProduk(p, foto), status_fb: 'belum', waktu_post_fb: '' }
  const { sha, text } = await ghGet(cfg, 'stok.json')
  const stok = (parseJsonAman(text) as StokItem[]) || []
  await tulisStok(cfg, [item, ...stok.filter((x) => x.id !== id)])
  const picu = await picuJadwalSekarang(cfg)
  if (p.fbStatus !== 'belum' || p.fbPostedAt) {
    await db.product.update({ where: { id }, data: { fbStatus: 'belum', fbPostedAt: null } })
  }
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return { ok: true, jadwal: picu.jadwal }
}

/** ---- JADWAL ANTI-BAN (jadwal.json) ---- */
export type Jadwal = {
  aktif: boolean
  jam_dasar: string[]
  jadwal_berikutnya: string
  terakhir_diubah: string
}

function fmtWib(ms: number, denganDetik = false): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  const dasar = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
  return denganDetik ? `${dasar}:${p(d.getUTCSeconds())}` : dasar
}

/** Jadwal berikutnya = jam dasar PERSIS (WIB) — pengacakan menit ditangani bot lokal. */
export function hitungJadwalBerikutnya(jamDasar: string[]): Jadwal {
  const nowWib = Date.now() + WIB_MS
  const now = new Date(nowWib)
  const kandidat: number[] = []
  for (const hari of [0, 1]) {
    const d = new Date(nowWib + hari * 24 * 60 * 60 * 1000)
    const y = d.getUTCFullYear()
    const mo = d.getUTCMonth()
    const dd = d.getUTCDate()
    for (const jam of jamDasar) {
      const [hh, mm] = jam.split(':').map((x) => parseInt(x, 10))
      const waktu = Date.UTC(y, mo, dd, hh, mm)
      if (waktu > nowWib + 60 * 1000) kandidat.push(waktu)
    }
  }
  kandidat.sort((a, b) => a - b)
  const berikutnya = kandidat.length ? kandidat[0] : nowWib + 4 * 60 * 60 * 1000
  return {
    aktif: true,
    jam_dasar: jamDasar,
    jadwal_berikutnya: fmtWib(berikutnya),
    terakhir_diubah: fmtWib(now.getTime(), true),
  }
}

export async function simpanJadwal(patch: {
  aktif?: boolean
  enabled?: boolean
  jam_dasar?: string[]
  times?: string[]
  prepare_minutes?: number
  trigger_id?: string
}): Promise<Jadwal> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  const { sha, text } = await ghGet(cfg, 'jadwal.json')
  const lama =
    (text ? safeParseObj<Jadwal>(text) : null) ||
    ({ aktif: true, jam_dasar: ['05:00', '14:00', '19:30'], jadwal_berikutnya: '', terakhir_diubah: '' } as Jadwal)
  const rawList = Array.isArray(patch.jam_dasar) && patch.jam_dasar.length
    ? patch.jam_dasar
    : Array.isArray(patch.times) && patch.times.length
      ? patch.times
      : lama.jam_dasar
  const jamDasar = rawList.map((j) => String(j).replace('.', ':').trim()).filter(Boolean)
  const finalJam = jamDasar.length ? jamDasar : ['05:00', '14:00', '19:30']
  const wibNowStr = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' })
  const [tglWib, jamWibFull] = wibNowStr.split(' ')
  const curHHMM = (jamWibFull || '00:00').slice(0, 5)
  const sortedJam = [...finalJam].sort()
  const slotHariIni = sortedJam.find((j) => j >= curHHMM)
  const besokWib = new Date(Date.now() + 86400000).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).split(' ')[0]
  const nextRunWib = slotHariIni ? `${tglWib} ${slotHariIni}` : `${besokWib} ${sortedJam[0]}`
  const diubahWib = `${tglWib} ${(jamWibFull || '00:00:00').slice(0, 8)}`
  const aktifVal = patch.aktif ?? patch.enabled ?? lama.aktif ?? true
  const jadwal: Jadwal & { enabled?: boolean; times?: string[]; prepare_minutes?: number; trigger_id?: string } = {
    aktif: aktifVal,
    enabled: aktifVal,
    jam_dasar: finalJam,
    times: finalJam,
    prepare_minutes: typeof patch.prepare_minutes === 'number' ? patch.prepare_minutes : 15,
    trigger_id: patch.trigger_id || String(Date.now()),
    jadwal_berikutnya: nextRunWib,
    terakhir_diubah: diubahWib,
  }
  await ghPut(cfg, 'jadwal.json', JSON.stringify(jadwal, null, 2), `Jadwal auto-post diubah dari web (${diubahWib} WIB)`, sha)
  return jadwal
}

export async function bacaJadwal(): Promise<Jadwal | null> {
  const cfg = await getGhConfig()
  if (!cfg) return null
  const { text } = await ghGet(cfg, 'jadwal.json')
  return text ? safeParseObj<Jadwal>(text) : null
}

function safeParseObj<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

/** ---- SINKRON BALIK (GitHub → web): stok.json & gambar images/ dibaca ulang tiap web dibuka/di-refresh ---- */
function parseSpek(spek: string): { cpu: string; ram: string; gpu: string; storage: string; screen: string } {
  const out = { cpu: '-', ram: '-', gpu: '-', storage: '-', screen: '-' }
  for (const bagian of String(spek || '').split(',')) {
    const s = bagian.trim()
    const pasang = (k1: string, k2: string, target: 'cpu' | 'ram' | 'gpu' | 'storage' | 'screen') => {
      const m = new RegExp(`^(${k1}|${k2})\\s*(.+)$`, 'i').exec(s)
      if (m) out[target] = m[2].trim() || '-'
    }
    pasang('CPU', 'Prosesor', 'cpu')
    pasang('RAM', 'Memori', 'ram')
    pasang('GPU', 'Grafis', 'gpu')
    pasang('Storage', 'Penyimpanan', 'storage')
    pasang('Layar', 'Display', 'screen')
  }
  return out
}

/** Unduh gambar dari folder images/ di repo → data URL (repo privat: diambil server via token). */
async function unduhGambarDataUrl(cfg: GhConfig, filePath: string): Promise<string> {
  try {
    const res = await fetch(`${API}/repos/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`, {
      headers: ghHeaders(cfg.token),
      cache: 'no-store',
    })
    if (!res.ok) return ''
    const d = (await res.json()) as { content: string; name: string }
    const tipe = d.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
    return `data:${tipe};base64,${d.content.replace(/\n/g, '')}`
  } catch {
    return ''
  }
}

async function kodeBaru(): Promise<string> {
  const terakhir = await db.product.findFirst({ orderBy: { createdAt: 'desc' }, select: { code: true } })
  const nomor = terakhir ? parseInt(terakhir.code.replace('GLM-', ''), 10) || 0 : 0
  return `GLM-${String(nomor + 1).padStart(3, '0')}`
}

/** Terapkan stok.json ke web: perbarui status fb unit lama + buat unit baru dari GitHub
 * (gambar diunduh dari images/). Isi konten (nama/harga/spesifikasi) tetap milik web —
 * GitHub menjadi sumber status post & unit tambahan. */
async function sinkronStokLokal(cfg: GhConfig, stokGh: StokItem[]): Promise<{ dibuat: number; diperbarui: number }> {
  let dibuat = 0
  let diperbarui = 0
  for (const it of stokGh) {
    if (!it?.id) continue
    const lama = await db.product.findUnique({ where: { id: it.id }, select: { id: true, fbStatus: true, fbPostedAt: true } })
    const status = it.status_fb === 'sudah' ? 'sudah' : 'belum'
    const waktu = it.waktu_post_fb || null
    if (lama) {
      if (lama.fbStatus !== status || lama.fbPostedAt !== waktu) {
        await db.product.update({ where: { id: it.id }, data: { fbStatus: status, fbPostedAt: waktu } })
        diperbarui++
      }
      continue
    }
    const spek = parseSpek(it.spek)
    const foto = it.foto && it.foto.startsWith('images/') ? await unduhGambarDataUrl(cfg, it.foto) : it.foto || ''
    // upsert (bukan create) → dua poll paralel tidak pernah menduplikasi unit tarikan
    await db.product.upsert({
      where: { id: it.id },
      update: { fbStatus: status, fbPostedAt: waktu },
      create: {
        id: it.id,
        code: await kodeBaru(),
        name: it.merek || 'Laptop',
        brand: (it.merek || 'Lainnya').split(' ')[0].slice(0, 40),
        category: 'gaming',
        cpu: spek.cpu,
        ram: spek.ram,
        storage: spek.storage,
        gpu: spek.gpu,
        screen: spek.screen,
        os: null,
        desc: 'Unit tersinkron otomatis dari stok.json GitHub.',
        minus: String(it.minus || '').slice(0, 300),
        price: Math.max(0, parseInt(String(it.harga).replace(/\D/g, ''), 10) || 0),
        stock: 1,
        image: foto || '/laptops/rog.jpg',
        featured: false,
        active: true,
        fbStatus: status,
        fbPostedAt: waktu,
      },
    })
    dibuat++
  }
  return { dibuat, diperbarui }
}

/** Tarik stok.json dari GitHub ke web (tombol "Tarik Stok dari GitHub" + saat dasbor dibuka). */
export async function sinkronDariGithub(): Promise<{ dibuat: number; diperbarui: number }> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  const { text } = await ghGet(cfg, 'stok.json')
  const arr = (parseJsonAman(text) as StokItem[]) || []
  const r = await sinkronStokLokal(cfg, arr)
  if (r.dibuat || r.diperbarui) emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return r
}

/** ---- POLL RIWAYAT (notifikasi "Berhasil Post" di web) + sinkron dua arah ---- */
export async function pollRiwayat(): Promise<{
  configured: boolean
  semua: RiwayatEntri[]
  jadwal: Jadwal | null
  diubahIds: string[]
  dibuat: number
  diperbarui: number
}> {
  const cfg = await getGhConfig()
  if (!cfg) return { configured: false, semua: [], jadwal: null, diubahIds: [], dibuat: 0, diperbarui: 0 }
  const { text } = await ghGet(cfg, file === 'cookies' ? 'cookies.json' : file === 'worker_ack' ? 'worker_ack.json' : 'riwayat_post.json')
  const semua = (parseJsonAman(text) as RiwayatEntri[]) || []
  const { text: jadwalText } = await ghGet(cfg, 'jadwal.json')
  const jadwal = jadwalText ? safeParseObj<Jadwal>(jadwalText) : null

  // stok.json dibaca ulang dari GitHub (dua arah): sumber status fb + unit tambahan
  let stokGh: StokItem[] = []
  let stokSha: string | null = null
  try {
    const s = await ghGet(cfg, 'stok.json')
    stokSha = s.sha
    stokGh = (parseJsonAman(s.text) as StokItem[]) || []
  } catch {
    // belum ada / gangguan → lanjut tanpa stok
  }

  // tandai unit yang berhasil tayang di FB (kartu katalog → "Sudah Diposting")
  const diubahIds: string[] = []
  for (const e of semua) {
    if (e.status && e.status !== 'berhasil') continue
    if (!e.unit_id || !e.waktu) continue
    const p = await db.product.findUnique({ where: { id: e.unit_id }, select: { id: true, fbStatus: true, fbPostedAt: true } })
    if (!p) continue
    if (p.fbStatus !== 'sudah' || p.fbPostedAt !== e.waktu) {
      await db.product.update({ where: { id: p.id }, data: { fbStatus: 'sudah', fbPostedAt: e.waktu } })
      diubahIds.push(p.id)
    }
  }

  // cermin status ke stok.json supaya bot tidak memposting ulang unit yang sudah tayang
  let ganti = false
  for (const it of stokGh) {
    const e = semua.find((x) => x.unit_id === it.id && (!x.status || x.status === 'berhasil'))
    if (e && it.status_fb !== 'sudah') {
      it.status_fb = 'sudah'
      it.waktu_post_fb = e.waktu || ''
      ganti = true
    }
  }
  if (ganti && stokSha) {
    try {
      await ghPut(cfg, 'stok.json', JSON.stringify(stokGh, null, 2), 'Status unit: sudah diposting (dicatat dari web)', stokSha)
    } catch {
      // poll berikutnya mencoba lagi
    }
  }

  // SINKRON BALIK: perbarui status web & buat unit baru dari GitHub (gambar ikut diunduh)
  const pull = await sinkronStokLokal(cfg, stokGh)
  if (diubahIds.length || pull.dibuat || pull.diperbarui || ganti) {
    emitRealtime('glm:catalog', { at: new Date().toISOString() })
  }

  return { configured: true, semua, jadwal, diubahIds, dibuat: pull.dibuat, diperbarui: pull.diperbarui }
}
