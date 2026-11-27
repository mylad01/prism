// Lightweight fuzzy match between a Spotify track and Audius search results.
// No dependencies: normalize both sides, score title and artist similarity.

export type Candidate = { title: string; artist: string };
export type MatchResult<T extends Candidate> = { item: T; score: number } | null;

const NOISE =
  /\((?:official\s+)?(?:video|music\s+video|audio|lyrics?|lyric\s+video|visualizer)\)|\[(?:official\s+)?(?:video|music\s+video|audio|lyrics?|lyric\s+video|visualizer)\]/g;

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(NOISE, " ")
    .replace(/\((?:feat|ft|with)\.?[^)]*\)/g, " ")
    .replace(/\s(?:feat|ft)\.?\s.*$/g, " ")
    .replace(/[-–—_]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): string[] {
  return normalize(s).split(" ").filter(Boolean);
}

// 0..1 token-overlap score with a small bonus for full containment.
function similarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  let shared = 0;
  ta.forEach((t) => {
    if (tb.has(t)) shared += 1;
  });
  const base = shared / Math.max(ta.size, tb.size);
  return na.includes(nb) || nb.includes(na) ? Math.max(base, 0.75) : base;
}

// Best match above the 0.6 threshold, or null when nothing is close enough.
export function bestMatch<T extends Candidate>(
  spotify: Candidate,
  candidates: T[],
  threshold = 0.6
): MatchResult<T> {
  let best: { item: T; score: number } | null = null;
  for (const c of candidates) {
    const score = similarity(spotify.title, c.title) * 0.7 + similarity(spotify.artist, c.artist) * 0.3;
    if (!best || score > best.score) best = { item: c, score };
  }
  return best && best.score >= threshold ? best : null;
}
