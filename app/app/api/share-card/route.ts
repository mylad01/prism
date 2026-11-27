import { NextRequest } from "next/server";
import sharp from "sharp";

const FALLBACK_ACCENT = "#7c6cff";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get("title") || "Untitled").slice(0, 60);
  const artist = (searchParams.get("artist") || "").slice(0, 60);
  const accentRaw = searchParams.get("accent") || FALLBACK_ACCENT;
  const accent = /^#[0-9a-fA-F]{6}$/.test(accentRaw) ? accentRaw : FALLBACK_ACCENT;
  const artworkUrl = searchParams.get("artwork");

  let artDataUri = "";
  if (artworkUrl) {
    try {
      const abs = artworkUrl.startsWith("http")
        ? artworkUrl
        : new URL(artworkUrl, req.url).toString();
      const res = await fetch(abs, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        const png = await sharp(buf).resize(880, 880, { fit: "cover" }).png().toBuffer();
        artDataUri = `data:image/png;base64,${png.toString("base64")}`;
      }
    } catch {
      // card renders without artwork
    }
  }

  const art = artDataUri
    ? `<image href="${artDataUri}" x="160" y="380" width="880" height="880" rx="48" />`
    : `<rect x="160" y="380" width="880" height="880" rx="48" fill="rgba(255,255,255,0.08)" /><text x="600" y="850" font-size="64" fill="rgba(255,255,255,0.3)" text-anchor="middle">♪</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920">
    <defs>
      <radialGradient id="g1" cx="25%" cy="12%" r="70%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.5" />
        <stop offset="100%" stop-color="#050508" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="g2" cx="85%" cy="88%" r="60%">
        <stop offset="0%" stop-color="#ff64b4" stop-opacity="0.35" />
        <stop offset="100%" stop-color="#050508" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="vign" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#050508" stop-opacity="0.9" />
        <stop offset="45%" stop-color="#050508" stop-opacity="0.55" />
        <stop offset="100%" stop-color="#050508" stop-opacity="0.95" />
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="#050508" />
    <rect width="1080" height="1920" fill="url(#g1)" />
    <rect width="1080" height="1920" fill="url(#g2)" />
    <rect width="1080" height="1920" fill="url(#vign)" />
    ${art}
    <text x="84" y="1418" font-family="system-ui, -apple-system, sans-serif" font-size="30" fill="rgba(255,255,255,0.5)" letter-spacing="6">NOW PLAYING · PRISM</text>
    <text x="84" y="1512" font-family="system-ui, -apple-system, sans-serif" font-size="64" font-weight="700" fill="#fff">${esc(title)}</text>
    <text x="84" y="1580" font-family="system-ui, -apple-system, sans-serif" font-size="40" fill="rgba(255,255,255,0.55)">${esc(artist)}</text>
    <rect x="84" y="1660" width="120" height="8" rx="4" fill="${accent}" />
  </svg>`;

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "no-store" },
  });
}
