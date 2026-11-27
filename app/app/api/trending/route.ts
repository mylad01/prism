import { NextResponse } from "next/server";
import { trending } from "@/lib/audius";

export async function GET() {
  try {
    return NextResponse.json(await trending());
  } catch {
    return NextResponse.json({ error: "audius unavailable" }, { status: 502 });
  }
}
