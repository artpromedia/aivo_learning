/**
 * DV4 (LM1, LM3, LM4, LM6, AT9, HM3; D1, D15): build a learner's
 * `LearnerSupportProfile` from intake answers, store it in the DB-03 columns
 * with an optimistic version check, append one evidence row per stated
 * field, and publish `learner.support_profile.updated` through the outbox.
 *
 * Rules: switch, eye gaze, head pointer and partner-assisted answers set
 * access only; non-verbal, AAC, sign, tactile and typing answers set
 * communication only; nothing here sets an academic placement. Health is two
 * yes/no flags (D15). Reported categories are context only.
 */
import {
  ACCESS_INPUTS,
  LEARNER_SUPPORT_PROFILE_VERSION,
  REPORTED_CATEGORIES,
  SENSORY_CHANNELS,
  SUPPORT_PROVENANCE_SECTIONS,
  type AccessInput,
  type CommunicationMode,
  type LearnerSupportProfile,
  type ReportedCategory,
  type SupportProvenanceSection,
} from "@aivo/aivo-intelligence-contracts";
import { learnerSupportProfileSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { enqueueAdaptiveEvent, learnerSupportEvidence, learners, withTenantContext, learnerWholeLearnerExclusions } from "@aivo/db";
import { EVENTS, subjectFor, type LearnerSupportProfileUpdated } from "@aivo/events";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

export interface IntakeAnswers {
  communicationMode?: string;
  deviceInteraction?: string;
  responseMethod?: string;
  diagnoses?: readonly string[];
  /** Antigravity's AG14 answers; keys documented in COORDINATION.md. */
  additionalResponses?: Record<string, unknown>;
}

export interface SupportEvidenceStatement {
  axis: SupportProvenanceSection;
  field: string;
  value: unknown;
}

const VISION = new Set(["typical", "low_vision", "blind", "cortical_visual_impairment", "unknown"]);
const HEARING = new Set(["typical", "hard_of_hearing", "deaf", "unknown"]);

const COMMUNICATION_FROM_MODE: Record<string, CommunicationMode[]> = {
  verbal: ["speech"],
  mixed: ["speech", "gesture"],
  limited_verbal: ["speech_limited"],
  non_verbal: ["gesture"],
  pre_symbolic: ["pre_intentional"],
  aac_device: ["aac_symbols"],
  sign_language: ["sign"],
};

const ACCESS_FROM_ANSWER: Record<string, AccessInput> = {
  switch_access: "switch_1",
  switch_scan: "switch_1",
  eye_gaze: "eye_gaze",
  partner_assisted: "partner_assisted",
  partner_response: "partner_assisted",
  touch_select: "touch",
  typing: "keyboard",
};

const ACCESS_TIMING_FROM_OPTION: Record<string, { field: "scanDelayMs" | "dwellMs"; ms: number }> = {
  "Slow scan speed (2+ seconds)": { field: "scanDelayMs", ms: 2000 },
  "Short eye-gaze dwell (0.5–0.8s)": { field: "dwellMs", ms: 800 },
  "Extended eye-gaze dwell (1.0s+)": { field: "dwellMs", ms: 1000 },
};

const REGULATION_SUPPORT_FROM_OPTION: Record<string, LearnerSupportProfile["regulation"]["supports"][number]> = {
  "Movement breaks": "movement_break",
  "Quiet space": "calm_space",
  "Visual timer": "visual_timer",
  "Countdown warnings": "visual_timer",
  "First–then board": "first_then",
  "A choice between two options": "choice_of_task",
  "Music or headphones": "music",
};

const REGULATION_TRIGGER_FROM_SENSORY_OPTION: Record<string, LearnerSupportProfile["regulation"]["triggers"][number]> = {
  "Lower volume / gentle audio cues": "loud_sound",
  "Uncluttered screen (fewer items at once)": "crowded_screen",
  "No timed countdown visuals": "time_pressure",
};

const FRUSTRATION_TRIGGERS = new Map<string, LearnerSupportProfile["regulation"]["triggers"][number]>([
  ["Loud sounds", "loud_sound"],
  ["Waiting", "waiting"],
  ["Changes in routine", "unexpected_change"],
  ["Being rushed", "time_pressure"],
]);

const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

function emptyProfile(learnerId: string): Omit<LearnerSupportProfile, "provenance"> {
  return {
    version: LEARNER_SUPPORT_PROFILE_VERSION,
    learnerId,
    communication: {
      expressive: ["speech"],
      primary: "speech",
      aac: null,
      signLanguage: null,
      receptive: "unknown",
      communicationLocale: null,
      speechOptional: true,
      speechIntelligibilitySupport: false,
      fluencySupport: false,
      vocalTics: false,
    },
    access: { inputs: ["touch"], primary: "touch", scanDelayMs: null, dwellMs: null, minTargetPx: null, confirmBeforeSubmit: false, oneHanded: false, reviewAt: null },
    sensory: {
      vision: "unknown",
      hearing: "unknown",
      sensitivities: Object.fromEntries(SENSORY_CHANNELS.map((c) => [c, "unknown"])) as LearnerSupportProfile["sensory"]["sensitivities"],
      photosensitive: false,
      lowStimulation: false,
      tactileOutput: false,
      readAloudRate: null,
    },
    regulation: { triggers: [], supports: [], breakPreference: "choice", sessionMinutes: { value: 15, source: "default" }, demandStyle: "direct" },
    energy: { fatigueSensitive: false, returnToLearn: null },
    healthSafety: { seizurePlanOnFile: false, checkWhenUnresponsive: false },
    earlyLearning: null,
    academic: {},
    contentExclusions: [],
    parentAccommodations: [],
    reportedContext: { categories: [] },
  };
}

/**
 * Build the profile from intake answers on top of the learner's stored one.
 * Sections the intake does not speak to (academic, early learning, content
 * exclusions, parent accommodations) are kept from `previous` untouched.
 */
export function buildSupportProfileFromIntake(input: {
  learnerId: string;
  answers: IntakeAnswers;
  previous: LearnerSupportProfile | null;
  source: string;
  recordedAt: string;
  recordedByRole: string;
}): { profile: LearnerSupportProfile; evidence: SupportEvidenceStatement[]; changedSections: string[] } {
  const base = input.previous ?? ({ ...emptyProfile(input.learnerId), provenance: {} } as LearnerSupportProfile);
  const p: LearnerSupportProfile = JSON.parse(JSON.stringify(base));
  const evidence: SupportEvidenceStatement[] = [];
  const touched = new Set<SupportProvenanceSection>();
  const say = (axis: SupportProvenanceSection, field: string, value: unknown) => {
    evidence.push({ axis, field, value });
    touched.add(axis);
  };
  const a = input.answers;
  const extra = a.additionalResponses ?? {};

  // Communication: only communication answers write here.
  const modes = a.communicationMode ? COMMUNICATION_FROM_MODE[a.communicationMode] : undefined;
  if (modes || a.responseMethod === "typing") {
    const expressive = [...(modes ?? p.communication.expressive)];
    if (a.responseMethod === "typing" && !expressive.includes("typing")) expressive.push("typing");
    p.communication.expressive = expressive;
    p.communication.primary = expressive[0]!;
    if (modes) {
      p.communication.speechOptional = !modes.includes("speech") || p.communication.speechOptional;
      if (modes.includes("aac_symbols") && !p.communication.aac) {
        p.communication.aac = { system: null, symbolSet: null, gridSize: null, vocabularyRef: null };
      }
    }
    say("communication", "expressive", expressive);
  }
  for (const [key, field] of [["speechOptional", "speechOptional"], ["stuttering", "fluencySupport"], ["vocalTics", "vocalTics"]] as const) {
    const v = bool(extra[key]);
    if (v !== undefined) {
      (p.communication as any)[field] = v;
      say("communication", field, v);
    }
  }

  // Access: only device answers write here.
  const inputs = new Set<AccessInput>();
  for (const ans of [a.deviceInteraction, a.responseMethod]) {
    const input = ans ? ACCESS_FROM_ANSWER[ans] : undefined;
    if (input && (ACCESS_INPUTS as readonly string[]).includes(input)) inputs.add(input);
  }
  if (inputs.size > 0) {
    const list = [...inputs];
    const primary = list.find((i) => i !== "touch" && i !== "keyboard") ?? list[0]!;
    p.access.inputs = [primary, ...list.filter((i) => i !== primary)];
    p.access.primary = primary;
    say("access", "inputs", p.access.inputs);
  }
  for (const key of ["confirmBeforeSubmit", "oneHanded"] as const) {
    const v = bool(extra[key]);
    if (v !== undefined) {
      p.access[key] = v;
      say("access", key, v);
    }
  }

  // Sensory.
  if (typeof extra.vision === "string" && VISION.has(extra.vision)) {
    p.sensory.vision = extra.vision as LearnerSupportProfile["sensory"]["vision"];
    say("sensory", "vision", extra.vision);
  }
  if (bool(extra.cvi) === true) {
    p.sensory.vision = "cortical_visual_impairment";
    say("sensory", "vision", "cortical_visual_impairment");
  }
  if (typeof extra.hearing === "string" && HEARING.has(extra.hearing)) {
    p.sensory.hearing = extra.hearing as LearnerSupportProfile["sensory"]["hearing"];
    say("sensory", "hearing", extra.hearing);
  }
  const photo = bool(extra.photosensitive);
  if (photo !== undefined) {
    p.sensory.photosensitive = photo;
    say("sensory", "photosensitive", photo);
  }

  // Regulation: an adult-reported session length replaces the default.
  const minutes = typeof extra.sessionMinutes === "number" ? extra.sessionMinutes : NaN;
  if (Number.isFinite(minutes) && minutes >= 1 && minutes <= 120) {
    p.regulation.sessionMinutes = { value: Math.round(minutes), source: "adult_report" };
    say("regulation", "sessionMinutes", p.regulation.sessionMinutes);
  }

  // Regulation and sensory from the prelearner instrument items (crosswalk
  // keys `${section}.${itemId}`). Only options with an exact profile slot are
  // mapped; the rest stay in the assessment record, not guessed into a slot.
  const picked = (key: string): string[] => {
    const v = extra[key];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : [];
  };
  // Access from the switch and partner items (crosswalk B-05/B-01). Access
  // only: these never change communication or functioning level. Timing is
  // set only where the option states a number.
  const accessInputs = new Set(p.access.inputs);
  for (const label of picked("communication.ACC-SW-01")) {
    if (label === "Single-switch auto-scan") accessInputs.add("switch_1");
    if (label === "Two-switch step scan") accessInputs.add("switch_2");
    if (label.includes("eye-gaze dwell")) accessInputs.add("eye_gaze");
    const timing = ACCESS_TIMING_FROM_OPTION[label];
    if (timing && p.access[timing.field] !== timing.ms) {
      p.access[timing.field] = timing.ms;
      say("access", timing.field, timing.ms);
    }
  }
  if (picked("communication.ACC-PARTNER-01").length > 0) accessInputs.add("partner_assisted");
  if (accessInputs.size !== p.access.inputs.length) {
    p.access.inputs = [...accessInputs];
    say("access", "inputs", p.access.inputs);
  }
  const supports = new Set(p.regulation.supports);
  for (const label of [...picked("attention.REG-01"), ...picked("home.REG-02"), ...picked("routines.REG-02")]) {
    const s = REGULATION_SUPPORT_FROM_OPTION[label];
    if (s) supports.add(s);
  }
  if (supports.size !== p.regulation.supports.length) {
    p.regulation.supports = [...supports];
    say("regulation", "supports", p.regulation.supports);
  }
  const triggers = new Set(p.regulation.triggers);
  let lowStimulation = false;
  for (const label of picked("attention.SEN-01")) {
    const t = REGULATION_TRIGGER_FROM_SENSORY_OPTION[label];
    if (t) triggers.add(t);
    if (label === "Reduced motion & calm animations") lowStimulation = true;
  }
  for (const label of picked("attention.REG-04")) {
    const trigger = FRUSTRATION_TRIGGERS.get(label);
    if (trigger) triggers.add(trigger);
  }
  if (triggers.size !== p.regulation.triggers.length) {
    p.regulation.triggers = [...triggers];
    say("regulation", "triggers", p.regulation.triggers);
  }
  if (lowStimulation && !p.sensory.lowStimulation) {
    p.sensory.lowStimulation = true;
    say("sensory", "lowStimulation", true);
  }

  // Energy and health (D15: two flags only).
  const fatigue = bool(extra.fatigueSensitive);
  if (fatigue !== undefined) {
    p.energy.fatigueSensitive = fatigue;
    say("energy", "fatigueSensitive", fatigue);
  }
  for (const key of ["seizurePlanOnFile", "checkWhenUnresponsive"] as const) {
    const v = bool(extra[key]);
    if (v !== undefined) {
      p.healthSafety[key] = v;
      say("healthSafety", key, v);
    }
  }

  // Reported categories: context only.
  const categories = (a.diagnoses ?? []).filter((c): c is ReportedCategory => (REPORTED_CATEGORIES as readonly string[]).includes(c));
  if (categories.length > 0) p.reportedContext = { categories: [...new Set(categories)] };

  const provenance = { source: input.source, recordedAt: input.recordedAt, recordedByRole: input.recordedByRole };
  for (const section of SUPPORT_PROVENANCE_SECTIONS) {
    if (touched.has(section) || !p.provenance?.[section]) {
      (p.provenance as any)[section] = touched.has(section) || !input.previous ? provenance : p.provenance[section];
    }
  }

  const changedSections = input.previous
    ? [...SUPPORT_PROVENANCE_SECTIONS, "parentAccommodations", "reportedContext"].filter(
        (k) => k !== "provenance" && JSON.stringify((p as any)[k]) !== JSON.stringify((input.previous as any)[k]),
      )
    : [...SUPPORT_PROVENANCE_SECTIONS, "parentAccommodations", "reportedContext"];

  return { profile: learnerSupportProfileSchema.parse(p) as LearnerSupportProfile, evidence, changedSections };
}

export const SUPPORT_PROFILE_UPDATED_AUDIENCE = `jetstream:${subjectFor(EVENTS.LEARNER_SUPPORT_PROFILE_UPDATED)}`;

export class SupportProfileConflict extends Error {
  constructor() {
    super("support profile was saved by someone else first");
    this.name = "SupportProfileConflict";
  }
}

/**
 * Store an intake's statements. Every submitter's statements become evidence;
 * only `applyProfile` callers (the primary parent with no governing
 * reviewed revision) change the stored profile. Returns the new version, or
 * null when the profile did not change.
 */
export async function recordIntakeSupportProfile(
  db: any,
  input: {
    learnerId: string;
    tenantId: string;
    answers: IntakeAnswers;
    sourceRef: string;
    reporterRole: string;
    recordedBy: string | null;
    applyProfile: boolean;
    now?: Date;
  },
): Promise<{ version: number | null; changedSections: string[] }> {
  const now = input.now ?? new Date();
  return withTenantContext(db, input.tenantId, async (tx: any) => {
    const [row] = await tx
      .select({ profile: learners.supportProfile, version: learners.supportProfileVersion })
      .from(learners)
      .where(eq(learners.id, input.learnerId))
      .limit(1);
    if (!row) throw new Error("learner not found");
    const previous = (row.profile ?? null) as LearnerSupportProfile | null;
    const built = buildSupportProfileFromIntake({
      learnerId: input.learnerId,
      answers: input.answers,
      previous,
      source: `intake:${input.sourceRef}`,
      recordedAt: now.toISOString(),
      recordedByRole: input.reporterRole,
    });

    if (!previous) {
      built.profile.contentExclusions = await tx
        .select({ topic: learnerWholeLearnerExclusions.topic, source: learnerWholeLearnerExclusions.source })
        .from(learnerWholeLearnerExclusions)
        .where(and(eq(learnerWholeLearnerExclusions.tenantId, input.tenantId), eq(learnerWholeLearnerExclusions.learnerId, input.learnerId), isNull(learnerWholeLearnerExclusions.clearedAt)))
        .orderBy(asc(learnerWholeLearnerExclusions.topic));
    }
    if (built.evidence.length > 0) {
      await tx.insert(learnerSupportEvidence).values(
        built.evidence.map((e) => ({
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          axis: e.axis,
          field: e.field,
          value: e.value as any,
          source: "intake",
          sourceRef: input.sourceRef.slice(0, 200),
          reporterRole: input.reporterRole.slice(0, 40),
          recordedBy: input.recordedBy,
          recordedAt: now,
        })),
      );
    }
    if (!input.applyProfile || built.changedSections.length === 0) return { version: null, changedSections: [] };

    const nextVersion = (row.version ?? 0) + 1;
    const updated = await tx
      .update(learners)
      .set({
        supportProfile: built.profile as any,
        supportProfileVersion: nextVersion,
        supportProfileUpdatedAt: now,
        supportProfileUpdatedBy: input.recordedBy,
      })
      .where(sql`${learners.id} = ${input.learnerId} AND ${learners.supportProfileVersion} IS NOT DISTINCT FROM ${row.version}`)
      .returning({ id: learners.id });
    if (updated.length === 0) throw new SupportProfileConflict();

    const payload: LearnerSupportProfileUpdated = {
      learnerId: input.learnerId,
      tenantId: input.tenantId,
      profileRevisionId: `learners.support_profile:${input.learnerId}:${nextVersion}`,
      supportProfileVersion: nextVersion,
      changedSections: built.changedSections,
      source: "assessment_synthesis",
      actorId: input.recordedBy,
      actorRole: input.reporterRole,
      occurredAt: now.toISOString(),
    };
    await enqueueAdaptiveEvent(tx, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventType: EVENTS.LEARNER_SUPPORT_PROFILE_UPDATED,
      aggregateType: "learner_support_profile",
      aggregateId: input.learnerId,
      payload: payload as unknown as Record<string, unknown>,
      sourceService: "assessment-svc",
      audience: SUPPORT_PROFILE_UPDATED_AUDIENCE,
      idempotencyKey: `learner.support_profile.updated:${input.learnerId}:${nextVersion}`,
    });
    return { version: nextVersion, changedSections: built.changedSections };
  });
}
