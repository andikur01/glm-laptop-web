import { NextRequest, NextResponse } from "next/server"
import { getAuth } from "@/lib/auth"
import { getGhConfig, ghGet } from "@/lib/github"

export async function GET() {
  const auth = await getAuth()
  if (!auth || auth.user.role === "CUSTOMER") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const cfg = await getGhConfig()
  if (!cfg) return NextResponse.json({ ok: true, cookies: "", count: 0 })
  try {
    const { text } = await ghGet(cfg, "cookies.json")
    const raw = (text || "").trim()
    let count = 0
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) count = parsed.length
      else if (parsed && typeof parsed === "object") count = Object.keys(parsed).length
    } catch {
      if (raw) count = raw.split(";").filter(Boolean).length
    }
    return NextResponse.json({ ok: true, cookies: raw, count })
  } catch {
    return NextResponse.json({ ok: true, cookies: "", count: 0 })
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuth()
  if (!auth || auth.user.role !== "OWNER") {
    return NextResponse.json({ error: "Khusus Owner" }, { status: 403 })
  }
  const cfg = await getGhConfig()
  if (!cfg) return NextResponse.json({ error: "Token GitHub belum disimpan" }, { status: 400 })
  const body = await req.json().catch(() => ({}))
  const raw = String(body.cookies || "").trim()
  if (!raw) return NextResponse.json({ error: "Isi cookies tidak boleh kosong" }, { status: 400 })

  let sha: string | undefined
  try {
    const cur = await ghGet(cfg, "cookies.json")
    sha = cur.sha ?? undefined
  } catch {}

  const res = await fetch(`https://api.github.com/repos/${cfg.repo}/contents/cookies.json`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Update cookies.json dari dashboard admin",
      content: Buffer.from(raw, "utf8").toString("base64"),
      branch: cfg.branch || "main",
      ...(sha ? { sha } : {}),
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    return NextResponse.json({ error: err.message || "Gagal simpan ke GitHub" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, pesan: "Cookies FB tersimpan & terhubung ke bot." })
}
