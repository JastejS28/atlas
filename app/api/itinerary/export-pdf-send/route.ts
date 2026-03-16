import { NextRequest, NextResponse } from "next/server"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { stackServerApp } from "@/stack/server"
import { friendDb } from "@/lib/friend-db"

export const runtime = "nodejs"

const TELEGRAM_GATEWAY_BASE = "https://tbo-jc05.onrender.com"
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN

type ExportPdfBody = {
  chat_id?: string
  itinerary_name?: string
  itinerary_thread_id?: string
  itinerary?: Record<string, unknown> | null
  assistant_summary?: string
  download_only?: boolean
}

type SendAttempt = {
  endpoint: string
  mode: "send-json" | "telegram-bot"
  status?: number
  ok: boolean
  detail?: unknown
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function cleanFilenamePart(value: string, fallback: string): string {
  const trimmed = value.trim()
  if (!trimmed) return fallback
  const safe = trimmed.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")
  return safe || fallback
}

function formatLabel(label: string, value: string): string {
  return `${label}: ${value || "-"}`
}

function extractItineraryFacts(itinerary: Record<string, unknown>, itineraryName: string, threadId: string) {
  const tripParams = asRecord(itinerary.trip_params)
  const anchor = asRecord(itinerary.anchor)
  const components = asArray(itinerary.components).map((v) => asRecord(v))

  const origin = asString(tripParams.origin)
  const destination = asString(tripParams.destination)
  const startDate = asString(tripParams.start_date)
  const endDate = asString(tripParams.end_date)
  const travelerProfile = asString(itinerary.traveler_profile) || asString(tripParams.traveler_profile)
  const itineraryId = asString(itinerary.id)
  const version = String(itinerary.version ?? "")
  const createdAt = asString(itinerary.created_at)
  const summary = asString(itinerary.summary)

  const lines: string[] = [
    formatLabel("Itinerary", itineraryName || asString(itinerary.name, "Untitled Itinerary")),
    formatLabel("Thread", threadId),
    formatLabel("Itinerary ID", itineraryId),
    formatLabel("Version", version),
    formatLabel("Traveler Profile", travelerProfile),
    formatLabel("Origin", origin),
    formatLabel("Destination", destination),
    formatLabel("Start Date", startDate),
    formatLabel("End Date", endDate),
    formatLabel("Created At", createdAt),
    formatLabel("Components", String(components.length)),
  ]

  const dayCounts = new Map<number, number>()
  for (const item of components) {
    const dayRaw = item.day
    const dayNumber = typeof dayRaw === "number" ? dayRaw : -1
    dayCounts.set(dayNumber, (dayCounts.get(dayNumber) ?? 0) + 1)
  }

  const dayLines = Array.from(dayCounts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([day, count]) => (day >= 0 ? `Day ${day}: ${count} item(s)` : `Unscheduled: ${count} item(s)`))

  const componentLines = components.slice(0, 22).map((item, index) => {
    const data = asRecord(item.data)
    const type = asString(item.type, "UNKNOWN").replace(/_/g, " ")
    const day = typeof item.day === "number" ? `Day ${item.day}` : "No day"
    const primary =
      asString(data.name) ||
      asString(data.flight_no) ||
      asString(data.hotel_name) ||
      asString(data.airline) ||
      asString(data.category) ||
      "Details pending"

    return `${index + 1}. ${day} | ${type} | ${primary}`
  })

  const constraintLines = asArray(anchor.constraints_log)
    .slice(0, 10)
    .map((entry) => {
      const rec = asRecord(entry)
      const action = asString(rec.action) || asString(rec.step, "STEP")
      const reason = asString(rec.reason)
      const at = asString(rec.time) || asString(rec.new_time)
      return [action, reason, at].filter(Boolean).join(" | ")
    })
    .filter(Boolean)

  return {
    summary,
    lines,
    dayLines,
    componentLines,
    constraintLines,
  }
}

function drawWrappedText(params: {
  page: PDFPage
  text: string
  x: number
  y: number
  maxWidth: number
  font: PDFFont
  size: number
  lineHeight: number
  color: ReturnType<typeof rgb>
}) {
  const { page, text, x, y, maxWidth, font, size, lineHeight, color } = params
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return y

  let cursorY = y
  let line = ""

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    const width = font.widthOfTextAtSize(candidate, size)
    if (width <= maxWidth) {
      line = candidate
      continue
    }

    if (line) {
      page.drawText(line, { x, y: cursorY, size, font, color })
      cursorY -= lineHeight
    }

    line = word
  }

  if (line) {
    page.drawText(line, { x, y: cursorY, size, font, color })
    cursorY -= lineHeight
  }

  return cursorY
}

