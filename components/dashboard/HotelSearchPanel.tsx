"use client"

import { useState, useEffect, useMemo } from "react"
import {
  Search,
  X,
  ChevronDown,
  Star,
  MapPin,
  Calendar,
  Users,
  CheckSquare,
  Square,
  ArrowUpDown,
  Loader2,
  Hotel,
  Globe,
  Building2,
  Shield,
  WifiOff,
  ChevronRight,
  Check,
} from "lucide-react"
import { cn } from "@/lib/utils"

// ── Types ─────────────────────────────────────────────────────────────────────

interface Country { Code: string; Name: string }

interface City { Code: string; Name: string } // Name = "City, State"

interface TBOHotel {
  HotelCode: string
  HotelName: string
  HotelRating?: number
  Address?: string
  CityName?: string
  Description?: string
  HotelFacilities?: string[]
  ImageUrls?: string[]
  Map?: string
}

interface SearchRoom {
  BookingCode: string
  RoomTypeName?: string
  RoomPromotion?: string
  Refundable?: boolean
  WithTransfers?: boolean
  TotalFare: number
  TotalTax?: number
}

interface SearchHotel {
  HotelCode: string | number
  HotelName?: string
  StarRating?: number
  Currency: string
  MinRate?: number
  Rooms: SearchRoom[]
  // Merged from TBOHotelCodeList for display
  Address?: string
  CityName?: string
  Description?: string
  HotelFacilities?: string[]
  ImageUrls?: string[]
}

type SortKey = "price_asc" | "price_desc" | "star_desc" | "star_asc" | "name_asc"

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "price_asc",  label: "Price: Low → High"  },
  { value: "price_desc", label: "Price: High → Low"  },
  { value: "star_desc",  label: "Stars: 5 → 1"       },
  { value: "star_asc",   label: "Stars: 1 → 5"       },
  { value: "name_asc",   label: "Name: A → Z"        },
]

const STEPS = ["country", "city", "codes", "params", "results"] as const
type Step = (typeof STEPS)[number]

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDate(d: Date) { return d.toISOString().split("T")[0] }

function sortHotels(list: SearchHotel[], key: SortKey) {
  return [...list].sort((a, b) => {
    switch (key) {
      case "price_asc":  return (a.MinRate ?? 0) - (b.MinRate ?? 0)
      case "price_desc": return (b.MinRate ?? 0) - (a.MinRate ?? 0)
      case "star_desc":  return (b.StarRating ?? 0) - (a.StarRating ?? 0)
      case "star_asc":   return (a.StarRating ?? 0) - (b.StarRating ?? 0)
      case "name_asc":   return (a.HotelName ?? "").localeCompare(b.HotelName ?? "")
    }
  })
}

function Stars({ n }: { n?: number | null }) {
  const count = n ?? 0
  if (!count) return null
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} size={11} className={i < count ? "fill-[#C9A84C] text-[#C9A84C]" : "text-[#D4C5B0]"} />
      ))}
    </div>
  )
}

// ── Progress Breadcrumb ───────────────────────────────────────────────────────

const STEP_LABELS: Record<Step, string> = {
  country: "Country",
  city:    "Cities",
  codes:   "Hotels",
  params:  "Details",
  results: "Results",
}

function StepBreadcrumb({ current }: { current: Step }) {
  return (
    <div className="flex items-center gap-1">
      {STEPS.map((s, i) => {
        const isDone    = STEPS.indexOf(current) > i
        const isCurrent = s === current
        return (
          <div key={s} className="flex items-center gap-1">
            <div className={cn(
              "flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-bold transition-colors",
              isDone    ? "bg-[#C9A84C] text-white"   :
              isCurrent ? "bg-[#3D2814] text-white"   :
                          "bg-[#EDE4D6] text-[#B09880]"
            )}>
              {isDone ? <Check size={9} /> : i + 1}
            </div>
            <span className={cn(
              "text-[9px] font-semibold hidden sm:inline",
              isCurrent ? "text-[#3D2814]" : isDone ? "text-[#C9A84C]" : "text-[#B09880]"
            )}>
              {STEP_LABELS[s]}
            </span>
            {i < STEPS.length - 1 && <ChevronRight size={10} className="text-[#D4C5B0]" />}
          </div>
        )
      })}
    </div>
  )
}

