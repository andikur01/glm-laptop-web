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
 * - jadwal.json        → jadwal auto-post (bisa diubah dari web)
 * - riwayat_post.json  → hasil posting bot
 * - cookies.json       → cookies akun Facebook untuk bot lokal
 * - worker_ack.json    → konfirmasi worker lokal telah membaca pemicu/jadwal
 * - images/            → foto unit yang diunggah dari web
 */

const GH_SETTING_KEY = 'github'
export const GH_REPO_DEFAULT = 'andikur01/bot-auto-fb'
export const GH_BRANCH_DEFAULT = 'main'
const API = 'https://api.github.com'
const TIME_ZONE = 'Asia/Jakarta'
const DEFAULT_JAM_DASAR = ['05:00', '14:00', '19:30']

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

export type Jadwal = {
  /** Nama field yang digunakan bot lokal. */
  aktif: boolean
  jam_dasar: string[]
  jadwal_berikutnya: string
  terakhir_diubah: string

  /** Alias dan metadata yang digunakan dashboard web. */
  enabled: boolean
  times: string[]
  prepare_minutes: number
  next_run: string
  trigger_id: string
}

export type BotFile = 'stok' | 'jadwal' | 'riwayat' | 'cookies' | 'worker_ack'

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

const BOT_FILE_PATHS: Record<BotFile, string> = {
  stok: 'stok.json',
  jadwal: 'jadwal.json',
  riwayat: 'riwayat_post.json',
  cookies: 'cookies.json',
  worker_ack: 'worker_ack.json',
}

/** ---- WAKTU WIB ---- */

function wibParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  return Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  )
}

function formatWibDate(date: Date): string {
  const parts = wibParts(date)
  return `${parts.year}-${parts.month}-${parts.day}`
}

function formatWibTime(date: Date, denganDetik = false): string {
  const parts = wibParts(date)
  const waktu = `${parts.hour}:${parts.minute}`
  return denganDetik ? `${waktu}:${parts.second}` : waktu
}

function formatWibDateTime(date: Date, denganDetik = false): string {
  return `${formatWibDate(date)} ${formatWibTime(date, denganDetik)}`
}

/** Ubah HH.MM dan HH:MM menjadi HH:MM; tolak waktu yang tidak valid. */
function normalizeJam(value: unknown): string | null {
  const match = /^(\d{1,2})[.:](\d{1,2})$/.exec(String(value ?? '').trim())
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2])
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function normalizeJamList(value: unknown): string[] {
  if (!Array.isArray(value)) return []

  return [...new Set(value.map(normalizeJam).filter((jam): jam is string => !!jam))].sort()
}

function getTimesFromUnknown(value: Record<string, unknown>): string[] {
  const times = normalizeJamList(value.times)
  if (times.length) return times

  const jamDasar = normalizeJamList(value.jam_dasar)
  return jamDasar.length ? jamDasar : [...DEFAULT_JAM_DASAR]
}

function jadwalDariUnknown(value: unknown): Jadwal | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const raw = value as Record<string, unknown>
  const times = getTimesFromUnknown(raw)
  const enabled =
    typeof raw.enabled === 'boolean'
      ? raw.enabled
      : typeof raw.aktif === 'boolean'
        ? raw.aktif
        : true
  const nextRun =
    typeof raw.next_run === 'string'
      ? raw.next_run
      : typeof raw.jadwal_berikutnya === 'string'
        ? raw.jadwal_berikutnya
        : ''
  const lastChanged =
    typeof raw.terakhir_diubah === 'string' ? raw.terakhir_diubah : ''
  const prepareMinutes = Number(raw.prepare_minutes ?? 15)

  return {
    aktif: enabled,
    enabled,
    jam_dasar: times,
    times,
    jadwal_berikutnya:
      typeof raw.jadwal_berikutnya === 'string' ? raw.jadwal_berikutnya : nextRun,
    next_run: nextRun,
    terakhir_diubah: lastChanged,
    prepare_minutes:
      Number.isFinite(prepareMinutes) && prepareMinutes >= 0 ? prepareMinutes : 15,
    trigger_id: typeof raw.trigger_id === 'string' ? raw.trigger_id : '',
  }
}

