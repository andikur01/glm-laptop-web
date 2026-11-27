'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LogIn, ShieldCheck, Zap } from 'lucide-react'
import { api } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { AuthUser } from '@/lib/types'
import { toast } from 'sonner'

/**
 * Login ringan untuk pelanggan: CUKUP USERNAME — tanpa email, tanpa kata sandi.
 * - Username baru → WAJIB buat kata sandi (min. 6 karakter, kunci akun antar perangkat).
 * - Akun ber-sandi dari perangkat lain → diminta kata sandi di sini.
 * - Lupa sandi? → buka WhatsApp admin: username + IP laptop terkirim otomatis.
 * - AKUN TERINGAT di perangkat ini → chip di atas: klik langsung masuk, tanpa
 *   sandi & PIN (berlaku juga untuk akun tim yang pernah login di perangkat ini).
 * Staf/pemilik tetap lewat halaman Masuk dengan kata sandi.
 */
type ChipAkun = { username: string; name: string; role: string; image?: string | null }

export default function CustomerLoginDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const setUser = useApp((s) => s.setUser)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [needPassword, setNeedPassword] = useState(false)
  const [daftarBaru, setDaftarBaru] = useState(false)
  const [chips, setChips] = useState<ChipAkun[]>([])
  const [loading, setLoading] = useState(false)

  // akun yang pernah masuk di perangkat ini — tinggal klik, tanpa sandi/PIN
  useEffect(() => {
    if (!open) return
    api<{ items: ChipAkun[] }>('/api/auth/remembered')
      .then((d) => setChips(d.items.slice(0, 3)))
      .catch(() => setChips([]))
  }, [open])

  const reset = () => {
    setUsername('')
    setPassword('')
    setNeedPassword(false)
    setDaftarBaru(false)
  }

  const masukCepat = async (c: ChipAkun) => {
    setLoading(true)
    try {
      const r = await api<{ ok: boolean; user: AuthUser }>('/api/auth/remembered', {
        method: 'POST',
        json: { username: c.username },
      })
      setUser({ ...r.user })
      toast.success(`Halo lagi, ${r.user.name}! Langsung masuk — tanpa sandi & PIN.`)
      reset()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal masuk cepat')
    } finally {
      setLoading(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const r = await api<{ ok: boolean; user: AuthUser }>('/api/auth/customer', {
        method: 'POST',
        json: { username, password: password || undefined },
      })
      setUser({ ...r.user })
      toast.success(`Halo, ${r.user.name}! Selamat belanja.`)
      reset()
      onClose()
    } catch (err) {
      const d = (err as { data?: { needPassword?: boolean; daftar?: boolean } }).data
      if (d?.needPassword) {
        setNeedPassword(true)
        setDaftarBaru(!!d.daftar)
        toast.info(err instanceof Error ? err.message : 'PIN dibutuhkan')
      } else {
        toast.error(err instanceof Error ? err.message : 'Gagal masuk')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm bg-[#111111] border-white/10 text-[#F5F5F5]">
        <DialogHeader>
          <DialogTitle className="font-display">Masuk Pelanggan</DialogTitle>
        </DialogHeader>
        <p className="-mt-2 text-[13px] leading-5 text-[#8A8A8A]">
          Khusus pelanggan toko: cukup username — tanpa email. Username baru langsung jadi akun
          (kata sandi cuma diminta kalau mau kunci akun di perangkat lain).
          <span className="mt-1 block text-[#C9A96E]">
            Username dibuat sekali dan bisa kamu ganti kapan saja lewat Akun Saya di dasbor.
          </span>
        </p>

        {/* AKUN TERINGAT DI PERANGKAT INI — 1 KLIK, TANPA SANDI & PIN */}
        {chips.length > 0 && (
          <div className="rounded-xl border border-[#C9A96E]/25 bg-[#C9A96E]/[0.06] p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#C9A96E]">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Masuk cepat — perangkat ini
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {chips.map((c) => (
                <button
                  key={`${c.role}-${c.username}`}
                  type="button"
                  disabled={loading}
                  onClick={() => masukCepat(c)}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.06] hairline px-3 text-xs text-[#F5F5F5] transition-colors hover:border-[#C9A96E]/50 cursor-pointer disabled:opacity-50"
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#C9A96E]/20 text-[10px] font-bold text-[#C9A96E]">
                    {c.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[10rem] truncate">{c.name}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-[#6f6f6f]">
              Akun yang pernah masuk di laptop/HP ini — klik langsung masuk, tanpa sandi &amp; PIN.
            </p>
          </div>
        )}

        <form onSubmit={submit} className="space-y-3.5">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Username</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              required
              minLength={3}
              maxLength={20}
              pattern="[a-zA-Z0-9_.]+"
              placeholder="cth: budi"
              autoFocus
              className="mt-1.5 w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
            />
          </label>
          {needPassword && (
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">
                {daftarBaru ? 'Buat kata sandi (min. 6 karakter)' : 'Kata sandi akun'}
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={daftarBaru ? 'new-password' : 'current-password'}
                required
                minLength={6}
                placeholder="kata sandi akun"
                autoFocus
                className="mt-1.5 w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
              />
              <span className="mt-1 block text-[11px] leading-4 text-[#6f6f6f]">
                {daftarBaru
                  ? 'Kunci akunmu — kalau ganti HP/laptop, masuk pakai kata sandi ini.'
                  : 'Kata sandi yang kamu buat waktu daftar — dipakai buka akun di perangkat lain.'}
              </span>
            </label>
          )}
          <button
            type="submit"
            disabled={loading}
            className="btn-gold h-11 rounded-xl w-full text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            {loading ? 'Memproses...' : needPassword ? (daftarBaru ? 'Daftar & Buat Sandi' : 'Masuk') : 'Masuk'}
          </button>
          {/* tanpa tautan ke halaman tim — pintu staf/pemilik tetap rahasia (5x klik logo) */}
          <p className="text-[11px] text-[#6f6f6f] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Username, perangkat, dan kata sandi tercatat agar akun aman &amp; komentar buruk bisa diblokir otomatis.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  )
}
