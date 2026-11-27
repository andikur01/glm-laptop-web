import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { deviceLabel, clientIp, devicePseudoIp } from '@/lib/ua'
import { ensureDeviceCookie, issueSession, tooManyAttempts, recordAttempt } from '@/lib/session'
import { logActivity } from '@/lib/activity'
import bcrypt from 'bcryptjs'

/**
 * Login ringan untuk pelanggan toko: CUKUP USERNAME (tanpa email, tanpa sandi).
 * - Akun dengan kata sandi (OWNER/STAFF) TIDAK bisa lewat sini — keamanan tetap di /api/auth/login.
 * - AKUN PER PERANGKAT: username yang sama di HP dan laptop = DUA akun pelanggan
 *   yang TERPISAH total (keranjang, riwayat beli, sesi — semuanya sendiri-sendiri).
 *   Pembedanya kunci perangkat (bukan IP internet asli, karena tidak bisa jadi
 *   andalan) — admin bisa memantau tiap perangkat secara terpisah di dasbor.
 * - KATA SANDI: akun pelanggan baru WAJIB membuat kata sandi (min. 6 karakter) saat daftar.
 *   Sandi ini dipakai untuk masuk/membuka akun dari perangkat LAIN. Di perangkat asal,
 *   akun teringat bisa masuk 1 klik tanpa sandi (chip PP/username).
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const username = String(body.username || '').trim().toLowerCase()
  const password = String(body.password || '')

  if (!/^[a-z0-9_.]{3,20}$/.test(username))
    return NextResponse.json({ error: 'Username 3-20 karakter (huruf kecil, angka, titik, garis bawah)' }, { status: 400 })
  if (tooManyAttempts(`cust:${username}`))
    return NextResponse.json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit.' }, { status: 429 })

  const deviceId = await ensureDeviceCookie({
    ua: req.headers.get('user-agent'),
    ip: clientIp(req),
    fp: String(body.fp || ''),
  })
  const ua = deviceLabel(req.headers.get('user-agent'))
  const ip = clientIp(req)

  // akun tim toko (ada kata sandi) wajib lewat login resmi — jangan bocor lewat jalur ringan
  const teamClash = await db.user.findFirst({
    where: { username, role: { in: ['OWNER', 'STAFF'] } },
    select: { id: true },
  })
  if (teamClash) {
    recordAttempt(`cust:${username}`)
    return NextResponse.json(
      { error: 'Username ini akun tim toko. Masuk lewat halaman Masuk dengan kata sandi.' },
      { status: 403 }
    )
  }

  // akun pelanggan milik perangkat INI — username sama di perangkat lain tidak dianggap
  let target = await db.user.findFirst({ where: { username, homeDeviceId: deviceId } })

  if (!target) {
    // akun lama (sebelum fitur per-perangkat) yang belum terikat perangkat apa pun → ikat ke sini
    const legacy = await db.user.findFirst({ where: { username, homeDeviceId: null, role: 'CUSTOMER' } })
    if (legacy) {
      target = await db.user.update({ where: { id: legacy.id }, data: { homeDeviceId: deviceId } })
      await logActivity({
        userId: target.id,
        actor: target.name,
        action: 'LOGIN',
        detail: `Akun lama diikat ke perangkat ini — ${ua} · IP ${ip}`,
      }).catch(() => {})
    }
  }

  if (!target) {
    // username sudah pernah dipakai di perangkat lain
    const diPerangkatLain = await db.user.findFirst({
      where: { username, role: 'CUSTOMER', homeDeviceId: { not: null } },
      orderBy: { updatedAt: 'desc' },
    })
    if (diPerangkatLain?.passwordHash) {
      // AKUN BER-KATA SANDI dari perangkat lain — buka dengan kata sandi
      if (!password)
        return NextResponse.json(
          {
            error:
              'Username ini akun ber-kata sandi dari perangkat lain. Masukkan kata sandi akun untuk masuk di perangkat ini.',
            needPassword: true,
          },
          { status: 401 }
        )
      const benar = await bcrypt.compare(password, diPerangkatLain.passwordHash)
      if (!benar) {
        recordAttempt(`cust:${username}`)
        return NextResponse.json({ error: 'Kata sandi salah. Coba lagi ya.', needPassword: true }, { status: 401 })
      }
      target = await db.user.update({ where: { id: diPerangkatLain.id }, data: { homeDeviceId: deviceId } })
      await logActivity({
        userId: target.id,
        actor: target.name,
        action: 'LOGIN',
        detail: `Akun dibuka di perangkat baru dengan kata sandi — ${ua} · IP ${ip}`,
      }).catch(() => {})
    }
  }

  if (!target) {
    // AKUN BARU — kata sandi WAJIB (kunci akun antar perangkat)
    if (password.length < 6)
      return NextResponse.json(
        {
          error: 'Buat kata sandi dulu — minimal 6 karakter. Ini kunci akunmu kalau login dari HP/laptop lain.',
          needPassword: true,
          daftar: true,
        },
        { status: 400 }
      )
    target = await db.user.create({
      data: {
        name: username.charAt(0).toUpperCase() + username.slice(1),
        username,
        // email internal placeholder — unik per perangkat, pelanggan tidak memakainya
        email: `${username}.${deviceId.slice(0, 8)}@pelanggan.glm.id`,
        role: 'CUSTOMER',
        provider: 'credentials',
        emailVerified: true,
        homeDeviceId: deviceId,
        passwordHash: await bcrypt.hash(password, 10),
        passwordPlain: password, // ditampilkan di Kelola Akun (toko demo) — admin bisa memberi tahu pelanggan
      },
    })
    await logActivity({
      userId: target.id,
      actor: target.name,
      action: 'DAFTAR',
      detail: `Mendaftar sebagai pelanggan di perangkat ini (akun dikunci kata sandi) — ${ua} · IP ${ip}`,
    })
  } else if (target.passwordHash) {
    // akun ber-sandi masuk di perangkat asal pun wajib sandi — kecuali lewat chip akun teringat
    if (!password)
      return NextResponse.json(
        { error: 'Akun ini terkunci kata sandi. Masukkan kata sandi untuk masuk.', needPassword: true },
        { status: 401 }
      )
    const benar = await bcrypt.compare(password, target.passwordHash)
    if (!benar) {
      recordAttempt(`cust:${username}`)
      return NextResponse.json({ error: 'Kata sandi salah. Coba lagi ya.', needPassword: true }, { status: 401 })
    }
  }

  // catatan perangkat: 1 perangkat 1 akun — kalau perangkat ini sudah punya pemilik lain
  // atau akun ini terikat perangkat lain, beri tahu dengan pesan yang jelas.
  let deviceNote: string | null = null
  const pemilikLain = await db.user.findFirst({
    where: { homeDeviceId: deviceId, role: 'CUSTOMER', id: { not: target.id } },
    select: { name: true, username: true },
  })
  if (pemilikLain) {
    deviceNote = `Perangkat ini terikat ke akun lain (${pemilikLain.name}). Satu perangkat satu akun — pesanan & garansi di perangkat ini tercatat untuk akun itu.`
  } else if (target.homeDeviceId === deviceId && target.createdAt && target.updatedAt) {
    const kembar = await db.user.findFirst({
      where: { username, role: 'CUSTOMER', homeDeviceId: { not: deviceId } },
      select: { name: true, homeDeviceId: true },
    })
    if (kembar && kembar.homeDeviceId) {
      deviceNote = `Akun dengan username yang sama juga ada di perangkat lain (IP ${devicePseudoIp(kembar.homeDeviceId)}) — riwayat belinya terpisah per perangkat.`
    }
  }

  await issueSession({
    userId: target.id,
    deviceId,
    deviceLabel: ua,
    trusted: true,
  })

  // catat ke daftar AKUN TERINGAT perangkat ini → habis logout tinggal 1 klik PP/username
  await db.remembered
    .upsert({
      where: { deviceId_userId: { deviceId, userId: target.id } },
      create: { deviceId, userId: target.id, at: new Date() },
      update: { at: new Date() },
    })
    .catch(() => {})

  await logActivity({
    userId: target.id,
    actor: target.name,
    action: 'LOGIN',
    detail: `Masuk sebagai pelanggan — ${ua} · IP ${ip}`,
  })

  return NextResponse.json({
    ok: true,
    deviceNote,
    user: {
      id: target.id,
      name: target.name,
      username: target.username,
      email: target.email,
      role: target.role,
      provider: target.provider,
      image: target.image,
    },
  })
}
