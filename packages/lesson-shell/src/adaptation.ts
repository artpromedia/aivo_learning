/**
 * Deterministic tutor-adaptation derivation — the in-engine fallback for the
 * brain-svc `adaptation-profile-v1` model, and the only personalization
 * pathway in the in-process (PGlite) topology.
 *
 * Inputs are the snake_case brain-state row snapshot learning-svc already
 * fetches (`brainContextSnapshot`) plus optional baseline-profile fields.
 * Output is the server-side `TutorAdaptationProfile`; the learner client only
 * ever receives its `renderProfile` — boolean flags + support-chip names.
 *
 * HARD RULE (specs/03 §4): no diagnoses, IEP language, internal levels or
 * percentiles may appear in any string produced here. `tests/engine.test.ts`
 * runs a leak audit over every derivable output.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import { umbrellaSubjectKeys } from "@aivo/scoring";
import { TUTOR_SHELLS } from "./registry.js";
import type { DifficultyBand, RenderProfile, TutorAdaptationProfile } from "./types.js";

export interface BrainSnapshotLike {
  mastery_levels?: Record<string, unknown>;
  functioning_level_profile?: { level?: string } | null;
  active_accommodations?: unknown;
  sensory_profile?: Record<string, unknown> | null;
  curriculum_alignment?: Record<string, unknown> | null;
  version?: number;
  [key: string]: unknown;
}

export interface BaselineProfileLike {
  baselineAssessmentId?: string | null;
  baselineCompletedAt?: string | null;
  subjectThetas?: Record<string, number> | null;
  frustrationTolerance?: string | null;
  modalityFit?: Record<string, number> | null;
}

export interface DeriveAdaptationInput {
  learnerTenantId: string;
  learnerName?: string | null;
  tutorSlug: TutorKey;
  brain: BrainSnapshotLike | null;
  baseline?: BaselineProfileLike | null;
  gradeLevel?: string | null;
  informantAssessments?: string[];
}

const SUPPORTED_LEVELS = new Set(["SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]);
const HEAVY_SUPPORT_LEVELS = new Set(["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]);

/** Accommodation tokens (as stored in brain_states.active_accommodations) → render flags. */
const ACCOMMODATION_FLAGS: Record<string, keyof RenderProfile> = {
  read_aloud: "readAloudAuto",
  read_aloud_auto: "readAloudAuto",
  text_to_speech: "readAloudAuto",
  chunking: "chunking",
  chunked_instruction: "chunking",
  smaller_steps: "chunking",
  reduced_choices: "reducedChoices",
  fewer_choices: "reducedChoices",
  large_text: "largeText",
  large_print: "largeText",
  visual_supports: "visualsFirst",
  visuals_first: "visualsFirst",
  picture_supports: "visualsFirst",
  simplified_language: "simplifiedCopy",
  simplified_copy: "simplifiedCopy",
  break_reminders: "breakReminders",
  frequent_breaks: "breakReminders",
  movement_breaks: "breakReminders",
  confidence_goal: "confidenceGoal",
  extra_time: "extraWaitTime",
  extended_time: "extraWaitTime",
  extra_wait_time: "extraWaitTime",
  voice_input: "voiceSupport",
  speech_support: "voiceSupport",
  reduced_motion: "reducedMotion",
  calm_motion: "reducedMotion",
  limit_animations: "reducedMotion",
  high_contrast: "highContrast",
  switch_access: "switchScan",
  switch_scanning: "switchScan",
  switch_scan: "switchScan",
};

/** Learner-friendly support-chip names (specs/01 §Made-for-you). */
const SUPPORT_CHIP: Partial<Record<keyof RenderProfile, string>> = {
  readAloudAuto: "Read aloud",
  chunking: "Smaller steps",
  reducedChoices: "Fewer choices",
  largeText: "Bigger words",
  visualsFirst: "Picture supports",
  simplifiedCopy: "Simple words",
  breakReminders: "Break reminders",
  extraWaitTime: "No rush",
  reducedMotion: "Calm screens",
  highContrast: "High contrast",
  switchScan: "Switch scanning",
};

export function normalizeAccommodations(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((a) => {
      if (typeof a === "string") return a;
      if (a && typeof a === "object" && typeof (a as { type?: unknown }).type === "string") {
        return (a as { type: string }).type;
      }
      if (a && typeof a === "object" && typeof (a as { name?: unknown }).name === "string") {
        return (a as { name: string }).name;
      }
      return null;
    })
    .filter((a): a is string => Boolean(a))
    .map((a) => a.trim().toLowerCase().replace(/[\s-]+/g, "_"));
}

