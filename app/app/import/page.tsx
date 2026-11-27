"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Track } from "@/lib/audius";
import { createPlaylist, addToPlaylist } from "@/lib/library";
import { bestMatch } from "@/lib/import-match";

type SpotifyTrack = { name: string; artist: string; artwork: string; duration_ms: number };
type Matched = { track: Track; score: number };

const IMPORTED_KEY = "prism-imported";

function loadImported(): Track[] {
  try {
    const raw = window.localStorage.getItem(IMPORTED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Track[]) : [];
  } catch {
    return [];
  }
}

function saveImported(tracks: Track[]): void {
  const prev = loadImported();
  const merged = [...tracks, ...prev.filter((p) => !tracks.some((t) => t.id === p.id))];
  try {
    window.localStorage.setItem(IMPORTED_KEY, JSON.stringify(merged));
  } catch {}
}

// Map Spotify tracks to playable Audius tracks, a few at a time.
async function matchAll(spotify: SpotifyTrack[], onProgress: (done: number) => void) {
  const matched: Matched[] = [];
  const unmatched: SpotifyTrack[] = [];
  let done = 0;
  const queue = spotify.map((s, i) => ({ s, i }));
  async function worker() {
    while (queue.length) {
      const entry = queue.shift();
      if (!entry) return;
      const { s, i } = entry;
      const query = `${s.artist} ${s.name}`.trim() || s.name;
      let found: Matched | null = null;
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        const candidates: Track[] = res.ok ? await res.json() : [];
        const best = bestMatch({ title: s.name, artist: s.artist }, candidates);
        if (best) {
          const c = best.item;
          found = {
            score: best.score,
            track: {
              id: `spotify-imported:${c.id}:${i}`,
              title: s.name,
              artist: s.artist,
              artwork: c.artwork || s.artwork,
              duration: c.duration || Math.round(s.duration_ms / 1000),
            },
          };
        }
      } catch {}
      if (found) matched.push(found);
      else unmatched.push(s);
      onProgress(++done);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return { matched, unmatched };
}

export default function ImportPage() {
  const [status, setStatus] = useState("connecting");
  const [matched, setMatched] = useState<Matched[]>([]);
  const [unmatched, setUnmatched] = useState<SpotifyTrack[]>([]);
  const [tab, setTab] = useState<"matched" | "unmatched">("matched");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [imported, setImported] = useState(false);
  const [playlists, setPlaylists] = useState<{ id: string; name: string; trackCount: number }[]>([]);
  const [playlistBusy, setPlaylistBusy] = useState("");

  useEffect(() => {
    const update = () => setImported(loadImported().length > 0);
    update();
  }, []);

  const runMatching = useCallback(async (source: SpotifyTrack[]) => {
    setProgress({ done: 0, total: source.length });
    const { matched, unmatched } = await matchAll(source, (done) =>
      setProgress({ done, total: source.length })
    );
    setMatched((m) => [...m, ...matched]);
    setUnmatched((u) => [...u, ...unmatched]);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/spotify/likes?limit=200&offset=0");
        if (res.status === 401) {
          setStatus("not_connected");
          return;
        }
        if (!res.ok) {
          setStatus("error");
          return;
        }
        const json = (await res.json()) as { tracks: SpotifyTrack[]; total: number };
        setStatus(json.tracks.length ? "matching" : "empty");
        if (json.tracks.length) await runMatching(json.tracks);
      } catch {
        setStatus("error");
      }
    })();
  }, [runMatching]);

  async function importAll() {
    saveImported(matched.map((m) => m.track));
    setImported(true);
  }

  async function importPlaylist(id: string, name: string) {
    setPlaylistBusy(id);
    try {
      const res = await fetch(`/api/spotify/playlists?id=${encodeURIComponent(id)}`);
      if (!res.ok) return;
      const json = (await res.json()) as { tracks: SpotifyTrack[] };
      if (!json.tracks.length) return;
      const { matched: pm } = await matchAll(json.tracks, () => {});
      if (!pm.length) return;
      const tracks = pm.map((m) => m.track);
      saveImported(tracks);
      const pl = createPlaylist(name);
      if (pl) tracks.forEach((t) => addToPlaylist(pl.id, t.id));
      setImported(true);
    } finally {
      setPlaylistBusy("");
    }
  }

  if (status === "not_connected") {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">Import from Spotify</h1>
        <p className="text-sm text-white/50">Connect your Spotify account to bring your likes into Prism.</p>
        <a href="/api/spotify/connect" className="glass rounded-2xl px-6 py-3 text-sm active:scale-95">
          Connect Spotify
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-40 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="mb-6 text-center">
        <h1 className="bg-gradient-to-r from-[#a89cff] via-white to-[#ff9ac8] bg-clip-text text-3xl font-bold tracking-tight text-transparent">
          Import from Spotify
        </h1>
        <p className="mt-1 text-xs text-white/40">
          {status === "matching" && `Matching your likes… ${progress.done}/${progress.total}`}
          {status === "empty" && "No saved tracks found on your Spotify account."}
          {status === "error" && "Could not reach Spotify. Check the API keys and try again."}
          {status === "connecting" && "Loading…"}
        </p>
      </header>

      {progress.total > 0 && progress.done < progress.total && (
        <div className="glass mb-6 h-1.5 overflow-hidden rounded-full">
          <div
            className="h-full rounded-full bg-[--accent] transition-all"
            style={{ width: `${(progress.done / progress.total) * 100}%` }}
          />
        </div>
      )}

      {matched.length > 0 && (
        <div className="mb-6 flex items-center justify-between px-1">
          <div className="flex gap-2 text-xs">
            <button
              onClick={() => setTab("matched")}
              className={`glass rounded-full px-3 py-1.5 ${tab === "matched" ? "text-[--accent]" : "text-white/50"}`}
            >
              Matched ({matched.length})
            </button>
            <button
              onClick={() => setTab("unmatched")}
              className={`glass rounded-full px-3 py-1.5 ${tab === "unmatched" ? "text-[--accent]" : "text-white/50"}`}
            >
              Unmatched ({unmatched.length})
            </button>
          </div>
          {tab === "matched" && (
            <button onClick={() => void importAll()} className="glass rounded-full px-3 py-1.5 text-xs active:scale-95">
              Import all
            </button>
          )}
        </div>
      )}

      {imported && (
        <p className="mb-4 px-1 text-xs text-white/50">
          Imported — your tracks are on the home page under “From Spotify”.
        </p>
      )}

      {tab === "matched" && (
        <div className="flex flex-col gap-2">
          {matched.map((m) => (
            <div key={m.track.id} className="glass flex items-center gap-3 rounded-2xl p-3">
              {m.track.artwork && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.track.artwork} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
              )}
              <span className="min-w-0 flex-1 overflow-hidden">
                <span className="block truncate text-sm font-medium">{m.track.title}</span>
                <span className="block truncate text-xs text-white/50">{m.track.artist}</span>
              </span>
              <span className="shrink-0 text-xs text-white/40">{Math.round(m.score * 100)}%</span>
            </div>
          ))}
        </div>
      )}

      {tab === "unmatched" && (
        <div className="flex flex-col gap-2">
          {unmatched.map((s, i) => (
            <div key={`${s.name}-${i}`} className="glass flex items-center gap-3 rounded-2xl p-3 opacity-60">
              {s.artwork && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.artwork} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
              )}
              <span className="min-w-0 flex-1 overflow-hidden">
                <span className="block truncate text-sm">{s.name}</span>
                <span className="block truncate text-xs text-white/50">{s.artist || "Unknown artist"}</span>
              </span>
              <span className="shrink-0 text-xs text-white/40">no match</span>
            </div>
          ))}
        </div>
      )}

      <section className="mt-8">
        <h2 className="mb-2 px-1 text-xs uppercase tracking-widest text-white/40">Import a playlist</h2>
        <button
          onClick={async () => {
            if (playlists.length) return;
            try {
              const res = await fetch("/api/spotify/playlists");
              if (res.ok) setPlaylists(((await res.json()) as { playlists: typeof playlists }).playlists);
            } catch {}
          }}
          className="glass rounded-2xl px-4 py-2 text-xs text-white/60"
        >
          {playlists.length ? "Choose a playlist" : "Load my Spotify playlists"}
        </button>
        <div className="mt-2 flex flex-col gap-2">
          {playlists.map((p) => (
            <div key={p.id} className="glass flex items-center gap-3 rounded-2xl p-3">
              <span className="min-w-0 flex-1 overflow-hidden">
                <span className="block truncate text-sm">{p.name}</span>
                <span className="block text-xs text-white/50">{p.trackCount} tracks</span>
              </span>
              <button
                disabled={playlistBusy === p.id}
                onClick={() => void importPlaylist(p.id, p.name)}
                className="glass shrink-0 rounded-full px-3 py-1.5 text-xs active:scale-95 disabled:opacity-50"
              >
                {playlistBusy === p.id ? "Importing…" : "Import"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <Link href="/" className="mt-8 inline-block px-1 text-xs text-white/40 underline">
        Back to Prism
      </Link>
    </main>
  );
}