// ── Hotel Search Result Card ──────────────────────────────────────────────────

function HotelResultCard({ hotel }: { hotel: SearchHotel }) {
  const [imgIdx, setImgIdx] = useState(0)

  const cheapest     = hotel.Rooms?.length
    ? hotel.Rooms.reduce((m, r) => (r.TotalFare < m.TotalFare ? r : m), hotel.Rooms[0])
    : null
  const images        = hotel.ImageUrls ?? []
  const hasRefundable = hotel.Rooms?.some((r) => r.Refundable)
  const rating        = hotel.StarRating  // merged from HotelRating during enrichment

  function prevImg(e: React.MouseEvent) { e.stopPropagation(); setImgIdx((i) => (i === 0 ? images.length - 1 : i - 1)) }
  function nextImg(e: React.MouseEvent) { e.stopPropagation(); setImgIdx((i) => (i === images.length - 1 ? 0 : i + 1)) }

  return (
    <div className="bg-white rounded-xl border border-[#D4C5B0] overflow-hidden hover:shadow-md hover:border-[#C9A84C] transition-all group cursor-pointer">

      {/* Image carousel */}
      <div className="h-40 bg-gradient-to-br from-[#EDE4D6] to-[#D4C5B0] flex items-center justify-center relative overflow-hidden select-none">
        {images.length > 0 ? (
          <>
            <img
              key={images[imgIdx]}
              src={images[imgIdx]}
              alt={hotel.HotelName ?? "Hotel"}
              className="w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
            />
            {images.length > 1 && (
              <>
                <button onClick={prevImg} className="absolute left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/40 text-white text-xs font-bold flex items-center justify-center hover:bg-black/60">&#8249;</button>
                <button onClick={nextImg} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/40 text-white text-xs font-bold flex items-center justify-center hover:bg-black/60">&#8250;</button>
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-1">
                  {images.slice(0, 6).map((_, i) => (
                    <button key={i} onClick={(e) => { e.stopPropagation(); setImgIdx(i) }} className={cn("w-1.5 h-1.5 rounded-full transition-colors", i === imgIdx ? "bg-white" : "bg-white/40")} />
                  ))}
                </div>
                <div className="absolute bottom-2 right-2 bg-black/50 text-white text-[8px] font-semibold px-1.5 py-0.5 rounded-full">{imgIdx + 1}/{images.length}</div>
              </>
            )}
          </>
        ) : (
          <Building2 size={36} className="text-[#8B6347]" strokeWidth={1.2} />
        )}

        {/* Star rating badge */}
        {rating && rating > 0 && (
          <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm rounded-full px-2 py-0.5 flex items-center gap-1">
            <Stars n={rating} />
            <span className="text-[9px] font-bold text-[#3D2814]">{rating}.0</span>
          </div>
        )}

        {/* Refundable badge */}
        {hasRefundable && (
          <div className="absolute top-2 right-2 bg-green-50 border border-green-200 text-green-700 text-[9px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
            <Shield size={8} /> Refundable
          </div>
        )}
      </div>

      <div className="p-4">
        <h3 className="text-sm font-bold text-[#3D2814] truncate">{hotel.HotelName ?? `Hotel #${hotel.HotelCode}`}</h3>

        {hotel.Address && (
          <div className="flex items-center gap-1 mt-0.5 text-[10px] text-[#8B6347]">
            <MapPin size={10} className="flex-shrink-0" />
            <span className="truncate">{hotel.Address}</span>
          </div>
        )}

        {hotel.HotelFacilities && hotel.HotelFacilities.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {Array.from(new Set(hotel.HotelFacilities)).slice(0, 3).map((f, i) => (
              <span key={`${f}-${i}`} className="text-[8px] bg-[#F5EFE6] border border-[#EDE4D6] text-[#5C4033] px-1.5 py-0.5 rounded-full">{f}</span>
            ))}
            {hotel.HotelFacilities.length > 3 && (
              <span className="text-[8px] text-[#8B6347]">+{hotel.HotelFacilities.length - 3}</span>
            )}
          </div>
        )}

        {cheapest && (
          <div className="mt-2 rounded-lg bg-[#FDFAF6] border border-[#EDE4D6] p-2.5">
            <p className="text-[9px] text-[#8B6347] uppercase tracking-widest font-bold">Best Option</p>
            <p className="text-xs text-[#5C4033] truncate mt-0.5">{cheapest.RoomTypeName ?? "Standard Room"}</p>
            {cheapest.RoomPromotion && (
              <p className="text-[9px] text-green-600 mt-0.5 truncate">🏷 {cheapest.RoomPromotion}</p>
            )}
          </div>
        )}

        <div className="flex items-end justify-between mt-3">
          <div>
            {(hotel.MinRate ?? 0) > 0 && (
              <>
                <p className="text-[9px] text-[#8B6347]">From</p>
                <p className="text-lg font-bold text-[#3D2814]">{hotel.Currency} {hotel.MinRate?.toFixed(0)}</p>
                <p className="text-[9px] text-[#B09880]">{hotel.Rooms?.length} option{hotel.Rooms?.length !== 1 ? "s" : ""}</p>
              </>
            )}
          </div>
          <button className="h-8 px-4 rounded-lg bg-[#3D2814] text-white text-xs font-bold hover:bg-[#2C1A0E] transition-colors">
            View
          </button>
        </div>
      </div>
    </div>
  )
}

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────

