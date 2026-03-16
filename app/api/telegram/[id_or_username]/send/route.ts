import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const TELEGRAM_GATEWAY_BASE = "https://tbo-jc05.onrender.com"

type Params = { params: Promise<{ id_or_username: string }> }

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { id_or_username } = await params
    const body = await req.json() as { text?: string; parse_mode?: string }

    const text = body.text?.trim()
    if (!text) {
      return NextResponse.json({ error: "text is required" }, { status: 400 })
    }

    const res = await fetch(
      `${TELEGRAM_GATEWAY_BASE}/chats/${encodeURIComponent(id_or_username)}/send`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          text,
          parse_mode: body.parse_mode ?? "HTML",
        }),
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
        { error: "Failed to send telegram message", detail: data },
        { status: res.status }
      )
    }

    return NextResponse.json(data)
  } catch (err) {
    console.error("[telegram/send]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
