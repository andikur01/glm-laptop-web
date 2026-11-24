export async function api<T = unknown>(path: string, options?: RequestInit & { json?: unknown; form?: FormData }): Promise<T> {
  const { json, form, ...rest } = options || {}
  const res = await fetch(path, {
    ...rest,
    headers: {
      ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(rest.headers || {}),
    },
    body: json !== undefined ? JSON.stringify(json) : (form ?? rest.body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || 'Terjadi kesalahan. Coba lagi.')
    throw Object.assign(err, { status: res.status, data })
  }
  return data as T
}

export function rupiah(n: number): string {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(n)
}

export function waktuLengkap(iso: string | Date): string {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function waktuRelatif(iso: string | Date): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'baru saja'
  if (m < 60) return `${m} menit lalu`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} jam lalu`
  const d = Math.floor(h / 24)
  return `${d} hari lalu`
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  if (!domain) return email
  return `${name.slice(0, 2)}${'*'.repeat(Math.max(name.length - 2, 1))}@${domain}`
}

export function labelAksi(action: string): string {
  const map: Record<string, string> = {
    LOGIN: 'Masuk',
    LOGIN_GAGAL: 'Masuk gagal',
    DAFTAR: 'Mendaftar',
    VERIFIKASI_PIN: 'Verifikasi perangkat',
    LOGOUT: 'Keluar',
    PRODUK_TAMBAH: 'Tambah produk',
    PRODUK_UBAH: 'Ubah produk',
    PRODUK_HAPUS: 'Hapus produk',
    PENGATURAN: 'Pengaturan',
    AKUN_TAMBAH: 'Buat akun',
    AKUN_UBAH: 'Ubah akun',
    AKUN_HAPUS: 'Hapus akun',
    AKUN_PIN_RESET: 'Reset PIN',
    MELIHAT_SEBAGAI: 'Melihat sebagai',
    TESTIMONI: 'Ulasan',
    EMAIL_UBAH: 'Ganti email',
    SANDI_UBAH: 'Ganti sandi',
    PIN_UBAH: 'Ganti PIN',
  }
  return map[action] || action
}

export function warnaAksi(action: string): string {
  if (action === 'LOGIN_GAGAL') return 'text-[#e5484d]'
  if (action.startsWith('PRODUK')) return 'text-[#c9a96e]'
  if (action.startsWith('AKUN') || action === 'MELIHAT_SEBAGAI') return 'text-[#8ecae6]'
  return 'text-[#a3a3a3]'
}
