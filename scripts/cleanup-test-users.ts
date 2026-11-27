import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const emails = ['raehan.trio2@smk.belajar.id', 'testuser1@glmtest.id', 'testuser2@glmtest.id']
  for (const email of emails) {
    const u = await db.user.findUnique({ where: { email } })
    if (u) {
      await db.user.delete({ where: { id: u.id } })
      console.log('deleted:', email)
    } else {
      console.log('not found:', email)
    }
  }
  await db.emailOutbox.deleteMany({})
  await db.activityLog.deleteMany({})
  console.log('outbox + logs cleared')
}

main().finally(() => db.$disconnect())
