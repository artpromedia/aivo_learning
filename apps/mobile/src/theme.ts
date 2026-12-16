/**
 * Aivo mobile design tokens.
 *
 * There are no colour literals in this file any more: every value comes from
 * @aivo/design-tokens (packages/design-tokens/tokens.json), the same source
 * that compiles the web app's CSS custom properties. What lives here is the
 * React-Native-only surface — StyleSheet-shaped helpers, the responsive hook,
 * and the small lookup functions screens already import. The public API is
 * unchanged, so no screen needed touching.
 *
 * Add a colour to tokens.json, run `pnpm --filter @aivo/design-tokens build`,
 * and it lands on both platforms at once.
 */
import { useWindowDimensions } from "react-native";
import * as SecureStore from "expo-secure-store";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { Role } from "@mobile/shared";
import { parseWorkspaceTheme } from "./workspaceTheme";
import { isTabletSize } from "./lib/tabletSize";
export { isTabletSize };

const T = NATIVE_TOKENS;

/** Keep stored workspace names stable across theme and app updates. */
let activeTheme: "warm" | "classic" = "warm";
try {
  activeTheme = parseWorkspaceTheme(SecureStore.getItem("aivo.workspaceTheme"));
} catch {
  activeTheme = "warm";
}

export const ACTIVE_WORKSPACE_THEME = activeTheme;
export const C = ACTIVE_WORKSPACE_THEME === "classic" ? T.color : T.colorWarm;
export const WORKSPACE = ACTIVE_WORKSPACE_THEME === "classic" ? T.workspace : T.workspaceWarm;

export function colorWithAlpha(color: string, alpha: number): string {
  const match = /^#([\da-f]{6})$/i.exec(color);
  if (!match) return color;
  const value = match[1];
  const channels = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
  const opacity = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${opacity})`;
}

/**
 * Artwork palette.
 *
 * Colours where the colour IS the content — brain-region hues, stage-scene
 * props, reward-rarity tiers, gradient stops. They are tokens (one source,
 * themeable, greppable) but deliberately NOT in `C`: naming a brain region
 * "successWash" would be a lie, and putting it next to the semantic roles
 * would invite someone to reach for it as one.
 */
export const ART = ACTIVE_WORKSPACE_THEME === "classic" ? T.illustration : T.illustrationWarm;

/**
 * Personalized Lesson Explainer stage palette (ADR 0017, design §30):
 * the dark-on-purpose playback field. Tutor accents come from the session's
 * TutorShellIdentity at runtime; these are the structural stage colours.
 */
export const EXPLAINER = T.explainer;

/** Brand gradients. */
const BRAND_GRADIENTS = ACTIVE_WORKSPACE_THEME === "classic" ? T.gradient : T.gradientWarm;
export const GRADIENT = BRAND_GRADIENTS.brand;
export const GRADIENT_CTA = BRAND_GRADIENTS.cta;
export const HERO_WASH = BRAND_GRADIENTS.hero;
export const HOMEWORK_WASH = T.gradient.homework;
export const JOURNEY_WASH = T.gradient.journey;

/**
 * Family adaptive-learning journey design system — the SAME six role
 * identities and ten status states the web app paints from
 * --journey-* (design_handoff_family_journey/handoff/01-TOKEN-MAP.md).
 * Native reads the resolved literals; both platforms move when
 * tokens.json `journey` moves, so a chip can never mean two things on
 * two devices.
 */
export const JOURNEY = T.journey;

/**
 * Inter is the default for both saved themes. These names are Expo aliases.
 * Reading support takes precedence over the optional rounded learner faces.
 * Native font registration belongs to the app bootstrap.
 */
export const FONT = ACTIVE_WORKSPACE_THEME === "warm" ? T.fontWarm : T.font;
export const ROUNDED_FONT = T.fontRounded;
export const DYSLEXIA_FONT = T.fontReading;
export const ACCESS = T.access;
export const REGISTER = T.register;

/** Age determines the register. Access settings can only enlarge a target. */
export function learnerTarget(register: keyof typeof REGISTER, minTargetPx = 0) {
  return Math.max(
    ACCESS.learnerTarget,
    T.register[register].target,
    Number.isFinite(minTargetPx) ? minTargetPx : 0,
  );
}

/** Body/nav type minimums — nav labels are never rendered below 11sp. */
export const TYPE_MIN = T.type;

/** Minimum touch targets. Learner controls also apply learnerTarget(). */
export const TARGET = T.target;

export const RADIUS = ACTIVE_WORKSPACE_THEME === "warm" ? T.radiusWarm : T.radius;
export const radiusAction = RADIUS.action;
export const radiusCard = RADIUS.card;
export const SPACE = T.space;

export const shadow = (elev = 6) => ({
  shadowColor: T.elevation.shadowColor,
  shadowOpacity: T.elevation.shadowOpacity,
  shadowRadius: elev * 2.4,
  shadowOffset: { width: 0, height: elev },
  elevation: elev,
});
export const shadowPurple = (elev = 12) => ({
  shadowColor: T.elevation.purpleShadowColor,
  shadowOpacity: T.elevation.purpleShadowOpacity,
  shadowRadius: elev * 2,
  shadowOffset: { width: 0, height: elev },
  elevation: elev,
});

/** Tablet breakpoint — multi-column on wide screens. */
/** D06 §16: the design's three width size-classes. `tablet` stays for
 *  callers that only need the 2-pane threshold; sizeClass gives the
 *  compact (<600) / regular (600–1023) / expanded (≥1024) tiers used by
 *  the lesson shell, entry check, domain and care-team layouts. */
export type SizeClass = "compact" | "regular" | "expanded";

export function sizeClassFor(width: number): SizeClass {
  return width < 600 ? "compact" : width < 1024 ? "regular" : "expanded";
}

export function useSizeClass(): SizeClass {
  const { width } = useWindowDimensions();
  return sizeClassFor(width);
}

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  return { width, height, tablet: isTabletSize(width, height) };
}

/** Header security badge per role: [bg, fg] from the shared role accents. */
export const ROLE_BADGE: Record<Role, { bg: string; color: string }> = {
  ...T.roleBadge,
  community_facilitator: T.roleBadge.caregiver,
  counselor: T.roleBadge.therapist,
  paraprofessional: T.roleBadge.teacher,
  case_manager: T.roleBadge.sped_lead,
  // Sponsor-org admins sign in as district_admin on mobile (clerk-auth), so
  // a sponsor_admin session shows the same badge.
  sponsor_admin: T.roleBadge.district_admin,
};

/** Avatar background per role. Initials come from the AUTHENTICATED user —
 *  see `initialsFor` in @mobile/identity. There is deliberately no static
 *  persona table here: shipping "SH"/"MA"/"GL"/"DR" to every signed-in user
 *  was the identity gap this replaces. */
export const ROLE_AVATAR_BG: Record<string, string> = T.roleAvatarBg;

/** Tutor banner colors by id. */
export const TUTOR_COLOR: Record<string, string> = T.tutorColor;

const TAGS: Record<string, { color: string; bg: string }> = T.tag;
export function tagStyle(label: string) { return TAGS[label] || T.tagFallback; }
export function isCountTag(label: string) { return /^\d+$/.test(label); }

export function iconTint(i: number) { return T.iconTint[i % T.iconTint.length]; }

export function avatarBg(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return T.avatarBg[h % T.avatarBg.length];
}

export function kpiColor(i: number) { return T.kpi[i % T.kpi.length]; }
