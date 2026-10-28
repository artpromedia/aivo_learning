import { NATIVE_TOKENS, ADMIN_TOKENS } from "./generated/tokens";

export type NativeTokens = typeof NATIVE_TOKENS;
export type NativeColorTokens = NativeTokens["color"];
export type NativeWorkspaceWarmTokens = NativeTokens["workspaceWarm"];

/**
 * The admin namespace (doc 04): two admin contexts — the internal control plane
 * and the customer enterprise console — compiled from one token source.
 */
export type AdminTokens = typeof ADMIN_TOKENS;

/**
 * Two theme families, per the design-system decision record (03):
 * adult surfaces share one warm system where the role accent is a token, and
 * the learner keeps its own cool, tier-themed system. A role accent is never
 * a fork of the component set.
 */
export type ThemeFamily = "adultWarm" | "learnerCool";

export const THEME_FAMILY_BY_ROLE: Readonly<Record<string, ThemeFamily>> = {
  learner: "learnerCool",
  parent: "adultWarm",
  teacher: "adultWarm",
  therapist: "adultWarm",
  caregiver: "adultWarm",
  platform_admin: "adultWarm",
  district_admin: "adultWarm",
  school_admin: "adultWarm",
  sped_lead: "adultWarm",
};

/**
 * Functioning-level density (tierTheme LEVELS 1–5). Hit targets grow and the
 * motion budget shrinks as the level rises — the learner shell reads these;
 * adult shells stay at level 1.
 */
export type DensityLevel = 1 | 2 | 3 | 4 | 5;

export const DENSITY: Readonly<Record<DensityLevel, { hitTarget: number; motionBudget: number; columns: number }>> = {
  1: { hitTarget: 48, motionBudget: 8, columns: 3 },
  2: { hitTarget: 56, motionBudget: 6, columns: 3 },
  3: { hitTarget: 64, motionBudget: 4, columns: 2 },
  4: { hitTarget: 80, motionBudget: 2, columns: 1 },
  5: { hitTarget: 96, motionBudget: 0, columns: 1 },
};
