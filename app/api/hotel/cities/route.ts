import { NextResponse } from "next/server"

const TBO_BASE = "http://api.tbotechnology.in/TBOHolidays_HotelAPI"
const AUTH = Buffer.from("hackathontest:Hac@98147521").toString("base64")

export async function POST(req: Request) {
  try {
    const { countryCode } = await req.json()
    const res = await fetch(`${TBO_BASE}/CityList`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${AUTH}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ CountryCode: countryCode }),
      cache: "force-cache",
    })
    const data = await res.json()
    // data.CityList = [{Code, Name}] where Name = "City, State"
    return NextResponse.json(data.CityList ?? [])
  } catch (err) {
    console.error("[hotel/cities]", err)
    return NextResponse.json({ error: "Failed to fetch cities" }, { status: 500 })
  }
}
