/**
 * AIVO mobile design tokens — rebuilt to match the real design system
 * (design_handoff_aivo_lms: colors_and_type.css + LearnerApp/Auth/role .dc.html).
 * Learner surfaces are playful (Quicksand body, lavender wash); adult surfaces are the
 * professional slate/white dashboard. Both share Fredoka headings + AIVO purple.
 */
import { useWindowDimensions } from "react-native";
import type { Role } from "@mobile/shared";

export const C = {
  // learner (playful) surfaces
  bg: "#F8F7FD",
  bgRadial: "#EEE9FB",
  ink: "#1C1733",
  ink2: "#5B5470",
  muted: "#8A82A0",
  muted2: "#5B5470",
  headerName: "#3A352E",
  card: "#FFFFFF",
  border: "#ECE7F6",
  borderSoft: "#E4DDF4",
  divider: "#F4F2FB",
  // brand
  primary: "#7C3AED",
  primaryLight: "#8B5CF6",
  primaryDeep: "#6D28D9",
  primaryDeeper: "#5B21B6",
  primaryWash: "#F3EEFE",
  primaryWash2: "#F4F1FB",
  teal: "#0D9488",
  tealDot: "#14B8A6",
  tealWash: "#E4F6F0",
  amber: "#F59E0B",
  blue: "#2563EB",
  blueWash: "#EAF4FE",
  pink: "#EC4899",
  green: "#10B981",
  // adult (slate/professional) surfaces
  slateBg: "#FFFFFF",
  slateSurface: "#F8FAFC",
  slateInk: "#0F172A",
  slateInk2: "#334155",
  slateMuted: "#64748B",
  slateMutedLight: "#94A3B8",
  slateBorder: "#E2E8F0",
  slateBorderSoft: "#F1F5F9",
};

/** Brand gradients. */
export const GRADIENT = ["#8B5CF6", "#7C3AED"] as const;
export const GRADIENT_CTA = ["#7C3AED", "#6D28D9"] as const;
export const HERO_WASH = ["#EEE9FB", "#F3EEFE"] as const;
export const HOMEWORK_WASH = ["#E4F6F0", "#EAF4FE"] as const;
export const JOURNEY_WASH = ["#EAF7EF", "#E9F1FB"] as const;

export const FONT = {
  heading: "Fredoka_700Bold",
  headingMd: "Fredoka_600SemiBold",
  body: "Quicksand_600SemiBold",
  bodyBold: "Quicksand_700Bold",
  bodyMd: "Quicksand_500Medium",
};

export const RADIUS = { sm: 8, md: 12, lg: 16, xl: 18, tile: 18, banner: 20, xxl: 22, card: 24, pill: 9999 };
export const SPACE = { xs: 6, sm: 10, md: 14, lg: 18, xl: 24, xxl: 32 };

export const shadow = (elev = 6) => ({
  shadowColor: "#3C286E",
  shadowOpacity: 0.07,
  shadowRadius: elev * 2.4,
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

/** Tablet breakpoint — multi-column on wide screens. */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  return { width, height, tablet: width >= 820 };
}

/** Header security badge per role: [labelKey under common, bg, fg]. */
export const ROLE_BADGE: Record<Role, { bg: string; color: string }> = {
  learner: { bg: "#E4F6F0", color: "#0D9488" },
  parent: { bg: "#EFEAFB", color: "#7C3AED" },
  teacher: { bg: "#E4F6F0", color: "#0D9488" },
  caregiver: { bg: "#FBEFD9", color: "#B45309" },
  therapist: { bg: "#FCE7F3", color: "#BE185D" },
  platform_admin: { bg: "#EFEAFB", color: "#7C3AED" },
  district_admin: { bg: "#EFEAFB", color: "#7C3AED" },
  school_admin: { bg: "#EFEAFB", color: "#7C3AED" },
  sped_lead: { bg: "#EFEAFB", color: "#7C3AED" },
};

/** Avatar [initials, bg] per role. */
export const ROLE_AVATAR: Record<string, { initials: string; bg: string }> = {
  learner: { initials: "J", bg: "#7C3AED" },
  parent: { initials: "SH", bg: "#10B981" },
  teacher: { initials: "MA", bg: "#0D9488" },
  caregiver: { initials: "GL", bg: "#F59E0B" },
  therapist: { initials: "DR", bg: "#BE185D" },
};

/** Tutor banner colors by id (matches colors_and_type.css tutor tokens). */
export const TUTOR_COLOR: Record<string, string> = {
  nova: "#7C3AED", sage: "#10B981", spark: "#F59E0B", chrono: "#6366F1",
  pixel: "#06B6D4", echo: "#EC4899", harmony: "#8B5CF6", atlas: "#14B8A6",
  cadence: "#D946EF", vigor: "#22C55E", lingua: "#0EA5E9", forge: "#EF4444",
  compass: "#F97316", muse: "#A855F7",
};

const TAGS: Record<string, { color: string; bg: string }> = {
  New: { color: "#0D7E72", bg: "#E4F6F0" }, Live: { color: "#0D7E72", bg: "#E4F6F0" },
  "On track": { color: "#0D7E72", bg: "#E4F6F0" }, Signed: { color: "#0D7E72", bg: "#E4F6F0" },
  Aligned: { color: "#0D7E72", bg: "#E4F6F0" }, Review: { color: "#D97706", bg: "#FEF7E6" },
  Draft: { color: "#B45309", bg: "#FEF7E6" }, Pending: { color: "#B45309", bg: "#FEF7E6" },
  "To do": { color: "#B45309", bg: "#FEF7E6" }, Watch: { color: "#DC2626", bg: "#FEECEB" },
  IEP: { color: "#6D28D9", bg: "#F3EEFE" }, PDF: { color: "#6D28D9", bg: "#F3EEFE" },
  Therapy: { color: "#BE185D", bg: "#FCE7F3" }, Locked: { color: "#8A8378", bg: "#F1ECE2" },
};
export function tagStyle(label: string) { return TAGS[label] || { color: "#7C3AED", bg: "#F3EEFE" }; }
export function isCountTag(label: string) { return /^\d+$/.test(label); }

const ICON_TINTS = ["#F3EEFE", "#EFF6FF", "#E4F6F0", "#FEF7E6", "#ECFDF5", "#FCE7F3"];
export function iconTint(i: number) { return ICON_TINTS[i % ICON_TINTS.length]; }

const AV_BGS = ["#0D9488", "#7C3AED", "#0EA5E9", "#D97706", "#BE185D", "#10B981"];
export function avatarBg(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AV_BGS[h % AV_BGS.length];
}

const KPI_COLORS = ["#0D9488", "#7C3AED", "#0EA5E9", "#F59E0B"];
export function kpiColor(i: number) { return KPI_COLORS[i % KPI_COLORS.length]; }