/** ---- KONFIGURASI (key 'github' di tabel Setting — tidak pernah ikut getSettings publik) ---- */

export async function getGhConfig(): Promise<GhConfig | null> {
  const row = await db.setting.findUnique({ where: { key: GH_SETTING_KEY } })
  let token = ''
  let repo = GH_REPO_DEFAULT
  let branch = GH_BRANCH_DEFAULT

  if (row) {
    try {
      const parsed = JSON.parse(row.value) as {
        repo?: string
        branch?: string
        tokenEnc?: string
      }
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

export async function saveGhConfig(patch: {
  repo?: string
  branch?: string
  token?: string
}): Promise<void> {
  const current = await getGhConfig()
  const repo = (patch.repo || current?.repo || GH_REPO_DEFAULT).trim()
  const branch = (patch.branch || current?.branch || GH_BRANCH_DEFAULT).trim()
  const token = (patch.token || '').trim() || current?.token || ''
  const value = JSON.stringify({
    repo,
    branch,
    tokenEnc: token ? encryptSecret(token) : '',
  })

  await db.setting.upsert({
    where: { key: GH_SETTING_KEY },
    update: { value },
    create: { key: GH_SETTING_KEY, value },
  })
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
export async function ghGet(
  cfg: GhConfig,
  filePath: string,
): Promise<{ sha: string | null; text: string | null }> {
  const res = await fetch(
    `${API}/repos/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`,
    {
      headers: ghHeaders(cfg.token),
      cache: 'no-store',
    },
  )

  if (res.status === 404) return { sha: null, text: null }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(`GitHub ${res.status}: ${err.message || res.statusText}`)
  }

  const data = (await res.json()) as {
    sha: string
    content: string
    encoding: string
  }
  const text =
    data.encoding === 'base64'
      ? Buffer.from(data.content, 'base64').toString('utf-8')
      : data.content

  return { sha: data.sha, text }
}

/** Tulis/buat file (commit) — data string (utf-8) atau Buffer (biner/foto). */
export async function ghPut(
  cfg: GhConfig,
  filePath: string,
  data: string | Buffer,
  message: string,
  sha?: string | null,
): Promise<{ commit: string }> {
  const body = {
    message,
    content: (
      typeof data === 'string' ? Buffer.from(data, 'utf-8') : data
    ).toString('base64'),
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

/**
 * Baca file JSON yang didukung integrasi bot.
 * Whitelist mencegah pemanggil menggunakan fungsi ini untuk path repo arbitrer.
 */
export async function bacaFileBot(
  file: BotFile,
): Promise<unknown | null> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const { text } = await ghGet(cfg, BOT_FILE_PATHS[file])
  if (!text) return null

  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

/**
 * Tulis file JSON yang didukung integrasi bot.
 * Nilai string ditulis apa adanya agar cookies JSON yang ditempel pengguna
 * tidak menjadi string JSON berlapis.
 */
export async function simpanFileBot(
  file: BotFile,
  data: unknown,
): Promise<void> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const filePath = BOT_FILE_PATHS[file]
  const { sha } = await ghGet(cfg, filePath)
  const contents =
    typeof data === 'string' ? data : JSON.stringify(data, null, 2)

  await ghPut(
    cfg,
    filePath,
    contents,
    `Perbarui ${filePath} dari web`,
    sha,
  )
}

/** Pemicu bot lokal: tulis jadwal.json dengan jadwal_berikutnya = waktu WIB sekarang. */
export async function picuJadwalSekarang(
  cfg?: GhConfig,
): Promise<{ ok: boolean; jadwal: Jadwal }> {
  const c = cfg || (await getGhConfig())
  if (!c) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const { sha, text } = await ghGet(c, 'jadwal.json')
  const lama = text ? jadwalDariUnknown(safeParseObj<unknown>(text)) : null
  const now = new Date()
  const times = lama?.times.length ? lama.times : [...DEFAULT_JAM_DASAR]
  const enabled = true
  const nextRun = formatWibDateTime(now)

  const jadwal: Jadwal = {
    aktif: enabled,
    enabled,
    jam_dasar: times,
    times,
    prepare_minutes: lama?.prepare_minutes ?? 15,
    jadwal_berikutnya: nextRun,
    next_run: nextRun,
    terakhir_diubah: formatWibDateTime(now, true),
    trigger_id: String(Date.now()),
  }

  await ghPut(
    c,
    'jadwal.json',
    JSON.stringify(jadwal, null, 2),
    `Pemicu bot lokal — posting sekarang (${jadwal.jadwal_berikutnya} WIB)`,
    sha,
  )

  return { ok: true, jadwal }
}

/** Info repo untuk tombol "Uji Koneksi". */
export async function ghRepoInfo(
  cfg: GhConfig,
): Promise<{ ok: boolean; pesan: string; repo?: string }> {
  const res = await fetch(`${API}/repos/${cfg.repo}`, {
    headers: ghHeaders(cfg.token),
    cache: 'no-store',
  })

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string }
    return { ok: false, pesan: err.message || `HTTP ${res.status}` }
  }

  const data = (await res.json()) as {
    full_name: string
    permissions?: Record<string, boolean>
  }
  const bisaPush = data.permissions?.push ? 'push OK' : 'TANPA izin push!'

  return {
    ok: true,
    pesan: `Terhubung ke ${data.full_name} (branch ${cfg.branch}, ${bisaPush})`,
    repo: data.full_name,
  }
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
    const ada = await ghGet(cfg, target).catch(() => ({
      sha: null as string | null,
      text: null as string | null,
    }))

    if (!ada.sha || img.startsWith('data:')) {
      // belum ada di repo → buat; foto base64 → upload ulang (admin bisa mengganti foto)
      await ghPut(
        cfg,
        target,
        bytes,
        `Upload foto unit ${p.code || nama} dari web katalog`,
        ada.sha,
      )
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
    const data: unknown = JSON.parse(text)
    return Array.isArray(data) ? data : null
  } catch {
    return null
  }
}

async function tulisStok(
  cfg: GhConfig,
  stok: StokItem[],
): Promise<{ commit: string }> {
  const { sha } = await ghGet(cfg, 'stok.json')
  return ghPut(
    cfg,
    'stok.json',
    JSON.stringify(stok, null, 2),
    `Sinkron stok web: ${stok.length} unit (${new Date().toISOString().slice(0, 16)})`,
    sha,
  )
}

/**
 * SINKRONKAN STOK SEKARANG — seluruh katalog web → stok.json (+ upload foto).
 * Unit dengan stok 0 (semua unit fisiknya sudah laku) tidak ikut.
 */
export async function syncSemuaStok(): Promise<{ jumlah: number }> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const produk = await db.product.findMany({ orderBy: { createdAt: 'asc' } })
  const stok: StokItem[] = []

  for (const p of produk) {
    if (p.stock <= 0) continue
    const foto = await fotoProduk(cfg, p)
    stok.push(stokDariProduk(p, foto))
  }

  await tulisStok(cfg, stok)
  return { jumlah: stok.length }
}

/**
 * SETELAH UNIT LAKU — perbarui stok.json satu produk:
 * stok habis (0) → entri dihapus; masih ada sisa → entri diperbarui.
 * Gagal sinkron tidak memblokir penjualan.
 */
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
    const { text } = await ghGet(cfg, 'stok.json')
    const stok = (parseJsonAman(text) as StokItem[] | null) || []

    if (product.stock <= 0) {
      const sisa = stok.filter((item) => item.id !== product.id)
      if (sisa.length === stok.length) return { synced: false, dihapus: false }

      await tulisStok(cfg, sisa)
      return { synced: true, dihapus: true }
    }

    const foto = await fotoProduk(cfg, product)
    const item = stokDariProduk(product, foto)
    await tulisStok(cfg, [
      item,
      ...stok.filter((existing) => existing.id !== product.id),
    ])

    return { synced: true, dihapus: false }
  } catch {
    return { synced: false, dihapus: false }
  }
}

