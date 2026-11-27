import { NextResponse } from "next/server";
import { encodeSession, sessionCookie } from "@/lib/spotify-session";

// Token exchange for the Authorization Code flow. Tokens are stored server-side
// in a signed httpOnly cookie and never returned to the client or logged.

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Vault / env" },
      { status: 500 }
    );
  }
  if (!code) {
    return NextResponse.json({ error: "missing code" }, { status: 400 });
  }

  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: `${url.origin}/api/spotify/callback`,
    }),
  });
  if (!tokenRes.ok) {
    return NextResponse.json({ error: "token exchange failed" }, { status: 502 });
  }
  const tokens = (await tokenRes.json()) as TokenResponse;
  if (!tokens.access_token || !tokens.refresh_token) {
    return NextResponse.json({ error: "token exchange failed" }, { status: 502 });
  }

  const session = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  };
  const cookie = sessionCookie(encodeSession(session, clientSecret), 60 * 60 * 24 * 30);
  return new NextResponse(null, {
    status: 302,
    headers: { Location: "/import", "Set-Cookie": cookie },
  });
}
