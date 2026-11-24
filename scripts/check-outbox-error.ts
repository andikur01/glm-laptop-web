import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const rows = await db.emailOutbox.findMany({ orderBy: { at: 'desc' }, take: 1, select: { status: true, error: true } })
  console.log(JSON.stringify(rows, null, 1))
}

main().finally(() => db.$disconnect())