async function buildItineraryPdf(input: {
  customerName: string
  chatId: string
  itineraryName: string
  itineraryThreadId: string
  itinerary: Record<string, unknown>
  assistantSummary: string
}) {
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595, 842])
  const width = page.getWidth()
  const height = page.getHeight()

  const titleFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const bodyFont = await pdfDoc.embedFont(StandardFonts.Helvetica)

  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(0.975, 0.973, 0.965) })

  page.drawRectangle({ x: 0, y: height - 128, width, height: 128, color: rgb(0.11, 0.17, 0.25) })
  page.drawRectangle({ x: 0, y: height - 132, width, height: 4, color: rgb(0.85, 0.75, 0.46) })

  page.drawText("ATLAS ITINERARY", {
    x: 36,
    y: height - 56,
    size: 28,
    font: titleFont,
    color: rgb(0.97, 0.95, 0.9),
  })

  page.drawText(`Prepared for ${input.customerName || "Traveler"}`, {
    x: 36,
    y: height - 84,
    size: 12,
    font: bodyFont,
    color: rgb(0.87, 0.9, 0.94),
  })

  page.drawText(new Date().toLocaleString("en-IN"), {
    x: width - 180,
    y: height - 84,
    size: 10,
    font: bodyFont,
    color: rgb(0.87, 0.9, 0.94),
  })

  const facts = extractItineraryFacts(input.itinerary, input.itineraryName, input.itineraryThreadId)
  const destination = facts.lines.find((line) => line.startsWith("Destination:"))?.replace("Destination:", "").trim() || "-"
  const startDate = facts.lines.find((line) => line.startsWith("Start Date:"))?.replace("Start Date:", "").trim() || "-"
  const endDate = facts.lines.find((line) => line.startsWith("End Date:"))?.replace("End Date:", "").trim() || "-"
  const profile = facts.lines.find((line) => line.startsWith("Traveler Profile:"))?.replace("Traveler Profile:", "").trim() || "-"

  let y = height - 162
  const sectionLeft = 36
  const sectionWidth = width - 72

  const metricCardWidth = (sectionWidth - 24) / 4
  const metricTop = y
  const metricItems = [
    { label: "Destination", value: destination },
    { label: "Start", value: startDate },
    { label: "End", value: endDate },
    { label: "Profile", value: profile },
  ]

  metricItems.forEach((item, idx) => {
    const x = sectionLeft + idx * (metricCardWidth + 8)
    page.drawRectangle({
      x,
      y: metricTop - 56,
      width: metricCardWidth,
      height: 56,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.85, 0.83, 0.77),
      borderWidth: 1,
    })
    page.drawText(item.label.toUpperCase(), {
      x: x + 8,
      y: metricTop - 18,
      size: 8,
      font: titleFont,
      color: rgb(0.5, 0.44, 0.33),
    })
    drawWrappedText({
      page,
      text: item.value,
      x: x + 8,
      y: metricTop - 34,
      maxWidth: metricCardWidth - 16,
      font: bodyFont,
      size: 9,
      lineHeight: 11,
      color: rgb(0.2, 0.2, 0.2),
    })
  })

  y -= 72

  page.drawRectangle({
    x: sectionLeft,
    y: y - 122,
    width: sectionWidth,
    height: 122,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.83, 0.8, 0.74),
    borderWidth: 1,
  })

  page.drawRectangle({
    x: sectionLeft,
    y: y - 22,
    width: sectionWidth,
    height: 22,
    color: rgb(0.95, 0.94, 0.9),
    borderColor: rgb(0.83, 0.8, 0.74),
    borderWidth: 1,
  })

  page.drawText("Trip Snapshot", {
    x: sectionLeft + 12,
    y: y - 14,
    size: 11,
    font: titleFont,
    color: rgb(0.24, 0.21, 0.15),
  })

  let snapshotY = y - 40
  for (const line of facts.lines.slice(0, 6)) {
    page.drawText(line, {
      x: sectionLeft + 12,
      y: snapshotY,
      size: 9,
      font: bodyFont,
      color: rgb(0.23, 0.23, 0.23),
    })
    snapshotY -= 14
  }

  snapshotY = y - 40
  for (const line of facts.lines.slice(6, 12)) {
    page.drawText(line, {
      x: sectionLeft + sectionWidth / 2,
      y: snapshotY,
      size: 9,
      font: bodyFont,
      color: rgb(0.23, 0.23, 0.23),
    })
    snapshotY -= 14
  }

  y -= 138

  if (input.assistantSummary || facts.summary) {
    page.drawText("Advisor Summary", {
      x: sectionLeft,
      y,
      size: 11,
      font: titleFont,
      color: rgb(0.24, 0.21, 0.15),
    })
    y -= 16

    page.drawRectangle({
      x: sectionLeft,
      y: y - 44,
      width: sectionWidth,
      height: 44,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.87, 0.84, 0.78),
      borderWidth: 1,
    })

    y -= 10
    y = drawWrappedText({
      page,
      text: input.assistantSummary || facts.summary,
      x: sectionLeft + 10,
      y,
      maxWidth: sectionWidth - 20,
      font: bodyFont,
      size: 9,
      lineHeight: 12,
      color: rgb(0.26, 0.24, 0.2),
    })
    y -= 10
  }

  if (facts.dayLines.length > 0) {
    page.drawText("Day Breakdown", {
      x: sectionLeft,
      y,
      size: 11,
      font: titleFont,
      color: rgb(0.24, 0.21, 0.15),
    })
    y -= 16

    const tableHeaderY = y
    page.drawRectangle({
      x: sectionLeft,
      y: tableHeaderY - 16,
      width: sectionWidth,
      height: 16,
      color: rgb(0.95, 0.94, 0.9),
      borderColor: rgb(0.83, 0.8, 0.74),
      borderWidth: 1,
    })
    page.drawText("Day", {
      x: sectionLeft + 8,
      y: tableHeaderY - 11,
      size: 8,
      font: titleFont,
      color: rgb(0.35, 0.31, 0.24),
    })
    page.drawText("Items", {
      x: sectionLeft + 240,
      y: tableHeaderY - 11,
      size: 8,
      font: titleFont,
      color: rgb(0.35, 0.31, 0.24),
    })

    y -= 16
    for (let i = 0; i < Math.min(8, facts.dayLines.length); i += 1) {
      const row = facts.dayLines[i]
      const [dayLabel, countLabel] = row.split(":")
      const rowHeight = 15
      page.drawRectangle({
        x: sectionLeft,
        y: y - rowHeight,
        width: sectionWidth,
        height: rowHeight,
        color: i % 2 === 0 ? rgb(1, 1, 1) : rgb(0.985, 0.982, 0.972),
        borderColor: rgb(0.9, 0.88, 0.84),
        borderWidth: 1,
      })
      page.drawText((dayLabel || "-").trim(), {
        x: sectionLeft + 8,
        y: y - 10,
        size: 8.5,
        font: bodyFont,
        color: rgb(0.23, 0.23, 0.23),
      })
      page.drawText((countLabel || "-").trim(), {
        x: sectionLeft + 240,
        y: y - 10,
        size: 8.5,
        font: bodyFont,
        color: rgb(0.23, 0.23, 0.23),
      })
      y -= rowHeight
    }

    y -= 10
  }

  page.drawText("Component Highlights", {
    x: sectionLeft,
    y,
    size: 11,
    font: titleFont,
    color: rgb(0.24, 0.21, 0.15),
  })
  y -= 16

  page.drawRectangle({
    x: sectionLeft,
    y: y - 16,
    width: sectionWidth,
    height: 16,
    color: rgb(0.95, 0.94, 0.9),
    borderColor: rgb(0.83, 0.8, 0.74),
    borderWidth: 1,
  })
  page.drawText("Day", {
    x: sectionLeft + 8,
    y: y - 11,
    size: 8,
    font: titleFont,
    color: rgb(0.35, 0.31, 0.24),
  })
  page.drawText("Type", {
    x: sectionLeft + 70,
    y: y - 11,
    size: 8,
    font: titleFont,
    color: rgb(0.35, 0.31, 0.24),
  })
  page.drawText("Details", {
    x: sectionLeft + 170,
    y: y - 11,
    size: 8,
    font: titleFont,
    color: rgb(0.35, 0.31, 0.24),
  })
  y -= 16

  for (let i = 0; i < Math.min(12, facts.componentLines.length); i += 1) {
    if (y < 88) break
    const row = facts.componentLines[i]
    const [, remaining] = row.split(". ")
    const [dayPart, typePart, detailPart] = (remaining || "").split("|").map((v) => v?.trim() || "-")
    const rowHeight = 16
    page.drawRectangle({
      x: sectionLeft,
      y: y - rowHeight,
      width: sectionWidth,
      height: rowHeight,
      color: i % 2 === 0 ? rgb(1, 1, 1) : rgb(0.985, 0.982, 0.972),
      borderColor: rgb(0.9, 0.88, 0.84),
      borderWidth: 1,
    })

    page.drawText(dayPart.replace("Day ", "D"), {
      x: sectionLeft + 8,
      y: y - 10.5,
      size: 8,
      font: bodyFont,
      color: rgb(0.23, 0.23, 0.23),
    })
    page.drawText(typePart, {
      x: sectionLeft + 70,
      y: y - 10.5,
      size: 8,
      font: bodyFont,
      color: rgb(0.23, 0.23, 0.23),
    })
    const detailText = detailPart.length > 48 ? `${detailPart.slice(0, 48)}...` : detailPart
    page.drawText(detailText, {
      x: sectionLeft + 170,
      y: y - 10.5,
      size: 8,
      font: bodyFont,
      color: rgb(0.23, 0.23, 0.23),
    })
    y -= rowHeight
  }

  if (facts.constraintLines.length > 0 && y > 90) {
    y -= 8
    page.drawText("Constraint Notes", {
      x: sectionLeft,
      y,
      size: 11,
      font: titleFont,
      color: rgb(0.24, 0.21, 0.15),
    })
    y -= 16
    drawWrappedText({
      page,
      text: facts.constraintLines.slice(0, 4).map((v) => `- ${v}`).join("   "),
      x: sectionLeft,
      y,
      maxWidth: sectionWidth,
      font: bodyFont,
      size: 8.5,
      lineHeight: 11,
      color: rgb(0.26, 0.24, 0.2),
    })
  }

  page.drawRectangle({ x: 0, y: 0, width, height: 32, color: rgb(0.11, 0.17, 0.25) })
  page.drawText(`Chat ID: ${input.chatId}`, {
    x: 36,
    y: 12,
    size: 9,
    font: bodyFont,
    color: rgb(0.87, 0.9, 0.94),
  })

  page.drawText("Generated by Atlas Travel Console", {
    x: 370,
    y: 12,
    size: 9,
    font: bodyFont,
    color: rgb(0.87, 0.9, 0.94),
  })

  return pdfDoc.save()
}