/** Unit baru ditambahkan di web → update stok.json dan picu bot lokal. */
export async function syncProdukBaru(
  p: ProdukMinim,
): Promise<{ synced: boolean; dispatched: boolean }> {
  const cfg = await getGhConfig()
  if (!cfg) return { synced: false, dispatched: false }

  const foto = await fotoProduk(cfg, p)
  const item = stokDariProduk(p, foto)
  const { text } = await ghGet(cfg, 'stok.json')
  const stok = (parseJsonAman(text) as StokItem[] | null) || []

  await tulisStok(cfg, [
    item,
    ...stok.filter((existing) => existing.id !== p.id),
  ])

  const picu = await picuJadwalSekarang(cfg)
  return { synced: true, dispatched: picu.ok }
}

/** Impor massal → gabung semua unit sekali commit + satu pemicu. */
export async function syncBanyakProduk(
  list: ProdukMinim[],
): Promise<{ synced: boolean; dispatched: boolean; jumlah: number }> {
  const cfg = await getGhConfig()
  if (!cfg || !list.length) {
    return { synced: false, dispatched: false, jumlah: 0 }
  }

  const { text } = await ghGet(cfg, 'stok.json')
  const stok = (parseJsonAman(text) as StokItem[] | null) || []
  const baru: StokItem[] = []

  for (const p of list) {
    const foto = await fotoProduk(cfg, p)
    baru.push(stokDariProduk(p, foto))
  }

  await tulisStok(cfg, [
    ...baru.reverse(),
    ...stok.filter((item) => !list.some((p) => p.id === item.id)),
  ])

  const picu = await picuJadwalSekarang(cfg)
  return { synced: true, dispatched: picu.ok, jumlah: list.length }
}

