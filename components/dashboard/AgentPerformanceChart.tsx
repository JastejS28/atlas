"use client"

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js"
import { Line } from "react-chartjs-2"

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
)

// ── Mock data for each agent ──────────────────────────────────────────────────
const MONTHS = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"]

const AGENT_DATA: Record<string, {
  color: string
  successfulTrips: number[]
  revenue: number[]
}> = {
  "You (Admin)": {
    color: "#C9A84C",
    successfulTrips: [12, 15, 11, 18, 22, 19],
    revenue:         [48, 62, 44, 71, 88, 76],
  },
  Mike: {
    color: "#3B82F6",
    successfulTrips: [8, 10, 14, 12, 16, 20],
    revenue:         [32, 41, 56, 48, 65, 81],
  },
  Sarah: {
    color: "#10B981",
    successfulTrips: [10, 8, 12, 15, 13, 17],
    revenue:         [40, 33, 49, 61, 52, 68],
  },
  Alex: {
    color: "#8B5CF6",
    successfulTrips: [6, 9, 7, 11, 14, 12],
    revenue:         [24, 37, 28, 44, 57, 49],
  },
  Priya: {
    color: "#F43F5E",
    successfulTrips: [9, 13, 10, 8, 15, 18],
    revenue:         [36, 52, 41, 33, 60, 72],
  },
}

interface Props {
  /** Names of team members (from enterprise config) + always include "You (Admin)" */
  members: string[]
}

export function AgentPerformanceChart({ members }: Props) {
  // Always show the admin + whatever members are registered
  const agentNames = ["You (Admin)", ...members].filter(
    (name) => AGENT_DATA[name]
  )

  // ── Trips Chart ───────────────────────────────────────────────────────────
  const tripsData = {
    labels: MONTHS,
    datasets: agentNames.map((name) => ({
      label: name,
      data: AGENT_DATA[name].successfulTrips,
      borderColor: AGENT_DATA[name].color,
      backgroundColor: `${AGENT_DATA[name].color}18`,
      borderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: AGENT_DATA[name].color,
      tension: 0.4,
      fill: false,
    })),
  }

  // ── Revenue Chart ─────────────────────────────────────────────────────────
  const revenueData = {
    labels: MONTHS,
    datasets: agentNames.map((name) => ({
      label: name,
      data: AGENT_DATA[name].revenue,
      borderColor: AGENT_DATA[name].color,
      backgroundColor: `${AGENT_DATA[name].color}18`,
      borderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: AGENT_DATA[name].color,
      tension: 0.4,
      fill: true,
    })),
  }

  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top" as const,
        labels: {
          font: { size: 10, family: "var(--font-geist-sans)" },
          color: "#8B6347",
          usePointStyle: true,
          pointStyleWidth: 8,
          padding: 16,
        },
      },
      tooltip: {
        backgroundColor: "#1A0A00",
        titleColor: "#F5EFE6",
        bodyColor: "#C9A84C",
        borderColor: "#3D2814",
        borderWidth: 1,
        padding: 10,
        titleFont: { size: 11, family: "var(--font-geist-sans)" },
        bodyFont: { size: 11, family: "var(--font-geist-sans)" },
      },
    },
    scales: {
      x: {
        grid: { color: "#F5EFE6", lineWidth: 1 },
        ticks: {
          font: { size: 10, family: "var(--font-geist-sans)" },
          color: "#8B6347",
        },
        border: { color: "#D4C5B0" },
      },
      y: {
        grid: { color: "#F5EFE6", lineWidth: 1 },
        ticks: {
          font: { size: 10, family: "var(--font-geist-sans)" },
          color: "#8B6347",
        },
        border: { color: "#D4C5B0" },
      },
    },
    interaction: { mode: "index" as const, intersect: false },
  }

  return (
    <div className="bg-white rounded-xl border border-[#D4C5B0] p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-bold text-[#3D2814]">Agent Performance</h2>
          <p className="text-[10px] text-[#8B6347] mt-0.5">Last 6 months · {agentNames.length} agent{agentNames.length > 1 ? "s" : ""}</p>
        </div>
        <span className="text-[9px] bg-[#F5EFE6] border border-[#D4C5B0] text-[#8B6347] font-semibold px-2 py-1 rounded-full">
          Live
        </span>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Successful Trips */}
        <div>
          <p className="text-[9px] font-bold text-[#8B6347] uppercase tracking-widest mb-3">Successful Trips</p>
          <div style={{ height: 200 }}>
            <Line
              data={tripsData}
              options={{
                ...commonOptions,
                plugins: {
                  ...commonOptions.plugins,
                  tooltip: {
                    ...commonOptions.plugins.tooltip,
                    callbacks: {
                      label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y} trips`,
                    },
                  },
                },
                scales: {
                  ...commonOptions.scales,
                  y: {
                    ...commonOptions.scales.y,
                    title: {
                      display: true,
                      text: "Trips",
                      font: { size: 9 },
                      color: "#B09880",
                    },
                  },
                },
              }}
            />
          </div>
        </div>

        {/* Revenue */}
        <div>
          <p className="text-[9px] font-bold text-[#8B6347] uppercase tracking-widest mb-3">Revenue (₹ thousands)</p>
          <div style={{ height: 200 }}>
            <Line
              data={revenueData}
              options={{
                ...commonOptions,
                plugins: {
                  ...commonOptions.plugins,
                  tooltip: {
                    ...commonOptions.plugins.tooltip,
                    callbacks: {
                      label: (ctx) => ` ${ctx.dataset.label}: ₹${ctx.parsed.y}K`,
                    },
                  },
                },
                scales: {
                  ...commonOptions.scales,
                  y: {
                    ...commonOptions.scales.y,
                    title: {
                      display: true,
                      text: "Revenue (₹K)",
                      font: { size: 9 },
                      color: "#B09880",
                    },
                  },
                },
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
