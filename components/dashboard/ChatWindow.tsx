"use client"

import { useRef, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Send,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  X,
  Map,
} from "lucide-react"
import toast from "react-hot-toast"
import { useChatStore } from "@/store/chat-store"
import { cn } from "@/lib/utils"
import { MessageBubble } from "./MessageBubble"
import { UploadPanel } from "./UploadPanel"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import type { Message, ChatFlowResponse, StructuredRequirement } from "@/lib/types"

type ParsedGeneralStreamEvent = {
  progress?: string
  answerChunk?: string
  replaceAnswer?: boolean
  done?: boolean
}

function cleanGeneralText(value: string): string {
  return value
    .replace(/\*\*/g, "")
    .replace(/^#{1,6}\s+/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

function pushUnique(items: string[], value: string) {
  const cleaned = cleanGeneralText(value)
  if (!cleaned) return
  if (!items.includes(cleaned)) items.push(cleaned)
}

function formatGeneralTextResponse(raw: string): string {
  const text = raw.replace(/\r/g, "").trim()
  if (!text) return ""

  const summaryParts: string[] = []
  const highlights: string[] = []
  const sources: string[] = []
  const notes: string[] = []
  let conflictsLine = ""

  let section: "summary" | "highlights" | "sources" | "notes" = "summary"
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

  for (const line of lines) {
    const lower = line.toLowerCase()

    if (lower.startsWith("conflicts:")) {
      conflictsLine = cleanGeneralText(line)
      continue
    }
    if (lower.startsWith("highlights:")) {
      section = "highlights"
      continue
    }
    if (lower.startsWith("sources:")) {
      section = "sources"
      continue
    }
    if (lower.startsWith("notes:")) {
      section = "notes"
      continue
    }

    const stripped = line.replace(/^[-*]\s+/, "")
    if (!stripped || stripped === "--") continue

    if (section === "summary") {
      pushUnique(summaryParts, stripped)
      continue
    }
    if (section === "highlights") {
      pushUnique(highlights, stripped)
      continue
    }
    if (section === "sources") {
      pushUnique(sources, stripped)
      continue
    }
    pushUnique(notes, stripped)
  }

  const linesOut: string[] = []
  if (summaryParts.length > 0) {
    linesOut.push(summaryParts.join(" "))
  }

  if (conflictsLine) {
    linesOut.push("")
    linesOut.push(conflictsLine)
  }

  if (highlights.length > 0) {
    linesOut.push("")
    linesOut.push("Highlights:")
    for (const item of highlights.slice(0, 5)) {
      linesOut.push(`- ${item}`)
    }
  }

  if (sources.length > 0) {
    linesOut.push("")
    linesOut.push("Sources:")
    for (const item of sources.slice(0, 7)) {
      linesOut.push(`- ${item}`)
    }
  }

  if (notes.length > 0) {
    linesOut.push("")
    linesOut.push("Notes:")
    for (const item of notes.slice(0, 5)) {
      linesOut.push(`- ${item}`)
    }
  }

  return linesOut.join("\n").trim()
}

function formatGeneralFinalResponse(value: unknown): string | null {
  if (typeof value === "string") {
    const text = formatGeneralTextResponse(value)
    return text || null
  }
  if (!value || typeof value !== "object") return null
  const obj = value as Record<string, unknown>

  const lines: string[] = []

  const summary = typeof obj.summary === "string" ? obj.summary.trim() : ""
  if (summary) {
    lines.push(cleanGeneralText(summary))
  }

  const conflicts = Array.isArray(obj.conflicts) ? obj.conflicts : []
  if (conflicts.length > 0) {
    lines.push("")
    lines.push(`Conflicts: ${conflicts.length}`)
  }

  const grounding = Array.isArray(obj.grounding_summary)
    ? obj.grounding_summary.filter((g): g is string => typeof g === "string" && g.trim().length > 0)
    : []
  if (grounding.length > 0) {
    lines.push("")
    lines.push("Highlights:")
    for (const g of grounding.slice(0, 3)) {
      lines.push(`- ${cleanGeneralText(g)}`)
    }
  }

  const citations = Array.isArray(obj.citations)
    ? obj.citations.filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    : []
  if (citations.length > 0) {
    lines.push("")
    lines.push("Sources:")
    for (const c of citations.slice(0, 5)) {
      const title = typeof c.title === "string" ? cleanGeneralText(c.title) : "Source"
      const url = typeof c.source_url === "string" ? c.source_url : ""
      lines.push(url ? `- ${title}: ${url}` : `- ${title}`)
    }
  }

  const notes = Array.isArray(obj.notes)
    ? obj.notes.filter((n): n is string => typeof n === "string" && n.trim().length > 0)
    : []
  if (notes.length > 0) {
    lines.push("")
    lines.push("Notes:")
    for (const n of notes.slice(0, 3)) {
      lines.push(`- ${cleanGeneralText(n)}`)
    }
  }

  const text = lines.join("\n").trim()
  return text || null
}

function parseGeneralStreamEvent(eventBlock: string): ParsedGeneralStreamEvent {
  const lines = eventBlock
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return {}

  const dataPayload = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n")

  const raw = (dataPayload || lines.join("\n")).trim()
  if (!raw || raw === "[DONE]") return { done: true }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const event = typeof parsed.event === "string" ? parsed.event : ""

    // Event-schema support from /general-query/mock/stream
    if (event === "turn_completed") {
      const finalText = formatGeneralFinalResponse(parsed.final_response)
      if (finalText) {
        return {
          progress: typeof parsed.summary === "string" && parsed.summary.trim()
            ? `Completed: ${parsed.summary}`
            : "Completed.",
          answerChunk: finalText,
          replaceAnswer: true,
          done: true,
        }
      }

      const responseText = formatGeneralFinalResponse(parsed.response)
      if (responseText) {
        return {
          progress: typeof parsed.summary === "string" && parsed.summary.trim()
            ? `Completed: ${parsed.summary}`
            : "Completed.",
          answerChunk: responseText,
          replaceAnswer: true,
          done: true,
        }
      }

      if (typeof parsed.summary === "string" && parsed.summary.trim()) {
        return { progress: `Completed: ${parsed.summary}`, done: true }
      }
      return { progress: "Completed.", done: true }
    }

    // Common token/content fallbacks for non-progress streaming modes.
    if (typeof parsed.token === "string") return { answerChunk: parsed.token }

    const delta = parsed.delta
    if (delta && typeof delta === "object" && typeof (delta as Record<string, unknown>).content === "string") {
      return { answerChunk: (delta as Record<string, unknown>).content as string }
    }

    if (typeof parsed.text === "string") return { answerChunk: parsed.text }
    if (typeof parsed.content === "string") return { answerChunk: parsed.content }
    if (typeof parsed.response === "string") {
      const responseText = formatGeneralTextResponse(parsed.response)
      return { answerChunk: responseText || parsed.response }
    }
    if (typeof parsed.answer === "string") return { answerChunk: parsed.answer }
    if (typeof parsed.final_answer === "string") return { answerChunk: parsed.final_answer }
    if (typeof parsed.final_response === "string") {
      const finalText = formatGeneralTextResponse(parsed.final_response)
      return { answerChunk: finalText || parsed.final_response }
    }

    if (event === "turn_started") {
      return {
        progress: typeof parsed.message === "string" ? `Starting: ${parsed.message}` : "Starting query processing...",
      }
    }

    if (event === "progress") {
      if (typeof parsed.message === "string" && parsed.message.trim()) return { progress: parsed.message }

      const node = typeof parsed.node === "string" ? parsed.node : null
      const phase = typeof parsed.phase === "string" ? parsed.phase : null
      if (node && phase) return { progress: `${node.replace(/_/g, " ")} (${phase})` }
      if (node) return { progress: node.replace(/_/g, " ") }
      return {}
    }

    if (event === "tool_card") {
      const card = parsed.card
      if (card && typeof card === "object") {
        const title = typeof (card as Record<string, unknown>).title === "string"
          ? (card as Record<string, unknown>).title as string
          : "Tool update"
        const subtitle = typeof (card as Record<string, unknown>).subtitle === "string"
          ? (card as Record<string, unknown>).subtitle as string
          : ""
        return { progress: subtitle ? `${title} - ${subtitle}` : title }
      }
      return {}
    }

    if (typeof parsed.message === "string") return { progress: parsed.message }
  } catch {
    // Non-JSON chunks are appended directly for robustness.
    return { answerChunk: raw }
  }

  return {}
}

function buildGeneralHistory(history: Message[]): Array<Record<string, string>> {
  return history
    .slice(-20)
    .filter((m) => typeof m.content === "string" && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role,
      content: m.content,
      created_at: m.created_at,
    }))
}