/**
 * Tombol "Posting ke FB Sekarang" pada kartu produk: paksa status "belum",
 * pindahkan unit ke paling atas stok.json, lalu picu bot lokal.
 */
export async function postUnitSekarang(
  id: string,
): Promise<{ ok: boolean; jadwal: Jadwal }> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const product = await db.product.findUnique({ where: { id } })
  if (!product) throw new Error('Produk tidak ditemukan')

  const foto = await fotoProduk(cfg, product)
  const item: StokItem = {
    ...stokDariProduk(product, foto),
    status_fb: 'belum',
    waktu_post_fb: '',
  }
  const { text } = await ghGet(cfg, 'stok.json')
  const stok = (parseJsonAman(text) as StokItem[] | null) || []

  await tulisStok(cfg, [
    item,
    ...stok.filter((existing) => existing.id !== id),
  ])

  const picu = await picuJadwalSekarang(cfg)
  if (product.fbStatus !== 'belum' || product.fbPostedAt) {
    await db.product.update({
      where: { id },
      data: { fbStatus: 'belum', fbPostedAt: null },
    })
  }

  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return { ok: true, jadwal: picu.jadwal }
}

/** ---- JADWAL AUTO-POST (jadwal.json) ---- */

/**
 * Hitung jadwal berikutnya dengan membandingkan jam lokal Asia/Jakarta.
 * Waktu server (termasuk server Vercel) tidak digunakan sebagai zona waktu.
 */
