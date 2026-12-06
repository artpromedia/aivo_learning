/**
 * HW-3: the governed, minimised learner context for homework.
 *
 * Built server-side once per upload and once per chat turn, it is the ONLY
 * learner data tutor-svc sends to ai-svc for homework (adapt + chat). The
 * pre-HW-3 path forwarded the whole approved brain row — IEP profile,
 * disability signals, parent notes, episodic memory, mastery levels — when
 * the help needs none of that, and still never sent the access plan.
 *
 * What is in it, and why:
 *
 *   learner_id, tenant_id      accounting only (budget, routing receipts);
 *                              never rendered into a prompt
 *   profile_revision_id        which approved revision shaped this help
 *   profile_state              approved | stale | unavailable (HW-1 step 2)
 *   functioning_level_profile  { level } — the approved level, or SUPPORTED
 *                              when no approved profile could be read
 *   access_settings            presentation-only (owner decision H-2): AAC,
 *                              response method, read-aloud, extended time,
 *                              breaks, sensory
 *   access_plan                the governed per-subject access plan (step
 *                              size, choice count, hint policy, break policy,
 *                              response mode, audio support, examples
 *                              required, ...) — from the instructional context
 *   active_accommodations      the required accommodations (labels only)
 *   sensory_profile            sensory presentation adjustments
 *   delivery_band              { band, source, subject } — the per-subject
 *                              band; the aggregate only as a LABELLED fallback
 *   instruction_language       the learner's instruction language (not the
 *                              device locale)
 *   language_profile           { preferred_instruction_language } — the key
 *                              ai-svc's locale resolver reads
 *   interest_profile           topics only
 *   curriculum_focus           background only (ai-svc renders it as such)
 *
 * Never: parent notes, episodic memory, raw disability signals, free-text
 * IEP narrative or goals, mastery levels, name, date of birth, diagnoses.
 * `assertHomeworkLearnerContextKeys` fails closed if anything else appears.
 */

import type { SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import {
  brainIdentityFrom,
  homeworkFunctioningLevel,
  homeworkProfileStateOf,
  type BrainContextFetch,
  type HomeworkProfileState,
} from "./brain.js";

export const HOMEWORK_LEARNER_CONTEXT_KEYS = [
  "learner_id",
  "tenant_id",
  "profile_revision_id",
  "profile_state",
  "functioning_level_profile",
  "access_settings",
  "access_plan",
  "active_accommodations",
  "sensory_profile",
  "delivery_band",
  "delivery_level",
  "instruction_language",
  "language_profile",
  "interest_profile",
  "curriculum_focus",
] as const;
export type HomeworkLearnerContextKey = (typeof HOMEWORK_LEARNER_CONTEXT_KEYS)[number];

/** Keys that must NEVER leave tutor-svc for homework, whatever else changes. */
export const HOMEWORK_FORBIDDEN_KEYS = [
  "parent_notes",
  "episodic_memory",
  "disability_signals",
  "iep_profile",
  "mastery_levels",
  "name",
  "first_name",
  "last_name",
  "date_of_birth",
  "dob",
  "diagnoses",
  "visual_identity",
  "xai_explanation",
] as const;

export interface HomeworkAccessSettings {
  response_method: string | null;
  communication_mode: string | null;
  aac: boolean;
  read_aloud: boolean;
  extended_time: boolean;
  breaks: string | null;
  sensory: boolean;
}

export interface HomeworkDeliveryBand {
  band: string | null;
  /** "subject" = delivery_levels[subject] / the instructional context;
   *  "aggregate" = the learner-wide band, used only as a labelled fallback. */
  source: "subject" | "aggregate" | "none";
  subject: string;
}

export interface HomeworkLearnerContext {
  learner_id: string;
  tenant_id: string | null;
  profile_revision_id: string | null;
  profile_state: HomeworkProfileState;
  functioning_level_profile: { level: string };
  access_settings: HomeworkAccessSettings;
  access_plan: Record<string, unknown> | null;
  active_accommodations: string[];
  sensory_profile: Record<string, unknown>;
  delivery_band: HomeworkDeliveryBand;
  delivery_level?: string;
  instruction_language: string | null;
  language_profile?: { preferred_instruction_language: string };
  interest_profile?: unknown;
  curriculum_focus?: unknown;
}

export interface BuildHomeworkLearnerContextInput {
  learnerId: string;
  tenantId: string | null;
  fetched: BrainContextFetch;
  subject: string;
  instructionalContext?: SubjectInstructionalContext | null;
  /** The learner's instruction language from the language store, when read. */
  instructionLanguage?: string | null;
  interestProfile?: unknown;
  curriculumFocus?: unknown;
}

const AAC_MODES = new Set(["aac", "partner_assisted", "switch", "eye_gaze"]);
// Support keys / accommodation labels (normalised to snake_case) that mean
// "read the text aloud" or "allow more time".
const READ_ALOUD_PATTERN = /(read.*aloud|aloud|text_to_speech|\btts\b|audio_support)/;
const EXTENDED_TIME_PATTERN = /(extended|extra)_time/;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function labels(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    // Accommodations are labels; an object row contributes its name/key only
    // (never its free-text rationale).
    const label =
      typeof item === "string"
        ? item
        : str(obj(item).key) ?? str(obj(item).name) ?? str(obj(item).label);
    if (label && label.length <= 120) out.push(label);
  }
  return out.slice(0, 30);
}

