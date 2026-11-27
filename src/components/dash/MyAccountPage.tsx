'use client'

import { useEffect, useState } from 'react'
import { MonitorSmartphone, Trash2, KeyRound, Mail } from 'lucide-react'
import { api, waktuLengkap, waktuRelatif } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { SessionRow } from '@/lib/types'
import { toast } from 'sonner'

export default function MyAccountPage() {
  const user = useApp((s) => s.user)
  const isOwner = user?.role === 'OWNER'
  const [name, setName] = useState(user?.name || '')
  const [username, setUsername] = useState(user?.username || '')
  const [savingProfile, setSavingProfile] = useState(false)

  // email change
  const [newEmail, setNewEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [emailStep, setEmailStep] = useState<'idle' | 'code'>('idle')

  // password — alur 2 langkah: sandi lama → verifikasi (PIN dikirim ke email) → sandi baru
  const [passStep, setPassStep] = useState<'old' | 'code' | 'new'>('old')
  const [curPass, setCurPass] = useState('')
  const [passCode, setPassCode] = useState('')
  const [newPass, setNewPass] = useState('')

  // pin
  const [curPin, setCurPin] = useState('')
  const [withPass, setWithPass] = useState('')
  const [newPin, setNewPin] = useState('')

  const [sessions, setSessions] = useState<SessionRow[]>([])

  const loadSessions = () =>
    api<{ items: SessionRow[] }>('/api/auth/sessions').then((d) => setSessions(d.items)).catch(() => {})

  useEffect(() => {
    loadSessions()
  }, [])

  const saveProfile = async () => {
    setSavingProfile(true)
    try {
      await api('/api/auth/account', { method: 'PATCH', json: { name, username } })
      useApp.setState((s) => ({ user: s.user ? { ...s.user, name, username } : null }))
      toast.success('Profil diperbarui')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSavingProfile(false)
    }
  }

  const requestEmailCode = async () => {
    try {
      const r = await api<{ demoMail?: { code: string } }>('/api/auth/account', {
        method: 'PATCH',
        json: { requestEmailCode: true, newEmail },
      })
      setEmailStep('code')
      toast.success(
        r.demoMail?.code
          ? `Mode demo. Kode kamu: ${r.demoMail.code}`
          : 'Kode dikirim ke email lama kamu',
        { duration: 9000 }
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim kode')
    }
  }

  // pemilik: ganti email sendiri tanpa OTP
  const changeEmailDirect = async () => {
    try {
      await api('/api/auth/account', { method: 'PATCH', json: { directEmail: true, newEmail } })
      useApp.setState((s) => ({ user: s.user ? { ...s.user, email: newEmail } : null }))
      setNewEmail('')
      toast.success('Email berhasil diganti')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengganti email')
    }
  }

  const confirmEmail = async () => {
    try {
      await api('/api/auth/account', { method: 'PATCH', json: { confirmEmailCode: true, newEmail, code: emailCode } })
      useApp.setState((s) => ({ user: s.user ? { ...s.user, email: newEmail } : null }))
      setEmailStep('idle')
      setNewEmail('')
      setEmailCode('')
      toast.success('Email berhasil diganti')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Kode salah')
    }
  }

  // langkah 1: cek sandi lama → server mengirim PIN ke email
  const verifyOldPassword = async () => {
    try {
      const r = await api<{ demoMail?: { code: string } }>('/api/auth/account', {
        method: 'PATCH',
        json: { requestPasswordChange: true, currentPassword: curPass },
      })
      setPassStep('code')
      toast.success(
        r.demoMail?.code
          ? `Terverifikasi! Mode demo — PIN kamu: ${r.demoMail.code}`
          : 'Terverifikasi! PIN dikirim ke email kamu',
        { duration: 9000 }
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verifikasi gagal')
    }
  }

  // langkah 3: simpan sandi baru (kode verifikasi dicek server saat ini)
  const saveNewPassword = async () => {
    try {
      await api('/api/auth/account', {
        method: 'PATCH',
        json: { confirmPasswordChange: true, code: passCode, password: newPass },
      })
      toast.success('Kata sandi berhasil diganti')
      setCurPass(''); setPassCode(''); setNewPass(''); setPassStep('old')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengganti sandi')
    }
  }

  const changePin = async () => {
    try {
      const r = await api<{ demoMail?: { code: string } }>('/api/auth/account', {
        method: 'PATCH',
        json: { pin: newPin, currentPin: curPin, withPassword: withPass },
      })
      setCurPin('')
      setWithPass('')
      setNewPin('')
      useApp.setState((s) => ({ user: s.user ? { ...s.user, hasPin: true } : null }))
      toast.success(r.demoMail?.code ? `PIN diganti. Mode demo: PIN baru ${r.demoMail.code}` : 'PIN diganti dan dikirim ke email', { duration: 9000 })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengganti PIN')
    }
  }

  const revoke = async (id: string) => {
    try {
      await api(`/api/auth/sessions?id=${id}`, { method: 'DELETE' })
      toast.success('Sesi dicabut')
      loadSessions()
    } catch {
      toast.error('Gagal mencabut sesi')
    }
  }

  return (
    <div className="space-y-6 pb-16">
      <Section title="Profil" desc="Nama ini yang tampil di log aktivitas dan pemantauan.">
        <div className="grid sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Nama</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inp} />
          </label>
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} className={inp} />
          </label>
        </div>
        <div className="mt-4">
          <button type="button" onClick={saveProfile} disabled={savingProfile} className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-60">
            {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </Section>

      <Section
        title="Email"
        desc={
          isOwner
            ? `Email aktif: ${user?.email || ''}. Sebagai pemilik, kamu bisa langsung mengganti email tanpa kode.`
            : `Email aktif: ${user?.email || ''}. Untuk keamanan, kode verifikasi dikirim ke email lama kamu.`
        }
      >
        <div className="grid sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-xs text-[#9C9C9C]">Email baru</span>
            <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={inp} placeholder="email@baru.com" />
          </label>
          {isOwner ? (
            <div className="flex items-end">
              <button
                type="button"
                onClick={changeEmailDirect}
                disabled={!newEmail || newEmail === user?.email}
                className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-50"
              >
                Ganti Email
              </button>
            </div>
          ) : emailStep === 'code' ? (
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">Kode verifikasi (dari email lama)</span>
              <div className="flex gap-2">
                <input value={emailCode} onChange={(e) => setEmailCode(e.target.value)} className={inp} placeholder="6 angka" inputMode="numeric" maxLength={6} />
                <button type="button" onClick={confirmEmail} className="btn-gold h-10 px-4 rounded-xl text-sm cursor-pointer shrink-0">
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </label>
          ) : (
            <div className="flex items-end">
              <button
                type="button"
                onClick={requestEmailCode}
                disabled={!newEmail}
                className="btn-outline h-10 px-4 rounded-xl text-sm text-[#EDEDED] cursor-pointer disabled:opacity-50"
              >
                Kirim Kode Verifikasi
              </button>
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Kata Sandi"
        desc="Alur aman: sandi lama → verifikasi (PIN dikirim ke email) → sandi baru."
      >
        {passStep === 'old' && (
          <div className="grid sm:grid-cols-2 gap-3.5 items-end">
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">Kata sandi sekarang</span>
              <input type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} className={inp} autoComplete="current-password" />
            </label>
            <div>
              <button
                type="button"
                onClick={verifyOldPassword}
                disabled={!curPass}
                className="btn-outline h-10 px-5 rounded-xl text-sm text-[#EDEDED] cursor-pointer disabled:opacity-50"
              >
                Verifikasi
              </button>
            </div>
          </div>
        )}

        {passStep === 'code' && (
          <div className="grid sm:grid-cols-2 gap-3.5 items-end">
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">PIN verifikasi (dikirim ke email kamu)</span>
              <input
                value={passCode}
                onChange={(e) => setPassCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                className={inp}
                placeholder="6 angka"
                inputMode="numeric"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPassStep('new')}
                disabled={passCode.length !== 6}
                className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-50"
              >
                Lanjut
              </button>
              <button
                type="button"
                onClick={() => { setPassStep('old'); setPassCode('') }}
                className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {passStep === 'new' && (
          <div className="grid sm:grid-cols-2 gap-3.5 items-end">
            <label className="block">
              <span className="text-xs text-[#9C9C9C]">Kata sandi baru (min. 6)</span>
              <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} className={inp} autoComplete="new-password" />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={saveNewPassword}
                disabled={newPass.length < 6}
                className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-50"
              >
                Simpan Sandi Baru
              </button>
              <button
                type="button"
                onClick={() => { setPassStep('old'); setPassCode(''); setNewPass('') }}
                className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Sesi & Perangkat" desc="Perangkat yang dipakai akun ini. Cabut sesi untuk memaksa login ulang.">
        <ul className="space-y-2.5">
          {sessions.length === 0 ? (
            <li className="text-sm text-[#8A8A8A]">Belum ada sesi aktif.</li>
          ) : (
            sessions.map((s) => (
              <li key={s.id} className="hairline rounded-xl bg-white/[0.03] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <MonitorSmartphone className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" />
                <span className="text-sm text-[#F5F5F5]">{s.device}</span>
                {s.current && <span className="text-[10px] bg-[#C9A96E]/15 text-[#C9A96E] border border-[#C9A96E]/30 rounded-full px-2 py-0.5">perangkat ini</span>}
                <span className="text-[11px] text-[#8A8A8A]">{s.trusted ? 'dipercaya' : 'tidak dipercaya'}</span>
                <span className="text-[11px] text-[#6f6f6f] ml-auto">aktif {waktuRelatif(s.lastSeenAt)} | dibuat {waktuLengkap(s.createdAt)}</span>
                {!s.current && (
                  <button
                    type="button"
                    onClick={() => revoke(s.id)}
                    className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                    aria-label={`Cabut sesi ${s.device}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))
          )}
        </ul>
      </Section>
    </div>
  )
}

const inp =
  'mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]'

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="hairline rounded-2xl bg-[#111111] p-5 md:p-6">
      <h2 className="font-display text-base font-semibold text-[#F5F5F5]">{title}</h2>
      <p className="text-xs text-[#8A8A8A] mt-1 mb-4">{desc}</p>
      {children}
    </section>
  )
}
