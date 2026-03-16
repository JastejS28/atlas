import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

type Params = { params: Promise<{ chatId: string }> }

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { chatId } = await params
    const body = await req.json() as { youtube_url?: string }
    const youtube_url = body.youtube_url?.trim()

    if (!youtube_url) {
      return NextResponse.json({ error: "youtube_url is required" }, { status: 400 })
    }

    const res = await fetch(`${BACKEND_URL}/upload-youtube/${chatId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ youtube_url }),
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
        { error: "YouTube upload failed", detail: data },
        { status: res.status }
      )
    }

    return NextResponse.json(data)
  } catch (err) {
    console.error("[upload-youtube]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
