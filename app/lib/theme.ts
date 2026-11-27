"use client";

export type Theme = {
  id: string;
  name: string;
  bg: string;
  glassBg: string;
  glassBorder: string;
  accent: string;
  glow: string;
  secondaryGlow: string;
  /** "art" themes tint themselves from album art; fixed themes ignore art */
  mode: "art" | "fixed";
};

export const THEMES: Theme[] = [
  {
    id: "prism",
    name: "Prism",
    bg: "#050508",
    glassBg: "rgba(255, 255, 255, 0.06)",
    glassBorder: "rgba(255, 255, 255, 0.12)",
    accent: "#7c6cff",
    glow: "rgba(124, 108, 255, 0.18)",
    secondaryGlow: "rgba(255, 100, 180, 0.14)",
    mode: "art",
  },
  {
    id: "aurora",
    name: "Aurora",
    bg: "#02060b",
    glassBg: "rgba(120, 220, 255, 0.05)",
    glassBorder: "rgba(120, 220, 255, 0.14)",
    accent: "#3ee6c4",
    glow: "rgba(62, 230, 196, 0.20)",
    secondaryGlow: "rgba(58, 122, 255, 0.16)",
    mode: "fixed",
  },
  {
    id: "sunset",
    name: "Sunset",
    bg: "#0d0408",
    glassBg: "rgba(255, 140, 90, 0.06)",
    glassBorder: "rgba(255, 160, 120, 0.14)",
    accent: "#ff7a45",
    glow: "rgba(255, 122, 69, 0.20)",
    secondaryGlow: "rgba(255, 60, 130, 0.15)",
    mode: "fixed",
  },
  {
    id: "vaporwave",
    name: "Vaporwave",
    bg: "#0b0316",
    glassBg: "rgba(255, 120, 220, 0.06)",
    glassBorder: "rgba(255, 120, 220, 0.16)",
    accent: "#ff71ce",
    glow: "rgba(255, 113, 206, 0.20)",
    secondaryGlow: "rgba(1, 205, 254, 0.16)",
    mode: "fixed",
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    bg: "#060709",
    glassBg: "rgba(250, 240, 70, 0.05)",
    glassBorder: "rgba(250, 240, 70, 0.16)",
    accent: "#fcee0a",
    glow: "rgba(252, 238, 10, 0.16)",
    secondaryGlow: "rgba(0, 240, 255, 0.14)",
    mode: "fixed",
  },
  {
    id: "peach",
    name: "Peach Fuzz",
    bg: "#0d0705",
    glassBg: "rgba(255, 180, 140, 0.06)",
    glassBorder: "rgba(255, 190, 150, 0.15)",
    accent: "#ffb287",
    glow: "rgba(255, 178, 135, 0.18)",
    secondaryGlow: "rgba(255, 120, 160, 0.12)",
    mode: "fixed",
  },
  {
    id: "matrix",
    name: "Matrix",
    bg: "#000600",
    glassBg: "rgba(0, 255, 120, 0.04)",
    glassBorder: "rgba(0, 255, 120, 0.14)",
    accent: "#00ff6a",
    glow: "rgba(0, 255, 106, 0.16)",
    secondaryGlow: "rgba(0, 120, 60, 0.14)",
    mode: "fixed",
  },
  {
    id: "chrome",
    name: "Y2K Chrome",
    bg: "#08090c",
    glassBg: "rgba(200, 210, 230, 0.08)",
    glassBorder: "rgba(220, 230, 250, 0.20)",
    accent: "#c9d4e8",
    glow: "rgba(160, 180, 220, 0.16)",
    secondaryGlow: "rgba(120, 200, 255, 0.12)",
    mode: "fixed",
  },
];

export const FALLBACK_THEME = THEMES[0];
const STORAGE_KEY = "prism-theme";

export function loadTheme(): Theme {
  try {
    const id = window.localStorage.getItem(STORAGE_KEY);
    return THEMES.find((t) => t.id === id) ?? FALLBACK_THEME;
  } catch {
    return FALLBACK_THEME;
  }
}

export function saveTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme.id);
  } catch {}
}

export function hexToRgb(hex: string): [number, number, number] {
  const v = hex.replace("#", "");
  const n = parseInt(v.length === 3 ? v.split("").map((c) => c + c).join("") : v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Apply a theme's base palette; accent stays overridable by album art when mode === "art". */
export function applyTheme(theme: Theme, accentOverride?: string) {
  const root = document.documentElement.style;
  root.setProperty("--bg", theme.bg);
  root.setProperty("--glass-bg", theme.glassBg);
  root.setProperty("--glass-border", theme.glassBorder);
  const accent = accentOverride ?? theme.accent;
  const [r, g, b] = hexToRgb(accent);
  root.setProperty("--accent", accent);
  root.setProperty("--glow", `rgba(${r}, ${g}, ${b}, 0.18)`);
  root.setProperty(
    "--secondary-glow",
    theme.mode === "art" && accentOverride
      ? `rgba(${(r + 200) / 3}, ${(g + 60) / 3}, ${(b + 180) / 3}, 0.14)`
      : theme.secondaryGlow
  );
}
