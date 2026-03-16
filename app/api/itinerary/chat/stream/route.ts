import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const BACKEND_URL = process.env.ITINERARY_BACKEND_URL!
const DEFAULT_ITINERARY_BACKEND = "https://tbo-agent.onrender.com"

function buildBaseCandidates(): string[] {
  const values = [BACKEND_URL, DEFAULT_ITINERARY_BACKEND]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.replace(/\/$/, ""))

  return Array.from(new Set(values))
}

async function openStreamWithFallback(payloadText: string) {
  let lastResponse: Response | null = null
  const tried: string[] = []
  let selectedUrl = ""

  for (const base of buildBaseCandidates()) {
    for (const path of ["/itinerary/chat/stream", "/chat/stream"]) {
      const url = `${base}${path}`
      tried.push(url)
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: payloadText,
        })

        // Continue fallback when a candidate is forbidden/unavailable.
        if ([401, 403, 404, 502, 503, 504].includes(res.status)) {
          lastResponse = res
          continue
        }

        selectedUrl = url
        return { response: res, tried, selectedUrl }
      } catch {
        // Network/connectivity failure on this candidate; continue fallback chain.
        continue
      }
    }
  }

  return { response: lastResponse, tried, selectedUrl }
}

// POST /api/itinerary/chat/stream
// Body: { message: string, thread_id: string, profile?: string, use_llm?: boolean, use_live?: boolean }
export async function POST(req: NextRequest) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const rawText = await req.text()
    if (!rawText.trim()) {
      return NextResponse.json({ error: "Body is required" }, { status: 400 })
    }

    let payloadObj: Record<string, unknown>
    try {
      payloadObj = JSON.parse(rawText) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
    }

    const threadId = typeof payloadObj.thread_id === "string" ? payloadObj.thread_id.trim() : ""
    const chatId = typeof payloadObj.chat_id === "string" ? payloadObj.chat_id.trim() : ""

    if (!threadId && !chatId) {
      return NextResponse.json({ error: "thread_id or chat_id is required" }, { status: 400 })
    }

    // Backend expects a valid chat UUID in chat_id; if only thread_id is present, mirror it.
    if (!chatId && threadId) payloadObj.chat_id = threadId
    if (!threadId && chatId) payloadObj.thread_id = chatId

    // Force live mode to avoid any mock/non-live itinerary responses.
    payloadObj.use_live = true

    const payloadText = JSON.stringify(payloadObj)

    console.log(
      `[itinerary/chat/stream] inbound thread_id='${String(payloadObj.thread_id ?? "-")}' chat_id='${String(payloadObj.chat_id ?? "-")}' profile='${String(payloadObj.profile ?? "-")}' use_llm=${String(payloadObj.use_llm)} use_live=${String(payloadObj.use_live)} message_preview='${String(payloadObj.message ?? "").slice(0, 180)}'`
    )

    const { response: upstream, tried, selectedUrl } = await openStreamWithFallback(payloadText)

    if (!upstream) {
      console.error(`[itinerary/chat/stream] no upstream response. tried=${tried.join(", ")}`)
      return NextResponse.json({ error: "No response from itinerary backend", tried }, { status: 502 })
    }

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => "")
      console.error(
        `[itinerary/chat/stream] upstream failed status=${upstream.status} selected='${selectedUrl || "-"}' detail='${detail.slice(0, 240)}' tried=${tried.join(", ")}`
      )
      return NextResponse.json(
        { error: "Itinerary stream request failed", detail, tried },
        { status: upstream.status || 502 }
      )
    }

    console.log(
      `[itinerary/chat/stream] connected status=${upstream.status} selected='${selectedUrl || "-"}' tried_count=${tried.length}`
    )

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    })
  } catch (err) {
    console.error("[itinerary/chat/stream]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
