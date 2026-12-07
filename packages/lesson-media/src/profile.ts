/**
 * Safe explainer-profile derivation + cache identity (design §5;
 * ADR 0017 Decision 5).
 *
 * `deriveExplainerProfile` is the ONE door personalization walks through:
 * it accepts only allowlisted, normalized fields and drops everything else
 * on the floor. The raw TutorAdaptationProfile (mastery maps, needs,
 * accommodations, provenance) is not an accepted input shape, so it cannot
 * cross the boundary even by accident.
 *
 * Cache identity is a canonical string built here and hashed by the CALLER
 * (services use node:crypto sha256). Keeping hashing out of this package
 * keeps it runtime-neutral; keeping the canonicalization IN this package
 * makes "no PII in the cache key" a single testable function.
 */
import { OPERATIONAL_GRADE_BANDS, type OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { z } from "zod";
import {
  EXPLAINER_COMPOSER_VERSION,
  EXPLAINER_SCHEMA_VERSION,
  type ExplainerPacing,
  type ExplainerProfile,
  type ExplainerProfileClass,
} from "./types.js";
import { explainerProfileSchema } from "./schema.js";
import { assertNoForbiddenIdentityKeys } from "./safety.js";

/** The lesson-shell RenderProfile fields the derivation may read. */
export interface ExplainerRenderProfileSource {
  readAloudAuto: boolean;
  chunking: boolean;
  reducedChoices: boolean;
  largeText: boolean;
  visualsFirst: boolean;
  simplifiedCopy: boolean;
  confidenceGoal: boolean;
  extraWaitTime: boolean;
}

export interface ExplainerAccessibilitySource {
  reducedMotion?: boolean;
  highContrast?: boolean;
  captionsPreferred?: boolean;
  audioDescriptionPreferred?: boolean;
  aacMode?: boolean;
}

/** Themes must come from this approved list — never inferred (design §5). */
export const APPROVED_INTEREST_THEMES = ["space", "animals", "ocean", "music", "sports"] as const;

export function deriveExplainerProfile(input: {
  renderProfile: ExplainerRenderProfileSource;
  pacing: ExplainerPacing;
  locale: string;
  tutorSlug: string;
  accessibility?: ExplainerAccessibilitySource;
  approvedInterestTheme?: string | null;
}): ExplainerProfile {
  const rp = input.renderProfile;
  const acc = input.accessibility ?? {};
  const theme =
    input.approvedInterestTheme &&
    (APPROVED_INTEREST_THEMES as readonly string[]).includes(input.approvedInterestTheme)
      ? input.approvedInterestTheme
      : undefined;

  const profile: ExplainerProfile = {
    readAloudAuto: Boolean(rp.readAloudAuto),
    chunking: Boolean(rp.chunking),
    reducedChoices: Boolean(rp.reducedChoices),
    largeText: Boolean(rp.largeText),
    visualsFirst: Boolean(rp.visualsFirst),
    simplifiedCopy: Boolean(rp.simplifiedCopy),
    confidenceGoal: Boolean(rp.confidenceGoal),
    extraWaitTime: Boolean(rp.extraWaitTime),
    pacing: input.pacing === "slow" || input.pacing === "fast" ? input.pacing : "moderate",
    reducedMotion: Boolean(acc.reducedMotion),
    highContrast: Boolean(acc.highContrast),
    // Captions default ON for everyone; the pref locks them on (design §5).
    captionsPreferred: acc.captionsPreferred !== false,
    audioDescriptionPreferred: Boolean(acc.audioDescriptionPreferred),
    aacMode: Boolean(acc.aacMode),
    locale: normalizeLocale(input.locale),
    tutorSlug: String(input.tutorSlug).slice(0, 30),
    ...(theme ? { interestTheme: theme } : {}),
  };

  // Strict parse (unknown keys rejected) + identity-key audit: the derived
  // profile is provably the allowlist, whatever the caller passed.
  const parsed = explainerProfileSchema.parse(profile);
  assertNoForbiddenIdentityKeys(parsed);
  return parsed;
}

export function normalizeLocale(locale: string): string {
  const trimmed = String(locale || "en").trim().toLowerCase();
  return /^[a-z]{2}(-[a-z0-9]{2,4})?$/.test(trimmed) ? trimmed : "en";
}

/**
 * Personalization class for review sampling + ops labels (design §5).
 * P3 access ⊃ P2 modality ⊃ P1 pacing ⊃ P0 neutral (highest wins).
 */
export function explainerProfileClass(profile: ExplainerProfile): ExplainerProfileClass {
  if (profile.aacMode || profile.highContrast || profile.reducedMotion) return "P3";
  if (profile.visualsFirst || profile.simplifiedCopy || profile.audioDescriptionPreferred) return "P2";
  if (profile.pacing !== "moderate" || profile.chunking || profile.extraWaitTime || profile.largeText) return "P1";
  return "P0";
}

const overviewLevelSchema = z.object({
  deliveryLevel: z.enum(OPERATIONAL_GRADE_BANDS),
  readingDemand: z.enum(OPERATIONAL_GRADE_BANDS).nullable(),
  source: z.literal("lesson_cell"),
}).strict();

function safeOverviewLevel(level: OverviewLevelInput | null | undefined): OverviewLevelInput | undefined {
  if (level == null) return undefined;
  assertNoForbiddenIdentityKeys(level);
  return overviewLevelSchema.parse(level);
}

/** Narration uses the reading demand when present, with the delivery band as its fallback. */
export function explainerNarrationFor(profile: ExplainerProfile, overviewLevel?: OverviewLevelInput | null) {
  const level = safeOverviewLevel(overviewLevel);
  const readingBand = level?.readingDemand ?? level?.deliveryLevel;
  const earlyReader = readingBand === "K" || readingBand === "1" || readingBand === "2";
  const pacing = profile.pacing === "slow" ? 1.2 : profile.pacing === "fast" ? 0.85 : 1;
  return {
    profile: earlyReader ? { ...profile, simplifiedCopy: true } : profile,
    earlyReader,
    msPerWord: (earlyReader ? 450 : 380) * pacing,
  };
}

/**
 * Canonical fingerprint input: ONLY safe render flags + pacing + locale +
 * tutor + composer version + the served lesson cell's bands, when known.
 * Keys are sorted and values normalized. The caller
 * hashes this with sha256. The full flag set (not just the class) is
 * hashed because flags like simplifiedCopy change the composed narration —
 * two profiles may share a review class yet need different scripts.
 */
export function canonicalProfileFingerprintInput(profile: ExplainerProfile, overviewLevel?: OverviewLevelInput | null): string {
  const level = safeOverviewLevel(overviewLevel);
  const cell = {
    aacMode: profile.aacMode,
    audioDescriptionPreferred: profile.audioDescriptionPreferred,
    captionsPreferred: profile.captionsPreferred,
    chunking: profile.chunking,
    composerVersion: EXPLAINER_COMPOSER_VERSION,
    confidenceGoal: profile.confidenceGoal,
    extraWaitTime: profile.extraWaitTime,
    highContrast: profile.highContrast,
    interestTheme: profile.interestTheme ?? null,
    largeText: profile.largeText,
    locale: profile.locale,
    ...(level ? { overviewLevel: level } : {}),
    pacing: profile.pacing,
    readAloudAuto: profile.readAloudAuto,
    reducedChoices: profile.reducedChoices,
    reducedMotion: profile.reducedMotion,
    schemaVersion: EXPLAINER_SCHEMA_VERSION,
    simplifiedCopy: profile.simplifiedCopy,
    tutorSlug: profile.tutorSlug,
    visualsFirst: profile.visualsFirst,
  };
  assertNoForbiddenIdentityKeys(cell);
  return JSON.stringify(cell);
}

/**
 * Canonical asset cache-key input: content identity × profile fingerprint ×
 * locale × tutor × composer version × optional lesson cell. NO learner identity by construction —
 * callers hash with sha256 and tests assert the string never contains ids.
 */
export function canonicalCacheKeyInput(args: {
  lessonContentHash: string;
  profileFingerprint: string;
  locale: string;
  tutorSlug: string;
  overviewLevel?: OverviewLevelInput | null;
}): string {
  const level = safeOverviewLevel(args.overviewLevel);
  return [
    EXPLAINER_SCHEMA_VERSION,
    EXPLAINER_COMPOSER_VERSION,
    args.lessonContentHash,
    args.profileFingerprint,
    normalizeLocale(args.locale),
    args.tutorSlug,
    ...(level ? [JSON.stringify(level)] : []),
  ].join("|");
}
