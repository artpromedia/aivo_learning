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
import {
  normalizeSupportToken,
  SUPPORT_CATALOG,
  supportKeyForToken,
  type LearnerSupportProfile,
} from "@aivo/pedagogy";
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
  /**
   * The stored support profile (`learners.support_profile`, CC5). Its
   * explicit access, communication, sensory and regulation needs add
   * accommodations (mirror of brain-svc `support_profile_accommodations`).
   */
  supportProfile?: LearnerSupportProfile | null;
}

/**
 * Accommodation decisions whose only source is a seed. A functioning-level
 * template or a support-profile seed is not evidence that the learner needs
 * the support (D1, CX1); the token stays only if another source also chose it.
 */
const SEED_ACCOMMODATION_SOURCES = new Set(["functioning_level_template", "learner_support_profile"]);

function asDict(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function asList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

/** Mirror of brain-svc `_evidenced_accommodations`. */
export function evidencedAccommodations(brain: BrainSnapshotLike | null | undefined): string[] {
  const decisions = asList(asDict(brain?.xai_explanation).accommodation_decisions);
  const seed = new Set<string>();
  const evidenced = new Set<string>();
  for (const decision of decisions) {
    if (!decision || typeof decision !== "object") continue;
    const d = decision as { accommodation?: unknown; source?: unknown };
    const [token] = normalizeAccommodations([d.accommodation]);
    if (!token) continue;
    if (typeof d.source === "string" && SEED_ACCOMMODATION_SOURCES.has(d.source)) seed.add(token);
    else evidenced.add(token);
  }
  return normalizeAccommodations(asList(brain?.active_accommodations)).filter(
    (token) => !(seed.has(token) && !evidenced.has(token)),
  );
}

/**
 * Mirror of brain-svc `support_profile_accommodations`: the access and
 * communication supports a profile states explicitly. Nothing here lowers
 * demand; choice and reading load come from the access plan (CC5).
 */
export function supportProfileAccommodations(profile: unknown): string[] {
  const p = asDict(profile);
  const modes = asList(asDict(p.communication).expressive);
  const inputs = asList(asDict(p.access).inputs);
  const sensory = asDict(p.sensory);
  const regulation = asList(asDict(p.regulation).supports);
  const pairs: Array<[string, boolean]> = [
    ["switch_scanning", inputs.includes("switch_1") || inputs.includes("switch_2")],
    ["eye_gaze", inputs.includes("eye_gaze")],
    ["head_pointer", inputs.includes("head_pointer")],
    ["partner_assisted", inputs.includes("partner_assisted")],
    ["aac_integration", modes.includes("aac_symbols") || modes.includes("aac_text")],
    ["sign_language", modes.includes("sign")],
    ["reduced_motion", sensory.photosensitive === true || sensory.lowStimulation === true],
    ["movement_breaks", regulation.includes("movement_break")],
    // B6.7: the two regulation supports the lesson widgets render.
    ["first_then", regulation.includes("first_then")],
    ["visual_timer", regulation.includes("visual_timer")],
  ];
  return pairs.filter(([, requested]) => requested).map(([name]) => name);
}

type RenderFlag = keyof Omit<RenderProfile, "supports" | "brainLine">;

/**
 * Renderer-only flags with no support-catalogue render flag (a confidence
 * goal is pacing copy, voice input is a response route). Every other
 * accommodation reaches its flag through the support catalogue below, so
 * the renderer and the required-support plan cannot disagree.
 */
const RENDERER_ONLY_FLAGS: Readonly<Record<string, RenderFlag>> = {
  confidence_goal: "confidenceGoal",
  voice_input: "voiceSupport",
  speech_support: "voiceSupport",
};

/**
 * The RenderProfile flag an accommodation token or free-text label turns on,
 * or null. Uses the ONE shared normalization + synonym table
 * (@aivo/pedagogy normalizeSupportToken / supportKeyForToken), so "Read
 * aloud", "Text-to-speech" and "read_aloud" all mean readAloudAuto. An
 * unrecognised label sets nothing here and stays on the profile's
 * `accommodations` list (and, when required, in the support plan's
 * unmappedRequired) — it is never silently reinterpreted.
 */
export function renderFlagForAccommodation(token: string): RenderFlag | null {
  const normalized = normalizeSupportToken(token);
  const rendererOnly = RENDERER_ONLY_FLAGS[normalized];
  if (rendererOnly) return rendererOnly;
  const key = supportKeyForToken(normalized);
  return key ? (SUPPORT_CATALOG[key].renderFlag ?? null) : null;
}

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
  dyslexiaFont: "Easy-read letters",
  lowStimulation: "Quiet screens",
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
    .map((a) => normalizeSupportToken(a))
    .filter((a) => a.length > 0);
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

/**
 * The subject-aggregate mastery (0–100) a profile carries, read in the key
 * space its producers write: `masteryBySkill` is keyed by the SUBJECT FAMILY
 * key (`subjectFamilyKey(profile.subject)` here and in brain-svc's
 * adaptation_profile.py), never by a skill-graph id — neither producer knows
 * skills. Null when the brain carried no subject mastery. Consumers read it
 * through this one helper instead of indexing the map by a skill id (D-B).
 */
export function subjectAggregateMastery(
  profile: Pick<TutorAdaptationProfile, "subject" | "masteryBySkill">,
): number | null {
  const v = profile.masteryBySkill[subjectFamilyKey(profile.subject)];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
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
  // CX1 / CC5 parity with brain-svc: the legacy functioning level sets no
  // flag. Supports come from evidenced accommodations and the profile's
  // explicit access and communication needs.
  const accommodations = Array.from(
    new Set([...evidencedAccommodations(input.brain), ...supportProfileAccommodations(input.supportProfile)]),
  );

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
    const flag = renderFlagForAccommodation(acc);
    if (flag) (flags as Record<string, boolean>)[flag] = true;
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
    input.baseline?.frustrationTolerance === "low"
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
/** The stored-settings flags @aivo/accessibility-contract `learnerRenderSettings` returns. */
export interface LearnerRenderSettingsInput {
  dyslexiaFont: boolean;
  lowStimulation: boolean;
  hapticsEnabled: boolean;
  extraHints: boolean;
}

/**
 * Special-needs CC2 (audit CS1, CS3, CS7): apply the learner's stored
 * settings to the profile the client renders. Only turns flags on: low
 * stimulation also turns positional animation off; the dyslexia font and
 * low stimulation get a support chip; haptics and extra hints are carried
 * for the client to honour. Content, choices and scoring are unchanged.
 */
export function withLearnerRenderSettings(profile: RenderProfile, settings: LearnerRenderSettingsInput): RenderProfile {
  const flags: RenderFlag[] = [];
  if (settings.dyslexiaFont) flags.push("dyslexiaFont");
  if (settings.lowStimulation) flags.push("lowStimulation", "reducedMotion");
  const next = withRequiredRenderFlags(profile, flags);
  if (!settings.hapticsEnabled && !settings.extraHints) return next;
  return {
    ...next,
    ...(settings.hapticsEnabled ? { hapticsEnabled: true } : {}),
    ...(settings.extraHints ? { extraHints: true } : {}),
  };
}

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
