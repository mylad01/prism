"use client";

import { useState } from "react";
import { usePlayer } from "@/components/PlayerProvider";

export default function ShareCard() {
  const { current } = usePlayer();
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function share() {
    if (!current || status === "busy") return;
    setStatus("busy");
    try {
      const accent =
        getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7c6cff";
      const url = `/api/share-card?title=${encodeURIComponent(current.title)}&artist=${encodeURIComponent(current.artist)}&accent=${encodeURIComponent(accent)}&artwork=${encodeURIComponent(current.artwork)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("card failed");
      const blob = await res.blob();
      const file = new File([blob], "prism.png", { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (d: { files?: File[] }) => boolean;
        share?: (d: { files?: File[]; title?: string; text?: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: current.title, text: `${current.artist} — on Prism` });
      } else {
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = objUrl;
        a.download = "prism.png";
        a.click();
        URL.revokeObjectURL(objUrl);
      }
      setStatus("done");
    } catch {
      setStatus("error");
    } finally {
      setTimeout(() => setStatus("idle"), 2000);
    }
  }

  return (
    <button
      onClick={share}
      aria-label="Share"
      disabled={!current}
      className="glass flex h-11 w-11 items-center justify-center rounded-full text-lg active:scale-95 disabled:opacity-40"
    >
      {status === "busy" ? "…" : status === "done" ? "✓" : status === "error" ? "✕" : "⤴"}
    </button>
  );
}
