/**
 * Age-tier learner themes + support accessibility settings.
 * Values come from 01-DESIGN-FOUNDATIONS.md (tierTheme.ts). The learner UI re-themes by grade
 * band (tier) and adapts density / motion / hit-targets by the resolved support level.
 *
 * i18n rule (redesign D9): this module is PURE DATA. Anything a learner can
 * read is carried as an i18n KEY (nameKey / bandKey / labelKey) and resolved
 * with useTranslations at the render site, never as an English string here.
 * The keys live under mobile.components.learnerHeader.* in the shared catalog.
 */
import { TIER_THEME_DATA_WARM } from "@aivo/brand/tier-themes";
import { ACTIVE_WORKSPACE_THEME } from "@mobile/theme";

export type TierId = "early" | "middle" | "high";

export interface TierTheme {
  id: TierId;
  /** i18n key for the theme's display name, resolved at render time. */
  nameKey: string;
  /** i18n key for the grade-band chip, resolved at render time. */
  bandKey: string;
  dark: boolean;
  bg: string;          // app background behind content
  surface: string;     // inset / secondary surface (chips, progress strips)
  card: string;        // elevated card background
  cardBorder: string;
  text: string;        // primary text
  textMuted: string;   // secondary text
  accent: string;      // tier accent (stars, fills, active rings)
  accentInk: string;   // WCAG AA (>=4.5:1) accent text color on bg/surface/card
  radius: number;
  pace: number;        // paceMultiplier for tutoring
}

const TIER_KEY = "mobile.components.learnerHeader";

const CLASSIC_TIERS: Record<TierId, TierTheme> = {
  early: {
    id: "early", nameKey: `${TIER_KEY}.tierName.early`, bandKey: `${TIER_KEY}.tierBand.early`, dark: false,
    bg: "#FFFAEF", surface: "#FBF1D9", card: "#FFFCF4", cardBorder: "#F0E7D0",
    text: "#2A2433", textMuted: "#8A7F6B", accent: "#FFB700", accentInk: "#854D0E", radius: 22, pace: 1.5,
  },
  middle: {
    id: "middle", nameKey: `${TIER_KEY}.tierName.middle`, bandKey: `${TIER_KEY}.tierBand.middle`, dark: true,
    bg: "#1F1535", surface: "#2A1F4D", card: "#2A1F4D", cardBorder: "#3C2F62",
    text: "#F4F1FB", textMuted: "#B7AED4", accent: "#FFB700", accentInk: "#FFB700", radius: 14, pace: 1.0,
  },
  high: {
    id: "high", nameKey: `${TIER_KEY}.tierName.high`, bandKey: `${TIER_KEY}.tierBand.high`, dark: false,
    bg: "#F4EFE6", surface: "#EBE2D2", card: "#FAF6EE", cardBorder: "#E5DCC9",
    text: "#2A2433", textMuted: "#7A7290", accent: "#7C3AED", accentInk: "#6D28D9", radius: 16, pace: 0.8,
  },
};

const TIER_SOURCE_ID: Record<TierId, "EARLY" | "MIDDLE" | "HIGH"> = {
  early: "EARLY",
  middle: "MIDDLE",
  high: "HIGH",
};

const WARM_TIERS: Record<TierId, TierTheme> = Object.fromEntries(
  Object.entries(CLASSIC_TIERS).map(([tierId, classic]) => {
    const source = TIER_THEME_DATA_WARM[TIER_SOURCE_ID[tierId as TierId]];
    return [
      tierId,
      {
        ...classic,
        bg: source.colors.bg,
        surface: source.colors.surfaceAlt,
        card: source.colors.surface,
        cardBorder: source.mobile.border,
        radius: source.radius.md,
        textMuted: source.colors.textSoft,
        accent: classic.accent === "#7C3AED" ? source.colors.primary : classic.accent,
        accentInk: classic.accentInk,
      },
    ];
  }),
) as Record<TierId, TierTheme>;

export const TIERS: Record<TierId, TierTheme> =
  ACTIVE_WORKSPACE_THEME === "warm" ? WARM_TIERS : CLASSIC_TIERS;

export const TIER_ORDER: TierId[] = ["early", "middle", "high"];

export type SupportLevel = 1 | 2 | 3 | 4 | 5;

export interface A11ySettings {
  level: SupportLevel;
  /**
   * i18n key for the plain-language description of how much help is on
   * (mobile.components.learnerHeader.helps.*), resolved at render time.
   * Deliberately NOT a clinical label and never a number: the numbered
   * "support level" dial was removed from every learner surface (D4).
   */
  labelKey: string;
  density: "full" | "comfortable" | "focused" | "simple" | "single";
  motionBudget: number;   // max concurrent animations (8 -> 0)
  hitTarget: number;      // min tap target px (48 -> 96)
  reduceMotion: boolean;  // motionBudget === 0 or system pref
  showSecondary: boolean; // density gate: supporting sections
  showTertiary: boolean;  // density gate: nice-to-have sections
}

const LEVELS: Record<SupportLevel, { labelKey: string; density: A11ySettings["density"]; motionBudget: number; hitTarget: number }> = {
  1: { labelKey: `${TIER_KEY}.helps.myOwn`, density: "full", motionBudget: 8, hitTarget: 48 },
  2: { labelKey: `${TIER_KEY}.helps.aLittle`, density: "comfortable", motionBudget: 6, hitTarget: 56 },
  3: { labelKey: `${TIER_KEY}.helps.some`, density: "focused", motionBudget: 4, hitTarget: 72 },
  4: { labelKey: `${TIER_KEY}.helps.aLot`, density: "simple", motionBudget: 2, hitTarget: 88 },
  5: { labelKey: `${TIER_KEY}.helps.every`, density: "single", motionBudget: 0, hitTarget: 96 },
};

export function a11yFor(level: SupportLevel, systemReduceMotion = false): A11ySettings {
  const l = LEVELS[level];
  return {
    level,
    labelKey: l.labelKey,
    density: l.density,
    motionBudget: l.motionBudget,
    hitTarget: l.hitTarget,
    reduceMotion: systemReduceMotion || l.motionBudget === 0,
    showSecondary: level <= 4,
    showTertiary: level <= 2,
  };
}

/** Resolve the tier for a grade band string (e.g. "K–2 (5–7)", "6–8 (11–13)"). */
export function tierForGrade(gradeBand?: string): TierId {
  const g = (gradeBand || "").toLowerCase();
  if (/9|10|11|12|high/.test(g)) return "high";
  if (/6|7|8|middle/.test(g)) return "middle";
  return "early";
}
