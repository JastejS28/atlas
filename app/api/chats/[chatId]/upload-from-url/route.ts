import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

type Params = { params: Promise<{ chatId: string }> }

function filenameFromUrl(url: string): string {
  try {
    const u = new URL(url)
    const pathname = u.pathname
    const raw = pathname.split("/").pop() || "telegram-file"
    const cleaned = decodeURIComponent(raw).trim()
    return cleaned || "telegram-file"
  } catch {
    return "telegram-file"
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { chatId } = await params
    const body = await req.json() as { url?: string }
    const fileUrl = body.url?.trim()

    if (!fileUrl) {
      return NextResponse.json({ error: "url is required" }, { status: 400 })
    }

    let parsed: URL
    try {
      parsed = new URL(fileUrl)
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 })
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return NextResponse.json({ error: "Only http/https URLs are allowed" }, { status: 400 })
    }

    const remoteRes = await fetch(fileUrl, {
      cache: "no-store",
      headers: { Accept: "*/*" },
    })

    if (!remoteRes.ok) {
      return NextResponse.json(
        { error: "Failed to download file URL", detail: await remoteRes.text() },
        { status: 400 }
      )
    }

    const arrayBuffer = await remoteRes.arrayBuffer()
    const contentType = remoteRes.headers.get("content-type") || "application/octet-stream"
    const filename = filenameFromUrl(fileUrl)

    const formData = new FormData()
    formData.append("file", new Blob([arrayBuffer], { type: contentType }), filename)

    const uploadRes = await fetch(`${BACKEND_URL}/upload-file/${chatId}`, {
      method: "POST",
      body: formData,
    })

    const raw = await uploadRes.text()
    let data: unknown
    try {
      data = JSON.parse(raw)
    } catch {
      data = { raw }
    }

    if (!uploadRes.ok) {
      return NextResponse.json(
        { error: "Upload backend rejected file", detail: data },
        { status: uploadRes.status }
      )
    }

    return NextResponse.json(data)
  } catch (err) {
    console.error("[upload-from-url]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
