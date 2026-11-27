// Export daftar akun dari database ke CSV yang bisa dibuka di Excel/Notepad
// Pemakaian: bun scripts/export-akun.js
import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "fs";

const db = new PrismaClient();

async function main() {
  const users = await db.user.findMany({
    select: { name: true, username: true, email: true, role: true, provider: true, emailVerified: true },
    orderBy: { role: "asc" },
  });

  const head = "No;Nama;Username;Email;Jabatan;Cara Masuk;Email Terverifikasi\n";
  const rows = users
    .map((u, i) =>
      [i + 1, u.name, u.username ?? "-", u.email, u.role, u.provider, u.emailVerified ? "Ya" : "Belum"].join(";")
    )
    .join("\n");

  // \uFEFF = BOM supaya Excel baca UTF-8 dengan benar
  writeFileSync("/home/z/my-project/download/data-akun-toko.csv", "\uFEFF" + head + rows, "utf8");
  console.log("Tersimpan: download/data-akun-toko.csv (" + users.length + " akun)");
  process.exit(0);
}

main();
