import { NextResponse } from "next/server";

const BLOCKED = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[::1\])/i;

function artworkFallback(u: URL) {
  const seed = [...u.hostname].reduce((a, c) => a + c.charCodeAt(0), 0);
  const hue = seed % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 60% 28%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 55% 14%)"/></linearGradient></defs><rect width="480" height="480" fill="url(#g)"/><path d="M190 175v130l110-65z" fill="rgba(255,255,255,0.35)"/></svg>`;
  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=300",
    },
  });
}

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u");
  if (!raw) return NextResponse.json({ error: "missing url" }, { status: 400 });
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return NextResponse.json({ error: "bad url" }, { status: 400 });
  }
  if (u.protocol !== "https:" || BLOCKED.test(u.hostname)) {
    return NextResponse.json({ error: "bad url" }, { status: 400 });
  }
  let upstream: Response;
  try {
    upstream = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000) });
  } catch {
    return artworkFallback(u);
  }
  if (!upstream.ok || !upstream.body) {
    return artworkFallback(u);
  }
  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
