import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  // remove fake SMTP config so the owner starts clean in demo mode
  await db.setting.deleteMany({ where: { key: 'smtp' } })
  console.log('smtp setting removed')

  // remove temporary verification accounts
  for (const email of ['checktemp@glmtest.id', 'testuser1@glmtest.id', 'testuser2@glmtest.id']) {
    const u = await db.user.findUnique({ where: { email } })
    if (u) {
      await db.user.delete({ where: { id: u.id } })
      console.log('deleted user:', email)
    }
  }

  // clear test emails and logs produced by verification
  await db.emailOutbox.deleteMany({})
  await db.activityLog.deleteMany({})
  console.log('outbox + activity logs cleared')

  const users = await db.user.findMany({ select: { email: true, role: true, provider: true } })
  console.log('remaining users:', JSON.stringify(users))
}

main().finally(() => db.$disconnect())
