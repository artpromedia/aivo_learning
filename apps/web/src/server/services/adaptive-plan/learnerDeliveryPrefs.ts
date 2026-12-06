/**
 * G6: Learner preferences, adult-governed support floors, capability mapping,
 * and construct-specific accommodation policy for Today & Lesson Shell.
 *
 * Invariants:
 *   - Merges defaults <- stored AccessibilityProfile <- adult/IEP support floor
 *     via @aivo/accessibility-contract `mergeLearnerPreferences`.
 *   - Adult clinical notes (IEP PLAAFP, eval notes, diagnosis strings) are NEVER
 *     read onto or emitted in any learner-safe projection.
 *   - Replaces hardcoded `modes: ["type"]` with real capability mapping over
 *     CAPABILITY_MATRIX + tutor modality + AAC/switch/pen eligibility.
 *   - Respects construct-altering supports (e.g., read-aloud on a decoding /
 *     phonics target marks readAloud="construct_restricted" / practice_or_assisted
 *     without penalizing non-altering supports like font, switch/AAC, or extended
 *     wait time).
 */
import { and, eq } from "drizzle-orm";
import {
  mergeLearnerPreferences,
  type AccessibilityProfile,
  type RequiredSupportFloor,
  type StoredSensoryProfile,
} from "@aivo/accessibility-contract";
import type { ResponseMode } from "@aivo/adaptive-states";
import { CAPABILITY_MATRIX, type PlayerSurface } from "@aivo/stage-runtime/learner";
import {
  TodayLearnerSafePreferencesSchema,
  TodayTaskAccessSchema,
  type TodayLearnerSafePreferences,
  type TodayResponseMode,
  type TodayTaskAccess,
} from "@aivo/tutor-surface-protocol";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { newestBrainState } from "../brain/governing";

const SCRATCH_PAD_TUTORS = new Set(["nova", "spark", "sage", "muse", "forge", "atlas", "chrono"]);

const DECODING_CONSTRUCT_PATTERNS = [
  /\.rf\./i,
  /phonics/i,
  /decoding/i,
  /letter[-_]?sound/i,
  /sight[-_]?word/i,
];

export function isDecodingConstruct(objectiveOrSkill?: string | null): boolean {
  if (!objectiveOrSkill) return false;
  return DECODING_CONSTRUCT_PATTERNS.some((re) => re.test(objectiveOrSkill));
}

function normalizeAccommodationTokens(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const tokens: string[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      tokens.push(item.toLowerCase());
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      for (const k of ["code", "id", "key", "type", "accommodation"]) {
        if (typeof obj[k] === "string") tokens.push((obj[k] as string).toLowerCase());
      }
    }
  }
  return tokens;
}

/** Derive adult-required support floor from brain accommodations & IEP accommodations (keys only, never clinical notes). */
export function deriveAdultSupportFloor(
  brainAccommodations: unknown,
  iepAccommodations: unknown,
  sensoryProfile: unknown,
): RequiredSupportFloor {
  const floor: RequiredSupportFloor = {};
  const tokens = [
    ...normalizeAccommodationTokens(brainAccommodations),
    ...normalizeAccommodationTokens(iepAccommodations),
  ];

  for (const token of tokens) {
    if (
      token.includes("read_aloud") ||
      token.includes("read-aloud") ||
      token.includes("text_to_speech") ||
      token.includes("tts")
    ) {
      floor.readAloud = true;
    }
    if (token.includes("audio_first") || token.includes("oral_presentation")) {
      floor.audioFirst = true;
    }
    if (token.includes("caption") || token.includes("subtitles")) {
      floor.captionsAlwaysOn = true;
    }
    if (
      token.includes("extra_time") ||
      token.includes("extended_time") ||
      token.includes("untimed") ||
      token.includes("wait_time")
    ) {
      floor.extraWaitTime = true;
    }
    if (
      token.includes("reduced_motion") ||
      token.includes("low_stimulation") ||
      token.includes("minimal_distraction")
    ) {
      floor.reducedMotion = true;
      floor.quietCelebration = true;
    }
    if (token.includes("high_contrast")) {
      floor.highContrast = true;
    }
    if (token.includes("large_text") || token.includes("large_print")) {
      floor.largeText = true;
    }
    if (token.includes("dyslexia")) {
      floor.dyslexiaFriendlyFont = true;
    }
    if (token.includes("visual_support") || token.includes("picture_schedule")) {
      floor.visualSupports = true;
    }
    if (token.includes("break") || token.includes("chunking")) {
      floor.breakReminders = true;
    }
    if (token.includes("shorter_steps") || token.includes("chunked")) {
      floor.shorterSteps = true;
    }
    if (
      token.includes("aac") ||
      token.includes("switch") ||
      token.includes("eye_gaze") ||
      token.includes("alternative_input")
    ) {
      floor.aacEnabled = true;
    }
    if (token.includes("keyboard")) {
      floor.keyboardOptimized = true;
    }
  }

  if (sensoryProfile && typeof sensoryProfile === "object") {
    const sp = sensoryProfile as Record<string, unknown>;
    if (sp.reducedMotion === true || sp.visualSensitivity === "high") {
      floor.reducedMotion = true;
      floor.quietCelebration = true;
    }
    if (sp.auditorySensitivity === "high") {
      floor.quietCelebration = true;
    }
  }

  return floor;
}

