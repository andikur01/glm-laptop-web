import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getSmtp, saveSmtp } from '@/lib/mailconfig'

function maskPass(cfg: { passEnc: string }) {
  if (!cfg.passEnc) return ''
  return '••••••••'
}

export async function GET() {
  const { error } = await requireAuth(['OWNER'])
  if (error) return NextResponse.json({ error }, { status: error === 'unauthorized' ? 401 : 403 })

  const cfg = await getSmtp()
  return NextResponse.json({
    enabled: cfg.enabled,
    configured: !!(cfg.enabled && cfg.host && cfg.user && cfg.passEnc),
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromName: cfg.fromName,
    passMasked: maskPass(cfg),
  })
}

export async function PUT(req: NextRequest) {
  const { error } = await requireAuth(['OWNER'])
  if (error) return NextResponse.json({ error }, { status: error === 'unauthorized' ? 401 : 403 })

  const body = await req.json().catch(() => ({}))
  const host = String(body.host || '').trim()
  const port = Math.min(Math.max(parseInt(String(body.port), 10) || 465, 1), 65535)
  const user = String(body.user || '').trim()
  const pass = String(body.pass || '')
  const fromName = String(body.fromName || '').trim()
  const enabled = body.enabled !== false

  if (enabled && (!host || !user)) {
    return NextResponse.json({ error: 'Host dan email pengirim wajib diisi' }, { status: 400 })
  }

  const cfg = await saveSmtp({
    enabled,
    host,
    port,
    secure: port === 465,
    user,
    fromName: fromName || 'GLM Laptop Store',
    pass: pass && !/^•+$/.test(pass) ? pass : undefined,
  })

  return NextResponse.json({
    ok: true,
    configured: !!(cfg.enabled && cfg.host && cfg.user && cfg.passEnc),
    passMasked: maskPass(cfg),
  })
}
