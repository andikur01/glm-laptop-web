import { db } from '@/lib/db'
import { encryptSecret, decryptSecret } from '@/lib/pin'
import { emitRealtime } from '@/lib/realtime'
import fs from 'fs/promises'
import path from 'path'

const GH_SETTING_KEY = 'github'
export const GH_REPO_DEFAULT = 'andikur01/bot-auto-fb'
export const GH_BRANCH_DEFAULT = 'main'
const API = 'https://api.github.com'
const TIME_ZONE = 'Asia/Jakarta'
const DEFAULT_TIMES = ['05:00', '14:00', '19:30']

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
  aktif: boolean
  enabled: boolean
  jam_dasar: string[]
  times: string[]
  jadwal_berikutnya: string
  next_run: string
  terakhir_diubah: string
  prepare_minutes: number
  trigger_id: string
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

type WibParts = {
  year: string
  month: string
  day: string
  hour: string
  minute: string
  second: string
}

function wibParts(date: Date): WibParts {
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

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '00'

  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  }
}

function formatWibDate(date: Date): string {
  const p = wibParts(date)
  return `${p.year}-${p.month}-${p.day}`
}

function formatWibDateTime(date: Date, withSeconds = false): string {
  const p = wibParts(date)
  const time = `${p.hour}:${p.minute}${withSeconds ? `:${p.second}` : ''}`
  return `${p.year}-${p.month}-${p.day} ${time}`
}

function normalizeTime(value: unknown): string | null {
  const match = /^(\d{1,2})[.:](\d{1,2})$/.exec(String(value ?? '').trim())
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function normalizeTimes(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map(normalizeTime).filter((time): time is string => !!time))].sort()
}

/**
 * Mengubah tanggal dan jam WIB dalam format jadwal menjadi epoch.
 * WIB adalah UTC+7; konversi dilakukan secara eksplisit, tidak memakai locale
 * zona waktu server maupun browser.
 */
function parseWibDateTime(value: string): number | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
      value.trim(),
    )
  if (!match) return null

  const [, y, mo, d, h, mi, s = '0'] = match
  const year = Number(y)
  const month = Number(mo)
  const day = Number(d)
  const hour = Number(h)
  const minute = Number(mi)
  const second = Number(s)

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day))
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null
  }

  return Date.UTC(year, month - 1, day, hour - 7, minute, second)
}

function nextWibDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return [
    String(next.getUTCFullYear()).padStart(4, '0'),
    String(next.getUTCMonth() + 1).padStart(2, '0'),
    String(next.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function safeParseObj<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

function jadwalDariUnknown(value: unknown): Jadwal | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const raw = value as Record<string, unknown>
  const times = normalizeTimes(raw.times ?? raw.jam_dasar)
  const finalTimes = times.length ? times : [...DEFAULT_TIMES]
  const active =
    typeof raw.aktif === 'boolean'
      ? raw.aktif
      : typeof raw.enabled === 'boolean'
        ? raw.enabled
        : true
  const nextRun =
    typeof raw.jadwal_berikutnya === 'string'
      ? raw.jadwal_berikutnya
      : typeof raw.next_run === 'string'
        ? raw.next_run
        : ''
  const prepare = Number(raw.prepare_minutes ?? 15)

  return {
    aktif: active,
    enabled: active,
    jam_dasar: finalTimes,
    times: finalTimes,
    jadwal_berikutnya: nextRun,
    next_run: nextRun,
    terakhir_diubah:
      typeof raw.terakhir_diubah === 'string' ? raw.terakhir_diubah : '',
    prepare_minutes: Number.isFinite(prepare) && prepare >= 0 ? prepare : 15,
    trigger_id: typeof raw.trigger_id === 'string' ? raw.trigger_id : '',
  }
}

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
      // Nilai konfigurasi korup; gunakan default.
    }
  }

  if (!token) token = process.env.GITHUB_TOKEN || ''
  return token ? { repo, branch, token } : null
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

function ghHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'glm-laptop-store',
  }
}

export async function ghGet(
  cfg: GhConfig,
  filePath: string,
): Promise<{ sha: string | null; text: string | null }> {
  const response = await fetch(
    `${API}/repos/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`,
    { headers: ghHeaders(cfg.token), cache: 'no-store' },
  )

  if (response.status === 404) return { sha: null, text: null }
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string
    }
    throw new Error(
      `GitHub ${response.status}: ${error.message || response.statusText}`,
    )
  }

  const data = (await response.json()) as {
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
  const response = await fetch(
    `${API}/repos/${cfg.repo}/contents/${filePath}`,
    {
      method: 'PUT',
      headers: ghHeaders(cfg.token),
      body: JSON.stringify(body),
    },
  )

  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string
    }
    throw new Error(
      `GitHub ${response.status}: ${error.message || response.statusText}`,
    )
  }

  const output = (await response.json()) as { commit: { sha: string } }
  return { commit: output.commit.sha }
}

export async function picuJadwalSekarang(
  cfg?: GhConfig,
): Promise<{ ok: boolean; jadwal: Jadwal }> {
  const config = cfg || (await getGhConfig())
  if (!config) {
    throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  }

  const { sha, text } = await ghGet(config, 'jadwal.json')
  const old = text ? jadwalDariUnknown(safeParseObj<unknown>(text)) : null
  const now = new Date()
  const times = old?.jam_dasar ?? [...DEFAULT_TIMES]
  const nextRun = formatWibDateTime(now)
  const jadwal: Jadwal = {
    aktif: true,
    enabled: true,
    jam_dasar: times,
    times,
    jadwal_berikutnya: nextRun,
    next_run: nextRun,
    terakhir_diubah: formatWibDateTime(now, true),
    prepare_minutes: old?.prepare_minutes ?? 15,
    trigger_id: String(Date.now()),
  }

  await ghPut(
    config,
    'jadwal.json',
    JSON.stringify(jadwal, null, 2),
    `Pemicu bot lokal — posting sekarang (${nextRun} WIB)`,
    sha,
  )
  return { ok: true, jadwal }
}

export async function ghRepoInfo(
  cfg: GhConfig,
): Promise<{ ok: boolean; pesan: string; repo?: string }> {
  const response = await fetch(`${API}/repos/${cfg.repo}`, {
    headers: ghHeaders(cfg.token),
    cache: 'no-store',
  })

  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string
    }
    return { ok: false, pesan: error.message || `HTTP ${response.status}` }
  }

  const data = (await response.json()) as {
    full_name: string
    permissions?: Record<string, boolean>
  }
  const pushPermission = data.permissions?.push ? 'push OK' : 'TANPA izin push!'
  return {
    ok: true,
    pesan: `Terhubung ke ${data.full_name} (branch ${cfg.branch}, ${pushPermission})`,
    repo: data.full_name,
  }
}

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

const fotoTerkirim = new Map<string, string>()

async function fotoProduk(cfg: GhConfig, p: ProdukMinim): Promise<string> {
  const image = (p.image || '').trim()
  if (!image) return ''
  if (image.startsWith('http')) return image
  const cached = fotoTerkirim.get(image)
  if (cached) return cached

  try {
    let bytes: Buffer
    let name: string

    if (image.startsWith('data:')) {
      const comma = image.indexOf(',')
      bytes = Buffer.from(image.slice(comma + 1), 'base64')
      const extension = /image\/(\w+)/.exec(image.slice(0, comma))?.[1] || 'jpg'
      name = `${p.code || p.id}.${extension === 'jpeg' ? 'jpg' : extension}`
    } else {
      const relativePath = image.startsWith('/') ? image.slice(1) : image
      bytes = await fs.readFile(path.join(process.cwd(), 'public', relativePath))
      name = path.basename(relativePath)
    }

    if (!bytes.length) return image

    const target = `images/${name}`
    const existing = await ghGet(cfg, target).catch(() => ({
      sha: null as string | null,
      text: null as string | null,
    }))

    if (!existing.sha || image.startsWith('data:')) {
      await ghPut(
        cfg,
        target,
        bytes,
        `Upload foto unit ${p.code || name} dari web katalog`,
        existing.sha,
      )
    }

    fotoTerkirim.set(image, target)
    return target
  } catch {
    return image
  }
}

