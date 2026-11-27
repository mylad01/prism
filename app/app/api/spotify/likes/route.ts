import { NextResponse } from "next/server";
import { validAccessToken, mapSpotifyTrack, type SpotifySavedTrack } from "@/lib/spotify-session";

// Saved tracks ("likes"), paginated by the client (?limit=&offset=, limit <= 200).

export async function GET(req: Request) {
  const auth = await validAccessToken(req);
  if (!auth) {
    return NextResponse.json({ error: "not_connected" }, { status: 401 });
  }
  const params = new URL(req.url).searchParams;
  const limit = Math.min(Number(params.get("limit")) || 50, 200);
  const offset = Math.max(Number(params.get("offset")) || 0, 0);

  const res = await fetch(
    `https://api.spotify.com/v1/me/tracks?limit=${limit}&offset=${offset}`,
    { headers: { Authorization: `Bearer ${auth.token}` } }
  );
  if (res.status === 401) {
    return NextResponse.json({ error: "not_connected" }, { status: 401 });
  }
  if (!res.ok) {
    return NextResponse.json({ error: "spotify request failed" }, { status: 502 });
  }
  const json = (await res.json()) as { items: unknown[]; total: number };
  const tracks = json.items
    .map(mapSpotifyTrack)
    .filter((t): t is SpotifySavedTrack => t !== null);
  const headers = new Headers({ "Content-Type": "application/json" });
  if (auth.setCookie) headers.append("Set-Cookie", auth.setCookie);
  return new NextResponse(
    JSON.stringify({ tracks, total: json.total ?? tracks.length, offset }),
    { status: 200, headers }
  );
}
