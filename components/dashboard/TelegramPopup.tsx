"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronDown, Loader2, Send } from "lucide-react"
import toast from "react-hot-toast"
import { useChatStore } from "@/store/chat-store"
import { cn } from "@/lib/utils"
import { classifyMedia, extractUrls, MediaPreviewCard } from "./MediaPreviewCard"
import type { TelegramChatMessage } from "@/lib/types"

function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]*>/g, "").trim()
}

function parseTelegramTimestamp(value: string): Date {
  const hasTz = /[zZ]|[+-]\d\d:\d\d$/.test(value)
  const normalized = hasTz ? value : `${value}Z`
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

function normalizeTelegramMessages(payload: unknown): TelegramChatMessage[] {
  if (!payload || typeof payload !== "object") return []
  const root = payload as { messages?: TelegramChatMessage[] }
  return Array.isArray(root.messages) ? root.messages : []
}

function buildContextText(messages: TelegramChatMessage[]): string {
  const lines = messages
    .slice(-30)
    .map((m) => {
      const sender = m.sender || "unknown"
      const text = m.content?.trim() ? stripHtmlTags(m.content) : ""
      const filePart = m.file_url ? ` [file] ${m.file_url}` : ""
      const content = `${text}${filePart}`.trim()
      return content ? `${sender}: ${content}` : null
    })
    .filter(Boolean)

  return lines.join("\n")
}

async function uploadTelegramFileToChat(chatId: string, fileUrl: string): Promise<boolean> {
  try {
    if (classifyMedia(fileUrl) === "youtube") {
      const ytRes = await fetch(`/api/chats/${chatId}/upload-youtube`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ youtube_url: fileUrl }),
      })
      return ytRes.ok
    }

    const uploadRes = await fetch(`/api/chats/${chatId}/upload-from-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: fileUrl }),
    })

    return uploadRes.ok
  } catch {
    return false
  }
}

export function TelegramPopup() {
  const {
    activeChatId,
    chatHistory,
    setTelegramSharedContext,
    structuredRequirement,
  } = useChatStore()

  const [collapsed, setCollapsed] = useState(false)
  const [input, setInput] = useState("")
  const [messages, setMessages] = useState<TelegramChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [sharing, setSharing] = useState(false)

  function buildBriefForCustomer(): string {
    if (!structuredRequirement) {
      return "Quick update: we are preparing your travel requirements. Please confirm destination, travel dates, traveler count, and budget so we can share itinerary options."
    }

    const tripType = structuredRequirement.trip_overview?.trip_type ?? "trip"
    const summary = structuredRequirement.trip_overview?.summary ?? ""
    const route = structuredRequirement.route_plan?.destinations?.length
      ? structuredRequirement.route_plan.destinations.join(" -> ")
      : "Destination pending"
    const start = structuredRequirement.dates?.start_date ?? "TBD"
    const end = structuredRequirement.dates?.end_date ?? "TBD"
    const travelers = structuredRequirement.travelers?.adults ?? structuredRequirement.travelers?.count ?? null
    const budget = structuredRequirement.budget?.max_total ?? null
    const clarification = structuredRequirement.clarifications_needed?.[0]?.question

    const lines = [
      "Pre-itinerary summary:",
      `- Trip type: ${tripType}`,
      summary ? `- Summary: ${summary}` : null,
      `- Route: ${route}`,
      `- Dates: ${start} to ${end}`,
      travelers ? `- Travelers: ${travelers}` : "- Travelers: TBD",
      budget ? `- Budget: ${budget}` : "- Budget: TBD",
      clarification ? `Please confirm: ${clarification}` : "Please confirm the above so I can generate your itinerary.",
    ].filter(Boolean)

    return lines.join("\n")
  }

  async function sendBriefToCustomer() {
    if (!telegramId || sending) return
    setSending(true)
    try {
      const text = buildBriefForCustomer()
      const res = await fetch(`/api/telegram/${telegramId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, parse_mode: "HTML" }),
      })
      if (!res.ok) {
        toast.error("Failed to send brief to customer")
        return
      }
      toast.success("Pre-itinerary brief sent to customer")
    } catch (err) {
      console.error("[telegram/send-brief]", err)
      toast.error("Failed to send brief to customer")
    } finally {
      setSending(false)
    }
  }

  const activeSession = useMemo(
    () => chatHistory.find((s) => s.chat_id === activeChatId),
    [chatHistory, activeChatId]
  )
  const telegramId = activeSession?.telegram_user_id ?? null
  const avatarSeed = String(telegramId ?? activeChatId ?? "atlas")

  useEffect(() => {
    if (!telegramId) {
      setMessages([])
      return
    }

    let cancelled = false

    const poll = async () => {
      try {
        setLoading((prev) => (messages.length === 0 ? true : prev))
        const res = await fetch(`/api/telegram/${telegramId}/messages`, { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        const next = normalizeTelegramMessages(data)
        if (!cancelled) setMessages(next)
      } catch (err) {
        console.error("[telegram/poll]", err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void poll()
    const interval = setInterval(() => {
      void poll()
    }, 3000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telegramId])

  async function sendTelegramMessage() {
    const text = input.trim()
    if (!telegramId || !text || sending) return

    setSending(true)
    try {
      const res = await fetch(`/api/telegram/${telegramId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, parse_mode: "HTML" }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        toast.error(err?.error ?? "Failed to send telegram message")
        return
      }

      setInput("")
      toast.success("Sent to Telegram")
    } catch (err) {
      console.error("[telegram/send]", err)
      toast.error("Failed to send telegram message")
    } finally {
      setSending(false)
    }
  }

  function shareContextToAi() {
    if (!messages.length) {
      toast.error("No Telegram messages to share yet")
      return
    }
    const context = buildContextText(messages)
    if (!context) {
      toast.error("No text context found to share")
      return
    }

    const doShare = async () => {
      if (!activeChatId) return
      setSharing(true)
      try {
        const fileUrls = Array.from(new Set(
          messages
            .flatMap((m) => {
              const inText = m.content ? extractUrls(m.content) : []
              return [...inText, ...(m.file_url ? [m.file_url] : [])]
            })
            .filter(Boolean)
        ))

        let uploaded = 0
        for (const url of fileUrls) {
          const ok = await uploadTelegramFileToChat(activeChatId, url)
          if (ok) uploaded += 1
        }

        setTelegramSharedContext(context)

        if (fileUrls.length > 0) {
          toast.success(`Context shared. Uploaded ${uploaded}/${fileUrls.length} Telegram file(s) to AI flow.`)
        } else {
          toast.success("Telegram context attached to next AI request")
        }
      } catch (err) {
        console.error("[telegram/share-context]", err)
        toast.error("Failed to share Telegram context")
      } finally {
        setSharing(false)
      }
    }

    void doShare()
  }

  if (!activeChatId) return null

  return (
    <div className="fixed right-4 bottom-4 z-50 w-[min(420px,calc(100vw-1.5rem))]">
      <div className="rounded-3xl border border-[#D4C5B0] bg-white shadow-2xl overflow-hidden">
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="w-full px-4 py-3 bg-[#F5EFE6] border-b border-[#D4C5B0] flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <img
              src={`https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(avatarSeed)}`}
              alt="Telegram user avatar"
              className="w-8 h-8 rounded-full bg-[#EDE4D6] border border-[#D4C5B0] object-cover"
            />
            <div className="text-left">
              <p className="text-sm font-semibold text-[#3D2814] leading-tight">Telegram of user</p>
              <p className="text-[10px] text-[#8B6347] leading-tight">
                {telegramId ? `ID ${telegramId}` : "No telegram mapping"}
              </p>
            </div>
          </div>
          <ChevronDown size={16} className={cn("text-[#8B6347] transition-transform", collapsed && "rotate-180")} />
        </button>

        {!collapsed && (
          <>
            <div className="h-[260px] overflow-auto bg-[#FDFAF6] px-3 py-3 space-y-2">
              {loading && messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[#8B6347] text-xs gap-2">
                  <Loader2 size={14} className="animate-spin" /> Fetching Telegram messages...
                </div>
              ) : !telegramId ? (
                <div className="h-full flex items-center justify-center text-[#8B6347] text-xs text-center">
                  Telegram ID not available for this user.
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[#8B6347] text-xs text-center">
                  No Telegram messages yet.
                </div>
              ) : (
                messages.map((m) => {
                  const isUser = m.sender === "user"
                  const contentUrls = m.content ? extractUrls(m.content) : []
                  const mediaUrls = Array.from(new Set([
                    ...contentUrls,
                    ...(m.file_url ? [m.file_url] : []),
                  ]))
                  return (
                    <div key={`${m.id}-${m.telegram_message_id}`} className={cn("flex", isUser ? "justify-start" : "justify-end")}>
                      <div
                        className={cn(
                          "max-w-[85%] rounded-2xl px-3 py-2 text-xs",
                          isUser ? "bg-white border border-[#D4C5B0] text-[#3D2814]" : "bg-[#3D2814] text-[#F5EFE6]"
                        )}
                      >
                        {m.content && <p className="whitespace-pre-wrap">{stripHtmlTags(m.content)}</p>}
                        {mediaUrls.length > 0 && (
                          <div className="mt-2 space-y-2">
                            {mediaUrls.map((url) => (
                              <MediaPreviewCard key={url} url={url} />
                            ))}
                          </div>
                        )}
                        <p className={cn("mt-1 text-[9px]", isUser ? "text-[#8B6347]" : "text-[#D4C5B0]")}>
                          {parseTelegramTimestamp(m.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="px-3 py-2 border-t border-[#EDE4D6] bg-white space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={shareContextToAi}
                  disabled={sharing}
                  className="h-9 px-3 rounded-full border border-[#D4C5B0] bg-[#F5EFE6] text-[#5C4033] text-[11px] font-semibold hover:bg-[#EDE4D6] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                >
                  {sharing && <Loader2 size={12} className="animate-spin" />}
                  {sharing ? "Sharing..." : "Share Context"}
                </button>
                <button
                  onClick={() => void sendBriefToCustomer()}
                  disabled={sending || !structuredRequirement}
                  className="h-9 px-3 rounded-full border border-[#D4C5B0] bg-[#FFF8E8] text-[#5C4033] text-[11px] font-semibold hover:bg-[#F5EFE6] transition-colors disabled:opacity-60"
                  title={!structuredRequirement ? "Generate or collect requirements first" : "Send pre-itinerary brief"}
                >
                  Send Brief
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      void sendTelegramMessage()
                    }
                  }}
                  placeholder="Send to Telegram"
                  className="flex-1 h-9 rounded-full border border-[#D4C5B0] px-3 text-xs outline-none focus:border-[#3D2814]"
                />
                <button
                  onClick={() => void sendTelegramMessage()}
                  disabled={sending || !input.trim() || !telegramId}
                  className="h-9 w-9 rounded-full bg-[#3D2814] text-white flex items-center justify-center disabled:opacity-50"
                >
                  {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
