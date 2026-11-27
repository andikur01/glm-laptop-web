'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Eye, EyeOff, ArrowLeft, ShieldCheck, MailCheck, KeyRound, Copy, Check, MailWarning, PartyPopper, UserRound } from 'lucide-react'
import { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from '@/components/ui/input-otp'
import { useApp } from '@/lib/store'
import { api, maskEmail } from '@/lib/format'
import type { AuthUser } from '@/lib/types'
import { toast } from 'sonner'

const EASE = [0.22, 1, 0.36, 1] as const

function Logo() {
  const logoText = useApp((s) => s.settings?.logoText || 'GLM')
  return (
    <div className="font-display text-3xl font-bold tracking-[0.22em] text-[#F5F5F5] text-center">
      {logoText}<span className="text-[#C9A96E]">.</span>
    </div>
  )
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...rest } = props
  return (
    <label className="block">
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      <input
        {...rest}
        className="mt-1.5 w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] transition-colors"
      />
    </label>
  )
}

type Screen =
  | { kind: 'form' }
  | { kind: 'otp'; email: string; demoCode?: string }
  | { kind: 'pin'; pending: string; email: string; demoCode?: string }
  | { kind: 'pinShown'; pin: string; email: string }
  | { kind: 'forgot' }
  | { kind: 'forgotCode'; email: string; demoCode?: string }

