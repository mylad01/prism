"use client";

import { useEffect, useRef, useState } from "react";
import { usePlayer } from "./PlayerProvider";

type Style = "Rings" | "Liquid" | "Wave" | "Particles" | "Pulse";
const STYLES: Style[] = ["Rings", "Liquid", "Wave", "Particles", "Pulse"];

export default function Visualizer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { analyser, playing, progress } = usePlayer();
  const stateRef = useRef({ analyser, playing, progress });
  stateRef.current = { analyser, playing, progress };

  const [style, setStyle] = useState<Style>("Rings");
  const styleRef = useRef<Style>("Rings");
  const [labelVisible, setLabelVisible] = useState(false);
  const labelTimer = useRef<number | undefined>(undefined);

  const pickStyle = () => {
    setStyle((s) => {
      const next = STYLES[(STYLES.indexOf(s) + 1) % STYLES.length];
      styleRef.current = next;
      setLabelVisible(true);
      window.clearTimeout(labelTimer.current);
      labelTimer.current = window.setTimeout(() => setLabelVisible(false), 1200);
      return next;
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    let last = performance.now();
    const freq = new Uint8Array(256);
    const time = new Uint8Array(512);
    const smooth = new Float32Array(256);
    const blob = new Float32Array(96);
    const N_PARTICLES = 90;
    const parts = Array.from({ length: N_PARTICLES }, () => ({
      x: Math.random(), y: Math.random(),
      vx: 0, vy: 0, hue: Math.random() * 360,
    }));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { analyser: an, playing: on, progress: p } = stateRef.current;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth * dpr;
      const h = canvas.clientHeight * dpr;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);

      const still = reduced.matches;
      const step = still ? 0 : dt;
      t += step;
      const active = on && !still;

      if (an) {
        an.getByteFrequencyData(freq);
        if (still) {
          for (let i = 0; i < freq.length; i++) smooth[i] = freq[i] / 255;
        } else {
          const k = active ? 0.35 : 0.08;
          for (let i = 0; i < freq.length; i++) {
            const v = freq[i] / 255;
            smooth[i] += (v - smooth[i]) * k;
          }
        }
      } else {
        freq.fill(0);
        smooth.fill(0);
      }
      if (an && active) an.getByteTimeDomainData(time);
      else for (let i = 0; i < time.length; i++) time[i] = 128;

      const cx = w / 2;
      const cy = h / 2;
      const base = Math.min(w, h) * 0.22;
      const hueShift = t * 40 + (p ?? 0) * 120;
      const style = styleRef.current;

      const hueAt = (ring: number) => (200 + ring * 45 + hueShift) % 360;
      const bass = smooth[2];

      const drawRings = () => {
        for (let ring = 0; ring < 3; ring++) {
          const points = 90;
          const rBase = base + ring * base * 0.45;
          ctx.beginPath();
          for (let i = 0; i <= points; i++) {
            const a = (i / points) * Math.PI * 2 - Math.PI / 2 + t * (ring % 2 ? -0.3 : 0.3);
            const bin = smooth[Math.floor((i / points) * (smooth.length - 1))];
            const r = rBase * (1 + bin * (0.55 - ring * 0.1)) + Math.sin(a * 5 + t * 2 + ring) * 6 * dpr;
            const x = cx + Math.cos(a) * r;
            const y = cy + Math.sin(a) * r;
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.closePath();
          const hue = hueAt(ring);
          ctx.strokeStyle = `hsla(${hue}, 95%, ${active ? 65 - ring * 8 : 45}%, ${0.85 - ring * 0.25})`;
          ctx.lineWidth = (3 - ring * 0.7) * dpr;
          ctx.shadowColor = `hsla(${hue}, 95%, 60%, 0.8)`;
          ctx.shadowBlur = 24 * dpr;
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * (0.9 + bass * 0.9));
        g.addColorStop(0, `hsla(${(210 + hueShift) % 360}, 90%, 70%, ${0.25 + bass * 0.35})`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };

      const drawLiquid = () => {
        const points = blob.length - 1;
        for (let i = 0; i <= points; i++) {
          const a = (i / points) * Math.PI * 2;
          const bin = smooth[Math.floor((i / points) * (smooth.length - 1))];
          const noise =
            Math.sin(a * 3 + t * 1.1) * 0.07 +
            Math.sin(a * 5 - t * 0.7 + 1.7) * 0.05 +
            Math.sin(a * 9 + t * 1.6) * 0.03;
          blob[i] += (base * (1 + noise + bin * 0.65 + bass * 0.2) - blob[i]) * (still ? 1 : 0.2);
        }
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const a = (i / points) * Math.PI * 2;
          const x = cx + Math.cos(a) * blob[i];
          const y = cy + Math.sin(a) * blob[i];
          if (i === 0) ctx.moveTo(x, y);
          else {
            const px = cx + Math.cos(a - (Math.PI * 2) / points) * blob[i - 1];
            const py = cy + Math.sin(a - (Math.PI * 2) / points) * blob[i - 1];
            ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
          }
        }
        ctx.closePath();
        const hue = hueAt(1.5);
        const g = ctx.createRadialGradient(cx, cy, base * 0.3, cx, cy, base * 1.6);
        g.addColorStop(0, `hsla(${(280 + hueShift) % 360}, 90%, 70%, 0.5)`);
        g.addColorStop(1, `hsla(${(200 + hueShift) % 360}, 95%, 55%, 0.15)`);
        ctx.fillStyle = g;
        ctx.shadowColor = `hsla(${hue}, 95%, 62%, 0.9)`;
        ctx.shadowBlur = 36 * dpr;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `hsla(${hue}, 95%, 75%, 0.85)`;
        ctx.lineWidth = 2.5 * dpr;
        ctx.stroke();
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * (0.8 + bass));
        cg.addColorStop(0, `hsla(${(300 + hueShift) % 360}, 90%, 75%, ${0.3 + bass * 0.3})`);
        cg.addColorStop(1, "transparent");
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, w, h);
      };

      const drawWave = () => {
        const points = 180;
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const a = (i / points) * Math.PI * 2 - Math.PI / 2;
          const idx = Math.floor((i / points) * (time.length - 1));
          const dev = (time[idx] - 128) / 128;
          const r = base * 1.1 + dev * base * 0.55;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.closePath();
        const hue = hueAt(0.5);
        ctx.strokeStyle = `hsla(${hue}, 95%, 68%, 0.9)`;
        ctx.lineWidth = 2.5 * dpr;
        ctx.shadowColor = `hsla(${hue}, 95%, 60%, 0.9)`;
        ctx.shadowBlur = 20 * dpr;
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const a = (i / points) * Math.PI * 2 - Math.PI / 2;
          const idx = Math.floor((i / points) * (time.length - 1));
          const dev = (time[(time.length - 1 - idx) % time.length] - 128) / 128;
          const r = base * 1.1 + dev * base * 0.55;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.closePath();
        const hue2 = hueAt(2);
        ctx.strokeStyle = `hsla(${hue2}, 95%, 70%, 0.5)`;
        ctx.lineWidth = 1.5 * dpr;
        ctx.shadowColor = `hsla(${hue2}, 95%, 60%, 0.8)`;
        ctx.stroke();
        ctx.shadowBlur = 0;

        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * (0.85 + bass * 0.7));
        g.addColorStop(0, `hsla(${(250 + hueShift) % 360}, 90%, 72%, ${0.22 + bass * 0.3})`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };

      const drawParticles = () => {
        for (let i = 0; i < parts.length; i++) {
          const pt = parts[i];
          const bin = smooth[Math.floor((i / parts.length) * (smooth.length - 1))];
          if (!still) {
            const ang = (i / parts.length) * Math.PI * 2 + t * 0.2;
            pt.vx += Math.cos(ang) * (0.02 + bin * 0.35) * dt;
            pt.vy += Math.sin(ang * 1.3) * (0.015 + bass * 0.3) * dt - bin * 0.25 * dt;
            pt.vx *= 0.985; pt.vy *= 0.985;
            pt.x += pt.vx * dt; pt.y += pt.vy * dt;
            if (pt.x < -0.05) pt.x += 1.1; if (pt.x > 1.05) pt.x -= 1.1;
            if (pt.y < -0.05) pt.y += 1.1; if (pt.y > 1.05) pt.y -= 1.1;
            pt.hue = (pt.hue + dt * 30) % 360;
          }
          const r = (2 + bin * 10) * dpr;
          const hue = (pt.hue + hueShift) % 360;
          ctx.beginPath();
          ctx.arc(pt.x * w, pt.y * h, r, 0, Math.PI * 2);
          ctx.fillStyle = `hsla(${hue}, 95%, ${60 + bin * 25}%, ${0.35 + bin * 0.55})`;
          ctx.shadowColor = `hsla(${hue}, 95%, 65%, 0.9)`;
          ctx.shadowBlur = 12 * dpr;
          ctx.fill();
        }
        ctx.shadowBlur = 0;
      };

      const drawPulse = () => {
        const points = 120;
        ctx.beginPath();
        ctx.moveTo(0, cy);
        for (let i = 0; i <= points; i++) {
          const x = (i / points) * w;
          const idx = Math.floor((i / points) * (time.length - 1));
          const dev = (time[idx] - 128) / 128;
          const env = Math.sin((i / points) * Math.PI);
          const amp = base * (1.1 + bass * 1.6) * env;
          ctx.lineTo(x, cy + dev * amp + Math.sin(x / (60 * dpr) + t * 2) * 8 * dpr * env);
        }
        const hue = hueAt(1);
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, `hsla(${(280 + hueShift) % 360}, 95%, 65%, 0.9)`);
        grad.addColorStop(0.5, `hsla(${hue}, 95%, 70%, 0.95)`);
        grad.addColorStop(1, `hsla(${(180 + hueShift) % 360}, 95%, 65%, 0.9)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3.5 * dpr;
        ctx.shadowColor = `hsla(${hue}, 95%, 62%, 0.9)`;
        ctx.shadowBlur = 28 * dpr;
        ctx.stroke();
        ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
        const fill = ctx.createLinearGradient(0, cy - base, 0, h);
        fill.addColorStop(0, `hsla(${hue}, 95%, 65%, 0.18)`);
        fill.addColorStop(1, "transparent");
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.shadowBlur = 0;
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * (0.9 + bass));
        cg.addColorStop(0, `hsla(${(300 + hueShift) % 360}, 90%, 72%, ${0.2 + bass * 0.3})`);
        cg.addColorStop(1, "transparent");
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, w, h);
      };

      if (style === "Rings") drawRings();
      else if (style === "Liquid") drawLiquid();
      else if (style === "Wave") drawWave();
      else if (style === "Particles") drawParticles();
      else drawPulse();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        onPointerDown={pickStyle}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-3 left-3 text-xs font-medium tracking-widest uppercase text-white/80 transition-opacity duration-500"
        style={{ opacity: labelVisible ? 1 : 0 }}
      >
        {style}
      </span>
    </>
  );
}
