/**
 * AIVO mobile design system — tokens (rebuilt to match design_handoff_aivo_lms:
 * colors_and_type.css + MobileApp.dc.html / MobileAppTablet.dc.html). Single source of truth for
 * color, type, spacing, radii, shadow, and the per-role chrome maps. Phone + tablet share these.
 */
import { useWindowDimensions } from "react-native";
import type { Role } from "@mobile/shared";

/** Cool, learner/mobile neutral palette + AIVO brand (per the .dc.html hexes). */
export const C = {
  bg: "#FBFAFE",
  bgGrad: ["#EFEAFB", "#E4E0F2"] as const, // radial wash behind the device
  calmGrad: ["#F6F4FD", "#EFEAFB"] as const,
  ink: "#1C1733",
  ink2: "#2A2540",
  ink3: "#3A2E5E",
  muted: "#8A82A0",
  muted2: "#5B5470",
  card: "#FFFFFF",
  border: "#ECEAF5",
  borderSoft: "#E4DDF4",
  divider: "#F4F2FB",
  primary: "#7C3AED",
  primaryLight: "#8B5CF6",
  primaryWash: "#F3EEFE",
  primaryWash2: "#F4F1FB",
  primaryWash3: "#F6F1FE",
  teal: "#0D9488",
  tealWash: "#E6F7F4",
  tealInk: "#1C4D45",
  amber: "#F59E0B",
  amberInk: "#9A6A1F",
  blue: "#2563EB",
  blueWash: "#EAF4FE",
  pink: "#EC4899",
  green: "#10B981",
};

export const GRADIENT = ["#8B5CF6", "#7C3AED"] as const;

/** Fonts loaded in App.tsx via @expo-google-fonts. */
export const FONT = {
  heading: "Fredoka_700Bold",
  headingMd: "Fredoka_600SemiBold",
  body: "Nunito_700Bold",
};

export const RADIUS = { sm: 10, md: 13, lg: 16, xl: 18, xxl: 22, pill: 9999 };
export const SPACE = { xs: 6, sm: 10, md: 14, lg: 18, xl: 24, xxl: 32 };

/** Soft, purple-tinted card shadow (iOS + Android). */
export const shadow = (elev = 6) => ({
  shadowColor: "#3C286E",
  shadowOpacity: 0.08,
  shadowRadius: elev * 2.2,
  shadowOffset: { width: 0, height: elev },
  elevation: elev,
});
export const shadowPurple = (elev = 12) => ({
  shadowColor: "#7C3AED",
  shadowOpacity: 0.3,
  shadowRadius: elev * 2,
  shadowOffset: { width: 0, height: elev },
  elevation: elev,
});

/** Tablet breakpoint — the design switches to the nav-rail + multi-column layout here. */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  return { width, height, tablet: width >= 820 };
}

/** Per-role header security badge: [labelKey under mobile.badge, bg, color]. */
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

/** Per-role avatar [initials, bg] (the design's AVA map). */
export const ROLE_AVATAR: Record<string, { initials: string; bg: string }> = {
  learner: { initials: "J", bg: "#7C3AED" },
  parent: { initials: "SH", bg: "#10B981" },
  teacher: { initials: "MA", bg: "#0D9488" },
  caregiver: { initials: "GL", bg: "#F59E0B" },
  therapist: { initials: "DR", bg: "#BE185D" },
};

/** Tutor stage banner colors by tutor id (the design's TUT colors). */
export const TUTOR_COLOR: Record<string, string> = {
  nova: "#7C3AED", sage: "#0EA5E9", spark: "#16A34A", chrono: "#6366F1",
  pixel: "#4F46E5", echo: "#06B6D4", harmony: "#8B5CF6", atlas: "#D97706",
  cadence: "#9333EA", vigor: "#65A30D", lingua: "#EA580C", forge: "#EF4444",
  compass: "#0EA5E9", muse: "#DB2777",
};

/** Tag pill palette (the design's tg() usage). */
const TAGS: Record<string, { color: string; bg: string }> = {
  New: { color: "#0D7E72", bg: "#E6F7F4" }, Live: { color: "#0D7E72", bg: "#E6F7F4" },
  "On track": { color: "#0D7E72", bg: "#E6F7F4" }, District: { color: "#0D7E72", bg: "#E6F7F4" },
  Signed: { color: "#0D7E72", bg: "#E6F7F4" }, Aligned: { color: "#0D7E72", bg: "#E6F7F4" },
  Review: { color: "#D97706", bg: "#FEF7E6" }, Parent: { color: "#B45309", bg: "#FEF7E6" },
  Draft: { color: "#B45309", bg: "#FEF7E6" }, Pending: { color: "#B45309", bg: "#FEF7E6" },
  "To do": { color: "#B45309", bg: "#FEF7E6" }, Watch: { color: "#DC2626", bg: "#FEECEB" },
  IEP: { color: "#6D28D9", bg: "#F3EEFE" }, PDF: { color: "#6D28D9", bg: "#F3EEFE" },
  Therapy: { color: "#BE185D", bg: "#FCE7F3" }, Locked: { color: "#8A8378", bg: "#F1ECE2" },
};
export function tagStyle(label: string) { return TAGS[label] || { color: "#7C3AED", bg: "#F3EEFE" }; }
export function isCountTag(label: string) { return /^\d+$/.test(label); }

const ICON_TINTS = ["#F3EEFE", "#EFF6FF", "#E6F7F4", "#FEF7E6", "#ECFDF5", "#FCE7F3"];
export function iconTint(i: number) { return ICON_TINTS[i % ICON_TINTS.length]; }

const AV_BGS = ["#0D9488", "#7C3AED", "#0EA5E9", "#D97706", "#BE185D", "#10B981"];
export function avatarBg(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AV_BGS[h % AV_BGS.length];
}

const KPI_COLORS = ["#0D9488", "#7C3AED", "#0EA5E9", "#F59E0B"];
export function kpiColor(i: number) { return KPI_COLORS[i % KPI_COLORS.length]; }
