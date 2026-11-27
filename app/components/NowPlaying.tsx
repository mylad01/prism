"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePlayer } from "@/components/PlayerProvider";
import Visualizer from "@/components/Visualizer";
import ShareCard from "@/components/ShareCard";
import EqPanel from "@/components/EqPanel";
import { THEMES, applyTheme, hexToRgb, loadTheme, saveTheme, type Theme } from "@/lib/theme";
import { cacheTracks } from "@/lib/offline";

const FALLBACK_ACCENT = "#7c6cff";
const DEFAULT_GLOW = "rgba(124, 108, 255, 0.18)";

function fmt(sec: number) {
  if (!Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function readFavs(): string[] {
  try {
    const raw = localStorage.getItem("prism-favs");
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h, s, l };
}

async function dominantColor(url: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("load failed"));
      img.src = url;
    });
    const size = 24;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      if (a < 128) continue;
      const { h, s, l } = rgbToHsl(r, g, b);
      if (s < 0.25 || l < 0.12 || l > 0.9) continue;
      const key = Math.floor(h * 24);
      const cur = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
      cur.r += r;
      cur.g += g;
      cur.b += b;
      cur.n += 1;
      buckets.set(key, cur);
    }
    let best: { r: number; g: number; b: number; n: number } | null = null;
    for (const v of buckets.values()) if (!best || v.n > best.n) best = v;
    if (!best) return null;
    const hex = (v: number) => Math.round(v / best!.n).toString(16).padStart(2, "0");
    return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
  } catch {
    return null;
  }
}