async function sendPdfToTelegram(params: {
  telegramId: string
  fileName: string
  caption: string
  pdfBytes: Uint8Array
}) {
  const { telegramId, fileName, caption, pdfBytes } = params
  const attempts: SendAttempt[] = []
  const base64 = Buffer.from(pdfBytes).toString("base64")
  const sendEndpoint = `${TELEGRAM_GATEWAY_BASE}/chats/${encodeURIComponent(telegramId)}/send`

  try {
    const response = await fetch(sendEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        text: caption,
        document_url: "",
        pdf_base64: base64,
        filename: fileName,
        parse_mode: "HTML",
        caption,
      }),
    })

    const raw = await response.text()
    let detail: unknown
    try {
      detail = JSON.parse(raw)
    } catch {
      detail = { raw }
    }

    attempts.push({
      endpoint: sendEndpoint,
      mode: "send-json",
      status: response.status,
      ok: response.ok,
      detail,
    })

    if (response.ok) {
      return { ok: true, attempts }
    }
  } catch (err) {
    attempts.push({
      endpoint: sendEndpoint,
      mode: "send-json",
      ok: false,
      detail: err instanceof Error ? err.message : "Request failed",
    })
  }

  if (TELEGRAM_BOT_TOKEN) {
    const endpoint = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument`
    const form = new FormData()
    form.append("chat_id", telegramId)
    form.append("caption", caption)
    form.append("document", new Blob([Buffer.from(pdfBytes)], { type: "application/pdf" }), fileName)

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        body: form,
      })

      const raw = await response.text()
      let detail: unknown
      try {
        detail = JSON.parse(raw)
      } catch {
        detail = { raw }
      }

      attempts.push({
        endpoint: "telegram-bot/sendDocument",
        mode: "telegram-bot",
        status: response.status,
        ok: response.ok,
        detail,
      })

      if (response.ok) {
        return { ok: true, attempts }
      }
    } catch (err) {
      attempts.push({
        endpoint: "telegram-bot/sendDocument",
        mode: "telegram-bot",
        ok: false,
        detail: err instanceof Error ? err.message : "Request failed",
      })
    }
  } else {
    attempts.push({
      endpoint: "telegram-bot/sendDocument",
      mode: "telegram-bot",
      ok: false,
      detail: "TELEGRAM_BOT_TOKEN not configured",
    })
  }

  return { ok: false, attempts }
}

export async function POST(req: NextRequest) {
  try {
    const user = await stackServerApp.getUser({ or: "return-null" })
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
    }

    const body = (await req.json()) as ExportPdfBody
    const chatId = body.chat_id?.trim()

    if (!chatId) {
      return NextResponse.json({ error: "chat_id is required" }, { status: 400 })
    }

    const itinerary = asRecord(body.itinerary)
    if (Object.keys(itinerary).length === 0) {
      return NextResponse.json({ error: "itinerary payload is required" }, { status: 400 })
    }

    const rows = await friendDb`
      SELECT c.chat_id, u.telegram_user_id, u.name AS customer_name
      FROM chats c
      JOIN users u ON u.user_id = c.user_id
      WHERE c.chat_id = ${chatId}
      LIMIT 1
    `

    if (rows.length === 0) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 })
    }

    const mappedTelegramId = rows[0].telegram_user_id
    if (!mappedTelegramId) {
      return NextResponse.json({ error: "Mapped Telegram user id not found for this chat" }, { status: 400 })
    }

    const customerName = asString(rows[0].customer_name, "Traveler")
    const itineraryName = body.itinerary_name?.trim() || asString(itinerary.name, "Untitled Itinerary")
    const threadId = body.itinerary_thread_id?.trim() || chatId
    const assistantSummary = body.assistant_summary?.trim() || ""
    const downloadOnly = Boolean(body.download_only)

    const pdfBytes = await buildItineraryPdf({
      customerName,
      chatId,
      itineraryName,
      itineraryThreadId: threadId,
      itinerary,
      assistantSummary,
    })

    const fileName = `${cleanFilenamePart(itineraryName, "itinerary")}-${Date.now()}.pdf`
    const caption = `Your itinerary is ready: ${itineraryName}`

    if (downloadOnly) {
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      })
    }

    const sendResult = await sendPdfToTelegram({
      telegramId: String(mappedTelegramId),
      fileName,
      caption,
      pdfBytes,
    })

    if (!sendResult.ok) {
      console.error("[itinerary/export-pdf-send] upstream send failed", sendResult.attempts)
      return NextResponse.json(
        {
          error: "Failed to send itinerary PDF to Telegram gateway",
          attempts: sendResult.attempts,
        },
        { status: 502 }
      )
    }

    return NextResponse.json({
      ok: true,
      file_name: fileName,
      bytes: pdfBytes.length,
      telegram_user_id: mappedTelegramId,
      attempts: sendResult.attempts,
    })
  } catch (err) {
    console.error("[itinerary/export-pdf-send]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