/** Sensory adjustments are presentation settings: keep scalar values only. */
function sensoryOnly(v: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(obj(v)).slice(0, 20)) {
    if (typeof val === "boolean" || typeof val === "number") out[k] = val;
    else if (typeof val === "string" && val.length <= 60) out[k] = val;
  }
  return out;
}

/**
 * Interests: topic slugs, their score and whether they are blocked — the
 * InterestProfileWire shape (lib/interestLoader.ts) and nothing more. Blocked
 * topics ride so the tutor avoids them; no signal history or free text.
 */
function interestTopics(v: unknown): unknown {
  const raw = obj(v);
  if (!Array.isArray(raw.topInterests)) return undefined;
  const out: Array<{ slug: string; score: number; blocked: boolean }> = [];
  for (const t of raw.topInterests.slice(0, 16)) {
    const slug = str(obj(t).slug);
    if (!slug) continue;
    const score = obj(t).score;
    out.push({
      slug: slug.slice(0, 60),
      score: typeof score === "number" && Number.isFinite(score) ? score : 0,
      blocked: obj(t).blocked === true,
    });
  }
  return out.length ? { topInterests: out } : undefined;
}

export function buildHomeworkLearnerContext(input: BuildHomeworkLearnerContextInput): HomeworkLearnerContext {
  const brain = input.fetched.state === "usable" ? input.fetched.context : {};
  const ic = input.instructionalContext ?? null;
  const plan = (ic?.access?.accessPlan ?? null) as Record<string, unknown> | null;
  const supports = new Set((ic?.access?.supports ?? []).map(String));
  const accommodations = labels(brain.active_accommodations);
  for (const a of accommodations) supports.add(a.toLowerCase().replace(/\s+/g, "_"));
  const sensory = sensoryOnly(brain.sensory_profile);

  const responseMethod = str(plan?.responseMode) ?? str(ic?.access?.responseModes?.[0]);
  const communicationMode =
    str(ic?.communication?.accessMode) ??
    str(obj(brain.disability_signals).communication_mode) ??
    str(obj(brain.disability_signals).communication_needs);
  const breakPolicy = str(plan?.breakPolicy);

  // Per-subject band first; the aggregate only as a labelled fallback.
  const subjectKey = input.subject.toLowerCase();
  const perSubject =
    str(ic?.operational?.deliveryBand) ?? str(obj(brain.delivery_levels)[subjectKey]);
  const aggregate = str(brain.delivery_level);
  const deliveryBand: HomeworkDeliveryBand = perSubject
    ? { band: perSubject, source: "subject", subject: subjectKey }
    : aggregate
      ? { band: aggregate, source: "aggregate", subject: subjectKey }
      : { band: null, source: "none", subject: subjectKey };

  const languageProfile = obj(brain.language_profile);
  const instructionLanguage =
    str(input.instructionLanguage) ??
    str(languageProfile.preferred_instruction_language) ??
    str(languageProfile.primary_language);

  const ctx: HomeworkLearnerContext = {
    learner_id: input.learnerId,
    tenant_id: input.tenantId,
    profile_revision_id:
      ic?.governedProfileRevisionId ?? brainIdentityFrom(brain).profileRevisionId ?? null,
    profile_state: homeworkProfileStateOf(input.fetched.state),
    functioning_level_profile: { level: homeworkFunctioningLevel(input.fetched) },
    access_settings: {
      response_method: responseMethod,
      communication_mode: communicationMode,
      aac: (responseMethod !== null && AAC_MODES.has(responseMethod)) || communicationMode === "aac",
      read_aloud:
        plan?.audioSupport === true ||
        ic?.access?.audioSupport === true ||
        [...supports].some((s) => READ_ALOUD_PATTERN.test(s)),
      extended_time: [...supports].some((s) => EXTENDED_TIME_PATTERN.test(s)),
      breaks: breakPolicy,
      sensory: Object.keys(sensory).length > 0,
    },
    access_plan: plan,
    active_accommodations: accommodations,
    sensory_profile: sensory,
    delivery_band: deliveryBand,
    // ai-svc's legacy readers (routing/readability) read delivery_level; it is
    // the SAME band as delivery_band, never a second source.
    ...(deliveryBand.band ? { delivery_level: deliveryBand.band } : {}),
    instruction_language: instructionLanguage,
    ...(instructionLanguage ? { language_profile: { preferred_instruction_language: instructionLanguage } } : {}),
  };
  const interests = interestTopics(input.interestProfile);
  if (interests) ctx.interest_profile = interests;
  if (input.curriculumFocus) ctx.curriculum_focus = input.curriculumFocus;
  assertHomeworkLearnerContextKeys(ctx);
  return ctx;
}

