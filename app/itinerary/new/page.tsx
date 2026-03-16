"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileDown,
  Hotel,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plane,
  RefreshCw,
  Sparkles,
} from "lucide-react"
import toast from "react-hot-toast"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { TelegramPopup } from "@/components/dashboard/TelegramPopup"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useChatStore } from "@/store/chat-store"

type ItineraryListItem = {
  name: string
  version?: number
  component_count?: number
  status?: string
}

type CreateResponse = {
  thread_id?: string
  turn?: number
  intent?: string
  response?: string
  itinerary?: Record<string, unknown> | null
  conflicts?: Array<Record<string, unknown>>
  elapsed_seconds?: number
  mode?: string
}

type DetailResponse = {
  thread_id?: string
  name?: string
  version?: number
  itinerary?: Record<string, unknown> | null
}

const STREAM_STEPS = [
  "Submitting structured requirement with thread id...",
  "Itinerary engine accepted the request.",
  "Checking itinerary list for this chat thread...",
  "Fetching itinerary detail...",
  "Preparing itinerary preview...",
]

const COMPLETE_STATUSES = new Set(["completed", "done", "ready", "success"])

type ParsedItineraryChatEvent = {
  progress?: string
  finalPayload?: Record<string, unknown>
  done?: boolean
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function formatDuration(minutes: unknown): string {
  const mins = asNumber(minutes)
  if (mins === null || mins < 0) return "-"
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  if (hrs === 0) return `${rem}m`
  if (rem === 0) return `${hrs}h`
  return `${hrs}h ${rem}m`
}

function formatDateTime(value: unknown): string {
  if (typeof value !== "string" || !value) return "-"
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
}

function formatStars(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return "-"
  return `${"★".repeat(Math.min(5, Math.round(n)))} (${Math.round(n)})`
}

function formatMoney(amount: unknown, currency: unknown, suffix = ""): string {
  const parsed = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(parsed)) return "-"
  const code = typeof currency === "string" && currency ? currency : ""
  const prefix = code ? `${code} ` : ""
  return `${prefix}${parsed.toLocaleString("en-IN")}${suffix}`
}

function componentKind(type: string): "flight" | "hotel" | "activity" | "other" {
  const t = type.toUpperCase()
  if (t.includes("FLIGHT")) return "flight"
  if (t.includes("HOTEL")) return "hotel"
  if (t.includes("ACTIVITY")) return "activity"
  return "other"
}

function isReadyStatus(status?: string): boolean {
  if (!status) return true
  return COMPLETE_STATUSES.has(status.toLowerCase())
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseItineraryChatStreamEvent(block: string): ParsedItineraryChatEvent {
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return {}

  const payloadText = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n")

  const raw = (payloadText || lines.join("\n")).trim()
  if (!raw || raw === "[DONE]") return { done: true }

  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    const event = asString(data.event)

    if (event === "turn_started") {
      return { progress: asString(data.message, "Started itinerary update.") }
    }

    if (event === "progress") {
      const msg = asString(data.message)
      if (msg) return { progress: msg }
      const node = asString(data.node)
      const phase = asString(data.phase)
      if (node && phase) return { progress: `${node.replace(/_/g, " ")} (${phase})` }
      if (node) return { progress: node.replace(/_/g, " ") }
      return {}
    }

    if (event === "turn_completed") {
      return {
        progress: asString(data.summary, "Update complete."),
        finalPayload: data,
        done: true,
      }
    }
  } catch {
    return { progress: raw }
  }

  return {}
}

function extractItineraryNameFromTurn(payload: Record<string, unknown>): string {
  const response = asRecord(payload.response)
  const itinerary = asRecord(response.itinerary)
  const stateSummary = asRecord(payload.state_summary)

  return (
    asString(itinerary.name) ||
    asString(itinerary.trip_name) ||
    asString(response.trip_name) ||
    asString(response.itinerary_name) ||
    asString(payload.itinerary_name) ||
    asString(payload.trip_name) ||
    asString(payload.name) ||
    asString(stateSummary.active_itinerary)
  )
}

function extractAssistantTextFromTurn(payload: Record<string, unknown>): string {
  const response = payload.response
  if (typeof response === "string") return response
  const responseObj = asRecord(response)
  return asString(responseObj.summary, asString(payload.summary, "Itinerary updated."))
}

function pickNameMatchingDestination(
  items: ItineraryListItem[],
  expectedDestination: string,
  fallbackName: string
): string {
  const normalizedDest = expectedDestination.trim().toLowerCase()
  if (!normalizedDest) return fallbackName

  const completedItems = items.filter((it) => isReadyStatus(it.status))
  const pool = completedItems.length > 0 ? completedItems : items
  const exactTripName = pool.find((it) => it.name.trim().toLowerCase() === `trip to ${normalizedDest}`)
  if (exactTripName) return exactTripName.name

  const exact = pool.find((it) => it.name.toLowerCase().includes(normalizedDest))
  if (exact) return exact.name
  return fallbackName
}

function mergeItineraryItems(current: ItineraryListItem[], incoming: ItineraryListItem[]): ItineraryListItem[] {
  const byName = new Map<string, ItineraryListItem>()

  for (const item of current) {
    if (!item.name) continue
    byName.set(item.name, item)
  }

  for (const item of incoming) {
    if (!item.name) continue
    const prev = byName.get(item.name)
    if (!prev) {
      byName.set(item.name, item)
      continue
    }

    byName.set(item.name, {
      name: item.name,
      version: item.version ?? prev.version,
      component_count: item.component_count ?? prev.component_count,
      status: item.status || prev.status,
    })
  }

  return Array.from(byName.values())
}

function buildItineraryMessage(requirement: unknown): string {
  const req = asRecord(requirement)
  const overview = asRecord(req.trip_overview)
  const routePlan = asRecord(req.route_plan)
  const destinations = asArray(routePlan.destinations)
    .map((d) => asString(d))
    .filter(Boolean)

  const summary = asString(overview.summary)
  if (summary) return summary
  if (destinations.length > 0) return `Prepare itinerary for ${destinations.join(", ")}`
  return "Prepare itinerary for this traveler"
}

function normalizeCityToken(value: string): string {
  return value.trim().toLowerCase()
}

function hasDestinationMismatch(expectedDestination: string, itinerary: Record<string, unknown> | null | undefined): boolean {
  const expected = normalizeCityToken(expectedDestination)
  if (!expected || !itinerary) return false

  const itin = asRecord(itinerary)
  const tripParams = asRecord(itin.trip_params)
  const returnedDestination = normalizeCityToken(asString(tripParams.destination))
  const returnedName = normalizeCityToken(asString(itin.name))

  if (returnedDestination && returnedDestination !== expected) return true
  if (!returnedDestination && returnedName && !returnedName.includes(expected)) return true
  return false
}