export function HotelSearchPanel({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>("country")

  // ── Step 1: Countries ─────────────────────────────────────────────────────
  const [countries, setCountries]           = useState<Country[]>([])
  const [countriesLoading, setCountriesLoading] = useState(true)
  const [countrySearch, setCountrySearch]   = useState("")
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null)

  // ── Step 2: Cities ────────────────────────────────────────────────────────
  const [cities, setCities]                 = useState<City[]>([])
  const [citiesLoading, setCitiesLoading]   = useState(false)
  const [citySearch, setCitySearch]         = useState("")
  const [selectedCities, setSelectedCities] = useState<City[]>([])

  // ── Step 3: Hotel codes from TBOHotelCodeList ─────────────────────────────
  // Maps cityCode → array of TBOHotels
  const [cityHotelsMap, setCityHotelsMap]   = useState<Record<string, TBOHotel[]>>({})
  const [codesLoading, setCodesLoading]     = useState(false)
  const [codesError, setCodesError]         = useState("")

  // ── Step 4: Search params ─────────────────────────────────────────────────
  const today    = new Date()
  const checkInD = new Date(today); checkInD.setDate(checkInD.getDate() + 7)
  const checkOutD = new Date(checkInD); checkOutD.setDate(checkOutD.getDate() + 3)

  const [checkIn,     setCheckIn]     = useState(fmtDate(checkInD))
  const [checkOut,    setCheckOut]    = useState(fmtDate(checkOutD))
  const [adults,      setAdults]      = useState(2)
  const [children,    setChildren]    = useState(0)
  const [nationality, setNationality] = useState("IN")

  // ── Step 5: Results ───────────────────────────────────────────────────────
  const [hotels,       setHotels]      = useState<SearchHotel[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError,   setSearchError]   = useState("")
  const [sortKey,       setSortKey]       = useState<SortKey>("price_asc")
  const [sortOpen,      setSortOpen]      = useState(false)
  const [nameFilter,    setNameFilter]    = useState("")

  // ── Load countries on mount ───────────────────────────────────────────────
  useEffect(() => {
    fetch("/api/hotel/countries")
      .then((r) => r.json())
      .then((d) => setCountries(Array.isArray(d) ? d : []))
      .catch(console.error)
      .finally(() => setCountriesLoading(false))
  }, [])

  // ── Step 1 → 2: select country, fetch cities ──────────────────────────────
  async function selectCountry(c: Country) {
    setSelectedCountry(c)
    setSelectedCities([])
    setCityHotelsMap({})
    setCities([])
    setStep("city")
    setCitiesLoading(true)
    try {
      const res = await fetch("/api/hotel/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countryCode: c.Code }),
      })
      const d = await res.json()
      setCities(Array.isArray(d) ? d : [])
    } catch { /* ignore */ }
    finally { setCitiesLoading(false) }
  }

  function toggleCity(city: City) {
    setSelectedCities((prev) =>
      prev.find((c) => c.Code === city.Code)
        ? prev.filter((c) => c.Code !== city.Code)
        : [...prev, city]
    )
  }

  // ── Step 2 → 3: fetch hotel codes for each selected city ──────────────────
  async function fetchHotelCodes() {
    if (!selectedCities.length) return
    setStep("codes")
    setCodesLoading(true)
    setCodesError("")
    const map: Record<string, TBOHotel[]> = {}
    try {
      // Fetch hotel codes for all selected cities in parallel
      await Promise.all(
        selectedCities.map(async (city) => {
          const res = await fetch("/api/hotel/hotel-codes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cityCode: city.Code }),
          })
          const d = await res.json()
          map[city.Code] = d.hotels ?? []
        })
      )
      setCityHotelsMap(map)
    } catch {
      setCodesError("Failed to fetch hotel listings. Please try again.")
    } finally {
      setCodesLoading(false)
    }
  }

  // ── All hotel codes across selected cities ────────────────────────────────
  const allHotelCodes: string[] = useMemo(() => {
    return Object.values(cityHotelsMap).flat().map((h) => h.HotelCode).filter(Boolean)
  }, [cityHotelsMap])

  // ── Build a hotel detail map for enriching search results ─────────────────
  const hotelDetailMap: Record<string, TBOHotel> = useMemo(() => {
    const m: Record<string, TBOHotel> = {}
    Object.values(cityHotelsMap).flat().forEach((h) => { m[h.HotelCode] = h })
    return m
  }, [cityHotelsMap])

  // ── Step 4 → 5: search ────────────────────────────────────────────────────
  async function runSearch() {
    if (!allHotelCodes.length) return
    setSearchLoading(true)
    setSearchError("")
    setHotels([])
    setStep("results")
    try {
      const topCodes = allHotelCodes.slice(0, 50).join(",")

      // Fetch search availability and hotel details in parallel
      const [searchRes, detailsRes] = await Promise.all([
        fetch("/api/hotel/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelCodes: topCodes,
            checkIn,
            checkOut,
            guestNationality: nationality,
            adults,
            children,
          }),
        }),
        fetch("/api/hotel/details", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hotelCodes: topCodes }),
        })
      ])

      const d = await searchRes.json()
      const detailsData = await detailsRes.json()
      
      if (d.error) {
        setSearchError(d.error)
      } else {
        // Build a map of the new Hoteldetails response
        const detailsMap: Record<string, any> = {}
        if (detailsData.details) {
          detailsData.details.forEach((hd: any) => { detailsMap[hd.HotelCode] = hd })
        }

        // Enrich search results with TBOHotelCodeList metadata AND /Hoteldetails High-res Images
        const enriched: SearchHotel[] = (d.hotels ?? []).map((h: SearchHotel) => {
          const detail = hotelDetailMap[String(h.HotelCode)]
          const highResDetails = detailsMap[String(h.HotelCode)]
          
          return {
            ...h,
            HotelName:        h.HotelName        ?? detail?.HotelName,
            StarRating:       h.StarRating       ?? detail?.HotelRating,
            Address:          detail?.Address,
            CityName:         detail?.CityName,
            Description:      highResDetails?.Description ?? detail?.Description,
            HotelFacilities:  detail?.HotelFacilities,
            // Prioritize high-quality images from /Hoteldetails, fallback to list logic
            ImageUrls:        highResDetails?.Images?.length ? highResDetails.Images : detail?.ImageUrls,
          }
        })
        setHotels(enriched)
      }
    } catch {
      setSearchError("Search failed. Please try again.")
    } finally {
      setSearchLoading(false)
    }
  }

  // ── Derived: sorted + filtered results ────────────────────────────────────
  const displayedHotels = useMemo(() => {
    const f = nameFilter
      ? hotels.filter((h) => (h.HotelName ?? "").toLowerCase().includes(nameFilter.toLowerCase()))
      : hotels
    return sortHotels(f, sortKey)
  }, [hotels, sortKey, nameFilter])

  const filteredCountries = countries.filter((c) =>
    c.Name.toLowerCase().includes(countrySearch.toLowerCase())
  )
  const filteredCities = cities.filter((c) =>
    c.Name.toLowerCase().includes(citySearch.toLowerCase())
  )

  // ── Hotel count summary for step 3 ───────────────────────────────────────
  const cityHotelCounts = selectedCities.map((c) => ({
    ...c,
    count: cityHotelsMap[c.Code]?.length ?? 0,
  }))
  const totalHotelCount = Object.values(cityHotelsMap).reduce((s, h) => s + h.length, 0)

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-[#D4C5B0]">

        {/* ── Modal Header ──────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-[#EDE4D6] bg-[#FDFAF6] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#3D2814] flex items-center justify-center">
              <Hotel size={15} className="text-[#F5EFE6]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#3D2814]">Hotel Search</h2>
              <p className="text-[9px] text-[#8B6347]">TBO Technology API</p>
            </div>
          </div>
          <StepBreadcrumb current={step} />
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-[#F5EFE6] flex items-center justify-center text-[#8B6347] hover:text-[#3D2814]">
            <X size={16} />
          </button>
        </div>

        {/* ════════════════════════ STEP 1: COUNTRY ════════════════════════ */}
        {step === "country" && (
          <div className="flex-1 overflow-hidden flex flex-col p-5 gap-3">
            <div className="relative">
              <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8B6347]" />
              <input
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Search country…"
                className="w-full h-10 pl-9 pr-4 text-sm border border-[#D4C5B0] rounded-xl bg-[#FDFAF6] outline-none focus:border-[#3D2814] text-[#3D2814] placeholder:text-[#B09880]"
                autoFocus
              />
            </div>
            <p className="text-[9px] text-[#8B6347] font-semibold uppercase tracking-widest">
              {filteredCountries.length} countries
            </p>
            {countriesLoading ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 size={28} className="animate-spin text-[#8B6347]" />
              </div>
            ) : (
              <div className="flex-1 overflow-auto grid grid-cols-3 gap-2 auto-rows-min">
                {filteredCountries.map((c) => (
                  <button
                    key={c.Code}
                    onClick={() => selectCountry(c)}
                    className="text-left px-3 py-2.5 rounded-lg border border-[#EDE4D6] bg-[#FDFAF6] hover:border-[#3D2814] hover:bg-white transition-all group"
                  >
                    <p className="text-[9px] font-bold text-[#B09880] group-hover:text-[#8B6347]">{c.Code}</p>
                    <p className="text-xs font-semibold text-[#3D2814] truncate">{c.Name}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════ STEP 2: CITIES ════════════════════════ */}
        {step === "city" && (
          <div className="flex-1 overflow-hidden flex flex-col p-5 gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={() => setStep("country")} className="text-xs text-[#8B6347] hover:text-[#3D2814] font-semibold">
                ← {selectedCountry?.Name}
              </button>
              <span className="text-[#D4C5B0]">|</span>
              <p className="text-[9px] text-[#8B6347] font-semibold uppercase tracking-widest">
                Select city / state pairs (multi-select)
              </p>
              {selectedCities.length > 0 && (
                <span className="ml-auto bg-[#3D2814] text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                  {selectedCities.length} selected
                </span>
              )}
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8B6347]" />
              <input
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                placeholder="Search city / state…"
                className="w-full h-10 pl-9 pr-4 text-sm border border-[#D4C5B0] rounded-xl bg-[#FDFAF6] outline-none focus:border-[#3D2814] text-[#3D2814] placeholder:text-[#B09880]"
                autoFocus
              />
            </div>

            {citiesLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-[#8B6347]">
                <Loader2 size={28} className="animate-spin" />
                <p className="text-xs">Loading cities for {selectedCountry?.Name}…</p>
              </div>
            ) : (
              <div className="flex-1 overflow-auto grid grid-cols-2 gap-2 auto-rows-min">
                {filteredCities.map((c) => {
                  const isSelected = !!selectedCities.find((s) => s.Code === c.Code)
                  const [city, state] = c.Name.split(",")
                  return (
                    <button
                      key={c.Code}
                      onClick={() => toggleCity(c)}
                      className={cn(
                        "text-left px-3 py-2.5 rounded-lg border transition-all flex items-start gap-2.5",
                        isSelected
                          ? "border-[#3D2814] bg-[#3D2814]/5"
                          : "border-[#EDE4D6] hover:border-[#3D2814] hover:bg-[#FDFAF6]"
                      )}
                    >
                      {isSelected
                        ? <CheckSquare size={14} className="text-[#3D2814] flex-shrink-0 mt-0.5" />
                        : <Square      size={14} className="text-[#D4C5B0] flex-shrink-0 mt-0.5" />}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#3D2814] truncate">{city?.trim()}</p>
                        <p className="text-[10px] text-[#8B6347] truncate">{state?.trim()}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {selectedCities.length > 0 && (
              <button
                onClick={fetchHotelCodes}
                className="w-full h-11 rounded-xl bg-[#3D2814] text-white text-sm font-bold hover:bg-[#2C1A0E] transition-colors flex items-center justify-center gap-2"
              >
                Fetch Hotels for {selectedCities.length} City{selectedCities.length > 1 ? " / State Pairs" : ""}
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        )}

        {/* ════════════════════════ STEP 3: HOTEL CODES ═══════════════════ */}
        {step === "codes" && (
          <div className="flex-1 overflow-hidden flex flex-col p-5 gap-3">
            <div className="flex items-center gap-2">
              <button onClick={() => setStep("city")} className="text-xs text-[#8B6347] hover:text-[#3D2814] font-semibold">
                ← Back to Cities
              </button>
              <span className="text-[9px] text-[#8B6347] font-semibold uppercase tracking-widest ml-auto">
                Hotel listings by city
              </span>
            </div>

            {codesLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#8B6347]">
                <Loader2 size={32} className="animate-spin" />
                <p className="text-sm font-medium">Fetching hotel listings…</p>
                <p className="text-xs text-[#B09880]">Querying {selectedCities.length} city{selectedCities.length > 1 ? " regions" : " region"}…</p>
              </div>
            ) : codesError ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2">
                <WifiOff size={28} className="text-red-400" />
                <p className="text-sm text-red-600">{codesError}</p>
                <button onClick={fetchHotelCodes} className="text-xs text-[#8B6347] underline">Retry</button>
              </div>
            ) : (
              <>
                {/* Summary cards per city */}
                <div className="flex-1 overflow-auto space-y-3">
                  {cityHotelCounts.map((city) => {
                    const [cityName, state] = city.Name.split(",")
                    const cityHotels = cityHotelsMap[city.Code] ?? []
                    return (
                      <div key={city.Code} className="rounded-xl border border-[#D4C5B0] overflow-hidden bg-white">
                        <div className="flex items-center justify-between px-4 py-3 bg-[#FDFAF6] border-b border-[#EDE4D6]">
                          <div className="flex items-center gap-2">
                            <MapPin size={13} className="text-[#8B6347]" />
                            <div>
                              <p className="text-sm font-bold text-[#3D2814]">{cityName?.trim()}</p>
                              <p className="text-[10px] text-[#8B6347]">{state?.trim()}</p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-[#3D2814] bg-[#EDE4D6] px-2.5 py-1 rounded-full">
                            {city.count} hotels
                          </span>
                        </div>

                        {/* Preview of first 4 hotels */}
                        <div className="grid grid-cols-2 gap-2 p-3">
                          {cityHotels.slice(0, 4).map((h) => (
                            <div key={h.HotelCode} className="rounded-lg border border-[#EDE4D6] px-3 py-2 bg-[#FDFAF6]">
                              <p className="text-xs font-semibold text-[#3D2814] truncate">{h.HotelName}</p>
                              <div className="flex items-center justify-between mt-0.5">
                                <p className="text-[9px] text-[#8B6347]">Code: {h.HotelCode}</p>
                                {h.HotelRating ? <Stars n={h.HotelRating} /> : null}
                              </div>
                              {h.Address && <p className="text-[9px] text-[#B09880] truncate mt-0.5">{h.Address}</p>}
                            </div>
                          ))}
                          {cityHotels.length > 4 && (
                            <div className="rounded-lg border border-[#EDE4D6] px-3 py-2 bg-[#FDFAF6] flex items-center justify-center">
                              <p className="text-xs text-[#8B6347] font-semibold">+{cityHotels.length - 4} more</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {totalHotelCount > 0 && (
                  <button
                    onClick={() => setStep("params")}
                    className="w-full h-11 rounded-xl bg-[#3D2814] text-white text-sm font-bold hover:bg-[#2C1A0E] transition-colors flex items-center justify-center gap-2 flex-shrink-0"
                  >
                    Continue with {totalHotelCount > 50 ? "top 50 of " + totalHotelCount : totalHotelCount} hotels
                    <ChevronRight size={14} />
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* ════════════════════════ STEP 4: PARAMS ════════════════════════ */}
        {step === "params" && (
          <div className="flex-1 overflow-auto p-5">
            <button onClick={() => setStep("codes")} className="text-xs text-[#8B6347] hover:text-[#3D2814] font-semibold mb-4">
              ← Back to Hotel Listings
            </button>

            {/* Summary */}
            <div className="mb-5 p-4 rounded-xl bg-[#FDFAF6] border border-[#EDE4D6]">
              <p className="text-[9px] font-bold text-[#8B6347] uppercase tracking-widest mb-2">Search Scope</p>
              <div className="flex flex-wrap gap-1.5">
                {selectedCities.map((c) => {
                  const [city] = c.Name.split(",")
                  const count  = cityHotelsMap[c.Code]?.length ?? 0
                  return (
                    <span key={c.Code} className="text-xs bg-[#3D2814] text-white px-2.5 py-0.5 rounded-full">
                      {city?.trim()} · {count} hotels
                    </span>
                  )
                })}
              </div>
              <p className="text-[10px] text-[#8B6347] mt-2">Total: {Math.min(allHotelCodes.length, 50)} hotel codes queried</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-[#8B6347] uppercase tracking-widest mb-1.5">
                  <Calendar size={9} className="inline mr-1" />Check In
                </label>
                <input
                  type="date" value={checkIn} min={fmtDate(today)}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full h-11 px-4 border border-[#D4C5B0] rounded-xl text-sm text-[#3D2814] bg-[#FDFAF6] outline-none focus:border-[#3D2814]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#8B6347] uppercase tracking-widest mb-1.5">
                  <Calendar size={9} className="inline mr-1" />Check Out
                </label>
                <input
                  type="date" value={checkOut} min={checkIn}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full h-11 px-4 border border-[#D4C5B0] rounded-xl text-sm text-[#3D2814] bg-[#FDFAF6] outline-none focus:border-[#3D2814]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#8B6347] uppercase tracking-widest mb-1.5">
                  <Users size={9} className="inline mr-1" />Adults
                </label>
                <input
                  type="number" min={1} max={8} value={adults}
                  onChange={(e) => setAdults(+e.target.value)}
                  className="w-full h-11 px-4 border border-[#D4C5B0] rounded-xl text-sm text-[#3D2814] bg-[#FDFAF6] outline-none focus:border-[#3D2814]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#8B6347] uppercase tracking-widest mb-1.5">
                  <Users size={9} className="inline mr-1" />Children
                </label>
                <input
                  type="number" min={0} max={4} value={children}
                  onChange={(e) => setChildren(+e.target.value)}
                  className="w-full h-11 px-4 border border-[#D4C5B0] rounded-xl text-sm text-[#3D2814] bg-[#FDFAF6] outline-none focus:border-[#3D2814]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-bold text-[#8B6347] uppercase tracking-widest mb-1.5">
                  <Globe size={9} className="inline mr-1" />Guest Nationality (2-letter ISO code, e.g. IN, AE, US)
                </label>
                <input
                  type="text" value={nationality} maxLength={2}
                  onChange={(e) => setNationality(e.target.value.toUpperCase())}
                  className="w-full h-11 px-4 border border-[#D4C5B0] rounded-xl text-sm text-[#3D2814] bg-[#FDFAF6] outline-none focus:border-[#3D2814] uppercase tracking-widest"
                />
              </div>
            </div>

            <button
              onClick={runSearch}
              disabled={!allHotelCodes.length}
              className="mt-6 w-full h-12 rounded-xl bg-[#3D2814] text-white text-sm font-bold hover:bg-[#2C1A0E] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <Search size={14} /> Search {Math.min(allHotelCodes.length, 50)} Hotels
            </button>
          </div>
        )}

        {/* ════════════════════════ STEP 5: RESULTS ═══════════════════════ */}
        {step === "results" && (
          <div className="flex-1 overflow-hidden flex flex-col">
            {/* Toolbar */}
            <div className="px-5 py-3 border-b border-[#EDE4D6] bg-[#FDFAF6] flex items-center gap-3 flex-wrap flex-shrink-0">
              <button onClick={() => setStep("params")} className="text-xs text-[#8B6347] hover:text-[#3D2814] font-semibold">
                ← Modify Search
              </button>

              <div className="relative flex-1 min-w-[140px]">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8B6347]" />
                <input
                  type="text" placeholder="Filter by hotel name…"
                  value={nameFilter} onChange={(e) => setNameFilter(e.target.value)}
                  className="w-full h-8 pl-7 pr-3 text-xs border border-[#D4C5B0] rounded-lg bg-white outline-none focus:border-[#3D2814] text-[#3D2814] placeholder:text-[#B09880]"
                />
              </div>

              {/* Sort */}
              <div className="relative">
                <button
                  onClick={() => setSortOpen((v) => !v)}
                  className="h-8 px-3 border border-[#D4C5B0] rounded-lg text-xs text-[#5C4033] flex items-center gap-1.5 hover:border-[#3D2814] bg-white"
                >
                  <ArrowUpDown size={11} />
                  {SORT_OPTIONS.find((o) => o.value === sortKey)?.label}
                  <ChevronDown size={11} />
                </button>
                {sortOpen && (
                  <div className="absolute right-0 top-full mt-1 bg-white border border-[#D4C5B0] rounded-xl shadow-lg z-10 overflow-hidden min-w-[180px]">
                    {SORT_OPTIONS.map((o) => (
                      <button
                        key={o.value}
                        onClick={() => { setSortKey(o.value); setSortOpen(false) }}
                        className={cn(
                          "w-full text-left px-4 py-2.5 text-xs transition-colors",
                          sortKey === o.value ? "bg-[#3D2814] text-white" : "text-[#3D2814] hover:bg-[#FDFAF6]"
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {!searchLoading && (
                <span className="text-[10px] text-[#8B6347] font-medium ml-auto">
                  {displayedHotels.length} hotel{displayedHotels.length !== 1 ? "s" : ""}
                </span>
              )}
            </div>

            {/* Results */}
            <div className="flex-1 overflow-auto p-5">
              {searchLoading ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3 text-[#8B6347]">
                  <Loader2 size={32} className="animate-spin" />
                  <p className="text-sm font-medium">Searching hotel availability…</p>
                  <p className="text-xs text-[#B09880]">Querying {Math.min(allHotelCodes.length, 50)} hotels · May take a few seconds</p>
                </div>
              ) : searchError ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3">
                  <WifiOff size={32} className="text-red-400" />
                  <p className="text-sm font-semibold text-red-600">{searchError}</p>
                  <button onClick={() => setStep("params")} className="text-xs text-[#8B6347] underline">← Try different dates</button>
                </div>
              ) : displayedHotels.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3 text-[#8B6347]">
                  <Building2 size={36} strokeWidth={1.2} />
                  <p className="text-sm font-medium">No rooms available</p>
                  <p className="text-xs text-[#B09880]">Try different dates or cities</p>
                  <button onClick={() => setStep("params")} className="text-xs text-[#8B6347] underline">← Modify search</button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  {displayedHotels.map((hotel) => (
                    <HotelResultCard key={hotel.HotelCode} hotel={hotel} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