function masteryForSubject(brain: BrainSnapshotLike | null, subject: string): number | null {
  const levels = brain?.mastery_levels;
  if (!levels || typeof levels !== "object") return null;
  const keys = [subject, subject.toLowerCase(), subjectFamilyKey(subject)];
  for (const key of keys) {
    const v = (levels as Record<string, unknown>)[key];
    if (typeof v === "number") return v <= 1 ? v * 100 : v;
    if (v && typeof v === "object" && typeof (v as { mastery?: unknown }).mastery === "number") {
      const m = (v as { mastery: number }).mastery;
      return m <= 1 ? m * 100 : m;
    }
  }
  return null;
}

export function subjectFamilyKey(subject: string): string {
  const s = subject.toLowerCase();
  if (s.includes("math")) return "math";
  if (s.includes("read") || s.includes("ela") || s.includes("english")) return "ela";
  if (s.includes("science")) return "science";
  if (s.includes("history") || s.includes("social")) return "social_studies";
  return s.replace(/[^a-z]+/g, "_");
}

export function bandFromMastery(mastery: number | null, theta?: number | null): DifficultyBand {
  // NOTE (four-area Discovery P04, N-B — enrollment-relative band DEFERRED for
  // review): this band feeds lesson-shell TEMPLATE selection (the generated
  // cell keys on difficultyBand), and the review's delivery-policy principle
  // requires instructional/served content to stay clamped to the enrolled
  // curriculum target — measured ability may be above/below, but that adjusts
  // support, not the served topic. An enrollment-relative, UNCLAMPED band here
  // escalates the served template (e.g. algebra for a Grade-3 learner whose θ
  // sits above Grade-3 difficulty), which violates that clamp. So the band
  // keeps its absolute thresholds; making the ADAPTATION band enrollment-
  // relative belongs on the operational (clamped) band path and is left for
  // the reviewer to place there. The N-B canonical-key θ lookup below is kept.
  if (typeof theta === "number") {
    if (theta <= -1) return "below_grade";
    if (theta < -0.25) return "approaching_grade";
    if (theta < 1) return "on_grade";
    return "above_grade";
  }
  if (mastery == null) return "approaching_grade";
  if (mastery < 35) return "below_grade";
  if (mastery < 60) return "approaching_grade";
  if (mastery < 85) return "on_grade";
  return "above_grade";
}

