import { db } from '@/lib/db'

export type HeroStat = { value: number; suffix: string; label: string }

export type SiteSettings = {
  siteName: string
  logoText: string
  logoUrl: string
  introText: string
  introVideoUrl: string
  waNumber: string
  address: string
  /** alamat terstruktur untuk seksi peta di footer — terisi otomatis dari tombol lokasi admin */
  addrProvinsi: string
  addrKota: string // kota / kabupaten
  addrKecamatan: string
  addrDesa: string // desa / kelurahan
  addrLat: string // koordinat toko ("-6.2"), dasar peta & navigasi
  addrLon: string
  email: string
  instagram: string
  tiktok: string
  heroStats: HeroStat[]
  registerEnabled: boolean
  brands: string[]
  /** foto dinding drift di seksi testimoni halaman utama — diganti lewat dasbor admin */
  driftWallImages: string[]
  purchaseRetentionDays: number
  googleClientId: string
}

export const SETTING_KEY = 'site'

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'GLM Laptop Store',
  logoText: 'GLM',
  logoUrl: '',
  introText: 'Laptop Impian Kamu,',
  introVideoUrl: '',
  waNumber: '6281234567890',
  address: 'Jakarta Pusat, Indonesia',
  addrProvinsi: '',
  addrKota: '',
  addrKecamatan: '',
  addrDesa: '',
  addrLat: '',
  addrLon: '',
  email: 'halo@glmstore.id',
  instagram: '',
  tiktok: '',
  heroStats: [
    { value: 1000, suffix: '+', label: 'Pelanggan Puas' },
    { value: 50, suffix: '+', label: 'Model Laptop' },
    { value: 100, suffix: '%', label: 'Original & Terpercaya' },
  ],
  registerEnabled: true,
  brands: ['ASUS', 'Apple', 'Lenovo', 'Acer', 'HP', 'MSI', 'Dell', 'Razer'],
  driftWallImages: [
    '/laptops/rog.jpg',
    '/laptops/macbook-pro.jpg',
    '/laptops/legion.jpg',
    '/laptops/omen.jpg',
    '/laptops/predator.jpg',
    '/laptops/thinkpad.jpg',
    '/laptops/xps.jpg',
    '/laptops/razer.jpg',
  ],
  purchaseRetentionDays: 30,
  googleClientId: '',
}

export async function getSettings(): Promise<SiteSettings> {
  const row = await db.setting.findUnique({ where: { key: SETTING_KEY } })
  if (!row) return DEFAULT_SETTINGS
  try {
    const parsed = JSON.parse(row.value)
    return { ...DEFAULT_SETTINGS, ...parsed }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export async function saveSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const current = await getSettings()
  const next = { ...current, ...patch }
  const value = JSON.stringify(next)
  await db.setting.upsert({
    where: { key: SETTING_KEY },
    update: { value },
    create: { key: SETTING_KEY, value },
  })
  return next
}
