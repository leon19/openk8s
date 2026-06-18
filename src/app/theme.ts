import { TextAttributes } from "@opentui/core";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "accent";

export interface ToneStyle {
  border: string;
  bg: string;
  fg: string;
}

// ── Surfaces ─────────────────────────────────────────────────────────────────
export const SURFACE = "#0b0f1a";
export const SURFACE_ACCENT = "#0f1524";
export const NAV_SURFACE = "#0d1320";
export const RESOURCE_SURFACE = "#0c1422";
export const INSPECTOR_SURFACE = "#0d1525";
export const OVERLAY_SURFACE = "#111827";

// ── Borders ───────────────────────────────────────────────────────────────────
// Active border uses the official Kubernetes blue (#326CE5)
export const PANEL_BORDER = "#1e3558";
export const PANEL_BORDER_ACTIVE = "#326ce5";

// ── Selection rows ────────────────────────────────────────────────────────────
export const ROW_SELECTED = "#152040";
export const ROW_SELECTED_ALT = "#111c38";

// ── Text ──────────────────────────────────────────────────────────────────────
// Note: ATTR_DIM is a TextAttributes value (not a color); use it via the `attributes` prop.
export const ATTR_DIM = TextAttributes.DIM;
export const TEXT_PRIMARY = "#d4e1f7";
export const TEXT_SUBTLE = "#6474a0";
export const FILTER_BACKGROUND = "#090e1a";

// ── Semantic tone colors ──────────────────────────────────────────────────────
export const INFO = "#4a90d9";
export const SUCCESS = "#4a9e72";
export const WARNING = "#b08a3a";
export const DANGER = "#a05050";
export const ACCENT = "#5b8edb";

// Key-hint accent (for [X] badge letter)
export const KEY_HINT = "#5b8edb";

// ── YAML colorizer ────────────────────────────────────────────────────────────
export const YAML_KEY = "#7aa2f7";
export const YAML_VALUE = "#9ece6a";
export const YAML_COMMENT = "#4e5f88";

// ── Unicode glyphs ────────────────────────────────────────────────────────────
export const GLYPHS = {
  // Row selection / multi-select
  cursor:   "▶",   // active row cursor
  marked:   "◆",   // multi-select on
  unmarked: "◇",   // multi-select off

  // Status dots
  dot:      "●",   // healthy / ready
  dotEmpty: "○",   // pending / starting
  cross:    "✗",   // error / delete

  // Event type
  warn:     "▲",   // warning event

  // Actions
  stop:     "×",   // port-forward stop
  forward:  "⇄",   // port-forward icon

  // Key hints
  enter:    "↵",   // confirm
  esc:      "⎋",   // cancel / close
  tab:      "⇥",   // tab key

  // Inline decorators
  sep:      "│",   // inline separator
  cluster:  "◈",   // cluster header icon
  ns:       "⊡",   // namespace header icon
} as const;

// ── Tone palette ──────────────────────────────────────────────────────────────
const TONE_STYLES: Record<Tone, ToneStyle> = {
  neutral: { border: PANEL_BORDER,    bg: "#12171d", fg: TEXT_SUBTLE },
  info:    { border: INFO,            bg: "#101e30", fg: "#7ab3e8" },
  success: { border: SUCCESS,         bg: "#0f1d18", fg: "#7abf9e" },
  warning: { border: WARNING,         bg: "#1d1810", fg: "#c9a85a" },
  danger:  { border: DANGER,          bg: "#1d1010", fg: "#c98080" },
  accent:  { border: ACCENT,          bg: "#101a2e", fg: "#88aaee" },
};

export function toneStyles(tone: Tone): ToneStyle {
  return TONE_STYLES[tone];
}

export function paneBorder(active: boolean): string {
  return active ? PANEL_BORDER_ACTIVE : PANEL_BORDER;
}
