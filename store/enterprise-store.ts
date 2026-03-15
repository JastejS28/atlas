"use client"

import { create } from "zustand"
import { persist, createJSONStorage } from "zustand/middleware"
import { immer } from "zustand/middleware/immer"

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BookingRequest {
  id: string
  employee: string
  trip: string
  status: "Pending" | "In Progress" | "Completed"
  assignedTo: string | null
  priority: "Normal" | "Urgent"
  submittedAt: string
}

export interface EnterpriseConfig {
  teamName: string
  corpPolicies: string
  members: string[]
}

// ─── Initial Queue ────────────────────────────────────────────────────────────

export const INITIAL_QUEUE: BookingRequest[] = [
  {
    id: "req_1",
    employee: "John Doe (TechCorp)",
    trip: "NYC → London, 5 nights",
    status: "Pending",
    assignedTo: null,
    priority: "Urgent",
    submittedAt: "2026-03-14T09:30:00Z",
  },
  {
    id: "req_2",
    employee: "Sarah Lee (TechCorp)",
    trip: "Mumbai → Singapore, 3 nights",
    status: "In Progress",
    assignedTo: "Mike",
    priority: "Normal",
    submittedAt: "2026-03-13T14:15:00Z",
  },
  {
    id: "req_3",
    employee: "Priya Sharma (TechCorp)",
    trip: "Delhi → Dubai, 4 nights",
    status: "Pending",
    assignedTo: null,
    priority: "Normal",
    submittedAt: "2026-03-14T11:00:00Z",
  },
  {
    id: "req_4",
    employee: "Ravi Patel (TechCorp)",
    trip: "Bangalore → Tokyo, 6 nights",
    status: "Pending",
    assignedTo: null,
    priority: "Urgent",
    submittedAt: "2026-03-14T08:00:00Z",
  },
  {
    id: "req_5",
    employee: "Emily Chen (TechCorp)",
    trip: "San Francisco → Paris, 7 nights",
    status: "Completed",
    assignedTo: "Sarah",
    priority: "Normal",
    submittedAt: "2026-03-10T10:00:00Z",
  },
]

// ─── Store ────────────────────────────────────────────────────────────────────

interface EnterpriseStore {
  agentMode: "independent" | "enterprise" | null
  config: EnterpriseConfig | null
  bookingQueue: BookingRequest[]

  // actions
  setAgentMode: (mode: "independent" | "enterprise") => void
  setEnterpriseConfig: (config: EnterpriseConfig) => void
  claimRequest: (requestId: string, agentName: string) => void
  transferRequest: (requestId: string, toAgent: string) => void
  resetEnterprise: () => void
}

export const useEnterpriseStore = create<EnterpriseStore>()(
  persist(
    immer((set) => ({
      agentMode: null,
      config: null,
      bookingQueue: INITIAL_QUEUE,

      setAgentMode: (mode) =>
        set((s) => {
          s.agentMode = mode
        }),

      setEnterpriseConfig: (config) =>
        set((s) => {
          s.config = config
        }),

      claimRequest: (requestId, agentName) =>
        set((s) => {
          const req = s.bookingQueue.find((r) => r.id === requestId)
          if (req) {
            req.assignedTo = agentName
            req.status = "In Progress"
          }
        }),

      transferRequest: (requestId, toAgent) =>
        set((s) => {
          const req = s.bookingQueue.find((r) => r.id === requestId)
          if (req) {
            req.assignedTo = toAgent
          }
        }),

      resetEnterprise: () =>
        set((s) => {
          s.agentMode = null
          s.config = null
          s.bookingQueue = INITIAL_QUEUE
        }),
    })),
    {
      name: "voyage-enterprise-store",
      storage: createJSONStorage(() => localStorage),
    }
  )
)
