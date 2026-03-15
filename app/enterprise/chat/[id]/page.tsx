"use client"

import { useState, useEffect, useRef } from "react"
import { useParams, useRouter } from "next/navigation"
import { useEnterpriseStore } from "@/store/enterprise-store"
import { useChatStore } from "@/store/chat-store"
import { ChatWindow } from "@/components/dashboard/ChatWindow"
import { cn } from "@/lib/utils"
import {
  Plane,
  ArrowLeft,
  User,
  UserCheck,
  Users,
  ChevronDown,
  MapPin,
  AlertCircle,
  ShieldCheck,
} from "lucide-react"

const MOCK_AGENTS = ["Mike", "Sarah", "Alex", "Priya"]

export default function EnterpriseChatPage() {
  const params = useParams()
  const router = useRouter()
  const requestId = params.id as string

  const { bookingQueue, claimRequest, transferRequest, config } = useEnterpriseStore()
  const { setActiveChatId, resetChat } = useChatStore()

  const request = bookingQueue.find((r) => r.id === requestId)
  const [showTransferMenu, setShowTransferMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Set a dummy chat ID so ChatWindow renders (we reuse the request ID)
  useEffect(() => {
    resetChat()
    setActiveChatId(`enterprise-${requestId}`)
  }, [requestId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Close transfer menu on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowTransferMenu(false)
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [])

  if (!request) {
    return (
      <div className="min-h-screen bg-[#F5EFE6] flex items-center justify-center">
        <div className="text-center">
          <AlertCircle size={32} className="text-[#B09880] mx-auto mb-3" />
          <p className="text-sm font-semibold text-[#3D2814]">Request not found</p>
          <button
            onClick={() => router.push("/enterprise/dashboard")}
            className="mt-4 text-xs text-[#8B6347] hover:text-[#3D2814] transition-colors underline"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  const isUnassigned = !request.assignedTo

  function handleClaim() {
    claimRequest(requestId, "Current User")
  }

  function handleTransfer(agentName: string) {
    transferRequest(requestId, agentName)
    setShowTransferMenu(false)
  }

  return (
    <div className="flex flex-col h-screen bg-[#F5EFE6]">
      {/* Top Navbar */}
      <header className="bg-white border-b border-[#D4C5B0] px-6 h-14 flex items-center justify-between flex-shrink-0 z-40">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-[#3D2814] flex items-center justify-center">
            <Plane size={13} className="text-[#F5EFE6]" />
          </div>
          <span className="font-bold text-base tracking-tight text-[#3D2814]">Voyage</span>
          <span className="text-[9px] bg-[#C9A84C] text-[#1A0A00] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ml-2">
            Enterprise
          </span>
        </div>
        <button
          onClick={() => router.push("/enterprise/dashboard")}
          className="flex items-center gap-1.5 text-xs text-[#8B6347] hover:text-[#3D2814] transition-colors"
        >
          <ArrowLeft size={12} />
          Back to Dashboard
        </button>
      </header>

      {/* Collaboration Header */}
      <div className="bg-white border-b border-[#D4C5B0] px-6 py-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          {/* Left: Request info */}
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-[#EDE4D6] flex items-center justify-center flex-shrink-0">
              <User size={18} className="text-[#8B6347]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#3D2814]">{request.employee}</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <MapPin size={10} className="text-[#B09880]" />
                <p className="text-xs text-[#8B6347]">{request.trip}</p>
                {request.priority === "Urgent" && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 tracking-wider">
                    URGENT
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Assignment */}
          <div className="flex items-center gap-3">
            {/* Policy reminder */}
            {config?.corpPolicies && (
              <div className="flex items-center gap-1.5 text-[10px] text-[#8B6347] bg-[#FDFAF6] border border-[#EDE4D6] rounded-lg px-3 py-2 max-w-xs">
                <ShieldCheck size={12} className="text-[#C9A84C] flex-shrink-0" />
                <span className="truncate">Policy: {config.corpPolicies.split("\n")[0]}</span>
              </div>
            )}

            {isUnassigned ? (
              <button
                onClick={handleClaim}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3D2814] text-[#F5EFE6] text-sm font-bold hover:bg-[#5C4033] transition-colors shadow-md shadow-[#3D2814]/15"
              >
                <UserCheck size={14} />
                Claim Request
              </button>
            ) : (
              <div className="flex items-center gap-3">
                {/* Assigned badge */}
                <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2">
                  <UserCheck size={12} className="text-green-700" />
                  <span className="text-xs font-semibold text-green-700">
                    Assigned to: {request.assignedTo}
                  </span>
                </div>

                {/* Transfer dropdown */}
                <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setShowTransferMenu(!showTransferMenu)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4C5B0] bg-[#FDFAF6] text-xs font-semibold text-[#5C4033] hover:bg-[#EDE4D6] transition-colors"
                  >
                    <Users size={12} />
                    Transfer
                    <ChevronDown size={10} className={cn("transition-transform", showTransferMenu && "rotate-180")} />
                  </button>

                  {showTransferMenu && (
                    <div className="absolute right-0 top-full mt-1 w-48 rounded-xl bg-white border border-[#D4C5B0] shadow-xl shadow-[#3D2814]/10 py-1 z-50">
                      <p className="px-3 py-1.5 text-[9px] font-bold text-[#8B6347] uppercase tracking-widest">
                        Transfer to Agent
                      </p>
                      {MOCK_AGENTS.filter((a) => a !== request.assignedTo).map((agent) => (
                        <button
                          key={agent}
                          onClick={() => handleTransfer(agent)}
                          className="w-full text-left px-3 py-2 text-xs text-[#3D2814] hover:bg-[#F5EFE6] transition-colors flex items-center gap-2"
                        >
                          <div className="w-5 h-5 rounded-full bg-[#EDE4D6] flex items-center justify-center">
                            <User size={10} className="text-[#8B6347]" />
                          </div>
                          {agent}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Assignment Status Banner */}
        <div className={cn(
          "mt-3 rounded-lg px-4 py-2.5 flex items-center gap-2 text-xs font-semibold",
          isUnassigned
            ? "bg-amber-50 border border-amber-200 text-amber-700"
            : "bg-green-50 border border-green-200 text-green-700"
        )}>
          {isUnassigned ? (
            <>
              <AlertCircle size={12} />
              <span>This request is <strong>unassigned</strong>. Claim it to start working on the itinerary.</span>
            </>
          ) : (
            <>
              <UserCheck size={12} />
              <span>Assigned to <strong>{request.assignedTo}</strong> · Status: {request.status}</span>
            </>
          )}
        </div>
      </div>

      {/* Chat Window (reused) */}
      <main className="flex-1 flex flex-col min-h-0 bg-white">
        <ChatWindow />
      </main>
    </div>
  )
}
