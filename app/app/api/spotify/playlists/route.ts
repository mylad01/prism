import { NextResponse } from "next/server";
import { validAccessToken, mapSpotifyTrack, type SpotifySavedTrack } from "@/lib/spotify-session";

// GET            -> current user's playlists: { id, name, trackCount }
// GET ?id=<pid>  -> that playlist's tracks (cap 100), compact shape

type SpPlaylist = {
  id: string;
  name: string;
  tracks: { total: number };
  images: { url: string }[];
};

export async function GET(req: Request) {
  const auth = await validAccessToken(req);
  if (!auth) {
    return NextResponse.json({ error: "not_connected" }, { status: 401 });
  }
  const id = new URL(req.url).searchParams.get("id");
  const headers = { Authorization: `Bearer ${auth.token}` };
  const outHeaders = new Headers({ "Content-Type": "application/json" });
  if (auth.setCookie) outHeaders.append("Set-Cookie", auth.setCookie);
  const init = { status: 200, headers: outHeaders };

  if (!id) {
    const res = await fetch("https://api.spotify.com/v1/me/playlists?limit=50", { headers });
    if (res.status === 401) return NextResponse.json({ error: "not_connected" }, { status: 401 });
    if (!res.ok) return NextResponse.json({ error: "spotify request failed" }, { status: 502 });
    const json = (await res.json()) as { items: SpPlaylist[] };
    const playlists = (json.items ?? [])
      .filter((p) => p?.id)
      .map((p) => ({ id: p.id, name: p.name, trackCount: p.tracks?.total ?? 0 }));
    return new NextResponse(JSON.stringify({ playlists }), init);
  }

  const res = await fetch(
    `https://api.spotify.com/v1/playlists/${encodeURIComponent(id)}/tracks?limit=100`,
    { headers }
  );
  if (res.status === 401) return NextResponse.json({ error: "not_connected" }, { status: 401 });
  if (!res.ok) return NextResponse.json({ error: "spotify request failed" }, { status: 502 });
  const json = (await res.json()) as { items: unknown[] };
  const tracks = (json.items ?? [])
    .map(mapSpotifyTrack)
    .filter((t): t is SpotifySavedTrack => t !== null);
  return new NextResponse(JSON.stringify({ tracks }), init);
}
