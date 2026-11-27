"use client";

import type { Track } from "./audius";

const STORAGE_KEY = "prism-history";
const CHANGE_EVENT = "prism-history-changed";
const MAX = 50;

type Entry = Track & { playedAt: number };
export type { Entry };

export function loadHistory(): Entry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Entry[]) : [];
  } catch {
    return [];
  }
}

export function recordPlayed(track: Track): void {
  if (typeof window === "undefined") return;
  const rest = loadHistory().filter((e) => e.id !== track.id);
  const next = [{ ...track, playedAt: Date.now() }, ...rest].slice(0, MAX);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function clearHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {}
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function subscribeToHistory(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}
