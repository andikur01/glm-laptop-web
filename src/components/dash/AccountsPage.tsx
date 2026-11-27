'use client'

import { useEffect, useState } from 'react'
import { Plus, Eye, EyeOff, UserRound, Trash2, RefreshCw, KeyRound, Copy, Pencil } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { api, waktuLengkap } from '@/lib/format'
import { useApp } from '@/lib/store'
import type { AccountRow } from '@/lib/types'
import { toast } from 'sonner'

export default function AccountsPage() {
  const me = useApp((s) => s.user)
  const [rows, setRows] = useState<AccountRow[]>([])
  const [q, setQ] = useState('')
  const tampil = q.trim()
    ? rows.filter((a) =>
        [a.name, a.username, a.email, a.deviceIp || '', a.homeDeviceId || '']
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase())
      )
    : rows
  const blinkId = useApp((s) => s.blinkAccountId)
  const setBlinkId = useApp((s) => s.setBlinkAccountId)
  const [blinkOn, setBlinkOn] = useState<string | null>(null)
  const [limited, setLimited] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [showPins, setShowPins] = useState<Record<string, boolean>>({})
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<AccountRow | null>(null)
  const [created, setCreated] = useState<{ name: string; username: string; email: string; password: string; pin: string; demo: boolean } | null>(null)
  const [saving, setSaving] = useState(false)

  // edit akun (pemilik → klik akun karyawan: ngapain aja di sini)
  const [editing, setEditing] = useState<AccountRow | null>(null)
  const [eName, setEName] = useState('')
  const [eUsername, setEUsername] = useState('')
  const [eEmail, setEEmail] = useState('')
  const [eRole, setERole] = useState('STAFF')
  const [eNewPass, setENewPass] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // new account form
  const [fName, setFName] = useState('')
  const [fUsername, setFUsername] = useState('')
  const [fEmail, setFEmail] = useState('')
  const [fPassword, setFPassword] = useState('')
  const [fRole, setFRole] = useState('STAFF')

  const load = () =>
    api<{ items: AccountRow[]; limited?: boolean }>('/api/accounts')
      .then((d) => {
        setRows(d.items)
        setLimited(!!d.limited)
      })
      .catch(() => {})
      .finally(() => setLoaded(true))

  // sorotan akun dari klik IP (kedip 5 detik)
  useEffect(() => {
    if (!blinkId) return
    let n = 0
    const t = setInterval(() => {
      n += 1
      setBlinkOn((cur) => (cur ? null : blinkId))
      if (n >= 10) {
        clearInterval(t)
        setBlinkOn(null)
        setBlinkId(null)
      }
    }, 500)
    return () => clearInterval(t)
  }, [blinkId, setBlinkId])

  useEffect(() => {
    load()
  }, [])

  const create = async () => {
    setSaving(true)
    try {
      const r = await api<{ item: AccountRow & { pin: string }; demoMail?: { code?: string; password?: string; pin?: string } }>('/api/accounts', {
        method: 'POST',
        json: { name: fName, username: fUsername, email: fEmail, password: fPassword, role: fRole },
      })
      setCreating(false)
      const demo = !!r.demoMail
      setCreated({
        name: r.item.name,
        username: r.item.username || '',
        email: r.item.email,
        password: r.demoMail?.password || fPassword || '(terkirim via email)',
        pin: r.item.pin || r.demoMail?.pin || '-',
        demo,
      })
      setFName(''); setFUsername(''); setFEmail(''); setFPassword(''); setFRole('STAFF')
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat akun')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (a: AccountRow) => {
    setEName(a.name)
    setEUsername(a.username || '')
    setEEmail(a.email)
    setERole(a.role)
    setENewPass('')
    setEditing(a)
  }

  const saveEdit = async () => {
    if (!editing) return
    setSavingEdit(true)
    try {
      const payload: Record<string, unknown> = {
        name: eName,
        username: eUsername,
        email: eEmail,
        role: eRole,
      }
      if (eNewPass) payload.resetPassword = eNewPass
      const r = await api<{ ok: boolean; password?: string }>(`/api/accounts/${editing.id}`, {
        method: 'PATCH',
        json: payload,
      })
      toast.success(
        r.password
          ? `Akun ${eName} diperbarui. Kata sandi baru: ${r.password}`
          : `Akun ${eName} diperbarui`,
        { duration: 10000 }
      )
      setEditing(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan akun')
    } finally {
      setSavingEdit(false)
    }
  }

  const resetPin = async (a: AccountRow) => {
    try {
      const r = await api<{ pin: string; demoMail?: { code?: string } }>(`/api/accounts/${a.id}`, {
        method: 'PATCH',
        json: { resetPin: true },
      })
      toast.success(`PIN ${a.name} direset menjadi ${r.pin} dan dikirim ke emailnya`, { duration: 8000 })
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal reset PIN')
    }
  }

  const viewAs = async (a: AccountRow) => {
    try {
      await api('/api/impersonate', { method: 'POST', json: { userId: a.id } })
      toast.success(`Sekarang melihat dasbor sebagai ${a.name}`)
      setTimeout(() => window.location.reload(), 600)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal masuk sebagai akun ini')
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await api(`/api/accounts/${deleting.id}`, { method: 'DELETE' })
      toast.success('Akun dihapus')
      setDeleting(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#8A8A8A]">
          {limited
            ? 'Versi karyawan: hanya nama dan email tim yang terlihat. Kata sandi & PIN tidak diizinkan.'
            : 'Kelola semua akun toko. Klik ikon mata untuk melihat PIN tiap akun.'}
        </p>
        {!limited && (
          <button type="button" onClick={() => setCreating(true)} className="btn-gold h-10 px-4 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer">
            <Plus className="w-4 h-4" aria-hidden="true" /> Buat Akun
          </button>
        )}
      </div>

      {/* CARI AKUN — nama, username, email, atau IP laptop (dari pesan WA lupa sandi) */}
      <div className="relative mb-4">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari akun: nama, username, email, atau IP laptop (salin dari pesan WA lupa sandi)"
          className="w-full h-11 rounded-xl bg-white/[0.04] hairline px-4 text-sm text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
        />
      </div>

      {/* versi terbatas (karyawan): kartu nama + email saja */}
      {limited ? (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {tampil.map((a) => (
            <li key={a.id} className="hairline rounded-2xl bg-[#111111] px-4 py-3.5 flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#C9A96E]/15 text-[#C9A96E] grid place-items-center text-xs font-bold shrink-0">
                {a.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="text-sm text-[#F5F5F5] truncate">{a.name}</p>
                <p className="text-[11px] text-[#6f6f6f] truncate">{a.email}</p>
              </div>
            </li>
          ))}
          {loaded && tampil.length === 0 && (
            <li className="text-sm text-[#8A8A8A]">Belum ada akun terdaftar.</li>
          )}
        </ul>
      ) : (
      <div className="hairline rounded-2xl bg-[#111111] overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-[#8A8A8A] border-b border-white/8">
              <th className="px-5 py-3 font-medium">Nama</th>
              <th className="px-3 py-3 font-medium">Username</th>
              <th className="px-3 py-3 font-medium">Email</th>
              <th className="px-3 py-3 font-medium">Role</th>
              <th className="px-3 py-3 font-medium">Perangkat</th>
              <th className="px-3 py-3 font-medium">Sandi / PIN</th>
              <th className="px-3 py-3 font-medium">Dibuat</th>
              <th className="px-5 py-3 font-medium text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {loaded && rows.length === 0 ? (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-[#8A8A8A]">Belum ada akun.</td></tr>
            ) : (
              tampil.map((a) => (
                <tr key={a.id} className={`hover:bg-white/[0.02] transition-colors ${blinkOn === a.id ? "animate-pulse bg-[#C9A96E]/15" : ""}`}>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-[#C9A96E]/15 text-[#C9A96E] grid place-items-center text-xs font-bold">
                        {a.name.charAt(0).toUpperCase()}
                      </span>
                      <span>
                        <span className="block text-[#F5F5F5] font-medium">{a.name}</span>
                        <span className="block text-[11px] text-[#6f6f6f]">{a.provider === 'google' ? 'via Google' : 'kata sandi'} | {a.emailVerified ? 'terverifikasi' : 'belum verifikasi'}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-[#D9D9D9]">{a.username || '-'}</td>
                  <td className="px-3 py-3.5 text-[#D9D9D9] max-w-44 truncate" title={a.email}>{a.email}</td>
                  <td className="px-3 py-3.5">
                    <span className={`text-[11px] rounded-full px-2.5 py-1 border ${a.role === 'OWNER' ? 'border-[#C9A96E]/40 text-[#E8D5AE] bg-[#C9A96E]/8' : 'border-white/12 text-[#9C9C9C]'}`}>
                      {a.role === 'OWNER' ? 'Pemilik' : a.role === 'CUSTOMER' ? 'Pelanggan' : 'Staf'}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#9C9C9C]">
                    {a.deviceIp ? (
                      <>
                        <span className="text-[#C9A96E] tabular-nums">{a.deviceIp}</span>
                        <span className="block text-[10px] text-[#6f6f6f] truncate max-w-36" title={a.deviceLabel || ''}>{a.deviceLabel || 'perangkat'}</span>
                      </>
                    ) : (
                      <span className="text-[#6f6f6f]">-</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5">
                    <button
                      type="button"
                      onClick={() => setShowPins((s) => ({ ...s, [a.id]: !s[a.id] }))}
                      className="inline-flex items-center gap-1.5 text-[#D9D9D9] hover:text-[#C9A96E] transition-colors cursor-pointer tabular-nums"
                      aria-label={showPins[a.id] ? 'Sembunyikan sandi/PIN' : 'Tampilkan sandi/PIN'}
                    >
                      {showPins[a.id] ? (a.passwordPlain || a.pin || '(reset sandi utk lihat)') : '••••••'}
                      {showPins[a.id] ? <EyeOff className="w-3.5 h-3.5 text-[#6f6f6f]" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5 text-[#6f6f6f]" aria-hidden="true" />}
                    </button>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#6f6f6f]">{waktuLengkap(a.createdAt)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      {a.id !== me?.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            className="h-8 px-3 rounded-lg border border-[#C9A96E]/40 text-[11px] text-[#E8D5AE] hover:bg-[#C9A96E]/10 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                            title="Kelola akun: nama, username, email, role, kata sandi"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Kelola
                          </button>
                          <button
                            type="button"
                            onClick={() => viewAs(a)}
                            className="h-8 px-3 rounded-lg border border-white/12 text-[11px] text-[#9C9C9C] hover:text-[#C9A96E] hover:border-[#C9A96E]/40 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                            title="Masuk sebagai akun ini tanpa logout"
                          >
                            <UserRound className="w-3.5 h-3.5" aria-hidden="true" /> Masuk sebagai
                          </button>
                          <button
                            type="button"
                            onClick={() => resetPin(a)}
                            className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#C9A96E] hover:bg-white/5 transition-colors cursor-pointer"
                            title="Reset PIN lalu kirim ke email akun"
                            aria-label={`Reset PIN ${a.name}`}
                          >
                            <KeyRound className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(a)}
                            className="w-8 h-8 rounded-lg grid place-items-center text-[#9C9C9C] hover:text-[#e5484d] hover:bg-white/5 transition-colors cursor-pointer"
                            title="Hapus akun"
                            aria-label={`Hapus akun ${a.name}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* create dialog */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-md bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle className="font-display">Buat Akun Baru</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5">
            <L label="Nama lengkap"><input value={fName} onChange={(e) => setFName(e.target.value)} className={inputCls} placeholder="Nama akun" /></L>
            <L label="Username"><input value={fUsername} onChange={(e) => setFUsername(e.target.value.toLowerCase())} className={inputCls} placeholder="username unik" /></L>
            <L label="Email"><input type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} className={inputCls} placeholder="email@untuk-login" /></L>
            <L label="Kata sandi awal (kosongkan = dibuat otomatis)">
              <input value={fPassword} onChange={(e) => setFPassword(e.target.value)} className={inputCls} placeholder="minimal 6 karakter" />
            </L>
            <L label="Role">
              <select value={fRole} onChange={(e) => setFRole(e.target.value)} className={`${inputCls} cursor-pointer`}>
                <option value="STAFF">Staf (kelola katalog)</option>
                <option value="OWNER">Pemilik (akses penuh)</option>
              </select>
            </L>
            <p className="text-[11px] text-[#6f6f6f] leading-relaxed">
              Data login dan PIN awal langsung dikirim ke email di atas. PIN selalu bisa direset dari tabel ini.
            </p>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setCreating(false)} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">Batal</button>
            <button type="button" onClick={create} disabled={saving} className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-60">
              {saving ? 'Membuat...' : 'Buat Akun'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* created credentials */}
      <Dialog open={!!created} onOpenChange={(v) => !v && setCreated(null)}>
        <DialogContent className="max-w-md bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle className="font-display">Akun {created?.name} siap</DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 text-sm">
            <Row k="Username" v={created?.username || ''} />
            <Row k="Email" v={created?.email || ''} />
            <Row k="Kata sandi" v={created?.password || ''} />
            <Row k="PIN perangkat baru" v={created?.pin || ''} />
            <p className="text-[11px] text-[#6f6f6f] pt-1 leading-relaxed">
              {created?.demo
                ? 'SMTP belum diatur, jadi email tidak terkirim sungguhan. Data di atas adalah satu-satunya salinan, simpan atau bagikan manual.'
                : 'Data login sudah dikirim ke email akun.'}
            </p>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setCreated(null)} className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer">Mengerti</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* kelola akun: klik akun karyawan → ubah apa saja (tanpa OTP) */}
      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-md bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle className="font-display">Kelola Akun {editing?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5">
            <L label="Nama lengkap"><input value={eName} onChange={(e) => setEName(e.target.value)} className={inputCls} /></L>
            <div className="grid grid-cols-2 gap-3">
              <L label="Username"><input value={eUsername} onChange={(e) => setEUsername(e.target.value.toLowerCase())} className={inputCls} /></L>
              <L label="Role">
                <select value={eRole} onChange={(e) => setERole(e.target.value)} className={`${inputCls} cursor-pointer`}>
                  <option value="STAFF">Staf (kelola katalog)</option>
                  <option value="OWNER">Pemilik (akses penuh)</option>
                </select>
              </L>
            </div>
            <L label="Email (langsung ganti — tanpa OTP)">
              <input type="email" value={eEmail} onChange={(e) => setEEmail(e.target.value)} className={inputCls} />
            </L>
            <L label="Atur ulang kata sandi (kosongkan = tidak diubah)">
              <input value={eNewPass} onChange={(e) => setENewPass(e.target.value)} className={inputCls} placeholder="kata sandi baru, min. 6 karakter" />
            </L>
            <p className="text-[11px] text-[#6f6f6f] leading-relaxed">
              Email karyawan langsung berganti tanpa kode. Kalau kata sandi diisi, semua sesi akun ini dicabut dan wajib masuk ulang.
            </p>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setEditing(null)} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">Batal</button>
            <button type="button" onClick={saveEdit} disabled={savingEdit || eName.length < 2 || eNewPass.length > 0 && eNewPass.length < 6} className="btn-gold h-10 px-5 rounded-xl text-sm cursor-pointer disabled:opacity-60">
              {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* delete confirm */}
      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent className="max-w-sm bg-[#111111] border-white/10 text-[#F5F5F5]">
          <DialogHeader>
            <DialogTitle>Hapus akun {deleting?.name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-[#9C9C9C]">Semua sesi dan akses akun ini langsung dicabut. Riwayat aktivitas lama tetap tersimpan.</p>
          <DialogFooter>
            <button type="button" onClick={() => setDeleting(null)} className="h-10 px-4 rounded-xl text-sm text-[#9C9C9C] hover:text-[#F5F5F5] cursor-pointer">Batal</button>
            <button type="button" onClick={remove} className="h-10 px-5 rounded-xl text-sm bg-[#e5484d] text-white hover:bg-[#d03a3f] transition-colors cursor-pointer">Hapus</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

const inputCls =
  'mt-1.5 w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 text-sm outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]'

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-[#9C9C9C]">{label}</span>
      {children}
    </label>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center justify-between gap-3 hairline rounded-xl bg-white/[0.03] px-3.5 py-2.5">
      <span className="text-xs text-[#8A8A8A]">{k}</span>
      <span className="text-[#F5F5F5] font-medium flex items-center gap-2">
        {v}
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(v)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
          className="text-[#6f6f6f] hover:text-[#C9A96E] cursor-pointer"
          aria-label={`Salin ${k}`}
        >
          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        {copied && <span className="text-[10px] text-emerald-400">tersalin</span>}
      </span>
    </div>
  )
}
