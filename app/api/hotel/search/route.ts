import { NextResponse } from "next/server"

const TBO_BASE = "http://api.tbotechnology.in/TBOHolidays_HotelAPI"
const AUTH = Buffer.from("hackathontest:Hac@98147521").toString("base64")

export interface HotelRoom {
  BookingCode: string
  RoomTypeName: string
  RatePlanCode?: string
  RoomPromotion?: string
  Refundable?: boolean
  WithTransfers?: boolean
  TotalFare: number
  TotalTax?: number
  Currency?: string
}

export interface HotelResult {
  HotelCode: string | number
  HotelName?: string
  StarRating?: number
  HotelPicture?: string
  HotelDescription?: string
  HotelLocation?: string
  Currency: string
  MinRate?: number
  Rooms: HotelRoom[]
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    // body shape: { hotelCodes, checkIn, checkOut, guestNationality, adults, children }
    const {
      hotelCodes,
      checkIn,
      checkOut,
      guestNationality = "IN",
      adults = 2,
      children = 0,
    } = body

    if (!hotelCodes || !checkIn || !checkOut) {
      return NextResponse.json({ error: "hotelCodes, checkIn, checkOut required" }, { status: 400 })
    }

    const payload = {
      CheckIn: checkIn,
      CheckOut: checkOut,
      HotelCodes: Array.isArray(hotelCodes) ? hotelCodes.join(",") : hotelCodes,
      GuestNationality: guestNationality,
      PaxRooms: [{ Adults: adults, Children: children, ChildrenAges: [0] }],
      ResponseTime: 20.0,
      IsDetailedResponse: true,
      Filters: {
        Refundable: false,
        NoOfRooms: 0,
        MealType: 0,
        OrderBy: 0,
        StarRating: 0,
        HotelName: null,
      },
    }

    const res = await fetch(`${TBO_BASE}/search`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${AUTH}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })

    const data = await res.json()

    if (data.Status?.Code !== 200) {
      return NextResponse.json(
        { error: data.Status?.Description ?? "Search failed", hotels: [] },
        { status: 400 }
      )
    }

    // Flatten MinRate from cheapest room for easy sorting
    const hotels: HotelResult[] = (data.HotelResult ?? []).map((h: HotelResult) => {
      const minFare = h.Rooms?.length
        ? Math.min(...h.Rooms.map((r) => r.TotalFare ?? Infinity))
        : 0
      return { ...h, MinRate: minFare }
    })

    return NextResponse.json({ hotels })
  } catch (err) {
    console.error("[hotel/search]", err)
    return NextResponse.json({ error: "Search failed" }, { status: 500 })
  }
}