function parseJsonAman(text: string | null): unknown[] | null {
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

async function tulisStok(
  cfg: GhConfig,
  stock: StokItem[],
): Promise<{ commit: string }> {
  const { sha } = await ghGet(cfg, 'stok.json')
  return ghPut(
    cfg,
    'stok.json',
    JSON.stringify(stock, null, 2),
    `Sinkron stok web: ${stock.length} unit (${new Date().toISOString().slice(0, 16)})`,
    sha,
  )
}

export async function syncSemuaStok(): Promise<{ jumlah: number }> {
  const cfg = await getGhConfig()
  if (!cfg) {
    throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  }

  const products = await db.product.findMany({
    orderBy: { createdAt: 'asc' },
  })
  const stock: StokItem[] = []

  for (const product of products) {
    if (product.stock <= 0) continue
    const photo = await fotoProduk(cfg, product)
    stock.push(stokDariProduk(product, photo))
  }

  await tulisStok(cfg, stock)
  return { jumlah: stock.length }
}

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
    const stock = (parseJsonAman(text) as StokItem[] | null) || []

    if (product.stock <= 0) {
      const remaining = stock.filter((item) => item.id !== product.id)
      if (remaining.length === stock.length) {
        return { synced: false, dihapus: false }
      }
      await tulisStok(cfg, remaining)
      return { synced: true, dihapus: true }
    }

    const photo = await fotoProduk(cfg, product)
    const item = stokDariProduk(product, photo)
    await tulisStok(cfg, [
      item,
      ...stock.filter((existing) => existing.id !== product.id),
    ])
    return { synced: true, dihapus: false }
  } catch {
    return { synced: false, dihapus: false }
  }
}

export async function syncProdukBaru(
  product: ProdukMinim,
): Promise<{ synced: boolean; dispatched: boolean }> {
  const cfg = await getGhConfig()
  if (!cfg) return { synced: false, dispatched: false }

  const photo = await fotoProduk(cfg, product)
  const item = stokDariProduk(product, photo)
  const { text } = await ghGet(cfg, 'stok.json')
  const stock = (parseJsonAman(text) as StokItem[] | null) || []
  await tulisStok(cfg, [
    item,
    ...stock.filter((existing) => existing.id !== product.id),
  ])

  const triggered = await picuJadwalSekarang(cfg)
  return { synced: true, dispatched: triggered.ok }
}

export async function syncBanyakProduk(
  list: ProdukMinim[],
): Promise<{ synced: boolean; dispatched: boolean; jumlah: number }> {
  const cfg = await getGhConfig()
  if (!cfg || list.length === 0) {
    return { synced: false, dispatched: false, jumlah: 0 }
  }

  const { text } = await ghGet(cfg, 'stok.json')
  const stock = (parseJsonAman(text) as StokItem[] | null) || []
  const added: StokItem[] = []

  for (const product of list) {
    const photo = await fotoProduk(cfg, product)
    added.push(stokDariProduk(product, photo))
  }

  await tulisStok(cfg, [
    ...added.reverse(),
    ...stock.filter((item) => !list.some((product) => product.id === item.id)),
  ])

  const triggered = await picuJadwalSekarang(cfg)
  return {
    synced: true,
    dispatched: triggered.ok,
    jumlah: list.length,
  }
}

