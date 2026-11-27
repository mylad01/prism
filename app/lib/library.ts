"use client";

export type Playlist = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

const STORAGE_KEY = "prism-playlists";
const CHANGE_EVENT = "prism-library-changed";

export function loadPlaylists(): Playlist[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Playlist[]) : [];
  } catch {
    return [];
  }
}

export function savePlaylists(list: Playlist[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // storage full or unavailable — ignore
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function subscribeToPlaylists(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

function mutate(fn: (playlists: Playlist[]) => Playlist[]): void {
  savePlaylists(fn(loadPlaylists()));
}

export function createPlaylist(name: string): Playlist | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const playlist: Playlist = {
    id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: trimmed,
    trackIds: [],
    createdAt: Date.now(),
  };
  mutate((all) => [playlist, ...all]);
  return playlist;
}

export function deletePlaylist(playlistId: string): void {
  mutate((all) => all.filter((p) => p.id !== playlistId));
}

export function addToPlaylist(playlistId: string, trackId: string): void {
  mutate((all) =>
    all.map((p) =>
      p.id === playlistId && !p.trackIds.includes(trackId)
        ? { ...p, trackIds: [...p.trackIds, trackId] }
        : p
    )
  );
}

export function removeFromPlaylist(playlistId: string, index: number): void {
  mutate((all) =>
    all.map((p) =>
      p.id === playlistId
        ? { ...p, trackIds: p.trackIds.filter((_, i) => i !== index) }
        : p
    )
  );
}
