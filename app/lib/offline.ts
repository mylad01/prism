"use client";

import type { Track } from "@/lib/audius";

const META_KEY = "prism-offline-tracks";
const DONE_KEY = "prism-offline-done";

function readSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {}
}

export function getOfflineTracks(): Track[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? (arr as Track[]) : [];
  } catch {
    return [];
  }
}

function saveMeta(track: Track) {
  const all = getOfflineTracks().filter((t) => t.id !== track.id);
  all.push(track);
  try {
    localStorage.setItem(META_KEY, JSON.stringify(all.slice(-300)));
  } catch {}
}

async function precacheOne(track: Track) {
  const done = readSet(DONE_KEY);
  const streamUrl = `/api/stream/${track.id}`;
  const cached = await caches.match(streamUrl).then((c) => !!c).catch(() => false);
  if (!cached) {
    const res = await fetch(streamUrl);
    if (!res.ok || res.status !== 200) throw new Error(`stream ${res.status}`);
  }
  const art = await fetch(track.artwork).catch(() => null);
  if (!art || !art.ok) throw new Error("artwork");
  saveMeta(track);
  done.add(track.id);
  writeSet(DONE_KEY, done);
}

export async function cacheTracks(
  tracks: Track[],
  onProgress?: (done: number, total: number) => void
): Promise<{ cached: number; failed: number }> {
  const unique = tracks.filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
  let cached = 0;
  let failed = 0;
  let done = 0;
  for (const track of unique) {
    try {
      await precacheOne(track);
      cached++;
    } catch {
      failed++;
    }
    done++;
    onProgress?.(done, unique.length);
  }
  return { cached, failed };
}
