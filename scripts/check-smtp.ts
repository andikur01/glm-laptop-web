import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const rows = await db.setting.findMany({})
  for (const r of rows) {
    if (r.key === 'smtp') {
      const v = JSON.parse(r.value)
      console.log('smtp:', { enabled: v.enabled, host: v.host, port: v.port, user: v.user, passEncLen: (v.passEnc || '').length, fromName: v.fromName })
    } else {
      console.log(r.key, '(len', r.value.length, ')')
    }
  }
}

main().finally(() => db.$disconnect())
