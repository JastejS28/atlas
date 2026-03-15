import { NextResponse } from "next/server"

const TBO_BASE = "http://api.tbotechnology.in/TBOHolidays_HotelAPI"
const AUTH = Buffer.from("hackathontest:Hac@98147521").toString("base64")

export async function GET() {
  try {
    const res = await fetch(`${TBO_BASE}/CountryList`, {
      headers: { Authorization: `Basic ${AUTH}` },
      cache: "force-cache",
    })
    const data = await res.json()
    // data.CountryList = [{Code, Name}]
    return NextResponse.json(data.CountryList ?? [])
  } catch (err) {
    console.error("[hotel/countries]", err)
    return NextResponse.json({ error: "Failed to fetch countries" }, { status: 500 })
  }
}