function resolvePreferredResponseMode(profile: AccessibilityProfile): TodayResponseMode {
  if (profile.aacEnabled) {
    if (profile.aacInputMethod === "switch_1" || profile.aacInputMethod === "switch_2") return "switch";
    if (profile.aacInputMethod === "partner_assisted") return "partner";
    if (profile.aacInputMethod === "eye_gaze") return "look";
    return "aac";
  }
  if (profile.keyboardOptimized) return "type";
  return "tap";
}

export interface ResolvedLearnerDeliveryContext {
  profile: AccessibilityProfile;
  /** Raw stored prefs blob (may include AccessSupportSettings & legacy keys for CC2 learnerRenderSettings). */
  rawPrefs: Record<string, unknown> | null;
  /** Stored sensory profile row (visual/auditory/mode) for CC2 learnerRenderSettings. */
  sensoryProfile: StoredSensoryProfile | null;
  version: number;
  floor: RequiredSupportFloor;
  source: TodayTaskAccess["source"];
  learnerSafePreferences: TodayLearnerSafePreferences;
  modesForItem: (opts: {
    tutorSlug: string;
    kind: string;
    objectiveOrSkill?: string | null;
    surface?: PlayerSurface;
  }) => ResponseMode[];
  accessForTask: (opts: {
    tutorSlug?: string | null;
    objectiveOrSkill?: string | null;
    surface?: PlayerSurface;
  }) => TodayTaskAccess;
}

