"use client"

import { useMemo, useState } from "react"
import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js"
import { Doughnut, Line } from "react-chartjs-2"
import { cn } from "@/lib/utils"

ChartJS.register(
  ArcElement,
  CategoryScale,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  Legend,
  Filler
)

type BookingInput = {
  booking_status: string
  total_booking_amount: string | number
  created_at: string
}

type Props = {
  bookings: BookingInput[]
}

const TIME_RANGES = [
  { id: "7d", label: "7 Days", days: 7 },
  { id: "30d", label: "30 Days", days: 30 },
  { id: "90d", label: "90 Days", days: 90 },
] as const

function amountToNumber(v: string | number): number {
  return typeof v === "number" ? v : Number.parseFloat(v) || 0
}

export function BookingStatsCharts({ bookings }: Props) {
  const [rangeId, setRangeId] = useState<(typeof TIME_RANGES)[number]["id"]>("30d")

  const activeRange = TIME_RANGES.find((r) => r.id === rangeId) ?? TIME_RANGES[1]

  const now = new Date()
  const filtered = useMemo(() => {
    const threshold = new Date(now)
    threshold.setDate(now.getDate() - activeRange.days)
    return bookings.filter((b) => {
      const d = new Date(b.created_at)
      return !Number.isNaN(d.getTime()) && d >= threshold
    })
  }, [activeRange.days, bookings, now])

  const statusMap = useMemo(() => {
    const map = { confirmed: 0, cancelled: 0, pending: 0 }
    for (const b of filtered) {
      const s = (b.booking_status || "").toLowerCase()
      if (s === "confirmed") map.confirmed += 1
      else if (s === "cancelled") map.cancelled += 1
      else map.pending += 1
    }
    return map
  }, [filtered])

  const lineSeries = useMemo(() => {
    const labels: string[] = []
    const points: number[] = []

    for (let i = activeRange.days - 1; i >= 0; i -= 1) {
      const d = new Date(now)
      d.setDate(now.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      labels.push(d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }))

      const dayRevenue = filtered
        .filter((b) => b.created_at.slice(0, 10) === key)
        .reduce((sum, b) => sum + amountToNumber(b.total_booking_amount), 0)

      points.push(dayRevenue)
    }

    return { labels, points }
  }, [activeRange.days, filtered, now])

  const doughnutData = {
    labels: ["Confirmed", "Cancelled", "Pending"],
    datasets: [
      {
        data: [statusMap.confirmed, statusMap.cancelled, statusMap.pending],
        backgroundColor: ["#22C55E", "#EF4444", "#C9A84C"],
        borderColor: ["#FFFFFF", "#FFFFFF", "#FFFFFF"],
        borderWidth: 2,
      },
    ],
  }

  const lineData = {
    labels: lineSeries.labels,
    datasets: [
      {
        label: "Revenue",
        data: lineSeries.points,
        borderColor: "#3D2814",
        backgroundColor: "rgba(61, 40, 20, 0.15)",
        fill: true,
        tension: 0.35,
        pointRadius: 0,
      },
    ],
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="bg-white border border-[#D4C5B0] rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[10px] font-bold tracking-widest text-[#3D2814] uppercase">Booking Status Split</h3>
          <span className="text-[10px] text-[#8B6347]">{filtered.length} total</span>
        </div>
        <div className="h-56">
          <Doughnut
            data={doughnutData}
            options={{
              maintainAspectRatio: false,
              cutout: "68%",
              plugins: {
                legend: {
                  position: "bottom",
                  labels: { boxWidth: 10, color: "#5C4033", font: { size: 11 } },
                },
              },
            }}
          />
        </div>
      </section>

      <section className="bg-white border border-[#D4C5B0] rounded-xl p-5">
        <div className="flex items-center justify-between mb-3 gap-3">
          <h3 className="text-[10px] font-bold tracking-widest text-[#3D2814] uppercase">Revenue Trend</h3>
          <div className="flex items-center gap-1">
            {TIME_RANGES.map((range) => (
              <button
                key={range.id}
                onClick={() => setRangeId(range.id)}
                className={cn(
                  "text-[10px] px-2.5 py-1 rounded-full border transition-colors",
                  range.id === rangeId
                    ? "border-[#3D2814] bg-[#3D2814] text-white"
                    : "border-[#D4C5B0] bg-[#FDFAF6] text-[#8B6347] hover:text-[#3D2814]"
                )}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>
        <div className="h-56">
          <Line
            data={lineData}
            options={{
              maintainAspectRatio: false,
              plugins: {
                legend: { display: false },
              },
              scales: {
                x: {
                  grid: { display: false },
                  ticks: { color: "#8B6347", maxTicksLimit: 6, font: { size: 10 } },
                },
                y: {
                  grid: { color: "#EDE4D6" },
                  ticks: {
                    color: "#8B6347",
                    font: { size: 10 },
                    callback: (value) => `INR ${Number(value).toLocaleString("en-IN")}`,
                  },
                },
              },
            }}
          />
        </div>
      </section>
    </div>
  )
}
