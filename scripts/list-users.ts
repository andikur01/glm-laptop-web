import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const users = await db.user.findMany({ select: { email: true, role: true, name: true, provider: true } })
  console.log(JSON.stringify(users, null, 1))
  const outbox = await db.emailOutbox.findMany({ orderBy: { at: 'desc' }, take: 5, select: { to: true, kode: true, status: true } })
  console.log('outbox:', JSON.stringify(outbox))
}

main().finally(() => db.$disconnect())
