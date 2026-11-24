import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { ensureDeviceCookie } from '@/lib/session'
import { devicePseudoIp } from '@/lib/ua'

/**
 * LUPA KATA SANDI PELANGGAN → WHATSAPP ADMIN.
 * - Pelanggan mengirim username (kolom username di dialog login).
 * - Server menyusun pesan WA: username + IP laptop (pseudo-IP perangkat) — OTOMATIS.
 * - IP laptop TIDAK pernah tampil di halaman web — hanya ikut di pesan WhatsApp.
 * - Admin tinggal salin IP-nya → Kelola Akun → cari → reset sandi → kasih tahu pelanggan.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const username = String(body.username || '').trim().toLowerCase()

  const deviceId = await ensureDeviceCookie({
    ua: req.headers.get('user-agent'),
    ip: req.headers.get('x-forwarded-for') || '',
    fp: '',
  })
  const pseudo = devicePseudoIp(deviceId)

  const s = await getSettings()
  const wa = (s.waNumber || '').replace(/\D/g, '')
  if (!wa)
    return NextResponse.json({ error: 'Nomor WhatsApp admin belum diatur di Pengaturan toko.' }, { status: 500 })

  const text = [
    'Halo admin GLM Laptop Store, saya lupa kata sandi akun saya.',
    '',
    `Username: ${username || '(kosong)'}`,
    `IP Laptop: ${pseudo}`,
    '',
    'Mohon atur ulang kata sandi akun ini ya. Terima kasih!',
  ].join('\n')

  return NextResponse.json({ ok: true, url: `https://wa.me/${wa}?text=${encodeURIComponent(text)}` })
}
