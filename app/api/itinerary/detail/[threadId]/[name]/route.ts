import { NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"

const BACKEND_URL = process.env.ITINERARY_BACKEND_URL!
const DEFAULT_ITINERARY_BACKEND = "https://tbo-agent.onrender.com"

type Params = { params: Promise<{ threadId: string; name: string }> }

function buildBaseCandidates(): string[] {
  const values = [BACKEND_URL, DEFAULT_ITINERARY_BACKEND]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.replace(/\/$/, ""))

  return Array.from(new Set(values))
}

async function fetchWithFallback(pathCandidates: string[]) {
  let lastResponse: Response | null = null
  const tried: string[] = []
  let selectedUrl = ""

  for (const base of buildBaseCandidates()) {
    for (const path of pathCandidates) {
      const url = `${base}${path}`
      tried.push(url)
      try {
        const res = await fetch(url, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
        })

        if ([401, 403, 404, 502, 503, 504].includes(res.status)) {
          lastResponse = res
          continue
        }

        selectedUrl = url
        return { response: res, tried, selectedUrl }
      } catch {
        continue
      }
    }
  }

  return { response: lastResponse, tried, selectedUrl }
}

// GET /api/itinerary/detail/[threadId]/[name]
export async function GET(_req: Request, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { threadId, name } = await params
    if (!threadId || !name) {
      return NextResponse.json({ error: "threadId and name are required" }, { status: 400 })
    }

    const safeThreadId = encodeURIComponent(threadId)
    const safeName = encodeURIComponent(name)

    console.log(`[itinerary/detail] inbound thread='${threadId}' name='${name}'`)

    const { response: upstream, tried, selectedUrl } = await fetchWithFallback([
      `/itinerary/detail/${safeThreadId}/${safeName}`,
      `/detail/${safeThreadId}/${safeName}`,
    ])

    if (!upstream) {
      console.error(`[itinerary/detail] no upstream response. tried=${tried.join(", ")}`)
      return NextResponse.json({ error: "No response from itinerary backend", tried }, { status: 502 })
    }

    if (!upstream.ok) {
      const detail = await upstream.text()
      console.error(
        `[itinerary/detail] upstream failed status=${upstream.status} selected='${selectedUrl || "-"}' detail='${detail.slice(0, 240)}' tried=${tried.join(", ")}`
      )
      return NextResponse.json(
        { error: "Itinerary detail request failed", detail, tried },
        { status: upstream.status }
      )
    }

    const data = await upstream.json()
    console.log(`[itinerary/detail] success selected='${selectedUrl || "-"}' tried_count=${tried.length}`)
    return NextResponse.json(data)
  } catch (err) {
    console.error("[itinerary/detail]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
