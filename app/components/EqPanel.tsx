"use client";

import { useState } from "react";
import { usePlayer } from "@/components/PlayerProvider";

const BANDS: { label: string; index: 0 | 1 | 2; db: number }[] = [
  { label: "Bass", index: 0, db: 6 },
  { label: "Flat", index: 1, db: 0 },
  { label: "Vocal", index: 2, db: 3 },
];

export default function EqPanel() {
  const { setEqBand, crossfade, toggleCrossfade } = usePlayer();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<string | null>(null);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Equalizer"
        aria-expanded={open}
        className="glass rounded-full px-3 py-1.5 active:scale-95"
        style={{ color: preset ? "var(--accent)" : undefined }}
      >
        ◉ EQ
      </button>
      {open && (
        <div className="glass absolute bottom-10 left-0 z-20 w-56 rounded-2xl p-3">
          <div className="mb-2 flex gap-1">
            {BANDS.map((b) => (
              <button
                key={b.label}
                onClick={() => {
                  BANDS.forEach((x) => setEqBand(x.index, x.index === b.index ? b.db : 0));
                  setPreset(b.label);
                }}
                className={`flex-1 rounded-full px-2 py-1 text-[10px] ${preset === b.label ? "bg-white/20 text-white" : "text-white/60"}`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <button
            onClick={toggleCrossfade}
            aria-label="Crossfade"
            aria-pressed={crossfade}
            className="w-full rounded-full px-2 py-1 text-[10px] text-white/60"
            style={{ color: crossfade ? "var(--accent)" : undefined }}
          >
            {crossfade ? "Crossfade on" : "Crossfade off"}
          </button>
        </div>
      )}
    </div>
  );
}