export function deriveAdaptationProfile(input: DeriveAdaptationInput): TutorAdaptationProfile {
  const shell = TUTOR_SHELLS[input.tutorSlug];
  const level = String(input.brain?.functioning_level_profile?.level ?? "STANDARD").toUpperCase();
  const accommodations = normalizeAccommodations(input.brain?.active_accommodations);

  const flags: Omit<RenderProfile, "supports" | "brainLine"> = {
    readAloudAuto: false,
    chunking: false,
    reducedChoices: false,
    largeText: false,
    visualsFirst: false,
    simplifiedCopy: false,
    breakReminders: false,
    confidenceGoal: false,
    voiceSupport: true,
    extraWaitTime: false,
    reducedMotion: false,
    highContrast: false,
    switchScan: false,
  };
  for (const acc of accommodations) {
    const flag = ACCOMMODATION_FLAGS[acc];
    if (flag && flag !== "supports" && flag !== "brainLine") {
      (flags as Record<string, boolean>)[flag] = true;
    }
  }
  // Functioning-level floor: supported profiles always get the core supports
  // even when accommodations were never itemized.
  if (SUPPORTED_LEVELS.has(level)) {
    flags.chunking = true;
    flags.visualsFirst = true;
    flags.breakReminders = true;
  }
  if (HEAVY_SUPPORT_LEVELS.has(level)) {
    flags.readAloudAuto = true;
    flags.reducedChoices = true;
    flags.largeText = true;
    flags.simplifiedCopy = true;
    flags.confidenceGoal = true;
  }
  // Baseline signals refine pacing supports.
  if (input.baseline?.frustrationTolerance === "low") {
    flags.breakReminders = true;
    flags.confidenceGoal = true;
  }

  const familyKey = subjectFamilyKey(shell.subject);
  const mastery = masteryForSubject(input.brain ?? null, shell.subject);
  // Baseline θ is stored under the CANONICAL subject key(s) (`reading`,
  // `writing`, `math`, …). The old lookup used the display family key (`ela`),
  // which no persisted row uses, so an ELA learner's θ was NEVER read and every
  // reading/writing learner silently fell back to the mastery band (P04, N-B).
  // For an umbrella tutor (Sage: reading + writing) take the lowest evidenced
  // subdomain θ — the most-supported reading, mirroring ela_evidenced_minimum.
  const thetas = input.baseline?.subjectThetas ?? null;
  let theta: number | null = null;
  if (thetas) {
    for (const key of umbrellaSubjectKeys(shell.subject)) {
      const t = thetas[key];
      if (typeof t === "number") theta = theta === null ? t : Math.min(theta, t);
    }
  }
  const band = bandFromMastery(mastery, theta);

  const supports = (Object.keys(SUPPORT_CHIP) as Array<keyof RenderProfile>)
    .filter((k) => (flags as Record<string, boolean>)[k as string])
    .map((k) => SUPPORT_CHIP[k]!)
    .slice(0, 5);

  const pacing: TutorAdaptationProfile["pacing"] =
    HEAVY_SUPPORT_LEVELS.has(level) || input.baseline?.frustrationTolerance === "low"
      ? "slow"
      : band === "above_grade"
        ? "fast"
        : "moderate";

  const renderProfile: RenderProfile = {
    ...flags,
    supports,
    brainLine: brainLineFor(band, flags),
  };

  const masteryBySkill: Record<string, number> = {};
  if (mastery != null) masteryBySkill[familyKey] = Math.round(mastery);

  return {
    learnerTenantId: input.learnerTenantId,
    tutorSlug: input.tutorSlug,
    subject: shell.subject,
    gradeLevel: input.gradeLevel ?? null,
    targetGradeLevel: input.gradeLevel ?? null,
    currentAbilityLevel: band,
    difficultyBand: band,
    masteryBySkill,
    confidenceBySkill: {},
    strengths: [],
    needs: [],
    accommodations,
    preferredScaffolds: flags.visualsFirst ? ["visual_first", "worked_example"] : ["worked_example"],
    pacing,
    renderProfile,
    provenance: {
      model: { name: "adaptation-profile-fallback", version: "1" },
      brainStateVersion: typeof input.brain?.version === "number" ? input.brain.version : null,
      baselineAssessmentId: input.baseline?.baselineAssessmentId ?? null,
      baselineCompletedAt: input.baseline?.baselineCompletedAt ?? null,
      informantAssessments: input.informantAssessments ?? [],
    },
  };
}

/** Learner-safe "Made for you" line. Authored copy only — never model output. */
function brainLineFor(band: DifficultyBand, flags: Omit<RenderProfile, "supports" | "brainLine">): string {
  if (flags.chunking && flags.visualsFirst) {
    return "I'll break this into smaller steps with pictures — that's how you learn best.";
  }
  if (flags.visualsFirst) return "We'll use pictures first — they help you see it.";
  if (flags.chunking) return "I'll break this into smaller steps.";
  if (band === "above_grade") return "You've been on a roll, so I picked a challenge for you.";
  if (band === "below_grade") return "We'll start from what you already know and build up.";
  return "I picked this because you're ready for the next step.";
}

/** Default profile when no brain exists (sample/non-adaptive lesson path). */
export function standardRenderProfile(): RenderProfile {
  return {
    readAloudAuto: false,
    chunking: false,
    reducedChoices: false,
    largeText: false,
    visualsFirst: false,
    simplifiedCopy: false,
    breakReminders: false,
    confidenceGoal: false,
    voiceSupport: true,
    extraWaitTime: false,
    reducedMotion: false,
    highContrast: false,
    switchScan: false,
    supports: [],
    brainLine: "I picked this because you're ready for the next step.",
  };
}

/**
 * Required render flags (Profile Visibility & Recap pack, B3/P06): the
 * render profile is derived from brain accommodations, but an accommodation
 * REQUIRED on the governing profile revision must reach the renderer even
 * when the brain copy lacks it — and can never be faded away by a later
 * derivation. Sets each flag and adds its learner-safe chip (required chips
 * lead so the five-chip cap can never drop one). Pure; returns a new profile.
 */
export function withRequiredRenderFlags(
  profile: RenderProfile,
  flags: ReadonlyArray<keyof Omit<RenderProfile, "supports" | "brainLine">>,
): RenderProfile {
  if (flags.length === 0) return profile;
  const next: RenderProfile = { ...profile };
  for (const flag of flags) (next as Record<string, unknown>)[flag] = true;
  const requiredChips = flags.map((f) => SUPPORT_CHIP[f]).filter((c): c is string => Boolean(c));
  const chips = [...new Set([...requiredChips, ...profile.supports])];
  next.supports = chips.slice(0, Math.max(5, requiredChips.length));
  return next;
}
