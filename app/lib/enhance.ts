import type { Track } from "@/lib/audius";

type SeedTrack = { id: string; title: string; artist: string };

const MAX_SEED_ARTISTS = 3;
const MAX_SUGGESTIONS = 8;

function distinctArtists(tracks: SeedTrack[]): string[] {
  const seen = new Set<string>();
  const artists: string[] = [];
  for (const t of tracks) {
    const artist = t.artist.trim();
    if (!artist) continue;
    const key = artist.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    artists.push(artist);
    if (artists.length === MAX_SEED_ARTISTS) break;
  }
  return artists;
}

async function searchArtist(artist: string): Promise<Track[]> {
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(artist)}`);
    if (!res.ok) return [];
    const json: unknown = await res.json();
    if (!Array.isArray(json)) return [];
    return json.filter(
      (t): t is Track =>
        Boolean(t) &&
        typeof (t as Track).id === "string" &&
        typeof (t as Track).title === "string" &&
        typeof (t as Track).artist === "string"
    );
  } catch {
    return [];
  }
}

function score(track: Track, artists: string[]): number {
  const hayArtist = track.artist.toLowerCase();
  const hayTitle = track.title.toLowerCase();
  return artists.reduce((n, a) => {
    const needle = a.toLowerCase();
    return n + (hayArtist.includes(needle) ? 2 : hayTitle.includes(needle) ? 1 : 0);
  }, 0);
}

export async function enhance(
  playlistTracks: SeedTrack[],
  excludeIds: string[]
): Promise<Track[]> {
  const artists = distinctArtists(playlistTracks);
  if (artists.length === 0) return [];
  const exclude = new Set(excludeIds);
  const results = await Promise.allSettled(artists.map(searchArtist));
  const seen = new Set<string>();
  const pooled: { track: Track; score: number }[] = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    for (const track of result.value) {
      if (seen.has(track.id) || exclude.has(track.id)) continue;
      seen.add(track.id);
      pooled.push({ track, score: score(track, artists) });
    }
  }
  return pooled
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SUGGESTIONS)
    .map((x) => x.track);
}