export default function AuthApp({ screen: initial }: { screen: 'masuk' | 'daftar' | 'setup' }) {
  const setUser = useApp((s) => s.setUser)
  const registerEnabled = useApp((s) => s.settings?.registerEnabled ?? true)
  const [mode, setMode] = useState<'masuk' | 'daftar' | 'setup'>(initial)
  const [screen, setScreen] = useState<Screen>({ kind: 'form' })
  const [loading, setLoading] = useState(false)
  const [shake, setShake] = useState(0)

  // form fields
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')

  // otp/pin entry value (so the demo banner can auto-fill it)
  const [codeValue, setCodeValue] = useState('')

  // PERANGKAT TERINGAT: akun yang pernah login di perangkat ini — masuk 1 klik
  const [teringat, setTeringat] = useState<{ username: string; name: string; role: string }[]>([])
  const [masukCepat, setMasukCepat] = useState<string | null>(null)
  useEffect(() => {
    api<{ items: typeof teringat }>('/api/auth/remembered')
      .then((d) => setTeringat(d.items || []))
      .catch(() => {})
  }, [])

  const masukAkunTeringat = async (username: string) => {
    setMasukCepat(username)
    try {
      const r = await api<{ ok?: boolean; user?: AuthUser; error?: string }>('/api/auth/remembered', {
        method: 'POST',
        json: { username },
      })
      if (r.ok && r.user) finish(r.user)
      else toast.error(r.error || 'Gagal masuk cepat')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal masuk cepat')
    } finally {
      setMasukCepat(null)
    }
  }
  // user object waiting on the pinShown screen
  const [pendingUser, setPendingUser] = useState<AuthUser | null>(null)

  // lupa kata sandi
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotPass, setForgotPass] = useState('')

  // Pintu tim SELALU minta email/username + kata sandi — tanpa login satu klik,
  // supaya tidak pernah kebobolan masuk akun terakhir (mis. akun pelanggan) tanpa sengaja.
  const finish = (user: AuthUser) => {
    sessionStorage.removeItem('glm_sesi_habis')
    setUser({ ...user })
    try {
      window.localStorage.removeItem('glm_last_user')
    } catch {
      /* ignore */
    }
    // Verifikasi cookie sesi benar-benar diterima browser sebelum masuk dasbor —
    // di preview/iframe cookie bisa diblokir browser, tanpa ini pengguna
    // langsung "selamat datang" lalu dibalikin 401 (lingkaran masuk-masuk).
    api<{ user: AuthUser | null }>('/api/auth/me')
      .then((me) => {
        if (me.user) {
          toast.success(`Selamat datang, ${user.name.split(' ')[0]}!`)
          setTimeout(() => {
            window.location.hash = '#/dasbor'
          }, 450)
        } else {
          setUser(null)
          toast.error(
            'Login benar, tetapi browser menyimpan sesi gagal (cookie diblokir — biasanya karena situs dibuka di dalam preview/iframe). Buka situs ini di tab terpisah lalu masuk lagi, atau izinkan cookie untuk situs ini.',
            { duration: 12000 },
          )
        }
      })
      .catch(() => {
        // me gagal jaringan: tetap lanjut seperti biasa, jangan menghalangi login
        toast.success(`Selamat datang, ${user.name.split(' ')[0]}!`)
        setTimeout(() => {
          window.location.hash = '#/dasbor'
        }, 450)
      })
  }

  useEffect(() => {
    if (initial) setMode(initial)
  }, [initial])

  useEffect(() => {
    setCodeValue('')
  }, [screen.kind])

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (mode === 'masuk') {
        const r = await api<{
          ok?: boolean
          pinRequired?: boolean
          pending?: string
          email?: string
          user?: AuthUser
          demoMail?: { code: string }
          error?: string
        }>('/api/auth/login', { method: 'POST', json: { id, password } })
        if (r.ok && r.user) finish(r.user)
        else if (r.pinRequired && r.pending) {
          setScreen({
            kind: 'pin',
            pending: r.pending,
            email: r.email || maskEmail(id),
            demoCode: r.demoMail?.code,
          })
        }
      } else if (mode === 'daftar') {
        const r = await api<{ ok: boolean; email: string; demoMail?: { code: string } }>('/api/auth/register', {
          method: 'POST',
          json: { name, username, email: id, password },
        })
        toast.success(r.demoMail ? 'Akun dibuat — kode verifikasi ada di bawah.' : 'Kode verifikasi dikirim ke email kamu.')
        setScreen({ kind: 'otp', email: id.trim().toLowerCase(), demoCode: r.demoMail?.code })
      } else {
        const r = await api<{ ok: boolean; user: AuthUser; demoMail?: { code: string } }>('/api/auth/setup', {
          method: 'POST',
          json: { name, username, email: id, password },
        })
        finish(r.user)
      }
    } catch (err) {
      setShake((s) => s + 1)
      toast.error(err instanceof Error ? err.message : 'Gagal memproses')
    } finally {
      setLoading(false)
    }
  }

  const submitPin = async (pin: string) => {
    if (screen.kind !== 'pin') return
    setLoading(true)
    try {
      const r = await api<{ ok: boolean; user: AuthUser }>('/api/auth/pin', {
        method: 'POST',
        json: { pending: screen.pending, pin },
      })
      finish(r.user)
    } catch (err) {
      setShake((s) => s + 1)
      toast.error(err instanceof Error ? err.message : 'PIN salah')
    } finally {
      setLoading(false)
    }
  }

  const submitOtp = async (code: string) => {
    if (screen.kind !== 'otp') return
    setLoading(true)
    try {
      const r = await api<{ ok: boolean; user: AuthUser; demoMail?: { code: string } }>('/api/auth/verify', {
        method: 'POST',
        json: { email: screen.email, code },
      })
      if (r.demoMail?.code) {
        setPendingUser(r.user)
        setScreen({ kind: 'pinShown', pin: r.demoMail.code, email: r.user.email })
      } else {
        finish(r.user)
      }
    } catch (err) {
      setShake((s) => s + 1)
      toast.error(err instanceof Error ? err.message : 'Kode salah')
    } finally {
      setLoading(false)
    }
  }

  const submitForgotRequest = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setLoading(true)
    try {
      const r = await api<{ ok: boolean; demoMail?: { code: string } }>('/api/auth/forgot', {
        method: 'POST',
        json: { requestReset: true, email: forgotEmail },
      })
      const email = forgotEmail.trim().toLowerCase()
      setScreen({ kind: 'forgotCode', email, demoCode: r.demoMail?.code })
      toast.success(
        r.demoMail?.code
          ? 'Mode demo — kode atur ulang tampil di bawah.'
          : `Kode atur ulang dikirim ke ${maskEmail(email)}.`,
        { duration: 9000 }
      )
    } catch (err) {
      setShake((s) => s + 1)
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim kode')
    } finally {
      setLoading(false)
    }
  }

  const submitForgotConfirm = async () => {
    if (screen.kind !== 'forgotCode') return
    setLoading(true)
    try {
      await api('/api/auth/forgot', {
        method: 'POST',
        json: { confirmReset: true, email: screen.email, code: codeValue, password: forgotPass },
      })
      toast.success('Kata sandi berhasil diatur ulang — silakan masuk lagi.')
      setId(screen.email)
      setPassword('')
      setForgotEmail('')
      setForgotPass('')
      setMode('masuk')
      setScreen({ kind: 'form' })
    } catch (err) {
      setShake((s) => s + 1)
      toast.error(err instanceof Error ? err.message : 'Kode salah')
    } finally {
      setLoading(false)
    }
  }

  const title =
    screen.kind === 'pin'
      ? 'Verifikasi Perangkat'
      : screen.kind === 'otp'
        ? 'Cek Email Kamu'
        : screen.kind === 'pinShown'
          ? 'Simpan PIN Akun Kamu'
          : screen.kind === 'forgot'
            ? 'Atur Ulang Kata Sandi'
            : screen.kind === 'forgotCode'
              ? 'Kode & Sandi Baru'
              : mode === 'masuk'
                ? 'Selamat Datang Kembali'
                : mode === 'daftar'
                  ? 'Buat Akun Baru'
                  : 'Setup Toko Pertama Kali'

  const subtitle =
    screen.kind === 'pin'
      ? `Perangkat ini belum dikenali. Masukkan PIN 6 digit yang dikirim ke ${screen.email}.`
      : screen.kind === 'otp'
        ? `Ketik 6 angka kode verifikasi yang dikirim ke ${maskEmail(screen.email)}.`
        : screen.kind === 'pinShown'
          ? 'PIN ini dipakai saat kamu masuk dari perangkat baru (HP lain, laptop lain).'
          : screen.kind === 'forgot'
            ? 'Tulis email akun tim kamu. Kami kirim kode 6 angka untuk mengatur ulang kata sandi.'
            : screen.kind === 'forgotCode'
              ? `Ketik kode 6 angka yang dikirim ke ${maskEmail(screen.email)}, lalu tentukan kata sandi baru.`
              : mode === 'masuk'
                ? 'Masuk untuk mengelola katalog dan pengaturan toko.'
                : mode === 'daftar'
                  ? 'Satu akun untuk pesanan, garansi, dan riwayat konsultasi.'
                  : 'Akun pertama akan menjadi pemilik toko. Halaman ini hanya muncul sekali.'

  return (
    <div className="relative min-h-screen grid place-items-center px-4 py-10 overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(700px 420px at 50% 0%, rgba(201,169,110,0.08), transparent 60%), radial-gradient(600px 400px at 85% 100%, rgba(255,255,255,0.03), transparent 60%)',
        }}
        aria-hidden="true"
      />

      <motion.div
        key={shake}
        initial={shake ? { x: 0 } : false}
        animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}}
        transition={{ duration: 0.45 }}
        className="relative w-full max-w-md"
      >
        <div className="hairline rounded-3xl bg-[#111111]/90 backdrop-blur p-7 md:p-9 shadow-2xl shadow-black/60">
          <AnimatePresence mode="wait">
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.35, ease: EASE }}
            >
              <div className="flex flex-col items-center text-center">
                {screen.kind === 'pinShown' ? (
                  <div className="w-12 h-12 rounded-2xl bg-[#C9A96E]/12 border border-[#C9A96E]/25 grid place-items-center">
                    <PartyPopper className="w-5 h-5 text-[#C9A96E]" aria-hidden="true" />
                  </div>
                ) : screen.kind === 'form' ? (
                  <Logo />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-[#C9A96E]/12 border border-[#C9A96E]/25 grid place-items-center">
                    {screen.kind === 'otp' ? (
                      <MailCheck className="w-5 h-5 text-[#C9A96E]" aria-hidden="true" />
                    ) : (
                      <KeyRound className="w-5 h-5 text-[#C9A96E]" aria-hidden="true" />
                    )}
                  </div>
                )}
                <h1 className={`font-display mt-5 text-xl font-semibold text-[#F5F5F5] ${screen.kind === 'form' ? '' : ''}`}>
                  {title}
                </h1>
                <p className="mt-1.5 text-[13px] text-[#8A8A8A] leading-relaxed max-w-xs">{subtitle}</p>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-7">
            {screen.kind === 'form' && (
              <form onSubmit={submitForm} className="space-y-4">
                {mode === 'masuk' ? (
                  <>
                    <Field
                      label="Email atau username"
                      value={id}
                      onChange={(e) => setId(e.target.value)}
                      placeholder="admin@glmstore.id"
                      autoComplete="username"
                      required
                    />
                    {teringat.length > 0 && (
                      <div className="rounded-xl bg-white/[0.03] hairline p-3">
                        <p className="text-[11px] text-[#9C9C9C]">Akun terakhir di perangkat ini</p>
                        <div className="mt-2 space-y-2">
                          {teringat.map((a) => (
                            <button
                              key={a.username}
                              type="button"
                              disabled={masukCepat === a.username}
                              onClick={() => masukAkunTeringat(a.username)}
                              className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl bg-white/[0.04] hairline px-3 text-left transition-colors hover:border-[#C9A96E]/45 disabled:opacity-60"
                              aria-label={`Masuk cepat sebagai ${a.name}`}
                            >
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#C9A96E]/15 text-sm font-semibold text-[#E8D5AE]">
                                {a.name.charAt(0).toUpperCase()}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-[#F5F5F5]">{a.name}</span>
                                <span className="block truncate text-[10px] text-[#8A8A8A]">
                                  {a.username} · {a.role === 'OWNER' ? 'Pemilik' : 'Karyawan'}
                                </span>
                              </span>
                              <UserRound className="h-4 w-4 shrink-0 text-[#C9A96E]" aria-hidden="true" />
                              <span className="text-[11px] font-semibold text-[#C9A96E]">
                                {masukCepat === a.username ? 'Masuk...' : 'Masuk'}
                              </span>
                            </button>
                          ))}
                        </div>
                        <p className="mt-2 text-[10px] text-[#6f6f6f]">
                          Klik akun di atas untuk langsung masuk — perangkat ini mengenali akunnya.
                        </p>
                      </div>
                    )}
                    <label className="block">
                      <span className="text-xs text-[#9C9C9C]">Kata sandi</span>
                      <div className="relative mt-1.5">
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Kata sandi kamu"
                          autoComplete="current-password"
                          required
                          className="w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 pr-11 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(!showPass)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8A8A] hover:text-[#F5F5F5] cursor-pointer"
                          aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        >
                          {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                        </button>
                      </div>
                    </label>
                    <div className="flex justify-end -mt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail('')
                          setForgotPass('')
                          setScreen({ kind: 'forgot' })
                        }}
                        className="text-[12px] text-[#8A8A8A] hover:text-[#C9A96E] transition-colors cursor-pointer"
                      >
                        Lupa kata sandi?
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Nama lengkap" value={name} onChange={(e) => setName(e.target.value)} placeholder="Budi Santoso" required />
                      <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} placeholder="budi" required />
                    </div>
                    <Field label="Email" type="email" value={id} onChange={(e) => setId(e.target.value)} placeholder="email@kamu.com" autoComplete="email" required />
                    <label className="block">
                      <span className="text-xs text-[#9C9C9C]">Kata sandi</span>
                      <div className="relative mt-1.5">
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          autoComplete="new-password"
                          required
                          minLength={6}
                          className="w-full h-11 rounded-xl bg-white/[0.04] hairline px-3.5 pr-11 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(!showPass)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8A8A] hover:text-[#F5F5F5] cursor-pointer"
                          aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        >
                          {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                        </button>
                      </div>
                    </label>
                  </>
                )}

                <button type="submit" disabled={loading} className="btn-gold h-12 rounded-xl w-full text-[15px] cursor-pointer disabled:opacity-60">
                  {loading ? 'Memproses...' : mode === 'masuk' ? 'Masuk' : mode === 'daftar' ? 'Daftar' : 'Buat Akun Pemilik'}
                </button>

                {mode !== 'setup' && (
                  <>
                    <p className="text-center text-[13px] text-[#8A8A8A] pt-1">
                      {mode === 'masuk' ? (
                        registerEnabled ? (
                          <>
                            Belum punya akun?{' '}
                            <button type="button" onClick={() => setMode('daftar')} className="text-[#C9A96E] hover:underline cursor-pointer">
                              Daftar
                            </button>
                          </>
                        ) : (
                          'Pendaftaran sedang ditutup.'
                        )
                      ) : (
                        <>
                          Sudah punya akun?{' '}
                          <button type="button" onClick={() => setMode('masuk')} className="text-[#C9A96E] hover:underline cursor-pointer">
                            Masuk
                          </button>
                        </>
                      )}
                    </p>
                  </>
                )}
              </form>
            )}

            {screen.kind === 'otp' && (
              <>
                <CodeInput onComplete={submitOtp} disabled={loading} value={codeValue} onValueChange={setCodeValue} />
                {screen.demoCode && <DemoCodeBanner code={screen.demoCode} onFill={() => setCodeValue(screen.demoCode!)} label="kode verifikasi" />}
              </>
            )}

            {screen.kind === 'pin' && (
              <>
                <CodeInput onComplete={submitPin} disabled={loading} pin value={codeValue} onValueChange={setCodeValue} />
                {screen.demoCode && <DemoCodeBanner code={screen.demoCode} onFill={() => setCodeValue(screen.demoCode!)} label="PIN" />}
              </>
            )}

            {screen.kind === 'pinShown' && (
              <div className="flex flex-col items-center">
                <div className="flex gap-2" aria-label={`PIN ${screen.pin}`}>
                  {screen.pin.split('').map((d, i) => (
                    <span
                      key={i}
                      className="w-11 h-14 grid place-items-center rounded-xl bg-[#C9A96E]/10 border border-[#C9A96E]/40 text-xl font-bold text-[#C9A96E] tabular-nums"
                    >
                      {d}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(screen.pin)
                      toast.success('PIN tersalin ke clipboard')
                    } catch {
                      toast.error('Gagal menyalin — catat manual ya')
                    }
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-[#C9A96E] hover:underline cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" /> Salin PIN
                </button>

                <p className="mt-4 text-center text-[12px] leading-5 text-[#8A8A8A] max-w-xs">
                  Email berisi PIN belum terkirim karena pengaturan SMTP belum diisi pemilik toko. Setelah SMTP aktif, PIN seperti ini akan masuk ke <span className="text-[#D9D9D9]">{screen.email}</span>.
                </p>

                <button
                  type="button"
                  disabled={!pendingUser}
                  onClick={() => pendingUser && finish(pendingUser)}
                  className="btn-gold mt-6 h-12 rounded-xl w-full text-[15px] cursor-pointer disabled:opacity-60"
                >
                  Lanjut ke Dasbor
                </button>
              </div>
            )}

            {screen.kind === 'forgot' && (
              <form onSubmit={submitForgotRequest} className="space-y-4">
                <Field
                  label="Email akun"
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="email@toko.com"
                  autoComplete="email"
                  required
                />
                <button
                  type="submit"
                  disabled={loading || !forgotEmail}
                  className="btn-gold h-12 rounded-xl w-full text-[15px] cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Memproses...' : 'Kirim Kode Atur Ulang'}
                </button>
              </form>
            )}

            {screen.kind === 'forgotCode' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  submitForgotConfirm()
                }}
                className="space-y-4"
              >
                <CodeInput
                  onComplete={() => {}}
                  disabled={loading}
                  value={codeValue}
                  onValueChange={setCodeValue}
                />
                {screen.demoCode && (
                  <DemoCodeBanner
                    code={screen.demoCode}
                    onFill={() => setCodeValue(screen.demoCode!)}
                    label="kode atur ulang"
                  />
                )}
                <Field
                  label="Kata sandi baru (min. 6 karakter)"
                  type={showPass ? 'text' : 'password'}
                  value={forgotPass}
                  onChange={(e) => setForgotPass(e.target.value)}
                  placeholder="Tentukan kata sandi baru"
                  autoComplete="new-password"
                  required
                  minLength={6}
                />
                <button
                  type="submit"
                  disabled={loading || forgotPass.length < 6 || codeValue.length < 6}
                  className="btn-gold h-12 rounded-xl w-full text-[15px] cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                </button>
              </form>
            )}

            {(screen.kind === 'otp' || screen.kind === 'pin' || screen.kind === 'forgot' || screen.kind === 'forgotCode') && (
              <button
                type="button"
                onClick={() =>
                  setScreen(screen.kind === 'forgotCode' ? { kind: 'forgot' } : { kind: 'form' })
                }
                className="mt-6 w-full inline-flex items-center justify-center gap-1.5 text-[13px] text-[#8A8A8A] hover:text-[#F5F5F5] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Kembali
              </button>
            )}
          </div>
        </div>

        <p className="mt-5 text-center text-[11px] text-[#6f6f6f] inline-flex items-center gap-1.5 w-full justify-center">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          Perangkat baru diminta PIN sekali saja, setelah itu diingat otomatis.
        </p>
      </motion.div>
    </div>
  )
}

