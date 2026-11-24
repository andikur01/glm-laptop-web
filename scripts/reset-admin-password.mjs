// Reset password akun OWNER (admin) di database
// Pemakaian: bun scripts/reset-admin-password.mjs [password_baru]
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();
// TIDAK ada sandi bawaan — wajib tulis sandi baru saat menjalankan,
// supaya tidak ada sandi yang tertulis sebagai teks di dalam file.
const newPassword = process.argv[2];
if (!newPassword || newPassword.length < 6) {
  console.error("Pemakaian: bun scripts/reset-admin-password.mjs sandi_baru (minimal 6 karakter)");
  process.exit(1);
}

const owner = await db.user.findFirst({ where: { role: "OWNER" } });
if (!owner) {
  console.error("TIDAK ADA akun OWNER di database.");
  process.exit(1);
}

const hash = await bcrypt.hash(newPassword, 10);
await db.user.update({
  where: { id: owner.id },
  data: { passwordHash: hash, emailVerified: true },
});

console.log("AKUN ADMIN (OWNER):");
console.log("  Nama     :", owner.name);
console.log("  Username :", owner.username);
console.log("  Email    :", owner.email);
console.log("  Password :", newPassword, "(BARU - sudah direset)");
await db.$disconnect();
