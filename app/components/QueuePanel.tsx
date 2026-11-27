"use client";

import { useEffect, useMemo, useState } from "react";
import { usePlayer } from "@/components/PlayerProvider";
import type { Track } from "@/lib/audius";
import { enhance } from "@/lib/enhance";
import {
  addToPlaylist,
  createPlaylist,
  deletePlaylist,
  loadPlaylists,
  removeFromPlaylist,
  subscribeToPlaylists,
  type Playlist,
} from "@/lib/library";

function usePlaylists() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  useEffect(() => {
    setPlaylists(loadPlaylists());
    return subscribeToPlaylists(() => setPlaylists(loadPlaylists()));
  }, []);
  return playlists;
}

export function AddToPlaylistMenu({ trackId }: { trackId: string }) {
  const [open, setOpen] = useState(false);
  const playlists = usePlaylists();

  return (
    <span className="relative">
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-label="Add to playlist"
        aria-expanded={open}
        className="glass rounded-full px-2.5 py-1 text-xs text-white/60"
      >
        ＋
      </button>
      {open && (
        <span className="glass absolute right-0 z-40 mt-2 flex w-44 flex-col rounded-2xl p-2 text-xs">
          {playlists.length === 0 && (
            <span className="px-2 py-1.5 text-white/40">No playlists yet</span>
          )}
          {playlists.map((p) => (
            <button
              key={p.id}
              onClick={(e) => {
                e.stopPropagation();
                addToPlaylist(p.id, trackId);
                setOpen(false);
              }}
              className="truncate rounded-lg px-2 py-1.5 text-left text-white/70 hover:text-white"
            >
              {p.name}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

export default function QueuePanel({ tracks }: { tracks: Track[] }) {
  const { current, queue, play, playNext, removeFromQueue, reorderQueue, radio, toggleRadio } = usePlayer();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"queue" | "playlists">("queue");
  const [name, setName] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [enhanceLoading, setEnhanceLoading] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, Track[]>>({});
  const playlists = usePlaylists();

  const byId = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);

  function playPlaylist(p: Playlist) {
    const resolved = p.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
    if (resolved.length) play(resolved[0], resolved);
  }

  async function runEnhance(p: Playlist) {
    const seeds = p.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t))
      .map(({ id, title, artist }) => ({ id, title, artist }));
    const input = seeds.length
      ? seeds
      : [{ id: p.id, title: p.name, artist: p.name }];
    setEnhanceLoading(p.id);
    try {
      const result = await enhance(input, p.trackIds);
      setSuggestions((s) => ({ ...s, [p.id]: result }));
    } finally {
      setEnhanceLoading(null);
    }
  }

  function dismissSuggestions(p: Playlist) {
    setSuggestions((s) => {
      const next = { ...s };
      delete next[p.id];
      return next;
    });
  }

  function addSuggestion(playlistId: string, track: Track) {
    addToPlaylist(playlistId, track.id);
    setSuggestions((s) => ({
      ...s,
      [playlistId]: (s[playlistId] ?? []).filter((t) => t.id !== track.id),
    }));
  }

  if (!open) {
    return (
      <div className="fixed bottom-24 right-4 z-30">
        <button
          onClick={() => setOpen(true)}
          className="glass rounded-full px-4 py-2 text-sm text-white/70"
          aria-label="Open queue and playlists"
        >
          Queue
        </button>
      </div>
    );
  }

  return (
    <div
      className="glass rise fixed inset-x-4 bottom-24 z-30 flex max-h-[55vh] flex-col rounded-2xl p-4"
      role="dialog"
      aria-label="Queue and playlists"
    >
      <div className="mb-3 flex items-center gap-2">
        {(["queue", "playlists"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-3 py-1 text-xs capitalize ${
              tab === t ? "glass text-white" : "text-white/50"
            }`}
          >
            {t}
          </button>
        ))}
        <button
          onClick={() => setOpen(false)}
          className="ml-auto text-white/50"
          aria-label="Close panel"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === "queue" && (
          <div className="flex flex-col gap-1">
            <button
              onClick={toggleRadio}
              aria-pressed={radio}
              className={`self-start rounded-full px-3 py-1 text-[10px] ${radio ? "glass text-[--accent]" : "text-white/50"}`}
            >
              ⟳ Radio {radio ? "on" : "off"}
            </button>
            {queue.length === 0 && (
              <p className="py-4 text-center text-xs text-white/40">
                Queue is empty — play something.
              </p>
            )}
            {queue.map((t, i) => {
              const isCurrent = current?.id === t.id;
              return (
                <div
                  key={t.id}
                  className={`flex items-center gap-2 rounded-xl p-2 ${
                    isCurrent ? "glass text-[--accent]" : "text-white/70"
                  }`}
                >
                  <button onClick={() => play(t)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm">{t.title}</span>
                    <span className="block truncate text-xs text-white/40">{t.artist}</span>
                  </button>
                  <button
                    onClick={() => playNext(t)}
                    aria-label={`Play ${t.title} next`}
                    className="px-1 text-xs text-white/40 active:scale-95"
                  >
                    ▶⃞
                  </button>
                  <button
                    onClick={() => reorderQueue(i, i - 1)}
                    disabled={i === 0}
                    aria-label={`Move ${t.title} up`}
                    className="px-1 text-xs text-white/40 disabled:opacity-25 active:scale-95"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => reorderQueue(i, i + 1)}
                    disabled={i === queue.length - 1}
                    aria-label={`Move ${t.title} down`}
                    className="px-1 text-xs text-white/40 disabled:opacity-25 active:scale-95"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => removeFromQueue(i)}
                    aria-label={`Remove ${t.title} from queue`}
                    className="px-1 text-xs text-white/40 active:scale-95"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === "playlists" && (
          <div className="flex flex-col gap-2">
            <form
              className="glass flex items-center rounded-full px-3 py-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (createPlaylist(name)) setName("");
              }}
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="New playlist name…"
                aria-label="Playlist name"
                className="w-full bg-transparent text-xs outline-none placeholder:text-white/35"
              />
              <button type="submit" className="px-2 text-white/60" aria-label="Create playlist">
                ＋
              </button>
            </form>

            {playlists.length === 0 && (
              <p className="py-4 text-center text-xs text-white/40">No playlists yet.</p>
            )}

            {playlists.map((p) => {
              const expanded = expandedId === p.id;
              const resolved = p.trackIds.map((id) => byId.get(id) ?? null);
              const playable = resolved.filter(Boolean) as Track[];
              return (
                <div key={p.id} className="glass rounded-2xl p-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setExpandedId(expanded ? null : p.id)}
                      className="min-w-0 flex-1 truncate text-left text-sm text-white/80"
                      aria-expanded={expanded}
                    >
                      {p.name}{" "}
                      <span className="text-xs text-white/40">({p.trackIds.length})</span>
                    </button>
                    <button
                      onClick={() => runEnhance(p)}
                      disabled={enhanceLoading === p.id}
                      className="px-1.5 text-xs text-white/70 disabled:text-white/25 active:scale-95"
                      aria-label={`Enhance ${p.name} with suggestions`}
                      aria-busy={enhanceLoading === p.id}
                    >
                      {enhanceLoading === p.id ? "…" : "✨"}
                    </button>
                    <button
                      onClick={() => playPlaylist(p)}
                      disabled={playable.length === 0}
                      className="px-1.5 text-white/70 disabled:text-white/25"
                      aria-label={`Play ${p.name}`}
                    >
                      ▶
                    </button>
                    <button
                      onClick={() => deletePlaylist(p.id)}
                      className="px-1.5 text-white/40"
                      aria-label={`Delete ${p.name}`}
                    >
                      ✕
                    </button>
                  </div>
                  {suggestions[p.id] !== undefined && (
                    <div className="mt-1 rounded-xl bg-white/5 p-1.5">
                      <div className="flex items-center px-1 pb-1">
                        <span className="flex-1 text-[10px] uppercase tracking-wide text-white/40">
                          ✨ Enhanced suggestions
                        </span>
                        <button
                          onClick={() => dismissSuggestions(p)}
                          className="px-1 text-[10px] text-white/40"
                          aria-label={`Dismiss suggestions for ${p.name}`}
                        >
                          ✕
                        </button>
                      </div>
                      {suggestions[p.id].length === 0 ? (
                        <p className="px-1 pb-1 text-xs text-white/40">
                          No suggestions found.
                        </p>
                      ) : (
                        suggestions[p.id].map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center gap-2 rounded-lg px-1 py-1 text-xs text-white/70"
                          >
                            {t.artwork ? (
                              <img
                                src={t.artwork}
                                alt=""
                                className="h-7 w-7 shrink-0 rounded-md object-cover"
                              />
                            ) : (
                              <span className="h-7 w-7 shrink-0 rounded-md bg-white/10" />
                            )}
                            <span className="min-w-0 flex-1 truncate">
                              <span className="block truncate">{t.title}</span>
                              <span className="block truncate text-white/40">{t.artist}</span>
                            </span>
                            <button
                              onClick={() => addSuggestion(p.id, t)}
                              className="px-1.5 text-white/70 active:scale-95"
                              aria-label={`Add ${t.title} to ${p.name}`}
                            >
                              ＋
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                  {expanded && (
                    <div className="mt-1 flex flex-col gap-1">
                      {resolved.map((t, i) =>
                        t ? (
                          <button
                            key={`${t.id}-${i}`}
                            onClick={() => play(t, playable)}
                            className="flex items-center gap-2 rounded-lg px-2 py-1 text-left text-xs text-white/70"
                          >
                            <span className="min-w-0 flex-1 truncate">{t.title}</span>
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFromPlaylist(p.id, i);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.stopPropagation();
                                  removeFromPlaylist(p.id, i);
                                }
                              }}
                              className="text-white/30"
                              aria-label={`Remove ${t.title} from ${p.name}`}
                            >
                              ✕
                            </span>
                          </button>
                        ) : (
                          <span
                            key={`missing-${i}`}
                            className="px-2 py-1 text-xs italic text-white/30"
                          >
                            not loaded
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
