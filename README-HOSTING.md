# GLM Store — Panduan Hosting

Paket ini adalah **salinan lengkap website GLM Store** (Next.js 16 + TypeScript + Tailwind + Prisma/SQLite).
Data toko (akun, produk, testimoni, pesanan, log) sudah ikut di dalamnya, jadi setelah instalasi website langsung jalan seperti sekarang.

---

## 1. Isi paket

| Bagian | Keterangan |
|---|---|
| `src/` | Seluruh kode website (toko, dashboard, API) |
| `prisma/schema.prisma` | Skema database |
| `db/custom.db` | **Database asli berisi semua data** — jangan dihapus |
| `public/` | Logo + 12 foto laptop produk |
| `.env` | Config environment (sudah siap pakai) |
| `bun.lock` | Pengunci versi dependency (wajib ikut) |
| `next.config.ts`, `tailwind.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `components.json`, `eslint.config.mjs` | Config build |
| `Caddyfile` | Config reverse proxy + HTTPS |
| `scripts/` | Alat bantu (reset sandi owner, seed, cek SMTP, dll.) |
| `mini-services/realtime/` | Service realtime dashboard (opsional) |

Yang **sengaja tidak dibawa** (bukan lupa, bukan penyebab error):
- `node_modules/` (±1.3 GB) → dibuat ulang otomatis oleh `bun install`
- `.next/` (hasil build) → dibuat ulang oleh `bun run build`
- `.git/` dan folder kerja sementara (upload/download/tool-results/skills)

## 2. Syarat server

- VPS / server Linux (Ubuntu/Debian)
- **Bun** (disarankan, sama seperti aslinya):
  ```bash
  curl -fsSL https://bun.sh/install | bash
  ```
- Atau Node.js 20+ dengan `npm install` — tapi perintah `start` memakai `bun`, jadi tetap disarankan pasang Bun.

## 3. Instalasi

```bash
unzip glmstore-website-full.zip -d glmstore
cd glmstore
bun install
bun run db:generate
```

## 4. Menjalankan

```bash
# Mode cepat (untuk tes):
bun run dev          # jalan di http://localhost:3000

# Mode produksi:
bun run build
bun run start        # jalan di http://localhost:3000
```

Biar hidup terus setelah terminal ditutup (contoh dengan pm2):

```bash
npm i -g pm2
pm2 start "bun run start" --name glmstore
pm2 save
```

## 5. Database & `.env`

- `.env` berisi `DATABASE_URL=file:../db/custom.db` (path relatif — aman dijalankan dari folder proyek di server mana pun).
- Kalau muncul error database, ganti ke **path absolut**, contoh:
  ```
  DATABASE_URL=file:/home/kamu/glmstore/db/custom.db
  ```
- **Jangan hapus `db/custom.db`** — itu satu-satunya tempat data toko disimpan. Backup rutin cukup menyalin file itu.

## 6. Domain & HTTPS (Caddy)

`Caddyfile` sudah ada di root proyek. Edit baris pertama `:81` ganti jadi domainmu, misal `glmstore.com`, lalu:

```bash
caddy start --config Caddyfile
```

Caddy otomatis mengurus HTTPS. Semua trafik diteruskan ke port 3000.

## 7. Login owner & akun

- **Masuk dashboard:** di halaman utama, klik logo **5x cepat** → muncul halaman masuk `#/masuk`. Ini pintu rahasia — jangan sebarkan ke karyawan.
- **Email owner:** `owner@glmstore.id`
- **Lupa kata sandi:** di halaman masuk ada alur "lupa kata sandi" → kode verifikasi dikirim ke email (butuh SMTP yang diatur di **Dashboard → Pengaturan**; sudah ada preset Gmail/Outlook/Yahoo). Kalau SMTP belum diatur, kode ditampilkan di layar (mode demo).
- **Darurat reset sandi owner** (tanpa email), dari folder proyek:
  ```bash
  bun scripts/reset-admin-password.mjs sandi_baru
  ```
  (sandi minimal 6 karakter)

## 8. Realtime dashboard (opsional)

Tanpa service ini dashboard tetap berfungsi normal (data dimuat via REST). Kalau ingin update live:

```bash
cd mini-services/realtime
bun install
bun index.ts        # jalan di port 3003
```

## 9. Kalau ada error, cek dulu ini

1. `bun install` dan `bun run db:generate` sudah dijalankan?
2. Port 3000 dipakai proses lain? → `lsof -i :3000`
3. Error database? → perbaiki `DATABASE_URL` jadi path absolut (lihat bagian 5).
4. Versi Bun/Node terlalu lama? → update ke versi terbaru.
5. Setelah mengganti kode → `bun run build` ulang sebelum `bun run start`.
