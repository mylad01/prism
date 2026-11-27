import { NextResponse } from "next/server";

// Spotify Authorization Code flow (PKCE omitted for simplicity; server secret exchange).
// Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET env vars, registered in the
// Spotify developer dashboard with redirect URI <origin>/api/spotify/callback.
// Free accounts work: scope is read-only (user-library-read, playlist-read-private).

const SCOPES = ["user-library-read", "playlist-read-private", "user-top-read"].join(" ");

export async function GET(req: Request) {
  // Derive the origin from forwarded headers when behind a proxy, and never
  // leak 0.0.0.0 / internal hosts into the redirect URI (Spotify rejects them).
  const url = new URL(req.url);
  const fwdHost = req.headers.get("x-forwarded-host");
  const fwdProto = req.headers.get("x-forwarded-proto");
  const host = fwdHost?.split(",")[0]?.trim() || url.host;
  const proto = fwdProto?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  const safeHost = host.replace(/^0\.0\.0\.0(?=:|$)/, "localhost");
  const origin = `${proto}://${safeHost}`;
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      { error: "Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Vault / env" },
      { status: 500 }
    );
  }
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: `${origin}/api/spotify/callback`,
    scope: SCOPES,
  });
  return NextResponse.redirect(`https://accounts.spotify.com/authorize?${params}`);
}
