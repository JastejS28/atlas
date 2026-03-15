"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useEnterpriseStore } from "@/store/enterprise-store"
import {
  Plane,
  ArrowRight,
  ArrowLeft,
  Building2,
  Shield,
  UserPlus,
  Check,
  X,
} from "lucide-react"

const STEPS = [
  { title: "Team Name", description: "What's your team or organization called?", icon: Building2 },
  { title: "Corporate Policies", description: "Define spending limits and travel guidelines.", icon: Shield },
  { title: "Invite Members", description: "Add team members by name or email.", icon: UserPlus },
]

export default function EnterpriseSetupPage() {
  const router = useRouter()
  const setEnterpriseConfig = useEnterpriseStore((s) => s.setEnterpriseConfig)

  const [step, setStep] = useState(0)
  const [teamName, setTeamName] = useState("")
  const [corpPolicies, setCorpPolicies] = useState("")
  const [memberInput, setMemberInput] = useState("")
  const [members, setMembers] = useState<string[]>([])

  function addMember() {
    const name = memberInput.trim()
    if (name && !members.includes(name)) {
      setMembers((prev) => [...prev, name])
      setMemberInput("")
    }
  }

  function removeMember(name: string) {
    setMembers((prev) => prev.filter((m) => m !== name))
  }

  function handleSubmit() {
    setEnterpriseConfig({ teamName, corpPolicies, members })
    router.push("/enterprise/dashboard")
  }

  const canProceed =
    step === 0 ? teamName.trim().length > 0 :
    step === 1 ? true :
    true

  const StepIcon = STEPS[step].icon

  return (
    <div className="min-h-screen bg-[#F5EFE6] flex flex-col">
      {/* Navbar */}
      <header className="bg-white border-b border-[#D4C5B0] px-6 h-14 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-[#3D2814] flex items-center justify-center">
            <Plane size={13} className="text-[#F5EFE6]" />
          </div>
          <span className="font-bold text-base tracking-tight text-[#3D2814]">Voyage</span>
          <span className="text-[9px] bg-[#C9A84C] text-[#1A0A00] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ml-2">
            Enterprise Setup
          </span>
        </div>
        <button
          onClick={() => router.push("/onboarding")}
          className="text-xs text-[#8B6347] hover:text-[#3D2814] transition-colors"
        >
          ← Back to selection
        </button>
      </header>

      {/* Main */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg">
          {/* Progress */}
          <div className="flex items-center gap-2 mb-8">
            {STEPS.map((s, i) => (
              <div key={i} className="flex items-center gap-2 flex-1">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  i < step
                    ? "bg-[#3D2814] text-[#F5EFE6]"
                    : i === step
                      ? "bg-[#C9A84C] text-[#1A0A00]"
                      : "bg-[#EDE4D6] text-[#B09880]"
                }`}>
                  {i < step ? <Check size={12} /> : i + 1}
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`flex-1 h-0.5 rounded-full transition-colors ${
                    i < step ? "bg-[#3D2814]" : "bg-[#D4C5B0]"
                  }`} />
                )}
              </div>
            ))}
          </div>

          {/* Card */}
          <div className="bg-white rounded-2xl border border-[#D4C5B0] shadow-lg shadow-[#3D2814]/5 overflow-hidden">
            {/* Header */}
            <div className="px-8 pt-8 pb-4">
              <div className="w-12 h-12 rounded-xl bg-[#F5EFE6] border border-[#EDE4D6] flex items-center justify-center mb-4">
                <StepIcon size={22} className="text-[#8B6347]" />
              </div>
              <h2 className="text-lg font-bold text-[#3D2814]">{STEPS[step].title}</h2>
              <p className="text-sm text-[#8B6347] mt-1">{STEPS[step].description}</p>
            </div>

            {/* Content */}
            <div className="px-8 pb-8">
              {step === 0 && (
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#8B6347] uppercase tracking-widest">
                    Team / Organization Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TechCorp Travel Desk"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    autoFocus
                    className="w-full rounded-lg border border-[#D4C5B0] bg-[#FDFAF6] px-4 py-3 text-sm text-[#3D2814] placeholder:text-[#B09880] outline-none focus:border-[#3D2814] focus:ring-2 focus:ring-[#3D2814]/10 transition-all"
                  />
                </div>
              )}

              {step === 1 && (
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#8B6347] uppercase tracking-widest">
                    Corporate Travel Policies
                  </label>
                  <textarea
                    placeholder={"e.g.\n• Max hotel rate: $200/night\n• Economy class for domestic flights\n• Pre-approved vendors only\n• Max trip duration: 10 days"}
                    value={corpPolicies}
                    onChange={(e) => setCorpPolicies(e.target.value)}
                    rows={6}
                    autoFocus
                    className="w-full rounded-lg border border-[#D4C5B0] bg-[#FDFAF6] px-4 py-3 text-sm text-[#3D2814] placeholder:text-[#B09880] outline-none focus:border-[#3D2814] focus:ring-2 focus:ring-[#3D2814]/10 transition-all resize-none leading-relaxed"
                  />
                  <p className="text-[10px] text-[#B09880]">
                    These policies will be displayed to agents handling corporate bookings.
                  </p>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-[#8B6347] uppercase tracking-widest">
                      Add Team Members
                    </label>
                    <div className="flex gap-2 mt-2">
                      <input
                        type="text"
                        placeholder="Name or email"
                        value={memberInput}
                        onChange={(e) => setMemberInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addMember())}
                        autoFocus
                        className="flex-1 rounded-lg border border-[#D4C5B0] bg-[#FDFAF6] px-4 py-2.5 text-sm text-[#3D2814] placeholder:text-[#B09880] outline-none focus:border-[#3D2814] focus:ring-2 focus:ring-[#3D2814]/10 transition-all"
                      />
                      <button
                        onClick={addMember}
                        disabled={!memberInput.trim()}
                        className="px-4 py-2.5 rounded-lg bg-[#3D2814] text-[#F5EFE6] text-sm font-semibold hover:bg-[#5C4033] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {members.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold text-[#8B6347] uppercase tracking-widest">
                        {members.length} Member{members.length > 1 ? "s" : ""} Added
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {members.map((m) => (
                          <span
                            key={m}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5EFE6] border border-[#D4C5B0] px-3 py-1.5 text-xs text-[#3D2814] font-medium"
                          >
                            {m}
                            <button
                              onClick={() => removeMember(m)}
                              className="text-[#B09880] hover:text-red-600 transition-colors"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {members.length === 0 && (
                    <p className="text-[10px] text-[#B09880] italic">
                      No members added yet. You can skip this and invite members later.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="px-8 pb-8 flex items-center justify-between">
              <button
                onClick={() => step > 0 ? setStep(step - 1) : router.push("/onboarding")}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#8B6347] hover:text-[#3D2814] transition-colors"
              >
                <ArrowLeft size={12} />
                {step > 0 ? "Previous" : "Back"}
              </button>

              {step < STEPS.length - 1 ? (
                <button
                  onClick={() => setStep(step + 1)}
                  disabled={!canProceed}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#3D2814] text-[#F5EFE6] text-sm font-bold hover:bg-[#5C4033] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Continue
                  <ArrowRight size={13} />
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#C9A84C] text-[#1A0A00] text-sm font-bold hover:bg-[#E0C060] transition-colors shadow-md shadow-[#C9A84C]/20"
                >
                  Launch Dashboard
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