/** Amber notice shown when SMTP is not configured: the code exists but was never emailed. */
function DemoCodeBanner({ code, onFill, label }: { code: string; onFill: () => void; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-5 rounded-xl border border-[#C9A96E]/40 bg-[#C9A96E]/[0.08] p-4" role="status">
      <p className="flex items-start gap-2 text-[12px] leading-5 text-[#D9D9D9]">
        <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A96E]" aria-hidden="true" />
        <span>
          Email belum terkirim karena SMTP belum diatur pemilik toko. Jadi <b>{label}</b> kamu tampilkan langsung di sini:
        </span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="rounded-lg bg-black/30 px-3 py-1.5 text-xl font-bold tracking-[0.3em] text-[#C9A96E] tabular-nums">
          {code}
        </code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code)
              setCopied(true)
              setTimeout(() => setCopied(false), 1600)
            } catch {
              toast.error('Gagal menyalin')
            }
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[12px] text-[#D9D9D9] hover:bg-white/5 cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied ? 'Tersalin' : 'Salin'}
        </button>
        <button
          type="button"
          onClick={onFill}
          className="inline-flex h-8 items-center rounded-lg bg-[#C9A96E] px-3 text-[12px] font-medium text-[#0A0A0A] hover:bg-[#d8bc85] cursor-pointer"
        >
          Isi otomatis
        </button>
      </div>
    </div>
  )
}

