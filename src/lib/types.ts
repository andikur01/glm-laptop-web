export type Product = {
  id: string
  code: string
  name: string
  brand: string
  category: string
  cpu: string
  ram: string
  storage: string
  gpu: string
  screen: string
  os: string | null
  desc: string
  price: number
  views?: number
  oldPrice: number | null
  minus: string
  stock: number
  rating: number | null
  image: string
  featured: boolean
  active: boolean
  /** di-tahan pembeli lewat keranjang (hilang dari etalase, tetap di Kelola) */
  reservedBy?: string | null
  reservedDevice?: string | null
  /** Facebook Marketplace: belum | sudah (dibaca dari riwayat_post.json GitHub) */
  fbStatus?: string | null
  fbPostedAt?: string | null
  createdAt: string
  updatedAt: string
}

export type Testimonial = {
  /** review = ulasan bintang pelanggan | chat = pesan resmi tim toko */
  kind?: string
  id: string
  name: string
  city: string
  rating: number
  text: string
  shown: boolean
  createdAt: string
}

export type HeroStat = { value: number; suffix: string; label: string }

export type Settings = {
  siteName: string
  logoText: string
  logoUrl: string
  introText: string
  introVideoUrl: string
  waNumber: string
  address: string
  /** alamat terstruktur untuk seksi peta footer */
  addrProvinsi: string
  addrKota: string
  addrKecamatan: string
  addrDesa: string
  addrLat: string
  addrLon: string
  email: string
  instagram: string
  tiktok: string
  heroStats: HeroStat[]
  driftWallImages: string[]
  registerEnabled: boolean
  brands: string[]
  purchaseRetentionDays: number
  googleClientId: string
}

export type AuthUser = {
  id: string
  name: string
  username: string | null
  email: string
  role: string
  provider?: string
  hasPin?: boolean
  image?: string | null
}

export type PurchaseRow = {
  id: string
  userId: string | null
  userName?: string | null
  userEmail?: string | null
  buyerName?: string | null
  unitId?: string | null
  unitCode?: string | null // ID UNIT fisik — tampil di struk & arsip
  specText?: string | null
  productCode: string
  productName: string
  productImage: string
  brand: string
  price: number
  qty?: number
  warrantyMonths: number
  deviceIp?: string | null
  deviceId?: string | null
  proofImage?: string | null
  recordedBy?: string | null
  purchasedAt: string
  note?: string | null
}

export type AccountRow = {
  passwordPlain?: string | null,
  id: string
  name: string
  username: string | null
  email: string
  role: string
  provider: string
  emailVerified: boolean
  createdAt: string
  sessions: number
  pin: string | null
  /** pelanggan: kunci perangkat pemilik akun (format IP internal 10.x.x.x) + label perangkatnya */
  deviceIp?: string | null
  deviceLabel?: string | null
  homeDeviceId?: string | null
}

export type MonitorData = {
  stats: {
    devicesTotal: number
    devicesOnline: number
    visitsToday: number
    loginsToday: number
    productsTotal: number
    lowStock: number
  ; productViews: number; boardViews: number }
  online: { name: string; role: string; path: string; device: string; ip: string; at: string; impersonatedBy?: string | null }[]
  devices: { id: string; ip: string; label: string; visits: number; firstSeenAt: string; lastSeenAt: string; online: boolean; user: { name: string; role: string } | null }[]
  logs: { id: string; actor: string; action: string; detail: string; at: string }[]
  visitsChart: { label: string; count: number }[]
  loginsChart: { label: string; count: number }[]
}

export type SessionRow = {
  id: string
  device: string
  trusted: boolean
  current: boolean
  impersonated: boolean
  lastSeenAt: string
  createdAt: string
}

export type OutboxRow = {
  id: string
  to: string
  subjek: string
  kode: string | null
  status: string
  error?: string | null
  at: string
}

export const LOCAL_IMAGES = [
  '/laptops/rog.jpg',
  '/laptops/macbook-pro.jpg',
  '/laptops/macbook-air.jpg',
  '/laptops/legion.jpg',
  '/laptops/predator.jpg',
  '/laptops/omen.jpg',
  '/laptops/msi.jpg',
  '/laptops/xps.jpg',
  '/laptops/razer.jpg',
  '/laptops/zenbook.jpg',
  '/laptops/swift.jpg',
  '/laptops/thinkpad.jpg',
]

export const CATEGORY_LABELS: Record<string, string> = {
  gaming: 'Gaming',
  kantor: 'Kerja / Office',
  desain: 'Desain',
  ultrabook: 'Ultrabook',
}
