import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { encryptSecret } from '../src/lib/pin'

const db = new PrismaClient()

async function main() {
  const email = 'checktemp@glmtest.id'
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    await db.user.delete({ where: { id: existing.id } })
    console.log('temp owner removed (previous)')
  }
  await db.user.create({
    data: {
      email,
      name: 'Cek Temp',
      username: 'checktemp',
      passwordHash: await bcrypt.hash('test123456', 10),
      role: 'OWNER',
      provider: 'credentials',
      emailVerified: true,
      pinEnc: encryptSecret('777777'),
    },
  })
  console.log('temp owner created')
}

main().finally(() => db.$disconnect())