/** Fail closed: an unexpected key is a programming error, never sent. */
export function assertHomeworkLearnerContextKeys(ctx: object): void {
  const allowed = new Set<string>(HOMEWORK_LEARNER_CONTEXT_KEYS);
  const extra = Object.keys(ctx).filter((k) => !allowed.has(k));
  if (extra.length > 0) {
    throw new Error(`homework learner context carries unexpected keys: ${extra.join(",")}`);
  }
}

/**
 * The adult-visible, child-safe projection returned to clients (HF-2 reads
 * the presentation fields; nothing diagnostic, no identifiers).
 */
export function homeworkLearnerContextView(ctx: HomeworkLearnerContext) {
  return {
    profileState: ctx.profile_state,
    profileRevisionId: ctx.profile_revision_id,
    functioningLevel: ctx.functioning_level_profile.level,
    accessSettings: {
      responseMethod: ctx.access_settings.response_method,
      aac: ctx.access_settings.aac,
      readAloud: ctx.access_settings.read_aloud,
      extendedTime: ctx.access_settings.extended_time,
      breaks: ctx.access_settings.breaks,
    },
    accessPlan: ctx.access_plan
      ? {
          stepSize: ctx.access_plan.stepSize ?? null,
          choiceCount: ctx.access_plan.choiceCount ?? null,
          hintPolicy: ctx.access_plan.hintPolicy ?? null,
          breakPolicy: ctx.access_plan.breakPolicy ?? null,
          responseMode: ctx.access_plan.responseMode ?? null,
          audioSupport: ctx.access_plan.audioSupport ?? null,
          examplesRequired: ctx.access_plan.examplesRequired ?? null,
          estimatedSessionLengthMinutes: ctx.access_plan.estimatedSessionLengthMinutes ?? null,
        }
      : null,
    deliveryBand: ctx.delivery_band,
    instructionLanguage: ctx.instruction_language,
  };
}
