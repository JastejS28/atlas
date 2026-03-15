import { NextResponse } from "next/server"

const TBO_BASE = "http://api.tbotechnology.in/TBOHolidays_HotelAPI"
const AUTH = Buffer.from("hackathontest:Hac@98147521").toString("base64")

export interface TBOHotelDetail {
  HotelCode: string
  HotelName?: string
  Description?: string
  HotelFacilities?: string[]
  Attractions?: string
  Images?: string[]  // The primary source for high-quality images
  Address?: string
  Map?: string
}

export async function POST(req: Request) {
  try {
    const { hotelCodes } = await req.json()
    if (!hotelCodes) {
      return NextResponse.json({ error: "hotelCodes required" }, { status: 400 })
    }

    const res = await fetch(`${TBO_BASE}/Hoteldetails`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${AUTH}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        Hotelcodes: hotelCodes,
        Language: "EN"
      }),
      // Cache details query as hotel metadata rarely changes
      next: { revalidate: 3600 },
    })

    const data = await res.json()

    if (data.Status?.Code !== 200) {
      return NextResponse.json(
        { error: data.Status?.Description ?? "Failed to fetch hotel details", details: [] },
        { status: 400 }
      )
    }

    const details: TBOHotelDetail[] = (data.HotelDetails ?? []).map((h: any) => ({
      HotelCode:        h.HotelCode,
      HotelName:        h.HotelName,
      Description:      h.Description,
      HotelFacilities:  h.HotelFacilities,
      Attractions:      h.Attractions,
      Images:           h.Images,
      Address:          h.Address,
      Map:              h.Map,
    }))

    return NextResponse.json({ details, total: details.length })
  } catch (err) {
    console.error("[hotel/details]", err)
    return NextResponse.json({ error: "Failed to fetch hotel details" }, { status: 500 })
  }
}
