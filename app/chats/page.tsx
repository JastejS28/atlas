"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { ChatWindow } from "@/components/dashboard/ChatWindow"
import { TelegramPopup } from "@/components/dashboard/TelegramPopup"
import { useChatStore } from "@/store/chat-store"
import { cn } from "@/lib/utils"

export default function ChatsPage() {
  const {
    isSidebarOpen,
    activeChatId,
    setStructuredRequirement,
    getCachedMessages,
    setMessages,
    cacheMessages,
  } = useChatStore()

  // On first mount, if localStorage had an activeChatId, restore messages.
  const didRestore = useRef(false)
  useEffect(() => {
    if (didRestore.current || !activeChatId) return
    didRestore.current = true

    const cached = getCachedMessages(activeChatId)
    if (cached.length > 0) setMessages(cached)

    fetch(`/api/chats/${activeChatId}/messages`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return
        if (data.messages && data.messages.length > 0) {
          setMessages(data.messages)
          cacheMessages(activeChatId, data.messages)
        } else if (cached.length === 0 && data.structured_requirement) {
          const cardMsg = {
            id: `struct-restore-mount-${Date.now()}`,
            chat_id: activeChatId,
            role: "assistant" as const,
            content: "",
            structuredData: data.structured_requirement,
            created_at: new Date().toISOString(),
          }
          setMessages([cardMsg])
          cacheMessages(activeChatId, [cardMsg])
        }
        if (data.structured_requirement) {
          setStructuredRequirement(data.structured_requirement)
        }
      })
      .catch(console.error)
  }, [activeChatId]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F5EFE6]">
      {/* ── Sidebar ── */}
      <aside
        className={cn(
          "flex-shrink-0 h-full transition-all duration-200",
          isSidebarOpen ? "w-64" : "w-0 overflow-hidden"
        )}
      >
        <Sidebar />
      </aside>

      {/* ── Chat Window ── */}
      <main className="flex-1 flex flex-col h-full min-w-0 bg-white shadow-[-1px_0_0_0_#D4C5B0]">
        <div className="h-11 px-4 border-b border-[#D4C5B0] bg-[#FDFAF6] flex items-center justify-end">
          <Link
            href="/dashboard"
            className="inline-flex items-center h-8 px-3 rounded-md border border-[#D4C5B0] bg-white text-[#5C4033] text-xs font-semibold hover:border-[#8B6347] hover:text-[#3D2814] transition-colors"
          >
            Go to Dashboard
          </Link>
        </div>
        <ChatWindow />
      </main>

      <TelegramPopup />
    </div>
  )
}
