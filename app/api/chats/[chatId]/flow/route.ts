import { NextRequest, NextResponse } from "next/server"
import { stackServerApp } from "@/stack/server"
import { friendDb } from "@/lib/friend-db"

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

type Params = { params: Promise<{ chatId: string }> }

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback
}

function asNullableBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
}

function pickOne<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof value !== "string") return fallback
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function normalizeTravelRequirement(raw: unknown, fallbackMessage: string) {
  const req = (raw && typeof raw === "object") ? (raw as Record<string, unknown>) : {}

  const tripOverview = (req.trip_overview && typeof req.trip_overview === "object")
    ? req.trip_overview as Record<string, unknown>
    : {}
  const travelers = (req.travelers && typeof req.travelers === "object")
    ? req.travelers as Record<string, unknown>
    : {}
  const routePlan = (req.route_plan && typeof req.route_plan === "object")
    ? req.route_plan as Record<string, unknown>
    : {}
  const dates = (req.dates && typeof req.dates === "object")
    ? req.dates as Record<string, unknown>
    : {}
  const budget = (req.budget && typeof req.budget === "object")
    ? req.budget as Record<string, unknown>
    : {}
  const transport = (req.transport_preferences && typeof req.transport_preferences === "object")
    ? req.transport_preferences as Record<string, unknown>
    : {}
  const stay = (req.stay_preferences && typeof req.stay_preferences === "object")
    ? req.stay_preferences as Record<string, unknown>
    : {}
  const activities = (req.activities && typeof req.activities === "object")
    ? req.activities as Record<string, unknown>
    : {}
  const food = (req.food_preferences && typeof req.food_preferences === "object")
    ? req.food_preferences as Record<string, unknown>
    : {}
  const docs = (req.documents_and_constraints && typeof req.documents_and_constraints === "object")
    ? req.documents_and_constraints as Record<string, unknown>
    : {}
  const agentMessage = (req.agent_message && typeof req.agent_message === "object")
    ? req.agent_message as Record<string, unknown>
    : {}

  return {
    trip_overview: {
      summary: asString(tripOverview.summary),
      trip_type: pickOne(tripOverview.trip_type, ["leisure", "business", "family", "honeymoon", "adventure", "pilgrimage", "other"] as const, "other"),
      confidence: pickOne(tripOverview.confidence, ["high", "medium", "low"] as const, "low"),
    },
    travelers: {
      count: asNullableNumber(travelers.count),
      adults: asNullableNumber(travelers.adults),
      children: asNullableNumber(travelers.children),
      infants: asNullableNumber(travelers.infants),
      special_needs: asStringArray(travelers.special_needs),
    },
    route_plan: {
      origin: asNullableString(routePlan.origin),
      destinations: asStringArray(routePlan.destinations),
      multi_city: asBoolean(routePlan.multi_city, false),
      flexible_destinations: asStringArray(routePlan.flexible_destinations),
    },
    dates: {
      start_date: asNullableString(dates.start_date),
      end_date: asNullableString(dates.end_date),
      duration_nights: asNullableNumber(dates.duration_nights),
      date_flexibility: pickOne(dates.date_flexibility, ["none", "low", "medium", "high"] as const, "none"),
      blackout_dates: asStringArray(dates.blackout_dates),
    },
    budget: {
      currency: asNullableString(budget.currency),
      max_total: asNullableNumber(budget.max_total),
      budget_per_person: asNullableNumber(budget.budget_per_person),
      budget_notes: asNullableString(budget.budget_notes),
    },
    transport_preferences: {
      flight_class: pickOne(transport.flight_class, ["economy", "premium_economy", "business", "first", "unknown"] as const, "unknown"),
      preferred_airlines: asStringArray(transport.preferred_airlines),
      avoid_airlines: asStringArray(transport.avoid_airlines),
      stops_preference: pickOne(transport.stops_preference, ["nonstop", "1-stop", "any", "unknown"] as const, "unknown"),
      departure_time_pref: pickOne(transport.departure_time_pref, ["morning", "afternoon", "evening", "night", "any"] as const, "any"),
    },
    stay_preferences: {
      property_types: asStringArray(stay.property_types),
      star_rating_min: asNullableNumber(stay.star_rating_min),
      room_count: asNullableNumber(stay.room_count),
      bed_type_pref: asNullableString(stay.bed_type_pref),
      amenities_required: asStringArray(stay.amenities_required),
      amenities_optional: asStringArray(stay.amenities_optional),
      location_preference: asNullableString(stay.location_preference),
    },
    activities: {
      must_do: asStringArray(activities.must_do),
      nice_to_have: asStringArray(activities.nice_to_have),
      avoid: asStringArray(activities.avoid),
      pace: pickOne(activities.pace, ["relaxed", "balanced", "packed", "unknown"] as const, "unknown"),
    },
    food_preferences: {
      dietary_restrictions: asStringArray(food.dietary_restrictions),
      cuisine_preferences: asStringArray(food.cuisine_preferences),
    },
    documents_and_constraints: {
      visa_needed: asNullableBoolean(docs.visa_needed),
      passport_validity_notes: asNullableString(docs.passport_validity_notes),
      hard_constraints: asStringArray(docs.hard_constraints),
      soft_constraints: asStringArray(docs.soft_constraints),
    },
    extracted_facts: Array.isArray(req.extracted_facts)
      ? req.extracted_facts
          .slice(0, 50)
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((f) => ({
            fact: asString(f.fact),
            source_type: pickOne(f.source_type, ["text", "image", "audio", "pdf", "video", "youtube"] as const, "text"),
            confidence: pickOne(f.confidence, ["high", "medium", "low"] as const, "low"),
          }))
      : [],
    implied_inferences: Array.isArray(req.implied_inferences)
      ? req.implied_inferences
          .slice(0, 50)
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((i) => ({
            inference: asString(i.inference),
            reason: asString(i.reason),
            confidence: pickOne(i.confidence, ["high", "medium", "low"] as const, "low"),
          }))
      : [],
    itinerary_gaps: Array.isArray(req.itinerary_gaps)
      ? req.itinerary_gaps
          .slice(0, 3)
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((g) => ({
            gap: asString(g.gap),
            field: asString(g.field),
            impact: pickOne(g.impact, ["critical", "major", "minor"] as const, "minor"),
          }))
      : [],
    agent_recommendations: Array.isArray(req.agent_recommendations)
      ? req.agent_recommendations
          .slice(0, 2)
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((r) => ({
            recommendation: asString(r.recommendation),
            rationale: asString(r.rationale),
            category: pickOne(r.category, ["destination", "accommodation", "transport", "activity", "budget", "timing", "visa", "other"] as const, "other"),
            tbo_bookable: asBoolean(r.tbo_bookable, false),
          }))
      : [],
    clarifications_needed: Array.isArray(req.clarifications_needed)
      ? req.clarifications_needed
          .slice(0, 2)
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((c) => ({
            question: asString(c.question),
            field: asString(c.field),
            priority: pickOne(c.priority, ["must_ask", "nice_to_ask"] as const, "must_ask"),
          }))
      : [],
    agent_message: {
      greeting: asString(agentMessage.greeting, fallbackMessage),
      nudge: asNullableString(agentMessage.nudge),
    },
  }
}

