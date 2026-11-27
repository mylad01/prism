import { createHmac, timingSafeEqual } from "node:crypto";

// Server-side Spotify token session: base64url JSON payload + HMAC signature
// (keyed with SPOTIFY_CLIENT_SECRET) stored in an httpOnly cookie.

const COOKIE = "spotify_tokens";

type TokenSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
};

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function encodeSession(s: TokenSession, secret: string): string {
  const payload = b64url(JSON.stringify(s));
  return `${payload}.${sign(payload, secret)}`;
}

export function decodeSession(cookie: string | undefined, secret: string): TokenSession | null {
  if (!cookie || !secret) return null;
  const [payload, sig] = cookie.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as TokenSession;
    return parsed.accessToken && parsed.refreshToken ? parsed : null;
  } catch {
    return null;
  }
}

export function sessionCookie(value: string, maxAge: number): string {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function readSessionCookie(req: Request): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return rest.join("=");
  }
  return undefined;
}

// Returns a valid access token, refreshing via the refresh_token grant if the
// stored one is (nearly) expired. Second value is an updated Set-Cookie header
// when a refresh happened, otherwise null.
export async function validAccessToken(
  req: Request
): Promise<{ token: string; setCookie: string | null } | null> {
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const session = decodeSession(readSessionCookie(req), secret ?? "");
  if (!session || !clientId) return null;

  if (Date.now() < session.expiresAt - 60_000) {
    return { token: session.accessToken, setCookie: null };
  }
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: session.refreshToken,
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { access_token: string; expires_in: number };
  const next: TokenSession = {
    accessToken: json.access_token,
    refreshToken: session.refreshToken,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
  return {
    token: next.accessToken,
    setCookie: sessionCookie(encodeSession(next, secret ?? ""), 60 * 60 * 24 * 30),
  };
}

export type SpotifySavedTrack = {
  name: string;
  artist: string;
  artwork: string;
  duration_ms: number;
};

export function mapSpotifyTrack(it: unknown): SpotifySavedTrack | null {
  const t = it as {
    track: {
      name: string;
      artists: { name: string }[];
      album: { images: { url: string }[] };
      duration_ms: number;
    } | null;
  };
  if (!t?.track) return null;
  return {
    name: t.track.name,
    artist: t.track.artists?.[0]?.name ?? "",
    artwork: t.track.album?.images?.[0]?.url ?? "",
    duration_ms: t.track.duration_ms ?? 0,
  };
}
