import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuth } from '@/lib/auth'
import { getSettings } from '@/lib/settings'
import { logActivity } from '@/lib/activity'
import { devicePseudoIp } from '@/lib/ua'
import { ambilUnitTersedia, spekProduk } from '@/lib/units'
import { syncStokSetelahLaku } from '@/lib/github'

/** Hapus riwayat pembelian yang lewat batas simpan (default 30 hari, diatur owner). */
async function purgeExpired() {
  const settings = await getSettings()
  const days = Math.max(1, settings.purchaseRetentionDays || 30)
  const cutoff = new Date(Date.now() - days * 24 * 3600 * 1000)
  // yang paling lama (paling bawah) dihapus duluan
  await db.purchase.deleteMany({ where: { purchasedAt: { lt: cutoff } } })
  return days
}

/**
 * GET — RIWAYAT BELI (+ ?id= → satu struk pembelian).
 * OWNER & STAFF: semua pembelian lengkap (pembeli, ID UNIT, harga laku, IP perangkat, garansi).
 * CUSTOMER: hanya pembelian milik sendiri.
 */
export async function GET(req: NextRequest) {
  const auth = await getAuth()
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const retentionDays = await purgeExpired()

  const adminish = auth.user.role === 'OWNER' || auth.user.role === 'STAFF'
  const id = new URL(req.url).searchParams.get('id')
  const where = id ? { id } : adminish ? {} : { userId: auth.user.id }
  if (id && !adminish) {
    const milik = await db.purchase.findFirst({ where: { id, userId: auth.user.id } })
    if (!milik) return NextResponse.json({ error: 'not found' }, { status: 404 })
  }
  const rows = await db.purchase.findMany({
    where,
    orderBy: { purchasedAt: 'desc' },
    include: { user: { select: { name: true, email: true } } },
    take: id ? 1 : undefined,
  })
  if (id && rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 })

  const bentuk = (p: (typeof rows)[number]) => ({
    id: p.id,
    userId: p.userId,
    userName: p.user?.name ?? null,
    userEmail: p.user?.email ?? null,
    buyerName: p.buyerName,
    unitId: p.unitId,
    unitCode: p.unitCode,
    specText: p.specText,
    productCode: p.productCode,
    productName: p.productName,
    productImage: p.productImage,
    brand: p.brand,
    price: p.price,
    qty: p.qty,
    warrantyMonths: p.warrantyMonths,
    deviceIp: p.deviceIp,
    deviceId: p.deviceId,
    proofImage: p.proofImage,
    recordedBy: p.recordedBy,
    purchasedAt: p.purchasedAt,
    note: p.note,
  })

  return NextResponse.json({
    retentionDays,
    items: id ? [bentuk(rows[0])] : rows.map(bentuk),
  })
}

