/** Turn a raw User-Agent into a short human readable device label. */
export function deviceLabel(ua: string | null | undefined): string {
  if (!ua) return 'Perangkat tidak dikenal'
  const s = ua.toLowerCase()

  let os = 'Perangkat'
  if (s.includes('windows')) os = 'Windows'
  else if (s.includes('android')) os = 'Android'
  else if (s.includes('iphone') || s.includes('ipad')) os = 'iPhone/iPad'
  else if (s.includes('mac os') || s.includes('macintosh')) os = 'Mac'
  else if (s.includes('linux') && !s.includes('android')) os = 'Linux'

  let browser = ''
  if (s.includes('edg/')) browser = 'Edge'
  else if (s.includes('opr/') || s.includes('opera')) browser = 'Opera'
  else if (s.includes('chrome') && !s.includes('chromium')) browser = 'Chrome'
  else if (s.includes('firefox')) browser = 'Firefox'
  else if (s.includes('safari')) browser = 'Safari'

  // merek HP/laptop yang bisa dikenali dari UA (vendor string)
  const brands: Array<[string, string[]]> = [
    ['Samsung', ['sm-', 'samsung']],
    ['Xiaomi', ['redmi', 'poco', 'mi ', 'xiaomi', 'm2101', '2112']],
    ['OPPO', ['oppo', 'cph']],
    ['vivo', ['vivo', 'vivo ']],
    ['Realme', ['realme', 'rmx']],
    ['Infinix', ['infinix']],
    ['Asus', ['asus', 'rog phone']],
    ['iPhone', ['iphone', 'ipad']],
    ['MacBook', ['macintosh', 'mac os']],
    ['ThinkPad', ['thinkpad']],
  ]
  let brand = ''
  for (const [name, needles] of brands) {
    if (needles.some((n) => s.includes(n))) {
      brand = name
      break
    }
  }

  const parts = [brand, browser ? `${browser} di ${os}` : os].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Perangkat tidak dikenal'
}

/**
 * IP asli klien (memperhatikan proxy/CDN). Dipakai untuk moderasi komentar:
 * komentar buruk dari perangkat/IP yang sama bisa ditolak otomatis.
 */
export function clientIp(req: { headers: { get(name: string): string | null } }): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return (
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    'tidak diketahui'
  )
}

/**
 * "IP perangkat" — kunci perangkat yang ditampilkan berformat IP internal (10.x.x.x).
 * Bukan IP internet asli (yang tidak bisa jadi andalan): ini turunan stabil dari
 * kunci perangkat, jadi perangkat yang sama selalu dapat nomor yang sama dan dua
 * perangkat berbeda selalu terlihat berbeda di dasbor admin.
 */
export function devicePseudoIp(deviceId: string): string {
  let h = 0
  for (let i = 0; i < deviceId.length; i++) {
    h = (h * 31 + deviceId.charCodeAt(i)) >>> 0
  }
  const a = (h >>> 8) & 255
  const b = (h >>> 16) & 255
  const c = (h >>> 24) & 255
  return `10.${a}.${b}.${c}`
}
