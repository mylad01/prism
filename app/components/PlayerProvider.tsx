"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Track } from "@/lib/audius";
import { recordPlayed } from "@/lib/history";

type PlayerState = {
  current: Track | null;
  playing: boolean;
  progress: number; // 0..1
  queue: Track[];
  analyser: AnalyserNode | null;
  play: (track: Track, queue?: Track[]) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
  shuffle: boolean;
  toggleShuffle: () => void;
  repeat: RepeatMode;
  cycleRepeat: () => void;
  sleepMinutes: number | null;
  setSleepMinutes: (min: number | null) => void;
  sleepRemaining: number | null;
  playbackRate: number;
  cyclePlaybackRate: () => void;
  crossfadeTo: (track: Track) => void;
  crossfade: boolean;
  toggleCrossfade: () => void;
  setEqBand: (index: 0 | 1 | 2, db: number) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (from: number, to: number) => void;
  radio: boolean;
  toggleRadio: () => void;
};

type RepeatMode = "off" | "all" | "one";

const CROSSFADE_S = 0.8;

const Ctx = createContext<PlayerState | null>(null);

export function usePlayer() {
  const p = useContext(Ctx);
  if (!p) throw new Error("usePlayer outside provider");
  return p;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const eqRef = useRef<BiquadFilterNode[] | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const playRef = useRef<(t: Track) => void>(() => {});
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [queue, setQueue] = useState<Track[]>([]);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("all");
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null);
  const sleepDeadlineRef = useRef<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const playbackRateRef = useRef(1);

  const setSleep = useCallback((min: number | null) => {
    setSleepMinutes(min);
    sleepDeadlineRef.current = min === null ? null : Date.now() + min * 60_000;
    setSleepRemaining(min === null ? null : min * 60);
  }, []);

  useEffect(() => {
    if (sleepMinutes === null) return;
    const id = window.setInterval(() => {
      const deadline = sleepDeadlineRef.current;
      if (deadline === null) return;
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setSleepRemaining(left);
      if (left <= 0) {
        audioRef.current?.pause();
        setPlaying(false);
        setSleep(null);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepMinutes, setSleep]);

  const cyclePlaybackRate = useCallback(() => {
    setPlaybackRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : r === 1.5 ? 0.75 : 1));
  }, []);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    const audio = audioRef.current;
    if (audio) audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    shuffleRef.current = shuffle;
    try {
      localStorage.setItem("prism-shuffle", String(shuffle));
    } catch {}
  }, [shuffle]);

  useEffect(() => {
    repeatRef.current = repeat;
    try {
      localStorage.setItem("prism-repeat", repeat);
    } catch {}
  }, [repeat]);

  useEffect(() => {
    try {
      setShuffle(localStorage.getItem("prism-shuffle") === "true");
      const r = localStorage.getItem("prism-repeat");
      if (r === "off" || r === "one") setRepeat(r);
    } catch {}
  }, []);

  const ensureGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!ctxRef.current) {
      const ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audio);
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      // Equalizer: 3-band peaking/shelf chain
      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 200;
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1200;
      mid.Q.value = 1;
      const treble = ctx.createBiquadFilter();
      treble.type = "highshelf";
      treble.frequency.value = 4000;
      const eq = [bass, mid, treble];
      eqRef.current = eq;
      src.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      const gain = ctx.createGain();
      gainRef.current = gain;
      treble.connect(gain);
      gain.connect(an);
      an.connect(ctx.destination);
      ctxRef.current = ctx;
      setAnalyser(an);
    }
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
  }, []);

  const setEqBand = useCallback((index: 0 | 1 | 2, db: number) => {
    const bands = eqRef.current;
    const band = bands?.[index];
    if (band) band.gain.value = Math.max(-10, Math.min(10, db));
  }, []);

  const crossfadeTo = useCallback(
    (track: Track) => {
      const audio = audioRef.current;
      const gain = gainRef.current;
      if (!audio || !gain) {
        playRef.current(track);
        return;
      }
      const ctx = ctxRef.current;
      const now = ctx ? ctx.currentTime : 0;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + CROSSFADE_S);
      window.setTimeout(() => {
        playRef.current(track);
        const at = (ctxRef.current ? ctxRef.current.currentTime : 0) + 0.05;
        const g = gainRef.current;
        if (g && ctxRef.current) {
          g.gain.cancelScheduledValues(at);
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(1, at + CROSSFADE_S);
        }
      }, CROSSFADE_S * 1000);
    },
    []
  );

  const play = useCallback(
    (track: Track, q?: Track[]) => {
      const audio = audioRef.current;
      if (!audio) return;
      ensureGraph();
      if (q) setQueue(q);
      setCurrent(track);
      audio.src = `/api/stream/${track.id}`;
      audio.playbackRate = playbackRateRef.current;
      recordPlayed(track);
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    },
    [ensureGraph]
  );
  playRef.current = play;

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!current) return;
      const list = queue.length ? queue : [current];
      const i = list.findIndex((t) => t.id === current.id);
      if (dir === 1 && shuffleRef.current && list.length > 1) {
        const others = list.filter((t) => t.id !== current.id);
        play(others[Math.floor(Math.random() * others.length)]);
        return;
      }
      const nextI = i + dir;
      if (dir === 1 && repeatRef.current === "off" && nextI >= list.length) {
        if (radioRef.current && current) {
          void (async () => {
            try {
              const res = await fetch(`/api/trending`);
              if (!res.ok) return;
              const more: Track[] = await res.json();
              const fresh = more.filter((t) => !list.some((q) => q.id === t.id)).slice(0, 10);
              if (!fresh.length) return;
              setQueue([...list, ...fresh]);
              crossfadeRef.current ? crossfadeTo(fresh[0]) : play(fresh[0]);
            } catch {}
          })();
        }
        return;
      }
      const nextTrack = list[(nextI + list.length) % list.length];
      if (nextTrack) crossfadeRef.current ? crossfadeTo(nextTrack) : play(nextTrack);
    },
    [current, queue, play, crossfadeTo]
  );

  const stepRef = useRef(step);
  stepRef.current = step;

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (audio.paused) {
      ensureGraph();
      void audio.play().then(() => setPlaying(true));
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, [current, ensureGraph]);

  const seek = useCallback((t: number) => {
    const audio = audioRef.current;
    if (audio && audio.duration) audio.currentTime = t * audio.duration;
  }, []);

  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = "anonymous";
    audioRef.current = audio;
    const onTime = () =>
      setProgress(audio.duration ? audio.currentTime / audio.duration : 0);
    const onEnd = () => {
      if (repeatRef.current === "one") {
        audio.currentTime = 0;
        void audio.play().catch(() => setPlaying(false));
        return;
      }
      stepRef.current(1);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
      audio.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [crossfade, setCrossfade] = useState(true);
  const crossfadeRef = useRef(true);
  const toggleCrossfade = useCallback(() => setCrossfade((c) => !c), []);
  useEffect(() => {
    crossfadeRef.current = crossfade;
  }, [crossfade]);

  const [radio, setRadio] = useState(false);
  const radioRef = useRef(false);
  const toggleRadio = useCallback(() => setRadio((r) => !r), []);
  useEffect(() => {
    radioRef.current = radio;
  }, [radio]);

  const playNext = useCallback(
    (track: Track) => {
      setQueue((q) => {
        const without = q.filter((t) => t.id !== track.id);
        const at = current ? q.findIndex((t) => t.id === current.id) + 1 : 0;
        without.splice(at, 0, track);
        return without;
      });
    },
    [current]
  );

  const removeFromQueue = useCallback((index: number) => {
    setQueue((q) => q.filter((_, i) => i !== index));
  }, []);

  const reorderQueue = useCallback((from: number, to: number) => {
    setQueue((q) => {
      if (from === to || from < 0 || to < 0 || from >= q.length || to >= q.length) return q;
      const next = [...q];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  return (
    <Ctx.Provider
      value={{ current, playing, progress, queue, analyser, play, toggle, next: () => step(1), prev: () => step(-1), seek, shuffle, toggleShuffle: () => setShuffle((s) => !s), repeat, cycleRepeat: () => setRepeat((r) => (r === "all" ? "one" : r === "one" ? "off" : "all")), sleepMinutes, setSleepMinutes: setSleep, sleepRemaining, playbackRate, cyclePlaybackRate, crossfadeTo, crossfade, toggleCrossfade, setEqBand, playNext, removeFromQueue, reorderQueue, radio, toggleRadio }}
    >
      {children}
    </Ctx.Provider>
  );
}