export function ChatWindow() {
  const router = useRouter()
  const {
    activeChatId,
    messages,
    addMessage,
    isSendingMessage,
    setIsSendingMessage,
    isLoadingChat,
    setStructuredRequirement,
    setMetadata,
    structuredRequirement,
    telegramSharedContext,
    clearTelegramSharedContext,
    chatInputDraft,
    setChatInputDraft,
    chatInputDraftAutoSend,
    setChatInputDraftAutoSend,
    setMessages,
    cacheMessages,
  } = useChatStore()

  const [input, setInput] = useState("")
  const [showUpload, setShowUpload] = useState(false)
  const [isGeneralStreaming, setIsGeneralStreaming] = useState(false)
  const [streamProgressSteps, setStreamProgressSteps] = useState<string[]>([])

  useEffect(() => {
    if (!chatInputDraft) return
    const draft = chatInputDraft
    setChatInputDraft("")
    if (chatInputDraftAutoSend && activeChatId && !isSendingMessage) {
      setChatInputDraftAutoSend(false)
      void sendGeneralQueryMessage(draft)
      return
    }
    setInput(draft)
  }, [
    activeChatId,
    chatInputDraft,
    chatInputDraftAutoSend,
    isSendingMessage,
    setChatInputDraft,
    setChatInputDraftAutoSend,
  ])

  // Fire-and-forget: persist a message to own NeonDB
  function persistMessage(msg: Message) {
    if (!activeChatId) return
    fetch(`/api/chats/${activeChatId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        structured_data: msg.structuredData ?? null,
        created_at: msg.created_at,
      }),
    }).catch((e) => console.error("[persistMessage]", e))
  }
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = Math.min(el.scrollHeight, 160) + "px"
  }, [input])
  
  const inputPlaceholder = "Describe what the customer needs..."

  async function sendItineraryMessage() {
    if (!input.trim() || !activeChatId || isSendingMessage) return

    const text = input.trim()
    const payloadText = telegramSharedContext
      ? `${text}\n\n[Telegram Context]\n${telegramSharedContext}`
      : text
    setInput("")

    // Optimistically add user message to UI
    const userMsg: Message = {
      id: `tmp-${Date.now()}`,
      chat_id: activeChatId,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    }
    addMessage(userMsg)
    persistMessage(userMsg)
    setIsSendingMessage(true)

    try {
      const res = await fetch(`/api/chats/${activeChatId}/flow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: payloadText }),
      })

      if (!res.ok) {
        toast.error("Failed to send message", {
          id: "chat-flow-error",
          duration: 5000,
        })
        return
      }

      const data: ChatFlowResponse = await res.json()
      console.log("[chat-flow] raw response:", data)

      // structured_requirement lives at data.chat.structured_requirement
      const structReq: StructuredRequirement | null =
        data.chat?.structured_requirement ??
        data.structured_requirement ??
        null

      // Reply text: last non-empty "ai" message in data.chat.agent_response.messages
      const agentMessages = data.chat?.agent_response?.messages ?? []
      const lastAiContent = agentMessages
        .filter((m) => m.type === "ai" && typeof m.content === "string" && m.content.trim() !== "")
        .at(-1)?.content ?? null

      // Strip markdown code fences if the AI wrapped JSON in ```json ... ```
      const cleanReply = lastAiContent
        ? lastAiContent.replace(/^```[\w]*\n?/m, "").replace(/\n?```$/m, "").trim()
        : null

      // If cleanReply is JSON (the AI echoed back the structured req), prefer the built summary
      let isJsonReply = false
      if (cleanReply) {
        try { JSON.parse(cleanReply); isJsonReply = true } catch { /* not JSON */ }
      }

      const replyText =
        data.reply ?? data.response ?? data.message ??
        (structReq?.agent_message
          ? `${String(structReq.agent_message.greeting ?? "")}${structReq.agent_message.nudge ? ` ${String(structReq.agent_message.nudge)}` : ""}`.trim()
          : null) ??
        (!isJsonReply && cleanReply ? cleanReply : null) ??
        null

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        chat_id: activeChatId,
        role: "assistant",
        content: replyText || buildAssistantMessage(structReq),
        created_at: new Date().toISOString(),
      }
      addMessage(aiMsg)
      persistMessage(aiMsg)

      if (structReq) setStructuredRequirement(structReq)
      if (data.metadata) setMetadata(data.metadata)

      // Add the requirements card as a second inline message
      if (structReq) {
        const cardMsg: Message = {
          id: `struct-${Date.now()}`,
          chat_id: activeChatId,
          role: "assistant",
          content: "",
          structuredData: structReq,
          created_at: new Date().toISOString(),
        }
        addMessage(cardMsg)
        persistMessage(cardMsg)
      }

      if (telegramSharedContext) clearTelegramSharedContext()
    } catch (err) {
      console.error("[ChatWindow] sendMessage:", err)
      toast.error("Network error — please retry", {
        id: "chat-flow-error",
        duration: 5000,
      })
    } finally {
      setIsSendingMessage(false)
    }
  }

  async function sendGeneralQueryMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim()
    if (!text || !activeChatId || isSendingMessage) return

    const payloadText = telegramSharedContext
      ? `${text}\n\n[Telegram Context]\n${telegramSharedContext}`
      : text
    setInput("")

    const userMsg: Message = {
      id: `tmp-${Date.now()}`,
      chat_id: activeChatId,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    }
    addMessage(userMsg)
    persistMessage(userMsg)

    const assistantId = `ai-stream-${Date.now()}`
    const assistantSeed: Message = {
      id: assistantId,
      chat_id: activeChatId,
      role: "assistant",
      content: "",
      created_at: new Date().toISOString(),
    }
    addMessage(assistantSeed)
    setIsSendingMessage(true)
    setIsGeneralStreaming(true)
    setStreamProgressSteps(["Understanding your query..."])

    const historyForApi = buildGeneralHistory([...messages, userMsg])
    let localMessages: Message[] = [...messages, userMsg, assistantSeed]
    let streamedText = ""

    try {
      const res = await fetch(`/api/chats/${activeChatId}/general-query/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: payloadText,
          history: historyForApi,
          mock_mode: false,
          include_debug_state: false,
        }),
      })

      if (!res.ok || !res.body) {
        toast.error("Failed to stream response", { id: "general-query-stream-error", duration: 5000 })
        throw new Error(`general-query failed: ${res.status}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""

      while (true) {
        const { value, done } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split("\n\n")
        buffer = events.pop() ?? ""

        for (const event of events) {
          const parsed = parseGeneralStreamEvent(event)
          if (parsed.progress) {
            const progressText = parsed.progress
            setStreamProgressSteps((prev) => {
              if (prev[prev.length - 1] === progressText) return prev
              const next = [...prev, progressText]
              return next.slice(-6)
            })
          }

          if (parsed.answerChunk) {
            if (parsed.replaceAnswer) {
              streamedText = parsed.answerChunk
            } else {
              streamedText += parsed.answerChunk
            }
            localMessages = localMessages.map((m) =>
              m.id === assistantId ? { ...m, content: streamedText } : m
            )
            setMessages(localMessages)
            cacheMessages(activeChatId, localMessages)
          }
        }
      }

      if (!streamedText.trim()) {
        streamedText = "I have completed the request."
        localMessages = localMessages.map((m) =>
          m.id === assistantId ? { ...m, content: streamedText } : m
        )
        setMessages(localMessages)
        cacheMessages(activeChatId, localMessages)
      }

      persistMessage({
        id: assistantId,
        chat_id: activeChatId,
        role: "assistant",
        content: streamedText,
        created_at: new Date().toISOString(),
      })

      if (telegramSharedContext) clearTelegramSharedContext()
    } catch (err) {
      console.error("[ChatWindow] sendGeneralQueryMessage:", err)
      const fallback = "Sorry, I could not complete the general query. Please retry."
      localMessages = localMessages.map((m) =>
        m.id === assistantId ? { ...m, content: fallback } : m
      )
      setMessages(localMessages)
      cacheMessages(activeChatId, localMessages)
    } finally {
      setIsGeneralStreaming(false)
      setIsSendingMessage(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void sendGeneralQueryMessage()
    }
  }

  // ── empty state ──────────────────────────────────────────────────────────────
  if (!activeChatId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center p-8 select-none bg-[#FDFAF6]">
        <div className="w-14 h-14 rounded-2xl bg-[#EDE4D6] flex items-center justify-center mb-4">
          <MessageSquarePlus size={26} strokeWidth={1.3} className="text-[#8B6347]" />
        </div>
        <p className="text-sm font-semibold text-[#3D2814]">No conversation open</p>
        <p className="text-xs text-[#8B6347] mt-1 max-w-[200px]">Select a chat from the sidebar or create a new one to get started.</p>
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex flex-1 flex-col h-full bg-white">

        {/* ── Header ── */}
        <div className="flex items-center justify-between border-b border-[#D4C5B0] px-5 h-14 flex-shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-sm font-semibold text-[#3D2814] leading-tight">Conversation</p>
              <p className="text-[10px] text-[#8B6347] font-mono leading-tight">{activeChatId.slice(0, 8)}…</p>
            </div>
            <span className="text-[10px] bg-[#EDE4D6] text-[#5C4033] border border-[#D4C5B0] rounded-full px-2 py-0.5 font-semibold">Active</span>
          </div>
          <span className="text-[10px] text-[#8B6347]">Atlas Assistant</span>
        </div>

        {/* ── Upload Panel (collapsible) ── */}
        {showUpload && (
          <div className="border-b border-[#D4C5B0] bg-[#FDFAF6]">
            <UploadPanel chatId={activeChatId} />
          </div>
        )}

        {/* ── Messages ── */}
        <ScrollArea className="flex-1 px-5 py-5 bg-[#FDFAF6]">
          {isLoadingChat ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-[#8B6347]">
              <Loader2 size={22} className="animate-spin" />
              <p className="text-xs">Loading conversation…</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-[#8B6347] select-none">
              <MessageSquarePlus size={24} strokeWidth={1.2} />
              <p className="text-xs text-center">Send a message to begin<br />extracting travel requirements.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)}
              {isGeneralStreaming && (
                <div className="flex w-full items-start gap-2 justify-start">
                  <div className="h-6 w-6 rounded-full bg-blue-100 text-blue-600 text-[9px] font-bold flex items-center justify-center flex-shrink-0">
                    AI
                  </div>
                  <div className="max-w-[70%] rounded-2xl rounded-bl-sm px-3.5 py-3 text-sm border border-[#D4C5B0] bg-white">
                    <div className="flex items-center gap-2 text-[#5C4033] mb-2">
                      <Loader2 size={14} className="animate-spin" />
                      <span className="font-semibold">Thinking</span>
                    </div>
                    <ul className="space-y-1">
                      {streamProgressSteps.map((step, index) => (
                        <li key={`${index}-${step}`} className="text-xs text-[#8B6347] flex items-start gap-2">
                          <span className="mt-[5px] h-1.5 w-1.5 rounded-full bg-[#C9A84C]" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </ScrollArea>

        {/* ── Input ── */}
        <div className="border-t border-[#D4C5B0] px-4 py-3 bg-white flex-shrink-0">
          <div className={cn(
            "flex flex-col gap-2 rounded border bg-[#FDFAF6] px-4 py-3 transition-all",
            "focus-within:ring-2 focus-within:ring-[#8B6347]/40 focus-within:border-[#8B6347] focus-within:bg-white"
          )}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={showUpload ? "default" : "outline"}
                      size="sm"
                      onClick={() => setShowUpload(!showUpload)}
                      className={cn(
                        "h-7 gap-1.5 text-[11px] px-2.5",
                        showUpload && "bg-[#3D2814] hover:bg-[#5C4033] text-[#F5EFE6] border-[#3D2814]"
                      )}
                    >
                      {showUpload ? <X size={11} /> : <Paperclip size={11} />}
                      {showUpload ? "Close" : "Attach"}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Upload files</TooltipContent>
                </Tooltip>

                <button
                  onClick={() => void sendItineraryMessage()}
                  disabled={!input.trim() || isSendingMessage}
                  className="h-7 px-3 rounded-md border border-[#C9A84C]/50 bg-[#FFF8E8] hover:bg-[#F5EFE6] text-[#5C4033] hover:text-[#3D2814] text-[11px] font-semibold transition-all disabled:opacity-60"
                >
                  Extract Requirements
                </button>
              </div>
            </div>

            {telegramSharedContext && (
              <div className="w-full flex items-center gap-2 rounded-lg border border-[#C9A84C] bg-gradient-to-r from-[#FFF8E8] to-[#FDECC8] px-3 py-1.5 text-[11px] font-semibold text-[#5C4033]">
                <span className="h-2 w-2 rounded-full bg-[#C9A84C]" />
                <span>CONTEXT ATTACHED</span>
              </div>
            )}
            <div className="flex items-end gap-2">
              <Textarea
                ref={textareaRef}
                rows={1}
                placeholder={inputPlaceholder}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isSendingMessage}
                className="flex-1 resize-none bg-transparent border-0 shadow-none p-0 text-sm text-[#3D2814] placeholder:text-[#B09880] focus-visible:ring-0 leading-relaxed min-h-[24px] max-h-[120px] disabled:opacity-60"
              />
              <Button
                onClick={() => void sendGeneralQueryMessage()}
                disabled={!input.trim() || isSendingMessage}
                size="icon"
                className="flex-shrink-0 h-8 w-8 rounded bg-[#3D2814] hover:bg-[#5C4033] text-[#F5EFE6] self-end"
              >
                {isSendingMessage ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Send size={14} />
                )}
              </Button>
            </div>
          </div>
          {/* ── Generate Itinerary shortcut ── */}
          {structuredRequirement && (
            <div className="mt-2">
              <button
                onClick={() => router.push("/itinerary/new?autoGenerate=true")}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-[#C9A84C]/50 bg-[#FDFAF6] hover:bg-[#EDE4D6] text-[#5C4033] hover:text-[#3D2814] text-xs font-semibold transition-all group"
              >
                <Map size={13} className="text-[#C9A84C] group-hover:scale-110 transition-transform" />
                Generate Itinerary
              </button>
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}

/**
 * Converts the AI response into a human-readable assistant message.
 * Shows a brief confirmation — the structured data lives in the panel.
 */
function buildAssistantMessage(req: StructuredRequirement | null): string {
  if (!req) return "I've processed your message."

  if (req.agent_message?.greeting) {
    return req.agent_message.nudge
      ? `${req.agent_message.greeting} ${req.agent_message.nudge}`.trim()
      : req.agent_message.greeting
  }

  const parts: string[] = []

  const overview = req.trip_overview
  if (overview?.summary) parts.push(`📋 ${overview.summary}`)
  if (overview?.trip_type) parts.push(`🗺️ Trip type: ${overview.trip_type}`)

  const route = req.route_plan
  if (route?.destinations && route.destinations.length > 0) {
    parts.push(`📍 Destinations: ${route.destinations.join(" → ")}`)
  }

  const dates = req.dates
  if (dates?.start_date) parts.push(`📅 From: ${dates.start_date}`)
  if (dates?.duration_nights) parts.push(`🌙 Nights: ${dates.duration_nights}`)

  const travelers = req.travelers
  if (travelers?.adults) {
    parts.push(`👥 Travelers: ${travelers.adults} adult(s)${travelers.children ? `, ${travelers.children} child(ren)` : ""}`)
  }

  if (parts.length === 0) return "Got it! Check the requirements panel for extracted details."

  parts.push("\nFull details are in the panel →")
  return parts.join("\n")
}
