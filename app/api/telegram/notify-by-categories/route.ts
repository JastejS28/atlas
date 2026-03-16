import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const TELEGRAM_GATEWAY_BASE = "https://tbo-jc05.onrender.com"

type NotifyBody = {
  telegram_ids?: number[]
  extra_prompt?: string
}

export async function POST(req: NextRequest) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const body = (await req.json()) as NotifyBody
    const telegramIds = body.telegram_ids ?? []
    const extraPrompt = body.extra_prompt?.trim() ?? ""

    if (!telegramIds.length) {
      return NextResponse.json({ error: "telegram_ids is required" }, { status: 400 })
    }

    const res = await fetch(`${TELEGRAM_GATEWAY_BASE}/telegram/notify-by-categories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        telegram_ids: telegramIds,
        extra_prompt: extraPrompt,
      }),
    })

    const raw = await res.text()
    let data: unknown
    try {
      data = JSON.parse(raw)
    } catch {
      data = { raw }
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to send category notification", detail: data },
        { status: res.status }
      )
    }

    return NextResponse.json(data)
  } catch (err) {
    console.error("[telegram/notify-by-categories]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