export default function NewItineraryPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { structuredRequirement, activeChatId, chatHistory, setStructuredRequirement } = useChatStore()

  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [steps, setSteps] = useState<string[]>([])
  const [createResult, setCreateResult] = useState<CreateResponse | null>(null)
  const [detailResult, setDetailResult] = useState<DetailResponse | null>(null)
  const [listResult, setListResult] = useState<ItineraryListItem[]>([])
  const [isVariantLoading, setIsVariantLoading] = useState(false)
  const [promptInput, setPromptInput] = useState("")
  const [isPromptStreaming, setIsPromptStreaming] = useState(false)
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [isAddingToBookings, setIsAddingToBookings] = useState(false)
  const [promptProgress, setPromptProgress] = useState<string[]>([])
  const [promptMessages, setPromptMessages] = useState<Array<{ role: "user" | "assistant"; text: string }>>([])
  const hasAutoGeneratedRef = useRef(false)
  const createCompanionStreamAbortRef = useRef<AbortController | null>(null)

  const itineraryName = useMemo(() => {
    const nameFromDetail = asString(detailResult?.name)
    if (nameFromDetail) return nameFromDetail

    const itinerary = asRecord(createResult?.itinerary)
    const fromCreate = asString(itinerary.name)
    if (fromCreate) return fromCreate

    return listResult[0]?.name ?? ""
  }, [createResult?.itinerary, detailResult?.name, listResult])

  const expectedDestination = useMemo(() => {
    const routePlan = asRecord(structuredRequirement ? asRecord(structuredRequirement).route_plan : {})
    const destinations = asArray(routePlan.destinations).map((v) => asString(v)).filter(Boolean)
    if (destinations.length > 0) return destinations[0]
    return asString(routePlan.destination)
  }, [structuredRequirement])

  const itineraryThreadId = useMemo(() => {
    const detailThread = asString(detailResult?.thread_id)
    if (detailThread) return detailThread
    const createThread = asString(createResult?.thread_id)
    if (createThread) return createThread
    return ""
  }, [createResult?.thread_id, detailResult?.thread_id])

  const itineraryPayload = useMemo(() => {
    if (detailResult?.itinerary) return asRecord(detailResult.itinerary)
    if (createResult?.itinerary) return asRecord(createResult.itinerary)
    return null
  }, [createResult?.itinerary, detailResult?.itinerary])

  const activeSession = useMemo(
    () => chatHistory.find((s) => s.chat_id === activeChatId),
    [activeChatId, chatHistory]
  )
  const mappedTelegramId = activeSession?.telegram_user_id ?? null

  const appendStep = useCallback((line: string) => {
    setSteps((prev) => {
      if (prev[prev.length - 1] === line) return prev
      return [...prev, line].slice(-10)
    })
  }, [])

  const loadLatestByListAndDetail = useCallback(async (threadId: string, preferredName?: string) => {
    let selectedName = preferredName ?? ""

    for (let i = 0; i < 25; i += 1) {
      appendStep("Checking itinerary list for this chat thread...")

      const listRes = await fetch(`/api/itinerary/list/${encodeURIComponent(threadId)}`, {
        cache: "no-store",
      })

      if (!listRes.ok) {
        const txt = await listRes.text()
        throw new Error(`List API failed (${listRes.status}): ${txt.slice(0, 180)}`)
      }

      const listJson = asRecord(await listRes.json())
      const items = asArray(listJson.itineraries)
        .map((it): ItineraryListItem | null => {
          const rec = asRecord(it)
          const name = asString(rec.name)
          if (!name) return null
          return {
            name,
            version: typeof rec.version === "number" ? rec.version : undefined,
            component_count: typeof rec.component_count === "number" ? rec.component_count : undefined,
            status: asString(rec.status),
          }
        })
        .filter((it): it is ItineraryListItem => Boolean(it))

      setListResult(items)

      if (!selectedName && items.length > 0) {
        selectedName = items[0].name
      }

      if (selectedName) {
        const selected = items.find((it) => it.name === selectedName)
        if (!selected || isReadyStatus(selected.status)) {
          break
        }
      }

      const anyReady = items.find((it) => isReadyStatus(it.status))
      if (anyReady) {
        selectedName = anyReady.name
        break
      }

      await sleep(1500)
    }

    if (!selectedName) {
      throw new Error("No itinerary name found for this thread yet")
    }

    appendStep("Fetching itinerary detail...")
    const detailRes = await fetch(
      `/api/itinerary/detail/${encodeURIComponent(threadId)}/${encodeURIComponent(selectedName)}`,
      { cache: "no-store" }
    )

    if (!detailRes.ok) {
      const txt = await detailRes.text()
      throw new Error(`Detail API failed (${detailRes.status}): ${txt.slice(0, 180)}`)
    }

    const detailJson = asRecord(await detailRes.json())
    const detail: DetailResponse = {
      thread_id: asString(detailJson.thread_id),
      name: asString(detailJson.name, selectedName),
      version: typeof detailJson.version === "number" ? detailJson.version : undefined,
      itinerary: (detailJson.itinerary as Record<string, unknown> | null) ?? null,
    }

    setDetailResult(detail)
  }, [appendStep])

  const fetchItineraryList = useCallback(async (threadId: string): Promise<ItineraryListItem[]> => {
    const listRes = await fetch(`/api/itinerary/list/${encodeURIComponent(threadId)}`, {
      cache: "no-store",
    })

    if (!listRes.ok) {
      const txt = await listRes.text()
      throw new Error(`List API failed (${listRes.status}): ${txt.slice(0, 180)}`)
    }

    const listJson = asRecord(await listRes.json())
    const items = asArray(listJson.itineraries)
      .map((it): ItineraryListItem | null => {
        const rec = asRecord(it)
        const name = asString(rec.name)
        if (!name) return null
        return {
          name,
          version: typeof rec.version === "number" ? rec.version : undefined,
          component_count: typeof rec.component_count === "number" ? rec.component_count : undefined,
          status: asString(rec.status),
        }
      })
      .filter((it): it is ItineraryListItem => Boolean(it))

    setListResult((prev) => mergeItineraryItems(prev, items))
    return items
  }, [])

  const fetchItineraryDetail = useCallback(async (threadId: string, name: string): Promise<DetailResponse> => {
    const detailRes = await fetch(
      `/api/itinerary/detail/${encodeURIComponent(threadId)}/${encodeURIComponent(name)}`,
      { cache: "no-store" }
    )

    if (!detailRes.ok) {
      const txt = await detailRes.text().catch(() => "")
      throw new Error(`Detail API failed (${detailRes.status}): ${txt.slice(0, 180)}`)
    }

    const detailJson = asRecord(await detailRes.json())
    return {
      thread_id: asString(detailJson.thread_id, threadId),
      name: asString(detailJson.name, name),
      version: typeof detailJson.version === "number" ? detailJson.version : undefined,
      itinerary: (detailJson.itinerary as Record<string, unknown> | null) ?? null,
    }
  }, [])

  const selectItineraryVariant = useCallback(async (name: string) => {
    const threadForRead = itineraryThreadId
    if (!threadForRead || !name || isVariantLoading) return
    setIsVariantLoading(true)
    try {
      const detail = await fetchItineraryDetail(threadForRead, name)
      setDetailResult(detail)
      toast.success(`Loaded itinerary: ${name}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load itinerary detail"
      toast.error(msg)
    } finally {
      setIsVariantLoading(false)
    }
  }, [fetchItineraryDetail, isVariantLoading, itineraryThreadId])

  useEffect(() => {
    if (!activeChatId) return
    try {
      localStorage.removeItem(`voyage-itinerary-variants:${activeChatId}`)
    } catch {
      // Ignore localStorage cleanup failures.
    }
  }, [activeChatId])

  const normalizeCreateResponse = useCallback((payload: unknown, fallbackThreadId: string): CreateResponse => {
    const root = asRecord(payload)

    // Backends can wrap payloads in different envelopes.
    const envelopes = [
      root,
      asRecord(root.response),
      asRecord(root.data),
      asRecord(root.result),
      asRecord(root.payload),
    ]

    const candidate = envelopes.find((obj) =>
      Object.keys(obj).length > 0 && (
        typeof obj.thread_id === "string" ||
        typeof obj.intent === "string" ||
        typeof obj.turn === "number" ||
        !!obj.itinerary ||
        typeof obj.response === "string"
      )
    ) ?? root

    const itineraryValue = candidate.itinerary ?? root.itinerary
    const conflictsValue = candidate.conflicts ?? root.conflicts
    const elapsedValue = candidate.elapsed_seconds ?? root.elapsed_seconds
    const modeValue = candidate.mode ?? root.mode

    return {
      // Keep one thread/chat id end-to-end for this UI flow.
      thread_id: fallbackThreadId,
      turn: typeof candidate.turn === "number" ? candidate.turn : undefined,
      intent: asString(candidate.intent),
      response: asString(candidate.response),
      itinerary: (itineraryValue as Record<string, unknown> | null) ?? null,
      conflicts: asArray(conflictsValue) as Array<Record<string, unknown>>,
      elapsed_seconds: typeof elapsedValue === "number" ? elapsedValue : undefined,
      mode: asString(modeValue),
    }
  }, [])

  const loadStructuredRequirementFromChat = useCallback(async (chatId: string) => {
    const res = await fetch(`/api/chats/${chatId}/messages`, { cache: "no-store" })
    if (!res.ok) return null
    const data = asRecord(await res.json())
    const sr = data.structured_requirement
    if (!sr || typeof sr !== "object") return null
    return sr as Record<string, unknown>
  }, [])

  const runCreateCompanionStream = useCallback(
    async (threadId: string, destination: string, summary: string) => {
      if (!threadId) return

      createCompanionStreamAbortRef.current?.abort()
      const controller = new AbortController()
      createCompanionStreamAbortRef.current = controller

      try {
        appendStep("Starting itinerary stream companion...")

        const streamMessage = destination
          ? `Create itinerary for ${destination}. Use the latest structured requirement exactly.`
          : summary || "Create itinerary using latest structured requirement."

        const res = await fetch("/api/itinerary/chat/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: streamMessage,
            thread_id: threadId,
            profile: "standard",
            use_llm: true,
            use_live: true,
          }),
          signal: controller.signal,
        })

        if (!res.ok || !res.body) {
          appendStep(`Companion stream unavailable (${res.status}).`) 
          return
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ""

        while (true) {
          const { value, done } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const chunks = buffer.split("\n\n")
          buffer = chunks.pop() ?? ""

          for (const chunk of chunks) {
            const parsed = parseItineraryChatStreamEvent(chunk)
            if (parsed.progress) appendStep(`Stream: ${parsed.progress}`)
            if (parsed.done) return
          }
        }
      } catch (err) {
        const aborted = err instanceof Error && err.name === "AbortError"
        if (!aborted) {
          appendStep("Companion stream stopped with error.")
        }
      }
    },
    [appendStep]
  )

  const generate = useCallback(async () => {
    if (!structuredRequirement) {
      setError("No structured requirement found. Extract requirements in chat first.")
      return
    }

    if (!activeChatId) {
      setError("No active chat id found. Open a chat thread first.")
      return
    }

    setIsGenerating(true)
    setError(null)
    setCreateResult(null)
    setDetailResult(null)
    setListResult([])
    setSteps(["Syncing structured requirement for active chat..."])

    try {
      let requirementForCreate = structuredRequirement as Record<string, unknown>
      let requirementSource: "store" | "chat-db" = "store"

      const fromDb = await loadStructuredRequirementFromChat(activeChatId)
      if (fromDb) {
        requirementForCreate = fromDb
        requirementSource = "chat-db"
        setStructuredRequirement(fromDb)
        appendStep("Using structured requirement from chat database.")
      } else {
        appendStep("Using structured requirement from in-memory store.")
      }

      const routePlan = asRecord(requirementForCreate.route_plan)
      const destinations = asArray(routePlan.destinations).map((v) => asString(v)).filter(Boolean)
      const destination = destinations[0] ?? asString(routePlan.destination, "Unknown")
      const summary = buildItineraryMessage(requirementForCreate)
      appendStep(`Submitting create-from-requirement for destination: ${destination}`)

      const createThreadId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${activeChatId}-${Date.now()}`
      const streamThreadId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${activeChatId}-stream-${Date.now()}`

      appendStep(`Using isolated itinerary thread: ${createThreadId}`)
      void runCreateCompanionStream(streamThreadId, destination, summary)

      const createPayload = {
        structured_requirement: requirementForCreate,
        user_query: summary,
        thread_id: createThreadId,
        chat_id: activeChatId,
        profile: "standard",
        use_llm: true,
        use_live: true,
      }

      const createRes = await fetch("/api/itinerary/create-from-requirement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createPayload),
      })

      const createText = await createRes.text()
      let createPayloadJson: unknown = {}
      try {
        createPayloadJson = createText ? JSON.parse(createText) : {}
      } catch {
        throw new Error(`Create API returned non-JSON (${createRes.status}): ${createText.slice(0, 220)}`)
      }

      if (!createRes.ok) {
        throw new Error(`Create API failed (${createRes.status}): ${createText.slice(0, 220)}`)
      }

      appendStep("Create-from-requirement response received.")

      const createData = normalizeCreateResponse(createPayloadJson, createThreadId)

      if (hasDestinationMismatch(expectedDestination, createData.itinerary)) {
        const itin = asRecord(createData.itinerary)
        const returnedDest = asString(asRecord(itin.trip_params).destination, "unknown")
        const returnedName = asString(itin.name, "unknown")
        throw new Error(
          `Backend mismatch: requested destination '${expectedDestination}' but received itinerary '${returnedName}' for '${returnedDest}'.`
        )
      }

      setCreateResult(createData)

      const createdName = asString(asRecord(createData.itinerary).name)
      const fetchedList = await fetchItineraryList(createThreadId).catch(() => [])
      const mergedItems = mergeItineraryItems(
        listResult,
        createdName ? [{ name: createdName }] : fetchedList
      )
      setListResult(mergedItems)

      const destinationMatchedName = expectedDestination
        ? pickNameMatchingDestination(mergedItems, expectedDestination, createdName || mergedItems[0]?.name || "")
        : createdName || mergedItems[0]?.name || ""

      if (createData.itinerary) {
        const createName = asString(asRecord(createData.itinerary).name)
        if (destinationMatchedName && destinationMatchedName !== createName) {
          const refreshed = await fetchItineraryDetail(createThreadId, destinationMatchedName)
          setDetailResult(refreshed)
          appendStep(`Switching to destination-matched itinerary: ${destinationMatchedName}`)
        } else {
          setDetailResult({
            thread_id: createData.thread_id,
            name: createName,
            version: typeof asRecord(createData.itinerary).version === "number"
              ? (asRecord(createData.itinerary).version as number)
              : undefined,
            itinerary: createData.itinerary,
          })
        }
        appendStep(STREAM_STEPS[4])
        toast.success("Itinerary generated")
        return
      }

      // Do not auto-fallback to list/detail when create response has no itinerary payload.
      // This avoids showing misleading empty details (name-only with components=0).
      appendStep("Create response did not include itinerary object.")
      appendStep("Tip: backend returned no itinerary payload in this call.")
      toast("Create response received without itinerary payload", { icon: "⚠️" })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error"
      setError(msg)
      toast.error(msg)
    } finally {
      createCompanionStreamAbortRef.current?.abort()
      createCompanionStreamAbortRef.current = null
      setIsGenerating(false)
    }
  }, [
    activeChatId,
    appendStep,
    expectedDestination,
    fetchItineraryDetail,
    fetchItineraryList,
    listResult,
    normalizeCreateResponse,
    runCreateCompanionStream,
    setStructuredRequirement,
    structuredRequirement,
    loadStructuredRequirementFromChat,
  ])

  const sendPromptQuery = useCallback(async () => {
    const threadForPrompt = itineraryThreadId
    const message = promptInput.trim()
    if (!message || !threadForPrompt || isPromptStreaming) return

    const outboundMessage = expectedDestination
      ? `Apply this update to the ${expectedDestination} itinerary only. ${message}`
      : message

    setIsPromptStreaming(true)
    setPromptMessages((prev) => [...prev, { role: "user", text: message }])
    setPromptProgress(["Submitting itinerary update query..."])

    try {
      const res = await fetch("/api/itinerary/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: outboundMessage,
          thread_id: threadForPrompt,
          profile: "standard",
          use_llm: true,
          use_live: true,
        }),
      })

      if (!res.ok || !res.body) {
        const txt = await res.text().catch(() => "")
        throw new Error(`Itinerary chat stream failed (${res.status}): ${txt.slice(0, 180)}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      let finalTurn: Record<string, unknown> | null = null

      while (true) {
        const { value, done } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const chunks = buffer.split("\n\n")
        buffer = chunks.pop() ?? ""

        for (const chunk of chunks) {
          const parsed = parseItineraryChatStreamEvent(chunk)
          if (parsed.progress) {
            setPromptProgress((prev) => {
              if (prev[prev.length - 1] === parsed.progress) return prev
              return [...prev, parsed.progress!].slice(-12)
            })
          }
          if (parsed.finalPayload) finalTurn = parsed.finalPayload
        }
      }

      if (!finalTurn) {
        throw new Error("No completed turn payload received")
      }

      setPromptMessages((prev) => [...prev, { role: "assistant", text: extractAssistantTextFromTurn(finalTurn) }])

      const itineraryNameFromTurn = extractItineraryNameFromTurn(finalTurn)
      const fallbackName = itineraryName || asString(asRecord(createResult?.itinerary).name)
      let nameToFetch = itineraryNameFromTurn || fallbackName

      if (expectedDestination && threadForPrompt) {
        const listRes = await fetch(`/api/itinerary/list/${encodeURIComponent(threadForPrompt)}`, { cache: "no-store" })
        if (listRes.ok) {
          const listJson = asRecord(await listRes.json())
          const items = asArray(listJson.itineraries)
            .map((it): ItineraryListItem | null => {
              const rec = asRecord(it)
              const name = asString(rec.name)
              if (!name) return null
              return {
                name,
                version: typeof rec.version === "number" ? rec.version : undefined,
                component_count: typeof rec.component_count === "number" ? rec.component_count : undefined,
                status: asString(rec.status),
              }
            })
            .filter((it): it is ItineraryListItem => Boolean(it))

          if (items.length > 0) {
            const picked = pickNameMatchingDestination(items, expectedDestination, nameToFetch || items[0].name)
            if (picked && picked !== nameToFetch) {
              setPromptProgress((prev) => [...prev, `Switching to destination-matched itinerary: ${picked}`])
              nameToFetch = picked
            }
          }
        }
      }

      if (!nameToFetch) {
        throw new Error("No itinerary name found in response. Unable to refresh detail.")
      }

      await fetchItineraryList(threadForPrompt).catch(() => {
        // Keep stream success path resilient if list refresh fails.
      })

      setPromptProgress((prev) => [...prev, `Fetching updated detail for: ${nameToFetch}`])
      const refreshed = await fetchItineraryDetail(threadForPrompt, nameToFetch)
      setDetailResult(refreshed)
      setPromptInput("")
      toast.success("Itinerary updated")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update itinerary"
      setPromptMessages((prev) => [...prev, { role: "assistant", text: `Unable to update itinerary: ${msg}` }])
      toast.error(msg)
    } finally {
      setIsPromptStreaming(false)
    }
  }, [
    createResult?.itinerary,
    expectedDestination,
    fetchItineraryDetail,
    fetchItineraryList,
    isPromptStreaming,
    itineraryThreadId,
    itineraryName,
    promptInput,
  ])

  const exportPdfAndSend = useCallback(async () => {
    if (!activeChatId) {
      toast.error("No active chat selected")
      return
    }

    if (!mappedTelegramId) {
      toast.error("No mapped Telegram customer found for this chat")
      return
    }

    if (!itineraryPayload) {
      toast.error("Generate itinerary first")
      return
    }

    if (isExportingPdf) return

    setIsExportingPdf(true)
    try {
      const assistantSummary = [...promptMessages]
        .reverse()
        .find((m) => m.role === "assistant")?.text ?? ""

      const res = await fetch("/api/itinerary/export-pdf-send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: activeChatId,
          itinerary_name: itineraryName,
          itinerary_thread_id: itineraryThreadId,
          itinerary: itineraryPayload,
          assistant_summary: assistantSummary,
        }),
      })

      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        attempts?: Array<{ endpoint?: string; mode?: string; status?: number; detail?: unknown }>
      }
      if (!res.ok) {
        const firstAttempt = data.attempts?.[0]
        const firstDetail =
          typeof firstAttempt?.detail === "string"
            ? firstAttempt.detail
            : firstAttempt?.detail && typeof firstAttempt.detail === "object"
              ? JSON.stringify(firstAttempt.detail)
              : ""
        const detailSuffix = firstDetail ? ` (${firstDetail.slice(0, 140)})` : ""
        throw new Error(data.error ?? `PDF export failed (${res.status})${detailSuffix}`)
      }

      toast.success("PDF exported and sent to Telegram customer")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to export and send PDF"
      toast.error(msg)
    } finally {
      setIsExportingPdf(false)
    }
  }, [
    activeChatId,
    isExportingPdf,
    itineraryName,
    itineraryPayload,
    itineraryThreadId,
    mappedTelegramId,
    promptMessages,
  ])

  const downloadPdf = useCallback(async () => {
    if (!activeChatId) {
      toast.error("No active chat selected")
      return
    }

    if (!itineraryPayload) {
      toast.error("Generate itinerary first")
      return
    }

    if (isDownloadingPdf) return

    setIsDownloadingPdf(true)
    try {
      const assistantSummary = [...promptMessages]
        .reverse()
        .find((m) => m.role === "assistant")?.text ?? ""

      const res = await fetch("/api/itinerary/export-pdf-send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: activeChatId,
          itinerary_name: itineraryName,
          itinerary_thread_id: itineraryThreadId,
          itinerary: itineraryPayload,
          assistant_summary: assistantSummary,
          download_only: true,
        }),
      })

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? `Download failed (${res.status})`)
      }

      const blob = await res.blob()
      const cd = res.headers.get("content-disposition") ?? ""
      const filenameMatch = cd.match(/filename=\"?([^\";]+)\"?/i)
      const fileName = filenameMatch?.[1] || `itinerary-${Date.now()}.pdf`

      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)

      toast.success("PDF downloaded")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to download PDF"
      toast.error(msg)
    } finally {
      setIsDownloadingPdf(false)
    }
  }, [
    activeChatId,
    isDownloadingPdf,
    itineraryName,
    itineraryPayload,
    itineraryThreadId,
    promptMessages,
  ])

  useEffect(() => {
    if (
      !hasAutoGeneratedRef.current &&
      searchParams.get("autoGenerate") === "true" &&
      structuredRequirement &&
      activeChatId &&
      !isGenerating &&
      !createResult &&
      !detailResult
    ) {
      hasAutoGeneratedRef.current = true
      void generate()
    }
  }, [activeChatId, createResult, detailResult, generate, isGenerating, searchParams, structuredRequirement])

  const itineraryObject = detailResult?.itinerary
    ? asRecord(detailResult.itinerary)
    : createResult?.itinerary
      ? asRecord(createResult.itinerary)
      : null

  const components: Array<Record<string, unknown>> = itineraryObject
    ? asArray(itineraryObject.components).map((c) => asRecord(c))
    : []
  const conflicts = createResult?.conflicts ?? (itineraryObject ? asArray(itineraryObject.conflicts) as Array<Record<string, unknown>> : [])
  const constraintsLog = itineraryObject ? asArray(asRecord(itineraryObject.anchor).constraints_log) : []
  const tripParams = itineraryObject ? asRecord(itineraryObject.trip_params) : {}
  const anchor = itineraryObject ? asRecord(itineraryObject.anchor) : {}
  const itineraryId = itineraryObject ? asString(itineraryObject.id) : ""
  const itineraryVersion = itineraryObject && typeof itineraryObject.version === "number" ? itineraryObject.version : undefined
  const createdAt = itineraryObject ? asString(itineraryObject.created_at) : ""
  const hotelTotal = components.reduce((sum, rec) => {
    const type = asString(rec.type).toUpperCase()
    if (!type.includes("HOTEL")) return sum
    const data = asRecord(rec.data)
    const value = typeof data.total_price === "number" ? data.total_price : Number(data.total_price)
    return Number.isFinite(value) ? sum + value : sum
  }, 0)
  const flightTotal = components.reduce((sum, rec) => {
    const type = asString(rec.type).toUpperCase()
    if (!type.includes("FLIGHT")) return sum
    const data = asRecord(rec.data)
    const value = typeof data.total_price === "number" ? data.total_price : Number(data.total_price)
    return Number.isFinite(value) ? sum + value : sum
  }, 0)
  const groupedCounts = components.reduce<{ flight: number; hotel: number; activity: number; other: number }>(
    (acc, c) => {
      const rec = asRecord(c)
      const kind = componentKind(asString(rec.type, "UNKNOWN"))
      acc[kind] += 1
      return acc
    },
    { flight: 0, hotel: 0, activity: 0, other: 0 }
  )
  const componentsByDay = useMemo<Array<[number, Array<Record<string, unknown>>]>>(() => {
    const grouped: Record<string, Array<Record<string, unknown>>> = {}
    for (const rec of components) {
      const day = typeof rec.day === "number" ? rec.day : -1
      const key = String(day)
      if (!grouped[key]) grouped[key] = []
      grouped[key].push(rec)
    }

    return Object.entries(grouped)
      .map(([day, items]) => [Number(day), items] as [number, Array<Record<string, unknown>>])
      .sort((a, b) => a[0] - b[0])
  }, [components])

  const addBasicTripToDashboard = useCallback(async () => {
    if (!activeChatId) {
      toast.error("No active chat selected")
      return
    }

    if (!itineraryObject) {
      toast.error("Generate itinerary first")
      return
    }

    if (isAddingToBookings) return

    setIsAddingToBookings(true)
    try {
      const parseMoney = (value: unknown): number => {
        if (typeof value === "number" && Number.isFinite(value)) return value
        const parsed = Number(value)
        return Number.isFinite(parsed) ? parsed : 0
      }

      const startDate = asString(tripParams.start_date)
      const destination = asString(tripParams.destination, "Destination")
      const currency = asString(tripParams.currency, "INR") || "INR"

      const days = componentsByDay
        .filter(([day]) => day >= 0)
        .map(([day, dayItems]) => {
          const hotelComp = dayItems.find((item) => asString(item.type).toUpperCase().includes("HOTEL"))
          const hotelData = asRecord(hotelComp?.data)
          const hotelTotalPrice = parseMoney(hotelData.total_price || hotelData.price_per_night)

          const flights = dayItems
            .filter((item) => asString(item.type).toUpperCase().includes("FLIGHT"))
            .slice(0, 2)
            .map((item) => {
              const data = asRecord(item.data)
              return {
                airline: asString(data.airline),
                flight_number: asString(data.flight_no),
                price: {
                  amount: parseMoney(data.price_per_person || data.total_price),
                  currency,
                },
              }
            })

          const activities = dayItems
            .filter((item) => asString(item.type).toUpperCase().includes("ACTIVITY"))
            .slice(0, 3)
            .map((item) => {
              const data = asRecord(item.data)
              return {
                name: asString(data.name, "Activity"),
                cost: {
                  amount: parseMoney(data.cost_usd || data.cost || 0),
                  currency: asString(data.currency, "USD") || "USD",
                },
              }
            })

          let date = ""
          if (startDate) {
            const base = new Date(startDate)
            if (!Number.isNaN(base.getTime())) {
              const shifted = new Date(base)
              shifted.setDate(base.getDate() + day)
              date = shifted.toISOString().slice(0, 10)
            }
          }

          return {
            day,
            date,
            city: destination,
            hotel: hotelComp
              ? {
                  name: asString(hotelData.hotel_name || hotelData.name, "Hotel"),
                  star_rating: asString(hotelData.star_rating),
                  price_per_night: {
                    amount: hotelTotalPrice,
                    currency,
                  },
                }
              : null,
            flights,
            activities,
            meals: [],
          }
        })

      const fallbackDays = days.length > 0
        ? days
        : [{
            day: 1,
            date: startDate || "",
            city: destination,
            hotel: {
              name: "TBD Hotel",
              star_rating: "4",
              price_per_night: { amount: 12000, currency },
            },
            flights: [],
            activities: [],
            meals: [],
          }]

      const computedTotal = Math.max(1, Math.round(flightTotal + hotelTotal))
      const plan = {
        plan_type: "core",
        summary: asString(itineraryObject.summary, `Basic itinerary for ${destination}`),
        total_estimated_cost: {
          amount: computedTotal,
          currency,
        },
        days: fallbackDays,
        metadata: {
          total_flights: groupedCounts.flight,
          total_hotel_nights: groupedCounts.hotel,
          total_travel_time_hours: 0,
        },
      }

      const bookingRef = `BK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
      const res = await fetch("/api/itinerary/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: activeChatId,
          plan,
          tab_id: "core",
          booking_ref: bookingRef,
        }),
      })

      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error ?? `Failed to add booking (${res.status})`)
      }

      toast.success("Booking Confirmed")
      router.push("/dashboard")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to add booking"
      toast.error(msg)
    } finally {
      setIsAddingToBookings(false)
    }
  }, [
    activeChatId,
    componentsByDay,
    flightTotal,
    groupedCounts.flight,
    groupedCounts.hotel,
    hotelTotal,
    isAddingToBookings,
    itineraryObject,
    tripParams.currency,
    tripParams.destination,
    tripParams.start_date,
  ])

  return (
    <>
    <div className="flex h-screen bg-[#F5EFE6] overflow-hidden">
      <Sidebar />

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="h-14 px-6 bg-white border-b border-[#D4C5B0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapIcon size={15} className="text-[#8B6347]" />
            <span className="text-sm font-semibold text-[#3D2814]">New Itinerary Generation</span>
          </div>
          <button
            onClick={() => router.push("/chats")}
            className="text-xs px-3 py-1.5 rounded border border-[#D4C5B0] bg-[#FDFAF6] text-[#5C4033] hover:bg-[#EDE4D6]"
          >
            Back to Chats
          </button>
        </header>

        <ScrollArea className="flex-1">
          <div className="p-6 max-w-4xl mx-auto space-y-4">
            <div className="rounded-xl border border-[#D4C5B0] bg-white p-4">
              <div className="mt-1 flex items-center gap-2">
                <button
                  onClick={() => void generate()}
                  disabled={isGenerating}
                  className="h-9 px-4 rounded bg-[#3D2814] text-[#F5EFE6] text-xs font-semibold hover:bg-[#5C4033] disabled:opacity-60 inline-flex items-center gap-2"
                >
                  {isGenerating ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  {isGenerating ? "Generating..." : "Generate Itinerary"}
                </button>
                {expectedDestination && (
                  <span className="text-xs text-[#8B6347]">Target destination: {expectedDestination}</span>
                )}
              </div>

              <div className="mt-3 border-t border-[#EDE4D6] pt-3">
                <p className="text-[11px] uppercase tracking-wider text-[#8B6347] font-semibold mb-2">Generated Itineraries</p>
                {listResult.length === 0 ? (
                  <p className="text-xs text-[#8B6347]">No itinerary variants yet for this chat thread.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {listResult.map((it) => {
                      const isActive = itineraryName === it.name
                      return (
                        <button
                          key={`${it.name}-${it.version ?? "v"}`}
                          onClick={() => void selectItineraryVariant(it.name)}
                          disabled={isVariantLoading}
                          className={`px-3 py-1.5 rounded-full text-xs border transition ${isActive ? "border-[#3D2814] bg-[#3D2814] text-[#F5EFE6]" : "border-[#D4C5B0] bg-[#FDFAF6] text-[#5C4033] hover:bg-[#EFE5D9]"}`}
                          title={it.status ? `${it.name} (${it.status})` : it.name}
                        >
                          {it.name}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {steps.length > 0 && (
              <div className="rounded-xl border border-[#D4C5B0] bg-[#FDFAF6] p-4">
                <p className="text-xs font-semibold text-[#3D2814] mb-2">Streaming Progress</p>
                <div className="space-y-1.5">
                  {steps.map((step, idx) => (
                    <div key={`${idx}-${step}`} className="text-xs text-[#5C4033] flex items-center gap-2">
                      {isGenerating && idx === steps.length - 1 ? (
                        <Loader2 size={12} className="animate-spin text-[#8B6347]" />
                      ) : (
                        <CheckCircle2 size={12} className="text-green-600" />
                      )}
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                <p className="text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertCircle size={13} /> Error
                </p>
                <p className="text-xs text-red-700 mt-1 whitespace-pre-wrap">{error}</p>
              </div>
            )}

            {(createResult || detailResult) && (
              <div className="rounded-xl border border-[#D4C5B0] bg-white p-4 space-y-3">
                <p className="text-[11px] uppercase tracking-wider text-[#8B6347] font-semibold">API Response Summary</p>
                <div className="text-xs text-[#5C4033] space-y-1">
                  <p>Thread Id: <span className="font-mono">{createResult?.thread_id || detailResult?.thread_id || activeChatId || "-"}</span></p>
                  <p>Intent: {createResult?.intent || "-"}</p>
                  <p>Turn: {createResult?.turn ?? "-"}</p>
                  <p>Mode: {createResult?.mode || "-"}</p>
                  <p>Name: {itineraryName || "-"}</p>
                </div>

                {itineraryObject && (
                  <div className="rounded border border-[#D9CCB7] bg-[#FFFCF8] p-3">
                    <p className="text-xs font-semibold text-[#3D2814] mb-2">Itinerary Overview</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5C4033]">
                      <p><span className="text-[#8B6347]">Itinerary Id:</span> {itineraryId || "-"}</p>
                      <p><span className="text-[#8B6347]">Version:</span> {itineraryVersion ?? "-"}</p>
                      <p><span className="text-[#8B6347]">Created At:</span> {createdAt ? formatDateTime(createdAt) : "-"}</p>
                      <p><span className="text-[#8B6347]">Traveler Profile:</span> {asString(itineraryObject.traveler_profile, "-")}</p>
                      <p><span className="text-[#8B6347]">Estimated Flight Total:</span> {flightTotal > 0 ? `${flightTotal.toLocaleString("en-IN")}` : "-"}</p>
                      <p><span className="text-[#8B6347]">Estimated Hotel Total:</span> {hotelTotal > 0 ? `${hotelTotal.toLocaleString("en-IN")}` : "-"}</p>
                    </div>
                  </div>
                )}

                {createResult?.response && (
                  <div className="rounded border border-[#EDE4D6] bg-[#FDFAF6] p-3 text-xs text-[#5C4033] whitespace-pre-wrap leading-6">
                    {createResult.response}
                  </div>
                )}

                {Object.keys(tripParams).length > 0 && (
                  <div className="rounded border border-[#EDE4D6] bg-[#FDFAF6] p-3">
                    <p className="text-xs font-semibold text-[#3D2814] mb-2">Trip Params</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5C4033]">
                      <p><span className="text-[#8B6347]">Origin:</span> {asString(tripParams.origin, "-")}</p>
                      <p><span className="text-[#8B6347]">Destination:</span> {asString(tripParams.destination, "-")}</p>
                      <p><span className="text-[#8B6347]">Start:</span> {asString(tripParams.start_date, "-")}</p>
                      <p><span className="text-[#8B6347]">End:</span> {asString(tripParams.end_date, "-")}</p>
                      <p><span className="text-[#8B6347]">Adults:</span> {String(tripParams.adults ?? "-")}</p>
                      <p><span className="text-[#8B6347]">Children:</span> {String(tripParams.children ?? "-")}</p>
                      <p><span className="text-[#8B6347]">Class:</span> {asString(tripParams.cabin_class, "-")}</p>
                      <p><span className="text-[#8B6347]">Profile:</span> {asString(tripParams.traveler_profile, "-")}</p>
                    </div>
                  </div>
                )}

                {conflicts.length > 0 && (
                  <div className="rounded border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-semibold text-amber-900 mb-2">Conflicts ({conflicts.length})</p>
                    <div className="space-y-2">
                      {conflicts.map((c, idx) => {
                        const rec = asRecord(c)
                        const options = asArray(rec.resolution_options)
                          .map((o) => asString(o))
                          .filter(Boolean)
                        return (
                          <div key={`conflict-${idx}`} className="rounded border border-amber-200 bg-white p-2 text-xs text-amber-900">
                            <p className="font-semibold">{asString(rec.conflict_type, "CONFLICT")}</p>
                            <p className="mt-0.5">{asString(rec.description, "No description")}</p>
                            <p className="mt-1 text-amber-800">Severity: {asString(rec.severity, "-")}</p>
                            {options.length > 0 && (
                              <ul className="mt-1 list-disc list-inside text-amber-800">
                                {options.map((opt, optionIdx) => (
                                  <li key={`option-${idx}-${optionIdx}`}>{opt}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded border border-[#EDE4D6] bg-[#FDFAF6] p-3">
                  <p className="text-xs font-semibold text-[#3D2814] mb-2">Components ({components.length})</p>
                  {components.length === 0 ? (
                    <p className="text-xs text-[#8B6347]">No components found in itinerary payload yet.</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <span className="px-2 py-1 rounded-full bg-[#E8DCCB] text-[#5C4033]">Flights: {groupedCounts.flight}</span>
                        <span className="px-2 py-1 rounded-full bg-[#DCEAF6] text-[#204A66]">Hotels: {groupedCounts.hotel}</span>
                        <span className="px-2 py-1 rounded-full bg-[#E4F1E1] text-[#2E5C2B]">Activities: {groupedCounts.activity}</span>
                        {groupedCounts.other > 0 && (
                          <span className="px-2 py-1 rounded-full bg-[#EFEFEF] text-[#555]">Other: {groupedCounts.other}</span>
                        )}
                      </div>

                      <div className="space-y-4">
                        {componentsByDay.map(([day, dayItems]) => (
                          <section key={`day-${day}`} className="rounded border border-[#D9CCB7] bg-[#FFFCF8] p-3">
                            <p className="text-xs font-semibold text-[#3D2814] mb-2">
                              {day >= 0 ? `Day ${day}` : "Unscheduled"} • {dayItems.length} item{dayItems.length > 1 ? "s" : ""}
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {dayItems.map((rec, i) => {
                        const data = asRecord(rec.data)
                        const locationStart = asRecord(rec.location_start)
                        const locationEnd = asRecord(rec.location_end)
                        const type = asString(rec.type, "UNKNOWN")
                        const kind = componentKind(type)
                        const dayText = `Day ${String(rec.day ?? "-")}`

                        const title =
                          kind === "flight"
                            ? asString(data.flight_no, "Flight")
                            : kind === "hotel"
                              ? asString(data.hotel_name || locationStart.name, "Hotel")
                              : kind === "activity"
                                ? asString(data.name || locationStart.name, "Activity")
                                : type

                        const subtitle =
                          kind === "flight"
                            ? `${asString(data.origin_iata, asString(locationStart.name, "-") )} -> ${asString(data.dest_iata, asString(locationEnd.name, "-"))}`
                            : kind === "hotel"
                              ? asString(data.area, asString(locationStart.address, "-"))
                              : asString(locationStart.name, "-")

                        const priceLabel =
                          kind === "flight"
                            ? formatMoney(data.price_per_person, data.currency, " / pax")
                            : kind === "hotel"
                              ? formatMoney(data.total_price, data.currency, " total")
                              : kind === "activity"
                                ? formatMoney(data.cost_usd, "USD")
                                : "-"

                        const chipClass =
                          kind === "flight"
                            ? "bg-[#E8DCCB] text-[#5C4033]"
                            : kind === "hotel"
                              ? "bg-[#DCEAF6] text-[#204A66]"
                              : kind === "activity"
                                ? "bg-[#E4F1E1] text-[#2E5C2B]"
                                : "bg-[#EFEFEF] text-[#555]"

                        const Icon =
                          kind === "flight"
                            ? Plane
                            : kind === "hotel"
                              ? Hotel
                              : kind === "activity"
                                ? Sparkles
                                : MapPin

                        const detailLines =
                          kind === "flight"
                            ? [
                                `Airline: ${asString(data.airline, "-")}`,
                                `Cabin: ${asString(data.cabin_class, "-")}`,
                                `Stops: ${String(data.stops ?? "-")}`,
                                `Refundable: ${String(Boolean(data.refundable))}`,
                              ]
                            : kind === "hotel"
                              ? [
                                  `Area: ${asString(data.area, "-")}`,
                                  `Nights: ${String(data.nights ?? "-")}`,
                                  `Rating: ${formatStars(data.star_rating)}`,
                                  `Check-in/out: ${asString(data.checkin_time, "-")} / ${asString(data.checkout_time, "-")}`,
                                ]
                              : kind === "activity"
                                ? [
                                    `Category: ${asString(data.category, asString(data.type, "-"))}`,
                                    `Rating: ${String(data.rating ?? "-")}`,
                                    `Opening: ${asString(data.opening_time, "-")} - ${asString(data.closing_time, "-")}`,
                                    `Destination: ${asString(data.destination, "-")}`,
                                  ]
                                : [
                                    `Slot: ${asString(rec.slot, "-")}`,
                                    `Temporal Source: ${asString(rec.temporal_source, "-")}`,
                                  ]

                        const amenities = asArray(data.amenities)
                          .map((v) => asString(v))
                          .filter(Boolean)

                        return (
                          <article key={`${day}-${i}-${type}`} className="rounded-lg border border-[#D4C5B0] bg-white p-3 shadow-sm">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[11px] text-[#8B6347] font-semibold">{dayText}</p>
                                <p className="text-sm font-semibold text-[#3D2814] break-words">{title}</p>
                                <p className="text-xs text-[#5C4033] break-words">{subtitle}</p>
                              </div>
                              <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold ${chipClass}`}>
                                <Icon size={11} /> {type.replace(/_/g, " ")}
                              </span>
                            </div>

                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                              <div className="rounded bg-[#FDFAF6] border border-[#EDE4D6] px-2 py-1.5">
                                <p className="text-[#8B6347] flex items-center gap-1"><Clock3 size={11} /> Duration</p>
                                <p className="text-[#3D2814] font-medium">{formatDuration(rec.duration_minutes)}</p>
                              </div>
                              <div className="rounded bg-[#FDFAF6] border border-[#EDE4D6] px-2 py-1.5">
                                <p className="text-[#8B6347]">Price</p>
                                <p className="text-[#3D2814] font-medium">{priceLabel}</p>
                              </div>
                              <div className="rounded bg-[#FDFAF6] border border-[#EDE4D6] px-2 py-1.5">
                                <p className="text-[#8B6347]">Start</p>
                                <p className="text-[#3D2814] font-medium">{formatDateTime(rec.start_time)}</p>
                              </div>
                              <div className="rounded bg-[#FDFAF6] border border-[#EDE4D6] px-2 py-1.5">
                                <p className="text-[#8B6347]">End</p>
                                <p className="text-[#3D2814] font-medium">{formatDateTime(rec.end_time)}</p>
                              </div>
                            </div>

                            <div className="mt-2 text-xs text-[#5C4033] flex items-center justify-between gap-2">
                              <span className="break-words">{asString(locationStart.name, "-")}</span>
                              <span className="text-[#8B6347]">to</span>
                              <span className="break-words text-right">{asString(locationEnd.name, "-")}</span>
                            </div>

                            <ul className="mt-2 grid grid-cols-1 gap-1 text-[11px] text-[#5C4033]">
                              {detailLines.map((line) => (
                                <li key={line} className="rounded bg-[#FDFAF6] border border-[#EDE4D6] px-2 py-1">{line}</li>
                              ))}
                            </ul>

                            {kind === "hotel" && amenities.length > 0 && (
                              <div className="mt-2">
                                <p className="text-[11px] font-semibold text-[#5C4033] mb-1">Amenities</p>
                                <div className="flex flex-wrap gap-1">
                                  {amenities.map((am, amenityIdx) => (
                                    <span key={`${am}-${amenityIdx}`} className="text-[10px] px-2 py-1 rounded-full border border-[#D9CCB7] bg-[#F8F3EC] text-[#5C4033]">
                                      {am}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {Array.isArray(data.alternatives) && data.alternatives.length > 0 && (
                              <details className="mt-2 rounded border border-[#EDE4D6] bg-[#F8F3EC] p-2">
                                <summary className="cursor-pointer text-xs text-[#5C4033] font-semibold">
                                  Alternatives ({data.alternatives.length})
                                </summary>
                                <div className="mt-2 space-y-1.5">
                                  {data.alternatives.map((alt, altIdx) => {
                                    const altRec = asRecord(alt)
                                    return (
                                      <div key={`alt-${i}-${altIdx}`} className="text-[11px] text-[#5C4033] rounded border border-[#EDE4D6] bg-white px-2 py-1.5">
                                        <p className="font-semibold text-[#3D2814]">
                                          {asString(altRec.flight_no || altRec.hotel_name, `Option ${altIdx + 1}`)}
                                        </p>
                                        <p>{formatMoney(altRec.price_per_person ?? altRec.total_price ?? altRec.price_per_night, altRec.currency)}</p>
                                        <p className="text-[#8B6347]">
                                          {asString(altRec.departure_time || altRec.checkin_date, "")}
                                          {asString(altRec.arrival_time || altRec.checkout_date, "") ? ` -> ${asString(altRec.arrival_time || altRec.checkout_date)}` : ""}
                                        </p>
                                      </div>
                                    )
                                  })}
                                </div>
                              </details>
                            )}
                          </article>
                        )
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {constraintsLog.length > 0 && (
                  <div className="rounded border border-[#EDE4D6] bg-[#FDFAF6] p-3">
                    <p className="text-xs font-semibold text-[#3D2814] mb-2">Timeline Constraints ({constraintsLog.length})</p>
                    <div className="space-y-1.5 pr-1">
                      {constraintsLog.map((entry, idx) => {
                        const rec = asRecord(entry)
                        const action = asString(rec.action) || asString(rec.step, "STEP")
                        const reason = asString(rec.reason)
                        const time = asString(rec.time) || asString(rec.new_time)
                        return (
                          <div key={`constraint-${idx}`} className="text-xs text-[#5C4033] rounded border border-[#EDE4D6] bg-white px-2 py-1.5">
                            <p className="font-semibold text-[#3D2814]">{action}</p>
                            {reason && <p>{reason}</p>}
                            {time && <p className="text-[#8B6347]">{time}</p>}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {Object.keys(anchor).length > 0 && (
                  <div className="rounded border border-[#EDE4D6] bg-[#FDFAF6] p-3">
                    <p className="text-xs font-semibold text-[#3D2814] mb-2">Anchor State</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5C4033]">
                      <p><span className="text-[#8B6347]">Current Time:</span> {asString(anchor.current_time, "-")}</p>
                      <p><span className="text-[#8B6347]">Current Day:</span> {String(anchor.current_day ?? "-")}</p>
                      <p><span className="text-[#8B6347]">Buffer Consumed:</span> {String(anchor.buffer_consumed ?? "-")}</p>
                      <p><span className="text-[#8B6347]">Current Location:</span> {asString(asRecord(anchor.current_location).name, "-")}</p>
                    </div>
                  </div>
                )}

                {listResult.length > 0 && (
                  <div className="rounded border border-[#EDE4D6] bg-[#FDFAF6] p-3">
                    <p className="text-xs font-semibold text-[#3D2814] mb-2">Itinerary List</p>
                    <ul className="space-y-1.5">
                      {listResult.map((it) => (
                        <li key={`${it.name}-${it.version ?? "v"}`} className="text-xs text-[#5C4033] flex items-center justify-between gap-2">
                          <span>{it.name}</span>
                          <span className="text-[#8B6347]">v{it.version ?? "-"} {it.status ? `(${it.status})` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-xl border border-[#D4C5B0] bg-white p-4 space-y-3">
                  <p className="text-[11px] uppercase tracking-wider text-[#8B6347] font-semibold">Travel Agent Prompt</p>

                  {promptMessages.length > 0 && (
                    <div className="space-y-2 max-h-56 overflow-auto pr-1">
                      {promptMessages.map((m, idx) => (
                        <div key={`${m.role}-${idx}-${m.text.slice(0, 18)}`} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[90%] rounded-lg px-3 py-2 text-xs whitespace-pre-wrap ${m.role === "user" ? "bg-[#3D2814] text-[#F5EFE6]" : "bg-[#FDFAF6] border border-[#D4C5B0] text-[#5C4033]"}`}>
                            {m.text}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {promptProgress.length > 0 && (
                    <div className="rounded-lg border border-[#EDE4D6] bg-[#FDFAF6] p-2 space-y-1">
                      {promptProgress.map((line, idx) => (
                        <div key={`${idx}-${line}`} className="text-[11px] text-[#5C4033] flex items-center gap-1.5">
                          {isPromptStreaming && idx === promptProgress.length - 1 ? (
                            <Loader2 size={10} className="animate-spin text-[#8B6347]" />
                          ) : (
                            <CheckCircle2 size={10} className="text-green-600" />
                          )}
                          <span>{line}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promptInput}
                      onChange={(e) => setPromptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          void sendPromptQuery()
                        }
                      }}
                      placeholder="Ask update, e.g. Make this itinerary premium by increasing budget by 10%"
                      className="flex-1 text-xs px-3 py-2 rounded-lg border border-[#D4C5B0] bg-[#FDFAF6] text-[#3D2814] placeholder:text-[#B09880] focus:outline-none focus:ring-2 focus:ring-[#3D2814]/20 focus:border-[#3D2814]"
                    />
                    <button
                      onClick={() => void sendPromptQuery()}
                      disabled={!promptInput.trim() || isPromptStreaming || !detailResult}
                      className="h-9 px-3 rounded bg-[#5C4033] text-[#F5EFE6] text-xs font-semibold hover:bg-[#3D2814] disabled:opacity-60 inline-flex items-center gap-1"
                    >
                      <ArrowUp size={12} /> Send
                    </button>
                    <button
                      onClick={() => void exportPdfAndSend()}
                      disabled={!itineraryPayload || isExportingPdf || !mappedTelegramId}
                      className="h-9 px-3 rounded bg-[#1A3A5C] text-[#E0F2FF] text-xs font-semibold hover:bg-[#2D6A9F] disabled:opacity-60 inline-flex items-center gap-1"
                      title={!mappedTelegramId ? "No mapped Telegram customer" : "Export PDF and send to Telegram"}
                    >
                      {isExportingPdf ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
                      {isExportingPdf ? "Sending..." : "Export PDF"}
                    </button>
                    <button
                      onClick={() => void downloadPdf()}
                      disabled={!itineraryPayload || isDownloadingPdf}
                      className="h-9 px-3 rounded bg-[#EDE4D6] text-[#3D2814] text-xs font-semibold hover:bg-[#DCCDBA] disabled:opacity-60 inline-flex items-center gap-1"
                      title="Download itinerary PDF"
                    >
                      {isDownloadingPdf ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
                      {isDownloadingPdf ? "Downloading..." : "Download PDF"}
                    </button>
                  </div>

                  {!detailResult && (
                    <p className="text-[11px] text-[#8B6347]">Generate itinerary first, then use conversational prompt updates.</p>
                  )}
                  {detailResult && !mappedTelegramId && (
                    <p className="text-[11px] text-[#8B6347]">Telegram customer mapping is missing for this chat, so PDF send is unavailable.</p>
                  )}

                  <button
                    onClick={() => void addBasicTripToDashboard()}
                    disabled={!itineraryObject || isAddingToBookings}
                    className="w-full h-9 px-3 rounded bg-[#F0ECE6] text-[#3D2814] text-xs font-semibold hover:bg-[#E4DCCF] disabled:opacity-60 inline-flex items-center justify-center gap-1"
                    title="Add a compact trip record to dashboard bookings"
                  >
                    {isAddingToBookings ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />}
                    {isAddingToBookings ? "Booking..." : "Book Itinerary"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>

    <TelegramPopup />
    </>
  )
}
