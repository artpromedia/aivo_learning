/**
 * ONE place to reconcile token names with apps/mobile/src/theme.ts. If theme.ts exports differ,
 * fix the right-hand side here — nothing else in learning-profile/ touches theme.ts directly.
 * Chip tones are proposed additions to the mobile palette (Session D moves them into theme.ts).
 */
import { C, FONT, RADIUS } from "../../theme";

export const T = {
  bg: C.bg,
  card: C.card,
  ink: C.ink,
  muted: C.muted,
  border: C.border,
  primary: C.primary,
} as const;

export const F = { body: FONT.adult, bold: FONT.adultBold, display: FONT.display ?? FONT.adultBold } as const;
export const R = { card: RADIUS.card ?? 20, pill: 999 } as const;
export const TARGET = 48;

export type Tone = { bg: string; fg: string };
export const TONE = {
  slate: { bg: "#F1F5F9", fg: "#475569" },
  violet: { bg: "#F5F3FF", fg: "#6D28D9" },
  emerald: { bg: "#ECFDF5", fg: "#047857" },
  amber: { bg: "#FFFBEB", fg: "#B45309" },
  orange: { bg: "#FFF7ED", fg: "#C2410C" },
  indigo: { bg: "#EEF2FF", fg: "#4338CA" },
  pink: { bg: "#FCE7F3", fg: "#BE185D" },
  primarySoft: { bg: "rgba(124,58,237,0.10)", fg: "#5B21B6" },
  offline: { bg: "#FFF7E6", fg: "#8A5A00", border: "#F4D9A6" },
} as const satisfies Record<string, Tone | (Tone & { border: string })>;

export const AREA_COLOR = { math: "#7C3AED", ela: "#10B981", speech: "#EC4899", sel: "#8B5CF6" } as const; // = tutor Nova/Sage/Echo/Harmony
export const AREA_TUTOR = { math: "Nova", ela: "Sage", speech: "Echo", sel: "Harmony" } as const;
