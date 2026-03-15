import { NextResponse } from "next/server"

const TBO_BASE = "http://api.tbotechnology.in/TBOHolidays_HotelAPI"
const AUTH = Buffer.from("hackathontest:Hac@98147521").toString("base64")

export interface TBOHotel {
  HotelCode: string
  HotelName: string
  HotelRating?: number
  Address?: string
  CityName?: string
  CountryCode?: string
  CountryName?: string
  Description?: string
  Email?: string
  HotelFacilities?: string[]
  HotelWebsiteUrl?: string
  ImageUrls?: string[]
  Map?: string           // "lat|lng"
  PhoneNumber?: string
  PinCode?: string
}

export async function POST(req: Request) {
  try {
    const { cityCode } = await req.json()
    if (!cityCode) {
      return NextResponse.json({ error: "cityCode required" }, { status: 400 })
    }

    const res = await fetch(`${TBO_BASE}/TBOHotelCodeList`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${AUTH}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ CityCode: cityCode, IsDetailedResponse: "true" }),
      // Cache per city — data doesn't change frequently
      next: { revalidate: 3600 },
    })

    const data = await res.json()

    if (data.Status?.Code !== 200) {
      return NextResponse.json(
        { error: data.Status?.Description ?? "Failed to fetch hotel list", hotels: [] },
        { status: 400 }
      )
    }

    const hotels: TBOHotel[] = (data.Hotels ?? []).map((h: TBOHotel) => ({
      HotelCode:        h.HotelCode,
      HotelName:        h.HotelName,
      HotelRating:      h.HotelRating,
      Address:          h.Address,
      CityName:         h.CityName,
      CountryCode:      h.CountryCode,
      CountryName:      h.CountryName,
      Description:      h.Description,
      Email:            h.Email,
      HotelFacilities:  h.HotelFacilities,
      HotelWebsiteUrl:  h.HotelWebsiteUrl,
      ImageUrls:        h.ImageUrls,
      Map:              h.Map,
      PhoneNumber:      h.PhoneNumber,
      PinCode:          h.PinCode,
    }))

    return NextResponse.json({ hotels, total: hotels.length })
  } catch (err) {
    console.error("[hotel/hotel-codes]", err)
    return NextResponse.json({ error: "Failed to fetch hotel codes" }, { status: 500 })
  }
}
