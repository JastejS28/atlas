import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const GENERAL_QUERY_STREAM_URL = "https://tbo-agent.onrender.com/general-query/mock/stream"

type Params = { params: Promise<{ chatId: string }> }

type GeneralQueryBody = {
  message?: string
  history?: Array<Record<string, string>>
  mock_mode?: boolean
  include_debug_state?: boolean
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return "<unserializable>"
  }
}

// POST /api/chats/[chatId]/general-query/stream
// Proxies SSE stream from the general query backend and injects thread_id=chatId.
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { chatId } = await params
    const body = (await req.json()) as GeneralQueryBody
    const message = body.message?.trim() ?? ""

    if (!message) {
      return NextResponse.json({ error: "message is required" }, { status: 400 })
    }

    const requestPayload = {
      message,
      thread_id: chatId,
      history: Array.isArray(body.history) ? body.history : [],
      mock_mode: body.mock_mode ?? false,
      include_debug_state: body.include_debug_state ?? false,
    }

    console.log("[general-query stream] request payload:", safeJson(requestPayload))

    const upstream = await fetch(GENERAL_QUERY_STREAM_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(requestPayload),
    })

    if (!upstream.ok) {
      const detail = await upstream.text()
      return NextResponse.json(
        { error: "General query stream failed", detail },
        { status: upstream.status }
      )
    }

    if (!upstream.body) {
      return NextResponse.json(
        { error: "General query stream returned empty body" },
        { status: 502 }
      )
    }

    const decoder = new TextDecoder()
    let buffer = ""

    const passthrough = new ReadableStream<Uint8Array>({
      start(controller) {
        const reader = upstream.body!.getReader()

        const pump = async () => {
          try {
            while (true) {
              const { value, done } = await reader.read()
              if (done) break
              if (!value) continue

              const chunkText = decoder.decode(value, { stream: true })
              buffer += chunkText

              const events = buffer.split("\n\n")
              buffer = events.pop() ?? ""

              for (const eventBlock of events) {
                const dataLines = eventBlock
                  .split("\n")
                  .map((line) => line.trim())
                  .filter((line) => line.startsWith("data:"))
                  .map((line) => line.slice(5).trim())

                const payload = dataLines.join("\n")
                if (!payload) continue

                try {
                  const parsed = JSON.parse(payload) as Record<string, unknown>
                  if (parsed.event === "turn_completed") {
                    console.log("[general-query stream] turn_completed:", safeJson(parsed))
                  }
                } catch {
                  // Ignore non-JSON data lines.
                }
              }

              controller.enqueue(value)
            }

            if (buffer.trim()) {
              try {
                const trailing = buffer
                  .split("\n")
                  .map((line) => line.trim())
                  .filter((line) => line.startsWith("data:"))
                  .map((line) => line.slice(5).trim())
                  .join("\n")
                if (trailing) {
                  const parsed = JSON.parse(trailing) as Record<string, unknown>
                  if (parsed.event === "turn_completed") {
                    console.log("[general-query stream] turn_completed:", safeJson(parsed))
                  }
                }
              } catch {
                // Ignore parse errors in trailing chunk.
              }
            }

            controller.close()
          } catch (err) {
            console.error("[general-query stream passthrough]", err)
            controller.error(err)
          }
        }

        void pump()
      },
      cancel() {},
    })

    return new Response(passthrough, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    })
  } catch (err) {
    console.error("[general-query stream]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
