import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const range = req.headers.get("range");
  let upstream: Response;
  try {
    upstream = await fetch(
      `https://api.audius.co/v1/tracks/${id}/stream?app_name=prism`,
      {
        redirect: "follow",
        // Safari requires 206 Partial Content for <audio>; forward the range.
        headers: range ? { Range: range } : {},
        signal: AbortSignal.timeout(30000),
      }
    );
  } catch {
    return NextResponse.json({ error: "stream unavailable" }, { status: 502 });
  }
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: "stream unavailable" }, { status: 502 });
  }
  const headers: Record<string, string> = {
    "Content-Type": "audio/mpeg",
    "Cache-Control": "no-store",
    "Accept-Ranges": "bytes",
  };
  const cr = upstream.headers.get("content-range");
  if (cr) headers["Content-Range"] = cr;
  headers["Content-Length"] = upstream.headers.get("content-length") ?? "";
  const partial = upstream.status === 206 || !!cr;
  return new NextResponse(upstream.body, { status: partial ? 206 : 200, headers });
}
