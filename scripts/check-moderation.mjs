import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const logs = await db.activityLog.findMany({
  where: { action: { in: ['LOGIN', 'TESTIMONI', 'TESTIMONI_TOLAK', 'DAFTAR'] } },
  orderBy: { at: 'desc' }, take: 6,
  select: { actor: true, action: true, detail: true },
})
for (const l of logs) console.log(`[${l.action}] ${l.actor}: ${l.detail}`)
const t = await db.testimonial.findMany({ where: { name: 'Test.rajawali' } })
const u = await db.user.findUnique({ where: { username: 'test.rajawali' } })
await db.testimonial.deleteMany({ where: { name: 'Test.rajawali' } })
if (u) await db.user.delete({ where: { id: u.id } })
console.log('--- cleanup: hapus testimoni + akun test.rajawali,', t.length, 'testimoni,', u ? 1 : 0, 'user')
await db.$disconnect()