export async function readLocalIepAccommodationNames(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<string[]> {
  const rows = await db
    .select({ name: s.iepAccommodations.name })
    .from(s.iepAccommodations)
    .innerJoin(s.iepProfiles, eq(s.iepAccommodations.profileId, s.iepProfiles.id))
    .where(
      and(
        eq(s.iepProfiles.tenantId, tenantId),
        eq(s.iepProfiles.learnerId, learnerId),
        eq(s.iepProfiles.status, "active"),
        eq(s.iepAccommodations.enabled, true),
      ),
    );
  return rows.map((r) => r.name);
}

export async function resolveLearnerDeliveryContext(
  db: Db,
  args: {
    tenantId: string;
    learnerId: string;
    grade?: string | null;
    surface?: PlayerSurface;
  },
): Promise<ResolvedLearnerDeliveryContext> {
  const { tenantId, learnerId } = args;
  const defaultSurface: PlayerSurface = args.surface ?? "next-web";

  const [[storedRow], brainRow, iepAccommodationNames] = await Promise.all([
    db
      .select({
        prefs: s.webLearnerAccessibilityPrefs.prefs,
        version: s.webLearnerAccessibilityPrefs.version,
      })
      .from(s.webLearnerAccessibilityPrefs)
      .where(
        and(
          eq(s.webLearnerAccessibilityPrefs.tenantId, tenantId),
          eq(s.webLearnerAccessibilityPrefs.learnerId, learnerId),
        ),
      )
      .limit(1),
    newestBrainState(db, tenantId, learnerId),
    readLocalIepAccommodationNames(db, tenantId, learnerId),
  ]);

  const persistent = (storedRow?.prefs ?? {}) as Partial<AccessibilityProfile>;
  const floor = deriveAdultSupportFloor(
    brainRow?.accommodations,
    iepAccommodationNames,
    brainRow?.sensoryProfile,
  );

  const g = (args.grade ?? "").trim().toUpperCase();
  const isPreReader =
    g === "PK" || g === "PRE-K" || g === "PREK" || g === "TK" || g === "K" || g === "KINDERGARTEN";
  const preReaderBase: Partial<AccessibilityProfile> = isPreReader
    ? { readAloud: true, visualSupports: true }
    : {};

  const profile = mergeLearnerPreferences({
    floor,
    persistent: { ...preReaderBase, ...persistent },
    session: {},
  });

  const hasIepFloor = iepAccommodationNames.length > 0;
  const hasFloor = Object.keys(floor).length > 0;
  const hasStored = Boolean(storedRow);
  const source: TodayTaskAccess["source"] = hasIepFloor
    ? "adult_floor"
    : hasFloor
      ? "governing_profile"
      : hasStored || isPreReader
        ? "learner_preference"
        : "default";

  const preferenceVersion = storedRow?.version ?? 0;
  const preferredResponseMode = resolvePreferredResponseMode(profile);
  const audioOff =
    !profile.calmAudioCues && !profile.readAloud && !profile.audioFirst && profile.captionsAlwaysOn;

  const learnerSafePreferences = TodayLearnerSafePreferencesSchema.parse({
    version: preferenceVersion,
    reducedMotion: profile.reducedMotion,
    highContrast: profile.highContrast,
    largeText: profile.largeText,
    dyslexiaFriendlyFont: profile.dyslexiaFriendlyFont,
    readAloud: profile.readAloud,
    audioFirst: profile.audioFirst,
    captionsAlwaysOn: profile.captionsAlwaysOn,
    quietCelebration: profile.quietCelebration,
    extraWaitTime: profile.extraWaitTime,
    breakReminders: profile.breakReminders,
    aacEnabled: profile.aacEnabled,
    preferredResponseMode,
  });

  const modesForItem: ResolvedLearnerDeliveryContext["modesForItem"] = ({
    tutorSlug,
    kind,
    surface = defaultSurface,
  }) => {
    const modes: ResponseMode[] = ["type"];
    const surfaceCaps = CAPABILITY_MATRIX[surface] ?? CAPABILITY_MATRIX["next-web"];
    if (profile.aacEnabled) {
      modes.push("aac");
    }
    if (kind !== "reset" && SCRATCH_PAD_TUTORS.has(tutorSlug)) {
      modes.push("draw");
    }
    if (tutorSlug === "nova" && (g === "K" || g === "1" || g === "2" || isPreReader)) {
      modes.push("blocks");
    }
    if (surfaceCaps["speech-eval"] === "passed") {
      modes.push("voice");
    }
    return [...new Set(modes)];
  };

  const accessForTask: ResolvedLearnerDeliveryContext["accessForTask"] = ({
    tutorSlug,
    objectiveOrSkill,
    surface = defaultSurface,
  }) => {
    const surfaceCaps = CAPABILITY_MATRIX[surface] ?? CAPABILITY_MATRIX["next-web"];
    const supportedModes: TodayResponseMode[] = ["tap", "type"];
    if (profile.aacEnabled) {
      if (profile.aacInputMethod === "switch_1" || profile.aacInputMethod === "switch_2") {
        supportedModes.push("switch", "aac");
      } else if (profile.aacInputMethod === "partner_assisted") {
        supportedModes.push("partner", "aac");
      } else if (profile.aacInputMethod === "eye_gaze") {
        supportedModes.push("look", "aac");
      } else {
        supportedModes.push("aac");
      }
    }
    if (tutorSlug && SCRATCH_PAD_TUTORS.has(tutorSlug)) {
      supportedModes.push("pen");
    }
    if (surfaceCaps["speech-eval"] === "passed") {
      supportedModes.push("voice");
    }

    const dedupedModes = [...new Set(supportedModes)].slice(0, 8);
    const preferredMode = dedupedModes.includes(preferredResponseMode)
      ? preferredResponseMode
      : dedupedModes[0]!;

    const wantsReadAloud = profile.readAloud || profile.audioFirst;
    const decodingTarget = isDecodingConstruct(objectiveOrSkill);
    const readAloud: TodayTaskAccess["readAloud"] = audioOff
      ? "off"
      : decodingTarget && wantsReadAloud
        ? "construct_restricted"
        : wantsReadAloud
          ? "enabled"
          : "available";

    const constructEffect: TodayTaskAccess["constructEffect"] =
      decodingTarget && wantsReadAloud ? "practice_or_assisted" : "preserves_construct";

    return TodayTaskAccessSchema.parse({
      supportedModes: dedupedModes,
      preferredMode,
      readAloud,
      audioOff,
      relaxablePacing: profile.extraWaitTime || profile.breakReminders || profile.shorterSteps,
      reducedMotion: profile.reducedMotion,
      constructEffect,
      source,
      preferenceVersion,
    });
  };

  return {
    profile,
    rawPrefs: (storedRow?.prefs as Record<string, unknown> | null) ?? null,
    sensoryProfile: (brainRow?.sensoryProfile as StoredSensoryProfile | null) ?? null,
    version: preferenceVersion,
    floor,
    source,
    learnerSafePreferences,
    modesForItem,
    accessForTask,
  };
}
