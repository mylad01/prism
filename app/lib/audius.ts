const API = "https://api.audius.co";
const APP = "prism";

export type Track = {
  id: string;
  title: string;
  artist: string;
  artwork: string;
  duration: number;
};

type AudiusTrack = {
  id: string;
  title: string;
  user: { name: string };
  artwork: { "480x480": string; "150x150": string };
  duration: number;
};

function map(t: AudiusTrack): Track {
  const raw = t.artwork?.["480x480"] ?? t.artwork?.["150x150"] ?? "";
  return {
    id: t.id,
    title: t.title,
    artist: t.user?.name ?? "Unknown",
    artwork: raw ? `/api/artwork?u=${encodeURIComponent(raw)}` : "",
    duration: t.duration ?? 0,
  };
}

async function get(path: string): Promise<Track[]> {
  const res = await fetch(`${API}${path}${path.includes("?") ? "&" : "?"}app_name=${APP}`);
  if (!res.ok) throw new Error(`Audius ${res.status}`);
  const json = await res.json();
  return (json.data as AudiusTrack[]).map(map);
}

export const trending = (limit = 30) =>
  get(`/v1/tracks/trending?limit=${limit}&time=week`);

export const search = (q: string) =>
  get(`/v1/tracks/search?query=${encodeURIComponent(q)}&limit=30`);

export const streamUrl = (id: string) =>
  `${API}/v1/tracks/${id}/stream?app_name=${APP}`;
