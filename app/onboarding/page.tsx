"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { useEnterpriseStore } from "@/store/enterprise-store"
import { Plane, Users, User, ArrowRight, Sparkles } from "lucide-react"

export default function OnboardingPage() {
  const router = useRouter()
  const setAgentMode = useEnterpriseStore((s) => s.setAgentMode)
  const [hoveredCard, setHoveredCard] = useState<string | null>(null)

  function handleSelect(mode: "independent" | "enterprise") {
    setAgentMode(mode)
    if (mode === "independent") {
      router.push("/dashboard")
    } else {
      router.push("/enterprise/setup")
    }
  }

  return (
    <div className="min-h-screen bg-[#F5EFE6] flex flex-col items-center justify-center relative overflow-hidden">
      {/* Subtle background pattern */}
      <div className="absolute inset-0 opacity-[0.03]" style={{
        backgroundImage: `radial-gradient(circle at 1px 1px, #3D2814 1px, transparent 0)`,
        backgroundSize: "40px 40px",
      }} />

      {/* Logo */}
      <div className="relative z-10 flex items-center gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-[#3D2814] flex items-center justify-center shadow-lg shadow-[#3D2814]/20">
          <Plane size={18} className="text-[#F5EFE6]" />
        </div>
        <span className="text-2xl font-bold tracking-tight text-[#3D2814]">Voyage</span>
      </div>

      {/* Subtitle */}
      <p className="relative z-10 text-sm text-[#8B6347] mb-1">AI Copilot for Travel Agents</p>
      <p className="relative z-10 text-[11px] text-[#B09880] mb-10 max-w-md text-center">
        Choose how you work. You can always change this later from your settings.
      </p>

      {/* Cards */}
      <div className="relative z-10 flex gap-6 max-w-3xl w-full px-6">
        {/* Independent Agent */}
        <button
          onClick={() => handleSelect("independent")}
          onMouseEnter={() => setHoveredCard("independent")}
          onMouseLeave={() => setHoveredCard(null)}
          className="flex-1 group relative rounded-2xl border-2 border-[#D4C5B0] bg-white p-8 text-left transition-all duration-300 hover:border-[#3D2814] hover:shadow-xl hover:shadow-[#3D2814]/10 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-[#3D2814]/30"
        >
          <div className="w-14 h-14 rounded-xl bg-[#F5EFE6] border border-[#EDE4D6] flex items-center justify-center mb-5 group-hover:bg-[#EDE4D6] transition-colors">
            <User size={24} className="text-[#8B6347] group-hover:text-[#3D2814] transition-colors" />
          </div>

          <h2 className="text-lg font-bold text-[#3D2814] mb-2">Independent Agent</h2>
          <p className="text-sm text-[#8B6347] leading-relaxed mb-6">
            Work solo with full control over your bookings, clients, and itineraries. Perfect for freelance agents and small businesses.
          </p>

          <ul className="space-y-2 mb-8">
            {["Personal dashboard & analytics", "Direct client management", "Full booking autonomy"].map((item) => (
              <li key={item} className="flex items-center gap-2 text-xs text-[#5C4033]">
                <span className="w-1 h-1 rounded-full bg-[#C9A84C]" />
                {item}
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2 text-xs font-bold text-[#8B6347] group-hover:text-[#3D2814] transition-colors uppercase tracking-widest">
            Get Started
            <ArrowRight size={12} className={`transition-transform duration-300 ${hoveredCard === "independent" ? "translate-x-1" : ""}`} />
          </div>
        </button>

        {/* Enterprise Team */}
        <button
          onClick={() => handleSelect("enterprise")}
          onMouseEnter={() => setHoveredCard("enterprise")}
          onMouseLeave={() => setHoveredCard(null)}
          className="flex-1 group relative rounded-2xl border-2 border-[#C9A84C]/40 bg-white p-8 text-left transition-all duration-300 hover:border-[#C9A84C] hover:shadow-xl hover:shadow-[#C9A84C]/15 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/30"
        >
          {/* Recommended badge */}
          <div className="absolute -top-3 right-6 flex items-center gap-1 bg-[#C9A84C] text-[#1A0A00] text-[9px] font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-md">
            <Sparkles size={10} />
            Recommended
          </div>

          <div className="w-14 h-14 rounded-xl bg-[#C9A84C]/10 border border-[#C9A84C]/20 flex items-center justify-center mb-5 group-hover:bg-[#C9A84C]/20 transition-colors">
            <Users size={24} className="text-[#C9A84C] group-hover:text-[#B8972F] transition-colors" />
          </div>

          <h2 className="text-lg font-bold text-[#3D2814] mb-2">Enterprise Team</h2>
          <p className="text-sm text-[#8B6347] leading-relaxed mb-6">
            Collaborate with your team on shared bookings, enforce corporate policies, and track team performance in real-time.
          </p>

          <ul className="space-y-2 mb-8">
            {["Shared booking queue & handoffs", "Corporate policy enforcement", "Team metrics & compliance"].map((item) => (
              <li key={item} className="flex items-center gap-2 text-xs text-[#5C4033]">
                <span className="w-1 h-1 rounded-full bg-[#C9A84C]" />
                {item}
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2 text-xs font-bold text-[#C9A84C] group-hover:text-[#B8972F] transition-colors uppercase tracking-widest">
            Set Up Team
            <ArrowRight size={12} className={`transition-transform duration-300 ${hoveredCard === "enterprise" ? "translate-x-1" : ""}`} />
          </div>
        </button>
      </div>

      {/* Footer */}
      <p className="relative z-10 text-[10px] text-[#B09880] mt-10">
        By continuing, you agree to our Terms of Service and Privacy Policy
      </p>
    </div>
  )
}
