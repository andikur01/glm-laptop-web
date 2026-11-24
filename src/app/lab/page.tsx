'use client'

import { useEffect, useState } from 'react'
import { Dumbbell, FlaskConical, ShieldCheck, Skull, ChevronRight, Database } from 'lucide-react'

/**
 * GYM BOBOL — halaman latihan hacking untuk PEMILIK TOKO (mode dev saja).
 * Targetnya akun PALSU di tabel terpisah. Bukan data toko.
 */

type Hasil = {
  ok: boolean
  level: number
  sql: string
  masukSebagai?: string[]
  pesan: string
  error?: boolean
}

const SERANGAN = [
  { label: "Klasik: ' OR 1=1 --", u: "' OR 1=1 --", p: 'terserah' },
  { label: "Kutip ganda: ' OR '1'='1", u: "admin' OR '1'='1", p: "x' OR '1'='1" },
  { label: "Tumpangi akun: bos'--", u: "bos'--", p: 'terserah' },
]

function PanelLogin({
  level,
  judul,
  rentan,
}: {
  level: number
  judul: string
  rentan: boolean
}) {
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [hasil, setHasil] = useState<Hasil | null>(null)
  const [loading, setLoading] = useState(false)

  const login = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level, username: u, password: p }),
      })
      setHasil(await r.json())
    } catch {
      setHasil({ ok: false, level, sql: '', pesan: 'Gagal menghubungi lab' })
    } finally {
      setLoading(false)
    }
  }

  const pakaiSerangan = (s: (typeof SERANGAN)[number]) => {
    setU(s.u)
    setP(s.p)
    setHasil(null)
  }

  return (
    <div
      className={`hairline rounded-2xl bg-[#111111] p-5 md:p-6 ${rentan ? 'border-[#e5484d]/40' : 'border-emerald-500/40'}`}
    >
      <div className="flex items-center gap-2.5">
        {rentan ? (
          <Skull className="w-5 h-5 text-[#e5484d]" aria-hidden="true" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-emerald-400" aria-hidden="true" />
        )}
        <div>
          <p className={`text-xs font-bold tracking-widest uppercase ${rentan ? 'text-[#e5484d]' : 'text-emerald-400'}`}>
            {rentan ? 'Level 1 — RENTAN' : 'Level 2 — AMAN'}
          </p>
          <h2 className="font-display text-lg font-bold text-[#F5F5F5]">{judul}</h2>
        </div>
      </div>

      <div className="mt-4 space-y-2.5">
        <input
          value={u}
          onChange={(e) => setU(e.target.value)}
          placeholder="username (boleh diisi serangan)"
          className="w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 font-mono text-[13px] text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
        />
        <input
          value={p}
          onChange={(e) => setP(e.target.value)}
          placeholder="sandi (boleh diisi serangan)"
          className="w-full h-10 rounded-xl bg-white/[0.04] hairline px-3.5 font-mono text-[13px] text-[#F5F5F5] outline-none focus:border-[#C9A96E]/50 placeholder:text-[#6f6f6f]"
        />
        <button
          type="button"
          onClick={login}
          disabled={loading}
          className={`h-10 w-full rounded-xl text-sm font-medium cursor-pointer disabled:opacity-60 ${
            rentan ? 'bg-[#e5484d] text-white hover:bg-[#c73a41]' : 'bg-emerald-600 text-white hover:bg-emerald-500'
          }`}
        >
          {loading ? 'Memproses...' : 'Coba Masuk'}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {SERANGAN.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => pakaiSerangan(s)}
            className="text-[11px] font-mono rounded-lg hairline bg-white/[0.03] px-2.5 py-1.5 text-[#C9A96E] hover:border-[#C9A96E]/50 hover:text-[#E8D5AE] transition-colors cursor-pointer"
            title={`Isi otomatis: username="${s.u}" sandi="${s.p}"`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {hasil && (
        <div
          className={`mt-4 rounded-xl p-4 text-[13px] leading-relaxed ${
            hasil.ok ? 'bg-[#e5484d]/10 border border-[#e5484d]/40' : 'bg-white/[0.03] hairline'
          }`}
        >
          {hasil.ok ? (
            <p className="font-bold text-[#e5484d]">MASUK sebagai: {hasil.masukSebagai?.join(', ')}</p>
          ) : (
            <p className="font-bold text-emerald-400">DITOLAK</p>
          )}
          <p className="mt-1.5 text-[#D9D9D9]">{hasil.pesan}</p>
          <div className="mt-3 rounded-lg bg-black/40 p-3 font-mono text-[11px] text-[#8A8A8A] break-all">
            <span className="text-[#C9A96E]">SQL yang dijalankan:</span>
            <br />
            {hasil.sql}
          </div>
        </div>
      )}
    </div>
  )
}