export function hitungJadwalBerikutnya(
  jamDasar: string[],
  options: {
    enabled?: boolean
    prepare_minutes?: number
    trigger_id?: string
  } = {},
): Jadwal {
  const times = normalizeJamList(jamDasar)
  const finalTimes = times.length ? times : [...DEFAULT_JAM_DASAR]
  const now = new Date()
  const dateToday = formatWibDate(now)
  const currentTime = formatWibTime(now)
  const nextToday = finalTimes.find((time) => time >= currentTime)

  let nextDate = dateToday
  let nextTime = nextToday

  if (!nextToday) {
    const [year, month, day] = dateToday.split('-').map(Number)
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1))
    nextDate = [
      nextDay.getUTCFullYear(),
      String(nextDay.getUTCMonth() + 1).padStart(2, '0'),
      String(nextDay.getUTCDate()).padStart(2, '0'),
    ].join('-')
    nextTime = finalTimes[0]
  }

  const enabled = options.enabled ?? true
  const nextRun = `${nextDate} ${nextTime}`
  const prepareMinutes = Number(options.prepare_minutes ?? 15)

  return {
    aktif: enabled,
    enabled,
    jam_dasar: finalTimes,
    times: finalTimes,
    jadwal_berikutnya: nextRun,
    next_run: nextRun,
    terakhir_diubah: formatWibDateTime(now, true),
    prepare_minutes:
      Number.isFinite(prepareMinutes) && prepareMinutes >= 0
        ? prepareMinutes
        : 15,
    trigger_id: options.trigger_id || '',
  }
}

export async function simpanJadwal(patch: {
  aktif?: boolean
  enabled?: boolean
  jam_dasar?: string[]
  times?: string[]
  prepare_minutes?: number
  trigger_id?: string
  cookies?: string | null
}): Promise<Jadwal> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const { sha, text } = await ghGet(cfg, 'jadwal.json')
  const lama = text ? jadwalDariUnknown(safeParseObj<unknown>(text)) : null

  const sourceTimes =
    Array.isArray(patch.times) && patch.times.length > 0
      ? patch.times
      : Array.isArray(patch.jam_dasar) && patch.jam_dasar.length > 0
        ? patch.jam_dasar
        : lama?.times || DEFAULT_JAM_DASAR
  const times = normalizeJamList(sourceTimes)
  const finalTimes = times.length ? times : [...DEFAULT_JAM_DASAR]
  const enabled =
    patch.enabled ?? patch.aktif ?? lama?.enabled ?? true
  const prepareMinutes = Number(
    patch.prepare_minutes ?? lama?.prepare_minutes ?? 15,
  )
  const triggerId = patch.trigger_id || String(Date.now())

  const calculated = hitungJadwalBerikutnya(finalTimes, {
    enabled,
    prepare_minutes: prepareMinutes,
    trigger_id: triggerId,
  })

  const jadwal: Jadwal = {
    ...calculated,
    aktif: enabled,
    enabled,
    jam_dasar: finalTimes,
    times: finalTimes,
    prepare_minutes:
      Number.isFinite(prepareMinutes) && prepareMinutes >= 0
        ? prepareMinutes
        : 15,
    trigger_id: triggerId,
  }

  await ghPut(
    cfg,
    'jadwal.json',
    JSON.stringify(jadwal, null, 2),
    `Jadwal auto-post diubah dari web (${jadwal.terakhir_diubah} WIB)`,
    sha,
  )

  // null atau string kosong berarti pengguna tidak mengirim cookies baru;
  // cookies.json yang sudah ada tidak dihapus.
  if (typeof patch.cookies === 'string' && patch.cookies.trim()) {
    const { sha: cookiesSha } = await ghGet(cfg, 'cookies.json')
    await ghPut(
      cfg,
      'cookies.json',
      patch.cookies,
      `Perbarui cookies.json dari web (${jadwal.terakhir_diubah} WIB)`,
      cookiesSha,
    )
  }

  return jadwal
}