export default function NowPlaying() {
  const { current, playing, progress, toggle, next, prev, seek, shuffle, toggleShuffle, repeat, cycleRepeat, sleepMinutes, setSleepMinutes, sleepRemaining, playbackRate, cyclePlaybackRate } = usePlayer();
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(false);
  const [favs, setFavs] = useState<string[]>([]);
  const [theme, setTheme] = useState<Theme>(THEMES[0]);
  const [showThemes, setShowThemes] = useState(false);
  const [offlineState, setOfflineState] = useState<{ busy: boolean; done: number; total: number; ok: boolean }>({ busy: false, done: 0, total: 0, ok: false });
  const reduceMotion = useRef(false);

  useEffect(() => {
    const t = loadTheme();
    setTheme(t);
    applyTheme(t);
  }, []);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = requestAnimationFrame(() => setFavs(readFavs()));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    void dominantColor(current.artwork).then((color) => {
      if (cancelled) return;
      const hex = color ?? FALLBACK_ACCENT;
      if (theme.mode === "art") {
        document.documentElement.style.setProperty("--art-accent", hex);
        const [r, g, b] = hexToRgb(hex);
        document.documentElement.style.setProperty("--accent", hex);
        document.documentElement.style.setProperty("--glow", `rgba(${r}, ${g}, ${b}, 0.18)`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [current?.artwork, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!current) {
      applyTheme(theme, theme.mode === "art" ? FALLBACK_ACCENT : undefined);
    }
  }, [current, theme]);

  const pickTheme = useCallback((t: Theme) => {
    setTheme(t);
    saveTheme(t);
    applyTheme(t);
    const art = document.documentElement.style.getPropertyValue("--art-accent");
    applyTheme(t, t.mode === "art" && art ? art : undefined);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const open = useCallback(() => {
    if (reduceMotion.current) {
      setExpanded(true);
      setShown(true);
      return;
    }
    setExpanded(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
  }, []);

  const close = useCallback(() => {
    if (reduceMotion.current) {
      setExpanded(false);
      setShown(false);
      return;
    }
    setShown(false);
    window.setTimeout(() => setExpanded(false), 300);
  }, []);

  const isFav = current ? favs.includes(current.id) : false;

  const saveOffline = async () => {
    if (!current || offlineState.busy) return;
    setOfflineState({ busy: true, done: 0, total: 1, ok: false });
    const { cached } = await cacheTracks([current]);
    setOfflineState({ busy: false, done: 1, total: 1, ok: cached > 0 });
    window.setTimeout(() => setOfflineState({ busy: false, done: 0, total: 0, ok: false }), 2500);
  };

  const toggleFav = () => {
    if (!current) return;
    setFavs((prevFavs) => {
      const nextFavs = prevFavs.includes(current.id)
        ? prevFavs.filter((id) => id !== current.id)
        : [...prevFavs, current.id];
      try {
        localStorage.setItem("prism-favs", JSON.stringify(nextFavs));
      } catch {}
      if (nextFavs.includes(current.id)) void cacheTracks([current]).catch(() => {});
      return nextFavs;
    });
  };

  if (!current || !expanded) {
    if (!current) return null;
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        }}
        aria-label="Open now playing"
        className="glass rise fixed inset-x-0 bottom-0 z-10 cursor-pointer rounded-t-3xl pb-[env(safe-area-inset-bottom)] text-left"
      >
        <div className="relative h-28 overflow-hidden">
          <div className="pointer-events-none absolute inset-0 opacity-25">
            <Visualizer />
          </div>
          <div className="relative flex h-full items-center gap-4 px-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.artwork}
              alt=""
              className={`h-16 w-16 rounded-2xl object-cover shadow-xl transition-transform duration-500 ${playing ? "scale-100" : "scale-90"}`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{current.title}</p>
              <p className="truncate text-xs text-white/50">{current.artist}</p>
              <div
                role="slider"
                aria-label="Seek"
                aria-valuenow={Math.round(progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  seek((e.clientX - r.left) / r.width);
                }}
                className="mt-2 h-1.5 cursor-pointer overflow-hidden rounded-full bg-white/15"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7c6cff] to-[#ff64b4]"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-3 text-xl">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                aria-label="Previous"
                className="px-1"
              >
                ⏮
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
                aria-label={playing ? "Pause" : "Play"}
                className="glass flex h-12 w-12 items-center justify-center rounded-full text-lg active:scale-95"
              >
                {playing ? "❚❚" : "▶"}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label="Next"
                className="px-1"
              >
                ⏭
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 px-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] transition-all duration-300 ease-out max-lg:inset-0 lg:items-center ${
        shown ? "scale-100 opacity-100 translate-y-0" : "scale-90 opacity-0 translate-y-6"
      }`}
      style={{ background: "rgba(0, 0, 0, 0.7)", backdropFilter: "blur(30px)" }}
    >
      <div className="pointer-events-none absolute inset-0 opacity-25">
        <Visualizer />
      </div>
      <div className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden />

      <button
        onClick={close}
        aria-label="Close now playing"
        className="glass absolute right-5 top-[max(1.25rem,env(safe-area-inset-top))] flex h-10 w-10 items-center justify-center rounded-full text-white/80"
      >
        ⌄
      </button>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current.artwork}
        alt=""
        className="relative z-10 h-64 w-64 rounded-3xl object-cover shadow-[0_30px_80px_rgba(0,0,0,0.6)]"
      />

      <div className="relative z-10 mt-2 w-full max-w-sm text-center">
        <p className="truncate text-2xl font-bold">{current.title}</p>
        <p className="truncate text-sm text-white/50">{current.artist}</p>
      </div>

      <div className="relative z-10 flex items-center gap-3 text-xs text-white/50">
        <button
          onClick={() => setSleepMinutes(sleepMinutes === null ? 15 : sleepMinutes === 15 ? 30 : sleepMinutes === 30 ? 60 : null)}
          aria-label="Sleep timer"
          className="glass rounded-full px-3 py-1.5 active:scale-95"
          style={{ color: sleepMinutes !== null ? "var(--accent)" : undefined }}
        >
          {sleepMinutes === null
            ? "☾ off"
            : sleepRemaining !== null
              ? `☾ ${Math.floor(sleepRemaining / 60)}:${(sleepRemaining % 60).toString().padStart(2, "0")}`
              : `☾ ${sleepMinutes}m`}
        </button>
        <button
          onClick={cyclePlaybackRate}
          aria-label="Playback speed"
          className="glass rounded-full px-3 py-1.5 active:scale-95"
          style={{ color: playbackRate !== 1 ? "var(--accent)" : undefined }}
        >
          {playbackRate}×
        </button>
      </div>

      <div className="relative z-10 flex items-center gap-3 text-xs text-white/50">
        <EqPanel />
        <button
          onClick={() => setShowThemes((v) => !v)}
          aria-label="Theme picker"
          aria-pressed={showThemes}
          className="glass rounded-full px-3 py-1.5 active:scale-95"
          style={{ color: theme.id !== "prism" ? "var(--accent)" : undefined }}
        >
          ◐ {theme.name}
        </button>
      </div>

      {showThemes && (
        <div className="glass relative z-10 flex max-w-sm flex-wrap items-center justify-center gap-2 rounded-2xl p-3">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => pickTheme(t)}
              aria-label={`Theme ${t.name}`}
              aria-pressed={t.id === theme.id}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ${
                t.id === theme.id ? "bg-white/10 text-white" : "text-white/60"
              }`}
              style={t.id === theme.id ? { boxShadow: `0 0 0 1px ${t.accent}` } : undefined}
            >
              <span
                className="h-3 w-3 rounded-full"
                style={{ background: t.accent, boxShadow: `0 0 6px ${t.accent}` }}
              />
              {t.name}
              {t.mode === "art" && <span className="text-white/30">✦</span>}
            </button>
          ))}
        </div>
      )}

      <div className="relative z-10 flex w-full max-w-sm flex-wrap items-center justify-center gap-x-3 gap-y-2 text-2xl">
        <button
          onClick={toggleShuffle}
          aria-label="Shuffle"
          aria-pressed={shuffle}
          className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg active:scale-95"
        >
          <span style={{ color: shuffle ? "var(--accent)" : undefined }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.8-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/></svg>
          </span>
        </button>
        <button
          onClick={prev}
          aria-label="Previous"
          className="glass flex h-14 w-14 items-center justify-center rounded-full active:scale-95"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 20 9 12l10-8v16Z"/><rect x="5" y="4" width="2" height="16" rx="1"/></svg>
        </button>
        <button
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="glass flex h-20 w-20 items-center justify-center rounded-full text-2xl active:scale-95"
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <button
          onClick={next}
          aria-label="Next"
          className="glass flex h-14 w-14 items-center justify-center rounded-full text-xl active:scale-95"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 4l10 8-10 8V4Z"/><rect x="17" y="4" width="2" height="16" rx="1"/></svg>
        </button>
        <button
          onClick={cycleRepeat}
          aria-label={repeat === "one" ? "Repeat one" : repeat === "all" ? "Repeat all" : "Repeat off"}
          aria-pressed={repeat !== "off"}
          className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg active:scale-95"
        >
          <span style={{ color: repeat !== "off" ? "var(--accent)" : undefined }}>
            {repeat === "one" ? "↻₁" : "↻"}
          </span>
        </button>
        <button
          onClick={toggleFav}
          aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={isFav}
          className="glass flex h-14 w-14 items-center justify-center rounded-full text-xl active:scale-95"
        >
          <span style={{ color: isFav ? "var(--accent)" : undefined }}>
            {isFav ? "♥" : "♡"}
          </span>
        </button>
        <button
          onClick={() => void saveOffline()}
          aria-label="Save offline"
          title="Cache this track for offline playback"
          className="glass flex h-14 w-14 items-center justify-center rounded-full text-lg active:scale-95"
        >
          {offlineState.busy ? (
            <span className="text-xs text-white/70">
              {offlineState.done}/{offlineState.total}
            </span>
          ) : (
            <span style={{ color: offlineState.ok ? "var(--accent)" : undefined }}>
              {offlineState.ok ? (
                "✓"
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/></svg>
              )}
            </span>
          )}
        </button>
        <ShareCard />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        <div
          role="slider"
          aria-label="Seek"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            seek((e.clientX - r.left) / r.width);
          }}
          className="h-1.5 cursor-pointer overflow-hidden rounded-full bg-white/15"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#7c6cff] to-[#ff64b4]"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-white/50">
          <span>{fmt(current.duration * progress)}</span>
          <span>-{fmt(current.duration * (1 - progress))}</span>
        </div>
      </div>
    </div>
  );
}