/**
 * POST — catat penjualan ("Laku") oleh admin/karyawan. SATU klik = SATU unit fisik.
 * Body: { productId, hargaLaku, buyerName, buyerUserId?, months?, orderId? }
 *  - Unit fisik tertua (FIFO) otomatis ditandai TERJUAL dan keluar dari stok.
 *  - Pembeli bisa tanpa akun (nama manual, transaksi WA) atau dihubungkan ke akun
 *    pelanggan (IP + sidik jari perangkat ikut tersimpan).
 *  - stok.json GitHub ikut diperbarui: stok habis → entri dihapus (bot tidak
 *    mem-posting ulang laptop yang sudah laku).
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || !['OWNER', 'STAFF'].includes(auth.user.role))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })

  const body = await req.json().catch(() => ({}))
  const productId = String(body.productId || '').trim()
  const buyerUserId = String(body.userId || body.buyerUserId || '').trim()
  const buyerNameInput = String(body.buyerName || '').trim()
  const hargaLaku = Math.max(0, parseInt(String(body.hargaLaku ?? body.price), 10) || 0)
  const months = Math.min(60, Math.max(1, parseInt(String(body.months), 10) || 12))
  const qty = Math.min(99, Math.max(1, parseInt(String(body.qty), 10) || 1)) // kompat: dialog lama
  const proofImage = typeof body.proofImage === 'string' && body.proofImage.startsWith('data:image/') ? body.proofImage : null
  if (proofImage && proofImage.length > 2_600_000)
    return NextResponse.json({ error: 'Foto bukti terlalu besar — coba foto yang lebih kecil' }, { status: 413 })
  const orderId = String(body.orderId || '').trim()
  const noteInput = String(body.note || '').trim().slice(0, 500) || null

  // alur baru: productId wajib (unit fisik ditandai terjual).
  // Alur lama (Catat Pembelian manual tanpa productId) tetap didukung.
  const legacy = !productId
  if (legacy && !String(body.productCode || '').trim())
    return NextResponse.json({ error: 'Pilih produknya dulu' }, { status: 400 })

  let product: Awaited<ReturnType<typeof db.product.findUnique>> = null
  if (!legacy) {
    product = await db.product.findUnique({ where: { id: productId } })
    if (!product) return NextResponse.json({ error: 'Produk tidak ditemukan' }, { status: 404 })
  }

  // pembeli: akun pelanggan (opsional) atau nama manual (WA langsung)
  let buyer: { id: string; name: string; role: string; homeDeviceId: string | null } | null = null
  if (buyerUserId) {
    buyer = await db.user.findUnique({
      where: { id: buyerUserId },
      select: { id: true, name: true, role: true, homeDeviceId: true },
    })
    if (!buyer) return NextResponse.json({ error: 'Akun pembeli tidak ditemukan' }, { status: 404 })
    if (buyer.role !== 'CUSTOMER')
      return NextResponse.json({ error: 'Pembeli harus akun pelanggan' }, { status: 400 })
  }
  const namaPembeli = buyerNameInput || buyer?.name || ''
  if (!namaPembeli) return NextResponse.json({ error: 'Isi nama pembelinya dulu' }, { status: 400 })

  const total = hargaLaku || (product ? product.price * qty : 0)
  if (total <= 0) return NextResponse.json({ error: 'Harga laku harus lebih dari 0' }, { status: 400 })
  if (product && product.stock < qty)
    return NextResponse.json({ error: `Stok tidak cukup (sisa ${product.stock})` }, { status: 400 })

  const purchasedAt = new Date(String(body.purchasedAt || '') || Date.now())
  if (Number.isNaN(purchasedAt.getTime()))
    return NextResponse.json({ error: 'Tanggal beli tidak valid' }, { status: 400 })

  let created: Awaited<ReturnType<typeof db.purchase.create>>
  try {
    created = await db.$transaction(async (tx) => {
      // satu penjualan = satu unit fisik: tandai unit tertua sebagai TERJUAL
      let unitTerjual: { id: string; unitCode: string } | null = null
      if (product && qty === 1) {
        const unit = await ambilUnitTersedia(product.id)
        if (!unit) throw new Error('Tidak ada unit fisik yang tersedia — perbaiki stok dulu')
        await tx.unit.update({
          where: { id: unit.id },
          data: {
            status: 'terjual',
            soldAt: purchasedAt,
            soldPrice: total,
            buyerName: namaPembeli,
            buyerUserId: buyer?.id ?? null,
            buyerDeviceIp: buyer?.homeDeviceId ? devicePseudoIp(buyer.homeDeviceId) : null,
            buyerDeviceId: buyer?.homeDeviceId ?? null,
            adminName: auth!.user.name,
          },
        })
        unitTerjual = { id: unit.id, unitCode: unit.unitCode }
      }
      if (product) {
        await tx.product.update({ where: { id: product.id }, data: { stock: { decrement: qty } } })
      }
      return tx.purchase.create({
        data: {
          userId: buyer?.id ?? null,
          buyerName: namaPembeli,
          productCode: product?.code || String(body.productCode || '').trim().slice(0, 40) || 'GLM-000',
          unitId: unitTerjual?.id ?? null,
          unitCode: unitTerjual?.unitCode ?? null,
          specText: product ? spekProduk(product) : null,
          productName: product?.name || String(body.productName || '').trim().slice(0, 120) || 'Laptop',
          productImage: product?.image || String(body.productImage || '').trim().slice(0, 300) || '/laptops/rog.jpg',
          brand: product?.brand || String(body.brand || '').trim().slice(0, 40) || '-',
          price: total,
          qty,
          warrantyMonths: months,
          deviceIp: buyer?.homeDeviceId ? devicePseudoIp(buyer.homeDeviceId) : null,
          deviceId: buyer?.homeDeviceId ?? null,
          proofImage,
          recordedBy: auth!.user.name,
          purchasedAt,
          note: noteInput || (orderId ? `Pesanan WA: ${orderId}` : null),
        },
      })
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Gagal menyimpan penjualan' }, { status: 400 })
  }

  if (orderId) {
    await db.waOrder.updateMany({ where: { id: orderId, status: 'baru' }, data: { status: 'dicatat' } }).catch(() => {})
  }

  await logActivity({
    userId: auth.user.id,
    actor: auth.user.name,
    action: 'PENJUALAN',
    detail: `${auth.user.name} mencatat laku ${created.productName}${created.unitCode ? ` [${created.unitCode}]` : ''} untuk ${namaPembeli} — ${total.toLocaleString('id-ID')}`,
  })

  // stok.json GitHub: stok habis → entri dihapus, bot tidak posting ulang unit laku
  if (product) {
    void syncStokSetelahLaku({ ...product, stock: product.stock - qty })
      .then((r) => {
        if (!r.synced) return
        return logActivity({
          userId: auth.user.id,
          actor: auth.user.name,
          action: 'GH_AUTOPOST',
          detail: r.dihapus
            ? `${created.productName} habis — entri dihapus dari stok.json (bot tidak posting ulang)`
            : `${created.productName} diperbarui di stok.json (sisa stok ${product.stock - qty})`,
        }).catch(() => {})
      })
      .catch(() => {})
  }

  return NextResponse.json({ ok: true, item: created })
}

/** PATCH — lampirkan bukti foto / catatan pembeli ke struk (OWNER/STAFF). */
export async function PATCH(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || !['OWNER', 'STAFF'].includes(auth.user.role))
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const body = await req.json().catch(() => ({}))
  const id = String(body.id || '').trim()
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })

  const data: { proofImage?: string; note?: string } = {}
  if (typeof body.proofImage === 'string') {
    const url = body.proofImage.trim()
    if (url && !/^data:image\//.test(url) && !/^(\/|https?:\/\/)/.test(url))
      return NextResponse.json({ error: 'Format foto tidak didukung' }, { status: 400 })
    if (url.length > 2_600_000)
      return NextResponse.json({ error: 'Foto terlalu besar — coba foto yang lebih kecil' }, { status: 413 })
    data.proofImage = url || undefined
  }
  if (typeof body.note === 'string') data.note = body.note.trim().slice(0, 500) || null
  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada yang diubah' }, { status: 400 })

  const item = await db.purchase.update({ where: { id }, data }).catch(() => null)
  if (!item) return NextResponse.json({ error: 'Struk tidak ditemukan' }, { status: 404 })
  return NextResponse.json({ ok: true, item })
}

/** DELETE — hapus catatan pembelian (hanya owner). */
export async function DELETE(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== 'OWNER')
    return NextResponse.json({ error: auth ? 'forbidden' : 'unauthorized' }, { status: auth ? 403 : 401 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id wajib' }, { status: 400 })
  await db.purchase.delete({ where: { id } }).catch(() => {})
  return NextResponse.json({ ok: true })
}