export async function postUnitSekarang(
  id: string,
): Promise<{ ok: boolean; jadwal: Jadwal }> {
  const cfg = await getGhConfig()
  if (!cfg) {
    throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  }

  const product = await db.product.findUnique({ where: { id } })
  if (!product) throw new Error('Produk tidak ditemukan')

  const photo = await fotoProduk(cfg, product)
  const item: StokItem = {
    ...stokDariProduk(product, photo),
    status_fb: 'belum',
    waktu_post_fb: '',
  }
  const { text } = await ghGet(cfg, 'stok.json')
  const stock = (parseJsonAman(text) as StokItem[] | null) || []
  await tulisStok(cfg, [
    item,
    ...stock.filter((existing) => existing.id !== id),
  ])

  const triggered = await picuJadwalSekarang(cfg)
  if (product.fbStatus !== 'belum' || product.fbPostedAt) {
    await db.product.update({
      where: { id },
      data: { fbStatus: 'belum', fbPostedAt: null },
    })
  }
  emitRealtime('glm:catalog', { at: new Date().toISOString() })
  return { ok: true, jadwal: triggered.jadwal }
}

/** Menghitung slot berikutnya berdasarkan jam WIB, tanpa zona waktu server. */
export function hitungJadwalBerikutnya(
  jamDasar: string[],
  options: {
    enabled?: boolean
    prepare_minutes?: number
    trigger_id?: string
    now?: Date
  } = {},
): Jadwal {
  const normalized = normalizeTimes(jamDasar)
  const times = normalized.length ? normalized : [...DEFAULT_TIMES]
  const now = options.now ?? new Date()
  const parts = wibParts(now)
  const today = `${parts.year}-${parts.month}-${parts.day}`
  const currentTime = `${parts.hour}:${parts.minute}`

  // Gunakan slot yang lebih besar secara ketat; bila sama/terlewat,
  // cari slot berikutnya agar GET setelah waktu jadwal tidak mengembalikan
  // kembali slot yang sudah lewat.
  const nextToday = times.find((time) => time > currentTime)
  const nextDate = nextToday ? today : nextWibDate(today)
  const nextTime = nextToday ?? times[0]
  const nextRun = `${nextDate} ${nextTime}`
  const enabled = options.enabled ?? true
  const prepare = Number(options.prepare_minutes ?? 15)

  return {
    aktif: enabled,
    enabled,
    jam_dasar: times,
    times,
    jadwal_berikutnya: nextRun,
    next_run: nextRun,
    terakhir_diubah: formatWibDateTime(now, true),
    prepare_minutes: Number.isFinite(prepare) && prepare >= 0 ? prepare : 15,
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
  if (!cfg) {
    throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  }

  const { sha, text } = await ghGet(cfg, 'jadwal.json')
  const old = text ? jadwalDariUnknown(safeParseObj<unknown>(text)) : null
  const sourceTimes =
    patch.times?.length
      ? patch.times
      : patch.jam_dasar?.length
        ? patch.jam_dasar
        : old?.jam_dasar ?? DEFAULT_TIMES
  const normalized = normalizeTimes(sourceTimes)
  const times = normalized.length ? normalized : [...DEFAULT_TIMES]
  const enabled = patch.enabled ?? patch.aktif ?? old?.aktif ?? true
  const prepare = Number(patch.prepare_minutes ?? old?.prepare_minutes ?? 15)
  const triggerId = patch.trigger_id || String(Date.now())
  const calculated = hitungJadwalBerikutnya(times, {
    enabled,
    prepare_minutes: prepare,
    trigger_id: triggerId,
  })

  const jadwal: Jadwal = {
    ...calculated,
    aktif: enabled,
    enabled,
    jam_dasar: times,
    times,
    prepare_minutes: Number.isFinite(prepare) && prepare >= 0 ? prepare : 15,
    trigger_id: triggerId,
  }

  await ghPut(
    cfg,
    'jadwal.json',
    JSON.stringify(jadwal, null, 2),
    `Jadwal auto-post diubah dari web (${jadwal.terakhir_diubah} WIB)`,
    sha,
  )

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

/**
 * Membaca jadwal. Bila jadwal aktif telah lewat, hitung dan tulis slot berikutnya
 * ke GitHub sebelum mengembalikan nilainya.
 */
export async function bacaJadwal(): Promise<Jadwal | null> {
  const cfg = await getGhConfig()
  if (!cfg) return null

  const { sha, text } = await ghGet(cfg, 'jadwal.json')
  if (!text) return null

  const jadwal = jadwalDariUnknown(safeParseObj<unknown>(text))
  if (!jadwal || !jadwal.aktif) return jadwal

  const scheduledAt = parseWibDateTime(jadwal.jadwal_berikutnya)
  if (scheduledAt !== null && scheduledAt > Date.now()) return jadwal

  const calculated = hitungJadwalBerikutnya(jadwal.jam_dasar, {
    enabled: jadwal.aktif,
    prepare_minutes: jadwal.prepare_minutes,
    trigger_id: jadwal.trigger_id,
  })
  const updated: Jadwal = {
    ...calculated,
    aktif: jadwal.aktif,
    enabled: jadwal.aktif,
    jam_dasar: jadwal.jam_dasar,
    times: jadwal.jam_dasar,
    prepare_minutes: jadwal.prepare_minutes,
    terakhir_diubah: jadwal.terakhir_diubah,
    trigger_id: jadwal.trigger_id,
  }

  await ghPut(
    cfg,
    'jadwal.json',
    JSON.stringify(updated, null, 2),
    `Jadwal auto-post dimajukan otomatis ke ${updated.jadwal_berikutnya} WIB`,
    sha,
  )
  return updated
}

function parseSpek(
  spek: string,
): { cpu: string; ram: string; gpu: string; storage: string; screen: string } {
  const output = { cpu: '-', ram: '-', gpu: '-', storage: '-', screen: '-' }

  for (const part of String(spek || '').split(',')) {
    const value = part.trim()
    const assign = (
      first: string,
      second: string,
      target: 'cpu' | 'ram' | 'gpu' | 'storage' | 'screen',
    ) => {
      const match = new RegExp(`^(${first}|${second})\\s*(.+)$`, 'i').exec(value)
      if (match) output[target] = match[2].trim() || '-'
    }

    assign('CPU', 'Prosesor', 'cpu')
    assign('RAM', 'Memori', 'ram')
    assign('GPU', 'Grafis', 'gpu')
    assign('Storage', 'Penyimpanan', 'storage')
    assign('Layar', 'Display', 'screen')
  }

  return output
}

async function unduhGambarDataUrl(
  cfg: GhConfig,
  filePath: string,
): Promise<string> {
  try {
    const response = await fetch(
      `${API}/repos/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`,
      { headers: ghHeaders(cfg.token), cache: 'no-store' },
    )
    if (!response.ok) return ''

    const data = (await response.json()) as { content: string; name: string }
    const type = data.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : 'image/jpeg'
    return `data:${type};base64,${data.content.replace(/\n/g, '')}`
  } catch {
    return ''
  }
}

async function kodeBaru(): Promise<string> {
  const latest = await db.product.findFirst({
    orderBy: { createdAt: 'desc' },
    select: { code: true },
  })
  const number = latest
    ? Number.parseInt(latest.code.replace('GLM-', ''), 10) || 0
    : 0
  return `GLM-${String(number + 1).padStart(3, '0')}`
}

async function sinkronStokLokal(
  cfg: GhConfig,
  stockFromGithub: StokItem[],
): Promise<{ dibuat: number; diperbarui: number }> {
  let dibuat = 0
  let diperbarui = 0

  for (const item of stockFromGithub) {
    if (!item?.id) continue

    const existing = await db.product.findUnique({
      where: { id: item.id },
      select: { id: true, fbStatus: true, fbPostedAt: true },
    })
    const status = item.status_fb === 'sudah' ? 'sudah' : 'belum'
    const waktu = item.waktu_post_fb || null

    if (existing) {
      if (existing.fbStatus !== status || existing.fbPostedAt !== waktu) {
        await db.product.update({
          where: { id: item.id },
          data: { fbStatus: status, fbPostedAt: waktu },
        })
        diperbarui++
      }
      continue
    }

    const specs = parseSpek(item.spek)
    const photo =
      item.foto?.startsWith('images/')
        ? await unduhGambarDataUrl(cfg, item.foto)
        : item.foto || ''

    await db.product.upsert({
      where: { id: item.id },
      update: { fbStatus: status, fbPostedAt: waktu },
      create: {
        id: item.id,
        code: await kodeBaru(),
        name: item.merek || 'Laptop',
        brand: (item.merek || 'Lainnya').split(' ')[0].slice(0, 40),
        category: 'gaming',
        cpu: specs.cpu,
        ram: specs.ram,
        storage: specs.storage,
        gpu: specs.gpu,
        screen: specs.screen,
        os: null,
        desc: 'Unit tersinkron otomatis dari stok.json GitHub.',
        minus: String(item.minus || '').slice(0, 300),
        price: Math.max(
          0,
          Number.parseInt(String(item.harga).replace(/\D/g, ''), 10) || 0,
        ),
        stock: 1,
        image: photo || '/laptops/rog.jpg',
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

export async function sinkronDariGithub(): Promise<{
  dibuat: number
  diperbarui: number
}> {
  const cfg = await getGhConfig()
  if (!cfg) {
    throw new Error('Token GitHub belum disimpan di panel Auto-Post FB')
  }

  const { text } = await ghGet(cfg, 'stok.json')
  const stock = (parseJsonAman(text) as StokItem[] | null) || []
  const result = await sinkronStokLokal(cfg, stock)

  if (result.dibuat || result.diperbarui) {
    emitRealtime('glm:catalog', { at: new Date().toISOString() })
  }
  return result
}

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

  // pollRiwayat membaca riwayat_post.json; tidak ada parameter `file` di fungsi ini.
  const { text } = await ghGet(cfg, 'riwayat_post.json')
  const semua = (parseJsonAman(text) as RiwayatEntri[] | null) || []
  const jadwal = await bacaJadwal()

  let stockFromGithub: StokItem[] = []
  let stockSha: string | null = null

  try {
    const stockResult = await ghGet(cfg, 'stok.json')
    stockSha = stockResult.sha
    stockFromGithub =
      (parseJsonAman(stockResult.text) as StokItem[] | null) || []
  } catch {
    // Lanjutkan tanpa stok jika file belum tersedia atau GitHub bermasalah.
  }

  const changedIds: string[] = []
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
      changedIds.push(product.id)
    }
  }

  let stockChanged = false
  for (const item of stockFromGithub) {
    const entry = semua.find(
      (candidate) =>
        candidate.unit_id === item.id &&
        (!candidate.status || candidate.status === 'berhasil'),
    )
    if (entry && item.status_fb !== 'sudah') {
      item.status_fb = 'sudah'
      item.waktu_post_fb = entry.waktu || ''
      stockChanged = true
    }
  }

  if (stockChanged && stockSha) {
    try {
      await ghPut(
        cfg,
        'stok.json',
        JSON.stringify(stockFromGithub, null, 2),
        'Status unit: sudah diposting (dicatat dari web)',
        stockSha,
      )
    } catch {
      // Poll berikutnya akan mencoba kembali.
    }
  }

  const pulled = await sinkronStokLokal(cfg, stockFromGithub)
  if (
    changedIds.length ||
    pulled.dibuat ||
    pulled.diperbarui ||
    stockChanged
  ) {
    emitRealtime('glm:catalog', { at: new Date().toISOString() })
  }

  return {
    configured: true,
    semua,
    jadwal,
    diubahIds: changedIds,
    dibuat: pulled.dibuat,
    diperbarui: pulled.diperbarui,
  }
}