// POST /api/chats/[chatId]/flow
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const { chatId } = await params
    const body = await req.json()

    // API expects { message, process_pending_uploads, update_persona }
    // Our frontend sends { text, edited_structured_requirement }
    const backendPayload: Record<string, unknown> = {
      message: body.text ?? body.message ?? "",
      process_pending_uploads: true,
      update_persona: true,
    }
    if (body.edited_structured_requirement) {
      backendPayload.edited_structured_requirement = body.edited_structured_requirement
    }

    console.log(`[chat-flow] chat=${chatId} message="${String(backendPayload.message).slice(0, 80)}"`)

    const res = await fetch(`${BACKEND_URL}/chat-flow/${chatId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(backendPayload),
    })

    if (!res.ok) {
      const text = await res.text()
      console.error("[chat-flow POST] backend error:", text)
      return NextResponse.json({ error: "Backend error" }, { status: res.status })
    }

    // Fetch user_persona AFTER the backend responds — the backend writes the
    // updated persona during this call, so we read it after to see the new value.
    const data = await res.json()
    const directReply =
      (typeof data.reply === "string" && data.reply.trim()) ||
      (typeof data.response === "string" && data.response.trim()) ||
      (typeof data.message === "string" && data.message.trim()) ||
      "I've captured your requirements and updated the travel profile."

    const rawReq = data?.chat?.structured_requirement ?? data?.structured_requirement ?? null
    const normalizedReq = normalizeTravelRequirement(rawReq, directReply)

    if (data.chat && typeof data.chat === "object") {
      data.chat.structured_requirement = normalizedReq
    }
    data.structured_requirement = normalizedReq

    const finalAgentMessage = normalizedReq.agent_message
    if (!data.reply) {
      data.reply = finalAgentMessage.nudge
        ? `${finalAgentMessage.greeting} ${finalAgentMessage.nudge}`.trim()
        : finalAgentMessage.greeting
    }
    // 🔍 Log full backend response so we can see the exact shape
    console.log(`[chat-flow] FULL RESPONSE:`, JSON.stringify(data, null, 2))

    const personaRows = await friendDb`
      SELECT u.user_persona
      FROM chats c
      JOIN users u ON u.user_id = c.user_id
      WHERE c.chat_id = ${chatId}
      LIMIT 1
    `
    const userPersona = personaRows[0]?.user_persona ?? null
    console.log(`[chat-flow] user_persona for chat=${chatId}:`, userPersona)

    return NextResponse.json(data)
  } catch (err) {
    console.error("[chat-flow POST]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
