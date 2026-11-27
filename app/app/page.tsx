"use client";

import { useState, useEffect } from "react";
import { usePlayer } from "@/components/PlayerProvider";
import NowPlaying from "@/components/NowPlaying";
import { loadHistory, clearHistory, subscribeToHistory, type Entry as HistoryEntry } from "@/lib/history";
import QueuePanel, { AddToPlaylistMenu } from "@/components/QueuePanel";
import type { Track } from "@/lib/audius";

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function TrackRow({ track, list }: { track: Track; list: Track[] }) {
  const { current, playing, play, toggle } = usePlayer();
  const isCurrent = current?.id === track.id;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => (isCurrent ? toggle() : play(track, list))}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (isCurrent) toggle();
          else play(track, list);
        }
      }}
      className="glass glass-row flex w-full cursor-pointer items-center gap-3 rounded-2xl p-3 text-left"
      aria-label={`${isCurrent && playing ? "Pause" : "Play"} ${track.title}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={track.artwork} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
      <span className="min-w-0 flex-1 overflow-hidden">
        <span className={`line-clamp-2 block text-sm font-medium leading-tight ${isCurrent ? "text-[--accent]" : ""}`}>
          {track.title}
        </span>
        <span className="block truncate text-xs text-white/50">{track.artist}</span>
      </span>
      <span className="shrink-0 text-xs text-white/40">{fmt(track.duration)}</span>
      <span className="shrink-0">
        <AddToPlaylistMenu trackId={track.id} />
      </span>
      <span className="w-6 shrink-0 text-center text-white/70">{isCurrent && playing ? "❚❚" : "▶"}</span>
    </div>
  );
}

export default function Home() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<HistoryEntry[]>([]);
  const [imported, setImported] = useState<Track[]>([]);
  const { play } = usePlayer();
  const [favsCount, setFavsCount] = useState(0);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("prism-favs");
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setFavsCount(parsed.length);
    } catch {}
  }, [recent]);

  useEffect(() => {
    const update = () => setRecent(loadHistory());
    update();
    return subscribeToHistory(update);
  }, []);

  useEffect(() => {
    const update = () => {
      try {
        const raw = window.localStorage.getItem("prism-imported");
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setImported(parsed as Track[]);
      } catch {}
    };
    update();
  }, []);

  async function load(q?: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(q ? `/api/search?q=${encodeURIComponent(q)}` : "/api/trending");
      if (!res.ok) throw new Error("failed");
      setTracks(await res.json());
    } catch {
      setError("Could not load tracks. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-40 pt-[max(1rem,env(safe-area-inset-top))] lg:max-w-6xl lg:px-8">
      <div className="lg:flex lg:items-start lg:gap-10">
        <div className="lg:min-w-0 lg:flex-1">
      <header className="rise mb-6 text-center">
        <h1 className="bg-gradient-to-r from-[#a89cff] via-white to-[#ff9ac8] bg-clip-text text-4xl font-bold tracking-tight text-transparent">
          Prism
        </h1>
        <p className="text-xs text-white/40">liquid glass · free music, no account</p>
        <a href="/import" className="mt-2 inline-block text-xs text-white/40 underline">
          Import from Spotify
        </a>
      </header>

      <form
        className="rise rise-1 glass mb-6 flex items-center rounded-full px-4 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(query.trim() || undefined);
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Audius…"
          aria-label="Search tracks"
          className="w-full bg-transparent text-sm outline-none placeholder:text-white/35"
        />
        <button type="submit" aria-label="Search" className="px-2 text-white/60">⌕</button>
      </form>

      {loading && <p className="py-8 text-center text-sm text-white/50">Loading…</p>}
      {error && <p className="py-8 text-center text-sm text-red-300">{error}</p>}
      {!loading && !error && tracks.length === 0 && (
        <div className="rise rise-2 flex flex-col items-center gap-3">
          <button
            onClick={() => void load()}
            className="glass rounded-2xl px-6 py-4 text-sm text-white/70"
          >
            Tap to load trending music
          </button>
          <a href="/import" className="text-xs text-white/40 underline">
            Import from Spotify
          </a>
        </div>
      )}

      {!loading && imported.length > 0 && (
        <section className="rise rise-1 mb-6">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-xs uppercase tracking-widest text-white/40">From Spotify</h2>
            <a href="/import" className="text-xs text-white/40">
              manage
            </a>
          </div>
          <div className="track-list flex gap-3 overflow-x-auto pb-2">
            {imported.slice(0, 12).map((t) => (
              <button
                key={t.id}
                onClick={() => play(t, imported)}
                className="glass w-24 shrink-0 rounded-2xl p-2 text-left active:scale-95"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.artwork} alt="" className="mb-2 h-20 w-20 rounded-xl object-cover" />
                <span className="block truncate text-xs font-medium">{t.title}</span>
                <span className="block truncate text-[10px] text-white/50">{t.artist}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && recent.length > 0 && (
        <section className="rise rise-1 mb-6">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-xs uppercase tracking-widest text-white/40">Recently played</h2>
            <button onClick={clearHistory} className="text-xs text-white/40 active:scale-95">
              clear
            </button>
          </div>
          <div className="track-list flex gap-3 overflow-x-auto pb-2">
            {recent.slice(0, 12).map((t) => (
              <button
                key={t.id}
                onClick={() => play(t, recent)}
                className="glass w-24 shrink-0 rounded-2xl p-2 text-left active:scale-95"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.artwork} alt="" className="mb-2 h-20 w-20 rounded-xl object-cover" />
                <span className="block truncate text-xs font-medium">{t.title}</span>
                <span className="block truncate text-[10px] text-white/50">{t.artist}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="track-list flex flex-col gap-2">
        {tracks.map((t, i) => (
          <div key={t.id} className={`rise rise-${(i % 3) + 1}`}>
            <TrackRow track={t} list={tracks} />
          </div>
        ))}
      </div>
        </div>

        <aside className="hidden lg:block lg:w-80 lg:shrink-0">
          <div className="sticky top-6 flex flex-col gap-4">
            <section className="glass rounded-3xl p-5">
              <h2 className="mb-3 text-xs uppercase tracking-widest text-white/40">Library</h2>
              <p className="text-sm text-white/60">
                {tracks.length} tracks loaded · {favsCount} favorites · {recent.length} recently played
              </p>
              <p className="mt-3 text-xs text-white/35">
                Use the queue button to build playlists, and the theme picker in the player to restyle the glass.
              </p>
            </section>
            {recent.length > 0 && (
              <section className="glass rounded-3xl p-5">
                <h2 className="mb-3 text-xs uppercase tracking-widest text-white/40">Recent</h2>
                <div className="flex flex-col gap-1">
                  {recent.slice(0, 5).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => play(t, recent)}
                      className="flex items-center gap-2 rounded-xl p-1 text-left text-sm text-white/70 hover:bg-white/5"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={t.artwork} alt="" className="h-8 w-8 rounded-lg object-cover" />
                      <span className="min-w-0 flex-1 truncate text-xs">{t.title}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </aside>
      </div>

      <NowPlaying />
      <QueuePanel tracks={tracks} />
    </main>
  );
}
