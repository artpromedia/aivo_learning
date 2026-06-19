/**
 * Mobile design tokens — the hex values from MobileApp.dc.html / MobileAppTablet,
 * mirroring the web token palette so phone + tablet stay pixel-faithful.
 */
import type { Role } from "@mobile/shared";

export const C = {
  bg: "#FBFAFE",
  ink: "#1C1733",
  ink2: "#2A2540",
  muted: "#8A82A0",
  muted2: "#5B5470",
  card: "#FFFFFF",
  border: "#ECEAF5",
  borderSoft: "#E4DDF4",
  primary: "#7C3AED",
  primaryLight: "#8B5CF6",
  primaryWash: "#F3EEFE",
  primaryWash2: "#F4F1FB",
  teal: "#0D9488",
  tealWash: "#E6F7F4",
  amber: "#F59E0B",
  pink: "#EC4899",
  shadowPurple: "rgba(124,58,237,0.3)",
};

// Loaded via @expo-google-fonts in App.tsx (useFonts). Heading = Fredoka.
export const FONT = {
  heading: "Fredoka_700Bold",
  headingMd: "Fredoka_600SemiBold",
  body: "Nunito_700Bold",
};

export const GRADIENT = ["#8B5CF6", "#7C3AED"] as const;

/** Per-role header badge: [label-key, bg, color]. */
export const ROLE_BADGE: Record<Role, { bg: string; color: string }> = {
  learner: { bg: "#E6F7F4", color: "#0D9488" },
  parent: { bg: "#EFEAFB", color: "#7C3AED" },
  teacher: { bg: "#E6F7F4", color: "#0D9488" },
  caregiver: { bg: "#FBEFD9", color: "#B45309" },
  therapist: { bg: "#FCE7F3", color: "#BE185D" },
  platform_admin: { bg: "#EFEAFB", color: "#7C3AED" },
  district_admin: { bg: "#EFEAFB", color: "#7C3AED" },
  school_admin: { bg: "#EFEAFB", color: "#7C3AED" },
};

/** Per-role avatar: [initials, bg]. */
export const ROLE_AVATAR: Partial<Record<Role, { initials: string; bg: string }>> = {
  learner: { initials: "J", bg: "#7C3AED" },
  parent: { initials: "SH", bg: "#10B981" },
  teacher: { initials: "MA", bg: "#0D9488" },
  caregiver: { initials: "GL", bg: "#F59E0B" },
  therapist: { initials: "DR", bg: "#BE185D" },
};

/** Tutor brand colors by id (the design's stage banner colors). */
export const TUTOR_COLOR: Record<string, string> = {
  nova: "#7C3AED", sage: "#0EA5E9", spark: "#16A34A", chrono: "#6366F1",
  pixel: "#4F46E5", echo: "#06B6D4", harmony: "#8B5CF6", atlas: "#D97706",
  cadence: "#9333EA", vigor: "#65A30D", lingua: "#EA580C", forge: "#EF4444",
  compass: "#0EA5E9", muse: "#DB2777",
};

/** Tag pill styling by label (drawn from the design's tg() usage). */
const TAGS: Record<string, { color: string; bg: string }> = {
  New: { color: "#0D7E72", bg: "#E6F7F4" },
  Live: { color: "#0D7E72", bg: "#E6F7F4" },
  "On track": { color: "#0D7E72", bg: "#E6F7F4" },
  District: { color: "#0D7E72", bg: "#E6F7F4" },
  Signed: { color: "#0D7E72", bg: "#E6F7F4" },
  Aligned: { color: "#0D7E72", bg: "#E6F7F4" },
  Review: { color: "#D97706", bg: "#FEF7E6" },
  Parent: { color: "#B45309", bg: "#FEF7E6" },
  Draft: { color: "#B45309", bg: "#FEF7E6" },
  Pending: { color: "#B45309", bg: "#FEF7E6" },
  "To do": { color: "#B45309", bg: "#FEF7E6" },
  Watch: { color: "#DC2626", bg: "#FEECEB" },
  IEP: { color: "#6D28D9", bg: "#F3EEFE" },
  PDF: { color: "#6D28D9", bg: "#F3EEFE" },
  Therapy: { color: "#BE185D", bg: "#FCE7F3" },
  Locked: { color: "#8A8378", bg: "#F1ECE2" },
};

export function tagStyle(label: string): { color: string; bg: string } {
  return TAGS[label] || { color: "#7C3AED", bg: "#F3EEFE" };
}

/** Numeric tags ("2", "1") render as a pink count bubble. */
export function isCountTag(label: string): boolean {
  return /^\d+$/.test(label);
}

const ICON_TINTS = ["#F3EEFE", "#EFF6FF", "#E6F7F4", "#FEF7E6", "#ECFDF5", "#FCE7F3"];
export function iconTint(i: number): string {
  return ICON_TINTS[i % ICON_TINTS.length];
}

const AV_BGS = ["#0D9488", "#7C3AED", "#0EA5E9", "#D97706", "#BE185D", "#10B981"];
export function avatarBg(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AV_BGS[h % AV_BGS.length];
}

const KPI_COLORS = ["#0D9488", "#7C3AED", "#0EA5E9", "#F59E0B"];
export function kpiColor(i: number): string {
  return KPI_COLORS[i % KPI_COLORS.length];
}