export async function bacaJadwal(): Promise<Jadwal | null> {
  const cfg = await getGhConfig()
  if (!cfg) return null

  const { text } = await ghGet(cfg, 'jadwal.json')
  if (!text) return null

  return jadwalDariUnknown(safeParseObj<unknown>(text))
}

function safeParseObj<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

/** ---- SINKRON BALIK (GitHub → web): stok.json & gambar images/ ---- */

function parseSpek(
  spek: string,
): { cpu: string; ram: string; gpu: string; storage: string; screen: string } {
  const out = { cpu: '-', ram: '-', gpu: '-', storage: '-', screen: '-' }

  for (const bagian of String(spek || '').split(',')) {
    const part = bagian.trim()

    const pasang = (
      k1: string,
      k2: string,
      target: 'cpu' | 'ram' | 'gpu' | 'storage' | 'screen',
    ) => {
      const match = new RegExp(`^(${k1}|${k2})\\s*(.+)$`, 'i').exec(part)
      if (match) out[target] = match[2].trim() || '-'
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
async function unduhGambarDataUrl(
  cfg: GhConfig,
  filePath: string,
): Promise<string> {
  try {
    const res = await fetch(
      `${API}/repos/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`,
      {
        headers: ghHeaders(cfg.token),
        cache: 'no-store',
      },
    )

    if (!res.ok) return ''

    const data = (await res.json()) as { content: string; name: string }
    const tipe = data.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : 'image/jpeg'

    return `data:${tipe};base64,${data.content.replace(/\n/g, '')}`
  } catch {
    return ''
  }
}

async function kodeBaru(): Promise<string> {
  const terakhir = await db.product.findFirst({
    orderBy: { createdAt: 'desc' },
    select: { code: true },
  })
  const nomor = terakhir
    ? parseInt(terakhir.code.replace('GLM-', ''), 10) || 0
    : 0

  return `GLM-${String(nomor + 1).padStart(3, '0')}`
}

/**
 * Terapkan stok.json ke web: perbarui status FB unit lama + buat unit baru
 * dari GitHub (gambar diunduh dari images/). Isi konten tetap milik web.
 */
async function sinkronStokLokal(
  cfg: GhConfig,
  stokGh: StokItem[],
): Promise<{ dibuat: number; diperbarui: number }> {
  let dibuat = 0
  let diperbarui = 0

  for (const item of stokGh) {
    if (!item?.id) continue

    const lama = await db.product.findUnique({
      where: { id: item.id },
      select: { id: true, fbStatus: true, fbPostedAt: true },
    })
    const status = item.status_fb === 'sudah' ? 'sudah' : 'belum'
    const waktu = item.waktu_post_fb || null

    if (lama) {
      if (lama.fbStatus !== status || lama.fbPostedAt !== waktu) {
        await db.product.update({
          where: { id: item.id },
          data: { fbStatus: status, fbPostedAt: waktu },
        })
        diperbarui++
      }
      continue
    }

    const spek = parseSpek(item.spek)
    const foto =
      item.foto && item.foto.startsWith('images/')
        ? await unduhGambarDataUrl(cfg, item.foto)
        : item.foto || ''

    // upsert mencegah dua poll paralel membuat unit yang sama dua kali.
    await db.product.upsert({
      where: { id: item.id },
      update: { fbStatus: status, fbPostedAt: waktu },
      create: {
        id: item.id,
        code: await kodeBaru(),
        name: item.merek || 'Laptop',
        brand: (item.merek || 'Lainnya').split(' ')[0].slice(0, 40),
        category: 'gaming',
        cpu: spek.cpu,
        ram: spek.ram,
        storage: spek.storage,
        gpu: spek.gpu,
        screen: spek.screen,
        os: null,
        desc: 'Unit tersinkron otomatis dari stok.json GitHub.',
        minus: String(item.minus || '').slice(0, 300),
        price: Math.max(
          0,
          parseInt(String(item.harga).replace(/\D/g, ''), 10) || 0,
        ),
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

/** Tarik stok.json dari GitHub ke web. */
export async function sinkronDariGithub(): Promise<{
  dibuat: number
  diperbarui: number
}> {
  const cfg = await getGhConfig()
  if (!cfg) throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')

  const { text } = await ghGet(cfg, 'stok.json')
  const arr = (parseJsonAman(text) as StokItem[] | null) || []
  const result = await sinkronStokLokal(cfg, arr)

  if (result.dibuat || result.diperbarui) {
    emitRealtime('glm:catalog', { at: new Date().toISOString() })
  }

  return result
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
  if (!cfg) {
    return {
      configured: false,
      semua: [],
      jadwal: null,
      diubahIds: [],
      dibuat: 0,
      diperbarui: 0,
    }
  }

  // Selalu baca riwayat_post.json di sini; tidak ada variabel `file` yang
  // berasal dari request API pada fungsi server-side ini.
  const { text } = await ghGet(cfg, BOT_FILE_PATHS.riwayat)
  const semua = (parseJsonAman(text) as RiwayatEntri[] | null) || []

  const { text: jadwalText } = await ghGet(cfg, BOT_FILE_PATHS.jadwal)
  const jadwal = jadwalText
    ? jadwalDariUnknown(safeParseObj<unknown>(jadwalText))
    : null

  // stok.json dibaca ulang dari GitHub: sumber status FB dan unit tambahan.
  let stokGh: StokItem[] = []
  let stokSha: string | null = null

  try {
    const stokResult = await ghGet(cfg, BOT_FILE_PATHS.stok)
    stokSha = stokResult.sha
    stokGh = (parseJsonAman(stokResult.text) as StokItem[] | null) || []
  } catch {
    // Belum ada / gangguan → lanjut tanpa stok.
  }

  // Tandai unit yang berhasil tayang di FB.
  const diubahIds: string[] = []

  for (const entry of semua) {
    if (entry.status && entry.status !== 'berhasil') continue
    if (!entry.unit_id || !entry.waktu) continue

    const product = await db.product.findUnique({
      where: { id: entry.unit_id },
      select: { id: true, fbStatus: true, fbPostedAt: true },
    })
    if (!product) continue

    if (product.fbStatus !== 'sudah' || product.fbPostedAt !== entry.waktu) {
      await db.product.update({
        where: { id: product.id },
        data: { fbStatus: 'sudah', fbPostedAt: entry.waktu },
      })
      diubahIds.push(product.id)
    }
  }

  // Cermin status ke stok.json supaya bot tidak memposting ulang unit yang sudah tayang.
  let ganti = false

  for (const item of stokGh) {
    const entry = semua.find(
      (candidate) =>
        candidate.unit_id === item.id &&
        (!candidate.status || candidate.status === 'berhasil'),
    )

    if (entry && item.status_fb !== 'sudah') {
      item.status_fb = 'sudah'
      item.waktu_post_fb = entry.waktu || ''
      ganti = true
    }
  }

  if (ganti && stokSha) {
    try {
      await ghPut(
        cfg,
        BOT_FILE_PATHS.stok,
        JSON.stringify(stokGh, null, 2),
        'Status unit: sudah diposting (dicatat dari web)',
        stokSha,
      )
    } catch {
      // Poll berikutnya mencoba lagi.
    }
  }

  // Sinkron balik: perbarui status web & buat unit baru dari stok GitHub.
  const pull = await sinkronStokLokal(cfg, stokGh)

  if (diubahIds.length || pull.dibuat || pull.diperbarui || ganti) {
    emitRealtime('glm:catalog', { at: new Date().toISOString() })
  }

  return {
    configured: true,
    semua,
    jadwal,
    diubahIds,
    dibuat: pull.dibuat,
    diperbarui: pull.diperbarui,
  }
}
