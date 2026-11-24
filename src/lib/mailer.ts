import { db } from '@/lib/db'
import { resolveSmtp } from '@/lib/mailconfig'

export type MailInput = { to: string; subject: string; html: string; code?: string }

export type MailResult = {
  /** true when no SMTP is configured: the message is only stored in the outbox. */
  demo: boolean
  /** true when the email left the server through SMTP. */
  sent: boolean
  /** human readable SMTP error when status is failed. */
  error?: string
  /** the PIN/verification code, so demo mode can surface it on screen. */
  code?: string
}

/**
 * Send an email through the SMTP account saved by the owner in
 * Dashboard > Pengaturan > Email (or SMTP_* env vars as fallback).
 * Without a configuration the message is stored in the outbox table
 * and the caller may surface the code with a clear "demo mode" label.
 */
export async function sendMail(input: MailInput): Promise<MailResult> {
  const resolved = await resolveSmtp()
  let status: 'demo' | 'sent' | 'failed' = 'demo'
  let result: MailResult = { demo: true, sent: false, code: input.code }

  if (resolved.ok && resolved.options) {
    try {
      const nodemailer = await import('nodemailer')
      const transport = nodemailer.createTransport({
        host: resolved.options.host,
        port: resolved.options.port,
        secure: resolved.options.secure,
        auth: resolved.options.auth,
        connectionTimeout: 12_000,
        greetingTimeout: 12_000,
        socketTimeout: 20_000,
      })
      await transport.sendMail({
        from: resolved.options.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      })
      status = 'sent'
      result = { demo: false, sent: true, code: input.code }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Kesalahan SMTP tidak diketahui'
      console.error('SMTP gagal:', msg)
      status = 'failed'
      result = { demo: false, sent: false, error: msg, code: input.code }
    }
  }

  await db.emailOutbox.create({
    data: {
      to: input.to,
      subjek: input.subject,
      body: input.html,
      kode: input.code ?? null,
      status,
      error: result.error ?? null,
    },
  })

  return result
}

export function codeEmail(
  name: string,
  code: string,
  purpose: 'verifikasi' | 'ganti-email' | 'ganti-kata-sandi' | 'lupa-sandi'
) {
  const t =
    purpose === 'verifikasi'
      ? 'Kode Verifikasi Pendaftaran'
      : purpose === 'ganti-email'
        ? 'Kode Verifikasi Ganti Email'
        : purpose === 'ganti-kata-sandi'
          ? 'Kode Verifikasi Ganti Kata Sandi'
          : 'Kode Atur Ulang Kata Sandi'
  return {
    subject: `${t} - GLM Laptop Store`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;color:#F5F5F5;padding:32px;border-radius:16px">
        <h2 style="color:#C9A96E;letter-spacing:2px">GLM</h2>
        <p>Halo ${name},</p>
        <p>${t} Anda:</p>
        <p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#C9A96E">${code}</p>
        <p style="color:#8A8A8A">Kode berlaku 10 menit. Abaikan email ini jika Anda tidak merasa meminta kode ini.</p>
      </div>`,
    code,
  }
}

export function pinEmail(name: string, pin: string, isNew: boolean) {
  const judul = isNew ? 'PIN akun baru Anda' : 'PIN masuk perangkat baru'
  const isi = isNew
    ? 'PIN akun baru Anda:'
    : 'Ada percobaan masuk dari perangkat baru. Masukkan PIN ini untuk melanjutkan:'
  return {
    subject: `${judul} - GLM Laptop Store`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;color:#F5F5F5;padding:32px;border-radius:16px">
        <h2 style="color:#C9A96E;letter-spacing:2px">GLM</h2>
        <p>Halo ${name},</p>
        <p>${isi}</p>
        <p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#C9A96E">${pin}</p>
        <p style="color:#8A8A8A">PIN ini diminta saat Anda masuk dari perangkat baru. Simpan baik-baik dan jangan bagikan ke siapa pun.</p>
      </div>`,
    code: pin,
  }
}

export function welcomeStaffEmail(name: string, username: string, password: string | null, pin: string, link: string) {
  return {
    subject: 'Akun GLM Laptop Store Anda',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;color:#F5F5F5;padding:32px;border-radius:16px">
        <h2 style="color:#C9A96E;letter-spacing:2px">GLM</h2>
        <p>Halo ${name},</p>
        <p>Akun Anda sudah dibuat. Berikut datanya:</p>
        <p>Website: ${link}<br/>Username: ${username}<br/>${password ? `Kata sandi awal: ${password}<br/>` : ''}PIN perangkat baru: <b style="color:#C9A96E;letter-spacing:4px">${pin}</b></p>
        <p style="color:#8A8A8A">Segera ganti kata sandi dan PIN Anda setelah masuk pertama kali.</p>
      </div>`,
    code: pin,
  }
}

export function testEmail(to: string) {
  return {
    subject: 'Tes Email - GLM Laptop Store',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;color:#F5F5F5;padding:32px;border-radius:16px">
        <h2 style="color:#C9A96E;letter-spacing:2px">GLM</h2>
        <p>Ini email tes dari dasbor GLM Laptop Store.</p>
        <p style="color:#8A8A8A">Kalau kamu menerima email ini, artinya pengaturan SMTP sudah benar dan kode verifikasi/PIN pendaftaran akan terkirim ke email pelanggan.</p>
      </div>`,
  }
}
