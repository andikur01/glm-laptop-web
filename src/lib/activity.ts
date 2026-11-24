import { db } from '@/lib/db'
import { emitRealtime } from '@/lib/realtime'

export type LogAction =
  | 'GH_AUTOPOST'
  | 'MADING'
  | 'LOGIN'
  | 'LOGIN_GAGAL'
  | 'PENJUALAN'
  | 'LOGIN_TOLAK'
  | 'DAFTAR'
  | 'VERIFIKASI_PIN'
  | 'LOGOUT'
  | 'PRODUK_TAMBAH'
  | 'PRODUK_UBAH'
  | 'PRODUK_HAPUS'
  | 'PENGATURAN'
  | 'AKUN_TAMBAH'
  | 'AKUN_UBAH'
  | 'AKUN_HAPUS'
  | 'AKUN_PIN_RESET'
  | 'MELIHAT_SEBAGAI'
  | 'TESTIMONI'
  | 'TESTIMONI_TOLAK'
  | 'KIRIM_PIN'
  | 'EMAIL_UBAH'
  | 'SANDI_UBAH'
  | 'SANDI_RESET'
  | 'AKUN_SANDI_RESET'
  | 'PIN_UBAH'

export async function logActivity(input: {
  userId?: string | null
  actor: string
  action: LogAction
  detail: string
  path?: string | null
}) {
  const entry = await db.activityLog.create({
    data: {
      userId: input.userId ?? null,
      actor: input.actor,
      action: input.action,
      detail: input.detail,
      path: input.path ?? null,
    },
  })
  emitRealtime('glm:activity', {
    id: entry.id,
    actor: entry.actor,
    action: entry.action,
    detail: entry.detail,
    at: entry.at,
  })
  return entry
}