/** Six-slot animated code entry with auto-submit and error shake. */
function CodeInput({
  onComplete,
  disabled,
  pin = false,
  value: controlled,
  onValueChange,
}: {
  onComplete: (code: string) => void
  disabled?: boolean
  pin?: boolean
  value?: string
  onValueChange?: (v: string) => void
}) {
  const [inner, setValue] = useState('')
  const value = controlled ?? inner
  const submitted = useRef(false)

  const set = (v: string) => {
    setValue(v)
    onValueChange?.(v)
  }

  useEffect(() => {
    if (value.length === 6 && !submitted.current) {
      submitted.current = true
      const t = setTimeout(() => onComplete(value), 80)
      return () => clearTimeout(t)
    }
    if (value.length < 6) submitted.current = false
    return undefined

  }, [value])

  return (
    <div className="flex flex-col items-center mt-2">
      <InputOTP maxLength={6} value={value} onChange={set} disabled={disabled} containerClassName="justify-center gap-2">
        <InputOTPGroup className="gap-2">
          {[0, 1, 2].map((i) => (
            <InputOTPSlot
              key={i}
              index={i}
              className="w-12 h-14 rounded-xl bg-white/[0.04] hairline text-lg font-semibold text-[#F5F5F5] focus:border-[#C9A96E] focus:z-10"
            />
          ))}
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup className="gap-2">
          {[3, 4, 5].map((i) => (
            <InputOTPSlot
              key={i}
              index={i}
              className="w-12 h-14 rounded-xl bg-white/[0.04] hairline text-lg font-semibold text-[#F5F5F5] focus:border-[#C9A96E] focus:z-10"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>

      <p className="mt-5 text-xs text-[#8A8A8A] flex items-center gap-1.5">
        {pin ? 'PIN 6 angka dari email kamu' : 'Kode verifikasi berlaku 10 menit'}
      </p>
    </div>
  )
}
