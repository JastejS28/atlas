"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@stackframe/stack"
import { useEnterpriseStore } from "@/store/enterprise-store"
import { cn } from "@/lib/utils"
import { NewChatModal } from "@/components/dashboard/NewChatModal"
import { ScrollArea } from "@/components/ui/scroll-area"
import { AgentPerformanceChart } from "@/components/dashboard/AgentPerformanceChart"
import {
  Plane,
  LogOut,
  TrendingUp,
  ShieldCheck,
  Briefcase,
  Clock,
  AlertCircle,
  User,
  ArrowRight,
  ChevronRight,
  Pencil,
  Check,
  X,
  Plus,
  Search,
  MessageSquarePlus,
} from "lucide-react"

// ── Hardcoded past chats for enterprise sidebar ───────────────────────────────
const ENTERPRISE_CHATS = [
  { id: "ec1", name: "Ananya Mehta",    phone: "+91 98765 43210", dest: "Singapore → Bali",   status: "BOOKED",          statusCls: "bg-green-100 text-green-700 border-green-200" },
  { id: "ec2", name: "Rajesh Kapoor",  phone: "+91 87654 32109", dest: "Mumbai → Dubai",     status: "ITINERARY READY",  statusCls: "bg-teal-100 text-teal-700 border-teal-200"   },
  { id: "ec3", name: "Nikita Sharma",  phone: "+91 76543 21098", dest: "Delhi → London",     status: "IN PROGRESS",      statusCls: "bg-blue-100 text-blue-700 border-blue-200"   },
  { id: "ec4", name: "Vijay Patil",    phone: "+91 65432 10987", dest: "Pune → Tokyo",       status: "REQ EXTRACTED",    statusCls: "bg-sky-100 text-sky-700 border-sky-200"      },
  { id: "ec5", name: "Priya Singh",    phone: "+91 54321 09876", dest: "Goa → Maldives",     status: "ON HOLD",          statusCls: "bg-orange-100 text-orange-700 border-orange-200" },
  { id: "ec6", name: "Arjun Mishra",   phone: "+91 43210 98765", dest: "Bangalore → NYC",    status: "BOOKED",           statusCls: "bg-green-100 text-green-700 border-green-200" },
  { id: "ec7", name: "Meera Nair",     phone: "+91 32109 87654", dest: "Chennai → Paris",    status: "GENERATING",       statusCls: "bg-amber-100 text-amber-700 border-amber-200" },
  { id: "ec8", name: "Kabir Verma",    phone: "+91 21098 76543", dest: "Hyderabad → Sydney", status: "REQ CONFIRMED",    statusCls: "bg-blue-100 text-blue-700 border-blue-200"   },
]

// ── Queue badge helpers ───────────────────────────────────────────────────────
function queueBadge(status: string, assignedTo: string | null) {
  if (status === "Completed")   return { label: "Completed",  cls: "bg-green-50 text-green-700 border-green-200" }
  if (status === "In Progress") return { label: assignedTo ? `In Progress · ${assignedTo}` : "In Progress", cls: "bg-blue-50 text-blue-700 border-blue-200" }
  return { label: "Pending", cls: "bg-amber-50 text-amber-700 border-amber-200" }
}

function priorityBadge(p: string) {
  if (p === "Urgent") return <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 tracking-wider">URGENT</span>
  return null
}

// ── Gmail badge ───────────────────────────────────────────────────────────────
function GmailBadge({ size = "md" }: { size?: "sm" | "md" }) {
  const dim = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
  const icon = size === "sm" ? "w-2 h-2" : "w-2.5 h-2.5"
  return (
    <div className={`absolute -bottom-0.5 -right-0.5 ${dim} rounded-full bg-white border border-[#D4C5B0] flex items-center justify-center shadow-sm`}>
      <svg viewBox="0 0 24 24" className={icon} fill="none">
        <path d="M22 6L12 13 2 6" stroke="#EA4335" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        <rect x="2" y="4" width="20" height="16" rx="2" stroke="#4285F4" strokeWidth="2" fill="none"/>
      </svg>
    </div>
  )
}

const METRICS = [
  { label: "Team Profit YTD",   value: "$14,200", sub: "+12.3% from last quarter", icon: TrendingUp, color: "text-green-700",  bg: "bg-green-50",   border: "border-green-200"   },
  { label: "Policy Compliance", value: "94%",      sub: "6 of 98 trips flagged",   icon: ShieldCheck, color: "text-blue-700",  bg: "bg-blue-50",    border: "border-blue-200"    },
  { label: "Active Trips",      value: "12",       sub: "3 pending assignment",    icon: Briefcase,   color: "text-[#3D2814]", bg: "bg-[#FDFAF6]", border: "border-[#D4C5B0]"   },
]