export default function LabPage() {
  const [users, setUsers] = useState<Array<{ username: string; password: string; jabatan: string }>>([])

  useEffect(() => {
    fetch('/api/lab')
      .then((r) => r.json())
      .then((d) => setUsers(d.users ?? []))
      .catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F5F5]">
      <div className="mx-auto max-w-5xl px-4 md:px-8 py-12">
        <div className="flex items-center gap-3">
          <Dumbbell className="w-7 h-7 text-[#C9A96E]" aria-hidden="true" />
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-bold">Gym Bobol</h1>
            <p className="text-sm text-[#8A8A8A]">
              Latihan SQL injection di target PALSU — akunnya bohongan, datanya bohongan, legal, cuma ada di webmu.
            </p>
          </div>
        </div>

        <div className="mt-6 hairline rounded-2xl bg-[#C9A96E]/[0.06] border-[#C9A96E]/30 p-4 text-[13px] leading-relaxed text-[#D9D9D9]">
          <p className="flex gap-2">
            <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-[#C9A96E]" aria-hidden="true" />
            <span>
              <b>Cara pakai:</b> mulai di Level 1. Isi username <code className="font-mono text-[#C9A96E]">bos</code> sandi{' '}
              <code className="font-mono text-[#C9A96E]">gorila123</code> → login biasa. Lalu klik tombol serangan merah →
              lihat yang terjadi. Setelah paham, pindah ke Level 2 dan serang dengan serangan yang SAMA — ditolak. Di situlah
              letak pelajarannya.
            </span>
          </p>
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <PanelLogin level={1} judul="SQL ditempel langsung" rentan />
          <PanelLogin level={2} judul="Query berparameter" rentan={false} />
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <div className="hairline rounded-2xl bg-[#111111] p-5">
            <h3 className="font-display font-bold text-[15px] flex items-center gap-2">
              <Skull className="w-4 h-4 text-[#e5484d]" aria-hidden="true" /> Kenapa Level 1 bisa dibobol?
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[#9C9C9C]">
              Web menyusun kalimat SQL dengan <b>menempelkan input kamu</b> ke dalam kalimat. Jadi input{' '}
              <code className="font-mono text-[#C9A96E]">&apos; OR 1=1 --</code> tidak dianggap teks — dia ikut{' '}
              <b>menulis ulang kalimat SQL</b>-nya: tutup kutip, tambah &quot;atau 1=1&quot; (selalu benar), dan{' '}
              <code className="font-mono">--</code> menghapus cek sandi. Hasilnya: kondisi selalu benar → semua akun balik →
              web pikir kamu login sah.
            </p>
          </div>
          <div className="hairline rounded-2xl bg-[#111111] p-5">
            <h3 className="font-display font-bold text-[15px] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Kenapa Level 2 kebal?
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[#9C9C9C]">
              Input <b>tidak pernah digabung</b> ke kalimat SQL — dikirim terpisah sebagai <b>data</b>. Kalimat SQL-nya sudah
              final sebelum input dibaca. Apapun yang kamu ketik cuma dicari sebagai teks username yang persis sama.
              <b> Toko aslimu pakai cara ini (Prisma) di semua pintu</b> — makanya &apos; OR 1=1 -- tadi ditolak.
            </p>
          </div>
        </div>

        <div className="mt-6 hairline rounded-2xl bg-[#111111] p-5">
          <h3 className="font-display font-bold text-[15px] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#C9A96E]" aria-hidden="true" /> Isi database palsu (target latihan)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[12px] font-mono">
              <thead>
                <tr className="text-left text-[#6f6f6f]">
                  <th className="pb-2 pr-4">username</th>
                  <th className="pb-2 pr-4">password</th>
                  <th className="pb-2">jabatan</th>
                </tr>
              </thead>
              <tbody className="text-[#D9D9D9]">
                {users.map((u) => (
                  <tr key={u.username} className="border-t border-white/5">
                    <td className="py-1.5 pr-4 text-[#C9A96E]">{u.username}</td>
                    <td className="py-1.5 pr-4">{u.password}</td>
                    <td className="py-1.5">{u.jabatan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-[#6f6f6f]">
            Semua akun di atas PALSU dan terpisah total dari akun toko asli.
          </p>
        </div>

        <div className="mt-6 hairline rounded-2xl bg-white/[0.02] p-5 text-[13px] leading-relaxed text-[#9C9C9C]">
          <p className="font-bold text-[#F5F5F5]">Mau lanjut serius belajar hacking (legal)?</p>
          <ul className="mt-2 space-y-1.5 list-disc pl-5">
            <li>
              <b>PortSwigger Web Security Academy</b> (gratis, berbahasa Inggris) — lab SQL injection resmi dari pembuat Burp
              Suite, targetnya memang disediakan untuk dibobol.
            </li>
            <li>
              <b>OWASP Juice Shop</b> (gratis) — aplikasi toko online sengaja rentan, dirancang untuk dipraktikkan.
            </li>
            <li>
              Platform <b>TryHackMe / Hack The Box</b> — latihan legal dengan target yang diizinkan.
            </li>
          </ul>
          <p className="mt-3 text-[#e5484d] text-[12px] font-medium">
            Ingat: teknik yang sama di website orang lain TANPA izin = pidana (UU ITE). Di lab ini dan di lab resmi di atas
            = sah.
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-[#6f6f6f] flex items-center justify-center gap-1.5">
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" /> Gym Bobol hanya aktif di mode latihan (dev) — di web
          publik otomatis mati.
        </p>
      </div>
    </div>
  )
}
