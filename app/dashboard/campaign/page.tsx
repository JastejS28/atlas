"use client"

import { useEffect, useMemo, useState } from "react"
import { useUser } from "@stackframe/stack"
import { Loader2, Megaphone, Send, Sparkles, Tags, Plane, LogOut } from "lucide-react"
import toast from "react-hot-toast"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const HARDCODED_TELEGRAM_IDS = [5522080588, 1709083854]

type CampaignTemplate = {
  id: string
  title: string
  tag: string
  audienceLabel: string
  baseMessage: string
  palette: string
}

const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    id: "festive",
    title: "Festive Discount Push",
    tag: "Seasonal",
    audienceLabel: "Family + Repeat Guests",
    baseMessage:
      "Festive flash offer is live. Get limited-period hotel upgrades and value bundles for your next holiday.",
    palette: "from-[#FCEFD6] to-[#F7D9A7]",
  },
  {
    id: "summer",
    title: "Summer Escape Offers",
    tag: "Leisure",
    audienceLabel: "Beach + Honeymoon Travelers",
    baseMessage:
      "Summer escapes are now open with curated properties, breakfast inclusions, and private transfer options.",
    palette: "from-[#E8F6FF] to-[#BFE6FF]",
  },
  {
    id: "last-minute",
    title: "Last-Minute Price Drop",
    tag: "Urgent",
    audienceLabel: "On-Hold + Price Sensitive",
    baseMessage:
      "Last-minute inventory unlocked with special rates for select destinations. Confirm quickly before slots close.",
    palette: "from-[#FDEBEC] to-[#F9C5CB]",
  },
]

const AUDIENCE_SEGMENTS = [
  { label: "Festive Travelers", count: 36 },
  { label: "Budget Explorers", count: 52 },
  { label: "Luxury Seekers", count: 18 },
  { label: "Family Groups", count: 41 },
  { label: "Last-Minute Enquiries", count: 27 },
  { label: "International Trip Interest", count: 15 },
]

