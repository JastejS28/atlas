import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const TELEGRAM_GATEWAY_BASE = "https://tbo-jc05.onrender.com"

type Params = { params: Promise<{ id_or_username: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { id_or_username } = await params

    const res = await fetch(
      `${TELEGRAM_GATEWAY_BASE}/chats/${encodeURIComponent(id_or_username)}/messages`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      }
    )

    const raw = await res.text()
    let data: unknown
    try {
      data = JSON.parse(raw)
    } catch {
      data = { raw }
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to fetch telegram messages", detail: data },
        { status: res.status }
      )
    }

    return NextResponse.json(data)
  } catch (err) {
    console.error("[telegram/messages]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