export default function EnterpriseDashboardPage() {
  const router  = useRouter()
  const user    = useUser()
  const { config, bookingQueue, setEnterpriseConfig } = useEnterpriseStore()

  const teamName = config?.teamName || "Enterprise Team"
  const pending   = bookingQueue.filter((r) => r.status === "Pending").length
  const inProgress = bookingQueue.filter((r) => r.status === "In Progress").length

  // Editable policies
  const [editingPolicies, setEditingPolicies] = useState(false)
  const [policyDraft, setPolicyDraft]         = useState(config?.corpPolicies ?? "")

  // New chat modal
  const [showNewChat, setShowNewChat] = useState(false)
  const [chatSearch, setChatSearch]   = useState("")

  function savePolicies() {
    if (config) setEnterpriseConfig({ ...config, corpPolicies: policyDraft })
    setEditingPolicies(false)
  }
  function cancelEditPolicies() {
    setPolicyDraft(config?.corpPolicies ?? "")
    setEditingPolicies(false)
  }

  // User info
  const displayName    = user?.displayName  ?? "Agent"
  const userEmail      = user?.primaryEmail ?? ""
  const userProfileUrl = user?.profileImageUrl ?? null
  const initials       = displayName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()

  // Filter hardcoded chats by search
  const filteredChats = ENTERPRISE_CHATS.filter((c) =>
    c.name.toLowerCase().includes(chatSearch.toLowerCase()) ||
    c.dest.toLowerCase().includes(chatSearch.toLowerCase())
  )

  return (
    <div className="min-h-screen bg-[#F5EFE6] text-[#3D2814] flex">

      {/* ══════════════════════════════
          LEFT SIDEBAR — Past Chats
          ══════════════════════════════ */}
      <aside className="w-72 flex-shrink-0 border-r border-[#D4C5B0] bg-[#FDFAF6] flex flex-col h-screen sticky top-0">
        <div className="p-4 border-b border-[#D4C5B0]">
          <button
            onClick={() => setShowNewChat(true)}
            className="w-full flex items-center justify-center gap-1.5 h-10 rounded border border-[#3D2814] text-[#3D2814] hover:bg-[#3D2814] hover:text-white text-xs font-bold tracking-widest transition-colors"
          >
            <Plus size={13} /> NEW CHAT
          </button>
        </div>

        <div className="px-4 pt-3 pb-2">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8B6347]" />
            <input
              type="text"
              placeholder="Search chats…"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              className="w-full h-8 pl-7 text-xs bg-white border border-[#D4C5B0] rounded px-3 py-2 text-[#3D2814] placeholder:text-[#B09880] outline-none focus:border-[#3D2814] transition-colors"
            />
          </div>
        </div>

        <div className="px-4 pt-1 pb-1">
          <p className="text-[9px] font-bold tracking-widest text-[#8B6347] uppercase">Past Chats</p>
        </div>

        <ScrollArea className="flex-1 px-3 pb-4">
          {filteredChats.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2 text-[#B09880]">
              <MessageSquarePlus size={22} strokeWidth={1.2} />
              <p className="text-xs text-center">No chats found.</p>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              {filteredChats.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => router.push("/chats")}
                  className="w-full text-left rounded border border-[#D4C5B0] bg-white px-3 py-2.5 hover:border-[#3D2814] hover:shadow-sm transition-all group"
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-semibold border", chat.statusCls)}>
                      {chat.status}
                    </span>
                    <ChevronRight size={10} className="text-[#B09880] mt-0.5 group-hover:text-[#3D2814] flex-shrink-0" />
                  </div>
                  <p className="text-xs text-[#3D2814] font-semibold truncate">{chat.name}</p>
                  <p className="text-[10px] text-[#8B6347] truncate">✈ {chat.dest}</p>
                  <p className="text-[9px] text-[#B09880] mt-0.5">{chat.phone}</p>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </aside>

      {/* ══════════════════════════════
          RIGHT — Main Dashboard
          ══════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Navbar */}
        <header className="bg-white border-b border-[#D4C5B0] px-6 h-14 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-[#3D2814] flex items-center justify-center">
              <Plane size={13} className="text-[#F5EFE6]" />
            </div>
            <span className="font-bold text-base tracking-tight text-[#3D2814]">Voyage</span>
            <span className="text-[9px] bg-[#C9A84C] text-[#1A0A00] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ml-2">
              Enterprise
            </span>
          </div>

          <nav className="flex items-center gap-5">
            <button
              onClick={() => router.push("/dashboard")}
              className="text-sm text-[#5C4033] hover:text-[#3D2814] font-medium transition-colors"
            >
              Independent View
            </button>
            <a href="#" className="text-sm text-[#5C4033] hover:text-[#3D2814] font-medium transition-colors">
              Team Settings
            </a>

            {/* User avatar + Gmail badge */}
            <div className="flex items-center gap-2">
              <div className="relative">
                {userProfileUrl ? (
                  <img src={userProfileUrl} alt={displayName} className="w-8 h-8 rounded-full border-2 border-[#D4C5B0] object-cover" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#EDE4D6] border-2 border-[#D4C5B0] flex items-center justify-center text-[10px] font-bold text-[#5C4033]">
                    {initials}
                  </div>
                )}
                <GmailBadge />
              </div>
              <div className="hidden lg:block">
                <p className="text-xs font-medium text-[#3D2814] leading-tight">{displayName}</p>
                {userEmail && <p className="text-[10px] text-[#8B6347] leading-tight">{userEmail}</p>}
              </div>
            </div>

            <a href="/handler/sign-out" className="flex items-center gap-1.5 text-xs text-[#8B6347] hover:text-[#3D2814] transition-colors">
              <LogOut size={12} /> Sign out
            </a>
          </nav>
        </header>

        {/* Team Banner + Editable Policies */}
        <div className="bg-white border-b border-[#D4C5B0] px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[9px] font-bold tracking-widest text-[#8B6347] uppercase">Command Center</p>
              <h1 className="text-xl font-bold text-[#3D2814] mt-0.5">{teamName}</h1>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-[#8B6347] bg-[#FDFAF6] border border-[#D4C5B0] rounded-lg px-3 py-2">
                <Clock size={12} /><span>Last updated: just now</span>
              </div>
              {pending > 0 && (
                <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 font-semibold">
                  <AlertCircle size={12} />
                  {pending} pending request{pending > 1 ? "s" : ""}
                </div>
              )}
            </div>
          </div>

          {/* Policies */}
          <div className="mt-3 rounded-lg bg-[#FDFAF6] border border-[#EDE4D6] px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[9px] font-bold text-[#8B6347] uppercase tracking-widest">Active Policies</p>
              {!editingPolicies ? (
                <button
                  onClick={() => { setPolicyDraft(config?.corpPolicies ?? ""); setEditingPolicies(true) }}
                  className="flex items-center gap-1 text-[10px] font-semibold text-[#8B6347] hover:text-[#3D2814] transition-colors"
                >
                  <Pencil size={10} /> Edit
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button onClick={savePolicies} className="flex items-center gap-1 text-[10px] font-semibold text-green-700 hover:text-green-800 transition-colors">
                    <Check size={10} /> Save
                  </button>
                  <button onClick={cancelEditPolicies} className="flex items-center gap-1 text-[10px] font-semibold text-red-600 hover:text-red-700 transition-colors">
                    <X size={10} /> Cancel
                  </button>
                </div>
              )}
            </div>
            {editingPolicies ? (
              <textarea
                value={policyDraft}
                onChange={(e) => setPolicyDraft(e.target.value)}
                rows={3}
                autoFocus
                placeholder="Enter corporate travel policies..."
                className="w-full rounded border border-[#D4C5B0] bg-white px-3 py-2 text-xs text-[#3D2814] placeholder:text-[#B09880] outline-none focus:border-[#3D2814] focus:ring-2 focus:ring-[#3D2814]/10 transition-all resize-none leading-relaxed"
              />
            ) : (
              <p className="text-xs text-[#5C4033] whitespace-pre-wrap leading-relaxed">
                {config?.corpPolicies || "No policies defined yet. Click Edit to add corporate travel guidelines."}
              </p>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6 space-y-6">

          {/* Metrics */}
          <div className="grid grid-cols-3 gap-4">
            {METRICS.map((m) => (
              <div key={m.label} className={cn("rounded-xl border p-5 bg-white", m.border)}>
                <div className="flex items-center gap-2 mb-3">
                  <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center", m.bg)}>
                    <m.icon size={16} className={m.color} />
                  </div>
                  <p className="text-[9px] font-bold text-[#8B6347] uppercase tracking-widest">{m.label}</p>
                </div>
                <p className={cn("text-3xl font-bold", m.color)}>{m.value}</p>
                <p className="text-[10px] text-[#8B6347] mt-1">{m.sub}</p>
              </div>
            ))}
          </div>

          {/* Agent Performance Chart */}
          <AgentPerformanceChart members={config?.members ?? []} />

          {/* Booking Queue */}
          <div className="bg-white rounded-xl border border-[#D4C5B0] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EDE4D6] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#3D2814]">Shared Booking Queue</h2>
                <p className="text-[10px] text-[#8B6347] mt-0.5">
                  {bookingQueue.length} total · {pending} pending · {inProgress} in progress
                </p>
              </div>
              <span className="text-[9px] text-[#B09880]">Click a request to open chat</span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F5EFE6] border-b border-[#D4C5B0]">
                  {["Employee", "Trip", "Priority", "Status", "Submitted", ""].map((h) => (
                    <th key={h} className="px-5 py-2.5 text-left text-[9px] font-bold text-[#8B6347] uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookingQueue.map((req) => {
                  const badge = queueBadge(req.status, req.assignedTo)
                  return (
                    <tr
                      key={req.id}
                      onClick={() => router.push(`/enterprise/chat/${req.id}`)}
                      className="border-b border-[#F5EFE6] hover:bg-[#FDFAF6] cursor-pointer transition-colors group"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[#EDE4D6] flex items-center justify-center flex-shrink-0">
                            <User size={12} className="text-[#8B6347]" />
                          </div>
                          <span className="font-semibold text-[#3D2814]">{req.employee}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#5C4033]">{req.trip}</td>
                      <td className="px-5 py-3">{priorityBadge(req.priority)}</td>
                      <td className="px-5 py-3">
                        <span className={cn("text-[9px] font-semibold px-2 py-1 rounded border", badge.cls)}>{badge.label}</span>
                      </td>
                      <td className="px-5 py-3 text-[#8B6347]">
                        {new Date(req.submittedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                      </td>
                      <td className="px-5 py-3">
                        <ChevronRight size={13} className="text-[#B09880] group-hover:text-[#3D2814] transition-colors" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Team Members with Gmail badges */}
          {config?.members && config.members.length > 0 && (
            <div className="bg-white rounded-xl border border-[#D4C5B0] p-5">
              <h2 className="text-sm font-bold text-[#3D2814] mb-3">Team Members</h2>
              <div className="flex flex-wrap gap-3">
                {/* Admin (current user) */}
                <div className="flex items-center gap-2 rounded-lg bg-[#FDFAF6] border border-[#D4C5B0] px-3 py-2">
                  <div className="relative">
                    {userProfileUrl ? (
                      <img src={userProfileUrl} alt={displayName} className="w-7 h-7 rounded-full object-cover" />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-[#EDE4D6] flex items-center justify-center text-[9px] font-bold text-[#5C4033]">{initials}</div>
                    )}
                    <GmailBadge size="sm" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#3D2814]">{displayName}</p>
                    <p className="text-[9px] text-[#C9A84C] font-semibold">Admin</p>
                  </div>
                </div>
                {/* Invited members */}
                {config.members.map((member) => (
                  <div key={member} className="flex items-center gap-2 rounded-lg bg-[#FDFAF6] border border-[#D4C5B0] px-3 py-2">
                    <div className="relative">
                      <div className="w-7 h-7 rounded-full bg-[#EDE4D6] flex items-center justify-center text-[9px] font-bold text-[#5C4033]">
                        {member.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                      </div>
                      <GmailBadge size="sm" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#3D2814]">{member}</p>
                      <p className="text-[9px] text-[#8B6347]">Agent</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer stats */}
          <div className="flex items-center justify-between rounded-xl bg-white border border-[#D4C5B0] px-5 py-4">
            <div className="flex items-center gap-6">
              {[
                { label: "Total Requests", value: bookingQueue.length },
                { label: "Pending",        value: pending },
                { label: "In Progress",    value: inProgress },
                { label: "Completed",      value: bookingQueue.filter((r) => r.status === "Completed").length },
              ].map((s) => (
                <div key={s.label} className="text-center">
                  <p className="text-[9px] text-[#8B6347] uppercase tracking-widest">{s.label}</p>
                  <p className="text-lg font-bold text-[#3D2814]">{s.value}</p>
                </div>
              ))}
            </div>
            <button
              onClick={() => router.push("/enterprise/setup")}
              className="flex items-center gap-1.5 text-[10px] font-bold text-[#8B6347] hover:text-[#3D2814] uppercase tracking-widest transition-colors"
            >
              Edit Team Settings <ArrowRight size={10} />
            </button>
          </div>

        </div>
      </div>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onCreated={() => { setShowNewChat(false); router.push("/chats") }}
        />
      )}
    </div>
  )
}
