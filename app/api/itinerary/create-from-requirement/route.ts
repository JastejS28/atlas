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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function extractRequestedDestination(structuredRequirement: unknown): string {
  const root = asRecord(structuredRequirement)
  const routePlan = asRecord(root.route_plan)
  const destinations = Array.isArray(routePlan.destinations) ? routePlan.destinations : []
  const first = destinations.find((v) => typeof v === "string")
  return asString(first) || asString(routePlan.destination)
}

function extractReturnedDestination(payload: unknown): string {
  const root = asRecord(payload)
  const itinerary = asRecord(root.itinerary)
  const tripParams = asRecord(itinerary.trip_params)
  return asString(tripParams.destination)
}

function extractReturnedName(payload: unknown): string {
  const root = asRecord(payload)
  const itinerary = asRecord(root.itinerary)
  return asString(itinerary.name)
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

function destinationMatches(expected: string, returnedDestination: string, returnedName: string): boolean {
  const expectedNorm = normalizeText(expected)
  if (!expectedNorm) return true

  const returnedDestNorm = normalizeText(returnedDestination)
  const returnedNameNorm = normalizeText(returnedName)

  if (returnedDestNorm && (returnedDestNorm.includes(expectedNorm) || expectedNorm.includes(returnedDestNorm))) {
    return true
  }

  if (returnedNameNorm.includes(expectedNorm)) {
    return true
  }

  return false
}

function injectDestinationConstraint(structuredRequirement: unknown, requestedDestination: string): Record<string, unknown> {
  const root = asRecord(structuredRequirement)
  const routePlan = asRecord(root.route_plan)

  return {
    ...root,
    route_plan: {
      ...routePlan,
      destination: requestedDestination,
      destinations: [requestedDestination],
    },
  }
}

function summarizeStructuredRequirement(structuredRequirement: unknown): string {
  const root = asRecord(structuredRequirement)
  const routePlan = asRecord(root.route_plan)
  const dates = asRecord(root.dates)
  const travelers = asRecord(root.travelers)

  const destinationsRaw = Array.isArray(routePlan.destinations)
    ? routePlan.destinations.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    : []

  const destination = destinationsRaw[0] || asString(routePlan.destination)
  const origin = asString(routePlan.origin)
  const startDate = asString(dates.start_date)
  const endDate = asString(dates.end_date)
  const adults = String(travelers.adults ?? "-")
  const children = String(travelers.children ?? "-")

  return `origin='${origin || "-"}' destination='${destination || "-"}' destinations=[${destinationsRaw.join(",") || "-"}] dates='${startDate || "-"}..${endDate || "-"}' adults=${adults} children=${children}`
}

type AttemptResult = {
  response: Response | null
  tried: string[]
}

async function postWithFallback(pathCandidates: string[], payload: unknown): Promise<AttemptResult> {
  let lastResponse: Response | null = null
  const tried: string[] = []

  const bases = buildBaseCandidates()

  for (const base of bases) {
    for (const path of pathCandidates) {
      const url = `${base}${path}`
      tried.push(url)
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })

        // Try next candidate when this backend/path is unavailable or forbidden.
        if ([401, 403, 404, 502, 503, 504].includes(res.status)) {
          lastResponse = res
          continue
        }

        return { response: res, tried }
      } catch {
        // Network/connectivity failure on this candidate; continue fallback chain.
        continue
      }
    }
  }

  return { response: lastResponse, tried }
}

// POST /api/itinerary/create-from-requirement
// Body: { structured_requirement: StructuredRequirement, thread_id: string }
export async function POST(req: NextRequest) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const body = await req.json() as {
      structured_requirement?: unknown
      thread_id?: string
      chat_id?: string
      user_query?: string
      profile?: string
      use_llm?: boolean
      use_live?: boolean
    }

    const structuredRequirement = body.structured_requirement
    const threadId = body.thread_id ?? body.chat_id
    const userQuery = typeof body.user_query === "string" ? body.user_query : ""
    const profile = typeof body.profile === "string" ? body.profile : "standard"
    const useLlm = typeof body.use_llm === "boolean" ? body.use_llm : true
    // Enforce live-only itinerary generation for this app flow.
    const useLive = true

    if (!structuredRequirement) {
      return NextResponse.json({ error: "structured_requirement is required" }, { status: 400 })
    }
    if (!threadId) {
      return NextResponse.json({ error: "thread_id is required" }, { status: 400 })
    }

    const requestedDestination = extractRequestedDestination(structuredRequirement)
    const structuredSummary = summarizeStructuredRequirement(structuredRequirement)
    const structuredPreview = JSON.stringify(structuredRequirement).slice(0, 600)

    console.log(
      `[itinerary/create-from-requirement] inbound thread=${String(threadId)} has_structured_requirement=${Boolean(structuredRequirement)} use_live_forced=${String(useLive)} profile='${profile}' use_llm=${String(useLlm)} ${structuredSummary}`
    )
    console.log(
      `[itinerary/create-from-requirement] structured_requirement_preview=${structuredPreview}`
    )

    const outboundPayload = {
      structured_requirement: structuredRequirement,
      thread_id: threadId,
      user_query: userQuery,
      profile,
      use_llm: useLlm,
      use_live: useLive,
    }

    const { response: upstream, tried } = await postWithFallback(
      ["/itinerary/create-from-requirement", "/create-from-requirement"],
      outboundPayload
    )

    if (!upstream) {
      return NextResponse.json({ error: "No response from itinerary backend", tried }, { status: 502 })
    }

    if (!upstream.ok) {
      const detail = await upstream.text()
      return NextResponse.json(
        { error: "Create itinerary request failed", detail, tried },
        { status: upstream.status }
      )
    }

    let data = await upstream.json()

    let returnedDestination = extractReturnedDestination(data)
    let returnedName = extractReturnedName(data)

    if (requestedDestination && !destinationMatches(requestedDestination, returnedDestination, returnedName)) {
      const strictRequirement = injectDestinationConstraint(structuredRequirement, requestedDestination)
      const strictQuery = userQuery
        ? `${userQuery}\n\nSTRICT DESTINATION: ${requestedDestination}. Do not generate any other destination.`
        : `Create itinerary for destination ${requestedDestination}. Do not generate any other destination.`

      console.warn(
        `[itinerary/create-from-requirement] destination mismatch detected, retrying with strict destination guard thread=${String(threadId)} expected='${requestedDestination}' first_returned='${returnedName || "-"}' first_destination='${returnedDestination || "-"}'`
      )

      const retry = await postWithFallback(
        ["/itinerary/create-from-requirement", "/create-from-requirement"],
        {
          ...outboundPayload,
          structured_requirement: strictRequirement,
          user_query: strictQuery,
        }
      )

      if (retry.response?.ok) {
        data = await retry.response.json()
        returnedDestination = extractReturnedDestination(data)
        returnedName = extractReturnedName(data)
      }
    }

    console.log(
      `[itinerary/create-from-requirement] thread=${String(threadId)} requested_destination='${requestedDestination || "-"}' returned_name='${returnedName || "-"}' returned_destination='${returnedDestination || "-"}'`
    )

    return NextResponse.json(data)
  } catch (err) {
    console.error("[itinerary/create-from-requirement]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