function GmailBadge() {
  return (
    <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-[#D4C5B0] flex items-center justify-center shadow-sm">
      <svg viewBox="0 0 24 24" className="w-2.5 h-2.5" fill="none">
        <path d="M22 6L12 13 2 6" stroke="#EA4335" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        <rect x="2" y="4" width="20" height="16" rx="2" stroke="#4285F4" strokeWidth="2" fill="none"/>
      </svg>
    </div>
  )
}

export default function CampaignPage() {
  const user = useUser()
  const [selectedTemplateId, setSelectedTemplateId] = useState(CAMPAIGN_TEMPLATES[0].id)
  const [customMessage, setCustomMessage] = useState("")
  const [sending, setSending] = useState(false)

  const displayName = user?.displayName ?? "Agent"
  const userEmail = user?.primaryEmail ?? ""
  const userProfileUrl = user?.profileImageUrl ?? null
  const initials = displayName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()

  const selectedTemplate = useMemo(
    () => CAMPAIGN_TEMPLATES.find((template) => template.id === selectedTemplateId) ?? CAMPAIGN_TEMPLATES[0],
    [selectedTemplateId]
  )

  const composedPrompt = useMemo(() => {
    const custom = customMessage.trim()
    if (!custom) return selectedTemplate.baseMessage
    return `${selectedTemplate.baseMessage}\n\nAgent note: ${custom}`
  }, [selectedTemplate.baseMessage, customMessage])

  useEffect(() => {
    try {
      sessionStorage.setItem("atlas_campaign_visited", "1")
    } catch {
      // no-op if storage is unavailable
    }
  }, [])

  async function sendCampaignNotification() {
    if (sending) return
    setSending(true)

    try {
      const res = await fetch("/api/telegram/notify-by-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegram_ids: HARDCODED_TELEGRAM_IDS,
          extra_prompt: composedPrompt,
        }),
      })

      const payload = await res.json().catch(() => null)
      if (!res.ok) {
        const reason = payload?.error ?? "Failed to send campaign notifications"
        toast.error(reason)
        return
      }

      toast.success("Campaign notifications sent")
    } catch (err) {
      console.error("[campaign/send]", err)
      toast.error("Failed to send campaign notifications")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5EFE6] text-[#3D2814]">
      <header className="bg-white border-b border-[#D4C5B0] px-6 h-14 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-[#3D2814] flex items-center justify-center">
            <Plane size={13} className="text-[#F5EFE6]" />
          </div>
          <span className="font-bold text-base tracking-tight text-[#3D2814]">Atlas</span>
        </div>
        <nav className="flex items-center gap-5">
          <a href="/dashboard?from=campaign" className="text-sm text-[#5C4033] hover:text-[#3D2814] font-medium transition-colors">Dashboard</a>
          <a href="#" className="text-sm text-[#5C4033] hover:text-[#3D2814] font-medium transition-colors">Logbox</a>
          <a href="#" className="text-sm text-[#5C4033] hover:text-[#3D2814] font-medium transition-colors">Property Links</a>
          <a href="#" className="text-sm text-[#5C4033] hover:text-[#3D2814] font-medium transition-colors">Contact</a>
          <a href="/dashboard/campaign" className="text-sm text-[#3D2814] font-semibold border-b border-[#3D2814] pb-0.5">Campaign</a>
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

      <div className="px-6 py-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#8B6347] font-semibold">Campaign</p>
            <h1 className="text-2xl font-bold tracking-tight">Notification Studio</h1>
          </div>

          <Button
            onClick={() => void sendCampaignNotification()}
            disabled={sending}
            className="h-10 px-5 bg-[#3D2814] hover:bg-[#5C4033] text-white rounded-none text-xs font-bold tracking-widest"
          >
            {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            {sending ? "SENDING..." : "SEND NOTIFICATION"}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <section className="lg:col-span-2 bg-white border border-[#D4C5B0] rounded p-5">
            <div className="flex items-center gap-2 mb-4">
              <Megaphone size={14} className="text-[#8B6347]" />
              <h2 className="text-[11px] font-bold tracking-widest uppercase">Campaign Concepts</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CAMPAIGN_TEMPLATES.map((template) => {
                const active = template.id === selectedTemplateId
                return (
                  <button
                    key={template.id}
                    onClick={() => setSelectedTemplateId(template.id)}
                    className={cn(
                      "rounded-xl border p-4 text-left transition-all",
                      active
                        ? "border-[#3D2814] shadow-sm"
                        : "border-[#D4C5B0] hover:border-[#8B6347]"
                    )}
                  >
                    <div className={cn("mb-3 h-16 rounded bg-gradient-to-r", template.palette)} />
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#8B6347] font-semibold">{template.tag}</p>
                    <p className="mt-1 text-sm font-semibold text-[#3D2814]">{template.title}</p>
                    <p className="mt-1 text-[11px] text-[#8B6347]">{template.audienceLabel}</p>
                  </button>
                )
              })}
            </div>

            <div className="mt-5 rounded-lg border border-[#D4C5B0] bg-[#FDFAF6] p-4">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles size={14} className="text-[#8B6347]" />
                <p className="text-xs font-semibold text-[#3D2814]">Custom Message from Agent</p>
              </div>
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                rows={4}
                placeholder="Add extra message to personalize this campaign..."
                className="w-full resize-y min-h-24 rounded border border-[#D4C5B0] bg-white px-3 py-2 text-sm text-[#3D2814] outline-none focus:border-[#3D2814]"
              />
              <p className="mt-2 text-[11px] text-[#8B6347]">
                The final message will include selected campaign content plus your custom text.
              </p>
            </div>
          </section>

          <aside className="space-y-4">
            <section className="bg-white border border-[#D4C5B0] rounded p-5">
              <div className="flex items-center gap-2 mb-3">
                <Tags size={14} className="text-[#8B6347]" />
                <h2 className="text-[11px] font-bold tracking-widest uppercase">Audience Divisions</h2>
              </div>
              <div className="space-y-2">
                {AUDIENCE_SEGMENTS.map((segment) => (
                  <div key={segment.label} className="flex items-center justify-between rounded border border-[#EDE4D6] bg-[#FDFAF6] px-3 py-2">
                    <span className="text-[11px] text-[#5C4033]">{segment.label}</span>
                    <span className="text-[10px] font-semibold text-[#3D2814]">{segment.count}</span>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
      </div>

      <footer className="border-t border-[#D4C5B0] bg-white px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between text-[11px] text-[#8B6347]">
          <p>Atlas Campaign Studio</p>
          <p>Broadcast Console · v1.0</p>
        </div>
      </footer>
    </div>
  )
}
