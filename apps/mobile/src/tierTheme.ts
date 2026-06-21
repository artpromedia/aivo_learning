/**
 * Age-tier learner themes + functioning-level accessibility settings.
 * Values come from 01-DESIGN-FOUNDATIONS.md (tierTheme.ts). The learner UI re-themes by grade
 * band (tier) and adapts density / motion / hit-targets by functioning level.
 */

export type TierId = "early" | "middle" | "high";

export interface TierTheme {
  id: TierId;
  name: string;
  band: string;        // grade band label
  dark: boolean;
  bg: string;          // app background behind content
  surface: string;     // inset / secondary surface (chips, progress strips)
  card: string;        // elevated card background
  cardBorder: string;
  text: string;        // primary text
  textMuted: string;   // secondary text
  accent: string;      // tier accent (stars, active)
  radius: number;
  pace: number;        // paceMultiplier for tutoring
}

export const TIERS: Record<TierId, TierTheme> = {
  early: {
    id: "early", name: "Soft Meadow", band: "K–5", dark: false,
    bg: "#FFFAEF", surface: "#FBF1D9", card: "#FFFCF4", cardBorder: "#F0E7D0",
    text: "#2A2433", textMuted: "#8A7F6B", accent: "#FFB700", radius: 22, pace: 1.5,
  },
  middle: {
    id: "middle", name: "Study Treehouse", band: "6–8", dark: true,
    bg: "#1F1535", surface: "#2A1F4D", card: "#2A1F4D", cardBorder: "#3C2F62",
    text: "#F4F1FB", textMuted: "#B7AED4", accent: "#FFB700", radius: 14, pace: 1.0,
  },
  high: {
    id: "high", name: "Focus Studio", band: "9–12", dark: false,
    bg: "#F4EFE6", surface: "#EBE2D2", card: "#FAF6EE", cardBorder: "#E5DCC9",
    text: "#2A2433", textMuted: "#7A7290", accent: "#7C3AED", radius: 16, pace: 0.8,
  },
};
export const TIER_ORDER: TierId[] = ["early", "middle", "high"];

export type SupportLevel = 1 | 2 | 3 | 4 | 5;

export interface A11ySettings {
  level: SupportLevel;
  label: string;
  density: "full" | "comfortable" | "focused" | "simple" | "single";
  motionBudget: number;   // max concurrent animations (8 → 0)
  hitTarget: number;      // min tap target px (48 → 96)
  reduceMotion: boolean;  // motionBudget === 0 or system pref
  showSecondary: boolean; // density gate: supporting sections
  showTertiary: boolean;  // density gate: nice-to-have sections
}

const LEVELS: Record<SupportLevel, { label: string; density: A11ySettings["density"]; motionBudget: number; hitTarget: number }> = {
  1: { label: "Independent", density: "full", motionBudget: 8, hitTarget: 48 },
  2: { label: "Light support", density: "comfortable", motionBudget: 6, hitTarget: 56 },
  3: { label: "Guided", density: "focused", motionBudget: 4, hitTarget: 72 },
  4: { label: "High support", density: "simple", motionBudget: 2, hitTarget: 88 },
  5: { label: "Full support", density: "single", motionBudget: 0, hitTarget: 96 },
};

export function a11yFor(level: SupportLevel, systemReduceMotion = false): A11ySettings {
  const l = LEVELS[level];
  return {
    level,
    label: l.label,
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
