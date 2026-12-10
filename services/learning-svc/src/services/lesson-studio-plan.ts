/**
 * aivo.lesson.v1 (LESSON_STUDIO_V1): the trusted plan and the model context,
 * built from server records only (order LS-3).
 *
 * The installed studio runtime (`./generated-studio-v1`) takes two inputs:
 *
 *   - a `TrustedLessonPlan`: the eight request pins, the grade, the
 *     presentation and response modes, the tools, the choice cap, the child
 *     step occurrences and the authorized resource maps. It never reaches
 *     the model;
 *   - a `ModelLessonContext`: the minimal instructional summary the model is
 *     sent (objective, criteria, level, language, supports, optional prior
 *     evidence, audience and approved source passages).
 *
 * Everything here comes from rows this service owns: the studio assignment
 * record (`lesson_studio_assignments`), the learner row, the approved brain
 * state, the governing profile (`lookupGoverningProfile`), the learner's
 * accessibility preferences, the access plan the adaptive planner resolves
 * from them (`resolveAccessLevel` + `applyRequiredSupportFloor`) and the
 * generation learner context (`createLearnerContextResolver`, CR-E), whose
 * de-identified goal statements are appended to `supports` and nowhere else.
 *
 * Pins. `learnerKey` and `profileRevision` are opaque scopes minted here:
 * SHA-256 digests that name no record. Neither is the learner UUID or the
 * `profileRevisionId`, and neither can be turned back into one. The profile
 * pin covers the approved revision, access plan and presentation audience.
 * A change to the register or the learner's supports creates a new pin.
 * Old work stays with its pin and the client is told `profile_revision_changed`.
 *
 * Every generation scope carries `learnerKey`, so a studio generation is
 * never shared between learners: the CR-E rule that a learner with an IEP in
 * force gets a private scope holds for every learner by construction.
 */
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  brainStates,
  curriculumUnitObjectives,
  curriculumVersions,
  curriculumVersionUnits,
  learnerPlanTaskOccurrences,
  learnerProfiles,
  learners,
  lessonStudioAssignments,
  type GoverningProfileLookup,
} from "@aivo/db";
import { ALL_SUBJECT_IDS, getSubjectMeta, getSubjectsForTutor, getTutorKeyForSubject, isSubjectId, isTutorKey, type TutorKey } from "@aivo/billing-entitlements";
import { normalizeCurriculumSkillId, SERVING_GRAPHS, type Skill } from "@aivo/skill-graphs";
import { breakDownTask, type TaskBreakdown } from "@aivo/executive-function";
import { applyRequiredSupportFloor, resolveAccessLevel, type AccessPlan } from "@aivo/pedagogy";
import { stableStringify, subjectFamilyKey } from "@aivo/lesson-shell";
import type { LearnerHistoryForGeneration, SupportContextWire } from "@aivo/aivo-intelligence-contracts";
import { learnerHistoryPriorEvidence, readLessonLearnerHistory } from "./lesson-learner-history.js";
import { STUDIO_RESPONSE_MODES, type LessonErrorCode, type StudioResponseMode } from "@aivo/lesson-studio";
import type { ModelLessonContext, TrustedLessonPlan } from "./generated-studio-v1/index.js";
import type { GeneratedTool } from "./generated-studio-v1/model-kit/validate.js";
import type { Instrument } from "./generated-studio-v1/src/core/instrument.js";
import { canonicalSubjectKey } from "@aivo/scoring";
import type { ActiveAppliedVariation } from "./applied-variations.js";
import { readDiscoveryRelease } from "./discovery-release.js";
import { resolveServedGradeTargets, resolveServedLessonPlacement } from "./served-lesson-level.js";
import { lookupGoverningProfile } from "./governing-profile-lookup.js";
import { governedPlanningInputs, readLearnerAccessibilityPrefs } from "./governed-planning-inputs.js";
import {
  assertIepContextServable,
  createLearnerContextResolver,
  type GenerationLearnerContext,
  type LoadGovernedIepGoalsDeps,
  functioningLevelSupports,
} from "./generation-learner-context.js";
import {
  LESSON_STUDIO_DENY_SENSITIVE,
  LESSON_STUDIO_SUPPORT_MAX_CHARS,
  iepGoalSupportsForLessonStudio,
  redactTextWithLearnerDenylist,
  screenTextForPromptInjectionSync,
  type LearnerPiiDenylist,
  type PromptInjectionClassifier,
} from "./iep-goal-summary.js";
import {
  verifyAccommodationsOnLesson,
  type AccommodationVerificationOptions,
  type AccommodationVerificationResult,
  type VerifiableLesson,
  type VerifiableRenderProfile,
} from "./accommodation-verifier.js";
import { learningRouteLog } from "../lib/route-log.js";
import type { SubjectCheckSpec } from "@aivo/scoring";
import { readStoredSupportProfile, supportProfileOrNull } from "./learner-support-profile.js";
import { learnerRegisterForBirthDate, studioAudienceBand } from "./learner-audience.js";
import { lessonSupportContextFor, studioContentExclusionSupport, supportContextDigest, supportContextForCell } from "./support-context.js";
import { supportProfileAccommodations } from "@aivo/lesson-shell";

export const LESSON_STUDIO_PLAN_VERSION = "aivo.lesson-studio-plan/1" as const;
export const STUDIO_HOST_KEY_CONTRACT = "aivo.studio-host-key.v1" as const;

export const STUDIO_TOOLS_ALL: readonly GeneratedTool[] = ["mark", "order", "model", "compose", "sketch", "board", "observe"];
const GRADES = ["Pre-K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
type Grade = (typeof GRADES)[number];

/* ------------------------------ Record shapes ----------------------------- */

/** `lesson_studio_assignments.objective`. `text` is model-facing; a learner client is never sent it. */
export interface StudioObjective {
  id: string;
  version: string;
  text: string;
  graphSkillId: string | null;
  standardCodes: string[];
}

/** One assessable criterion, as the model is told it. `tools` names the tools that can capture it (default: any but `observe`). */
export interface StudioCriterion {
  id: string;
  text: string;
  tools?: GeneratedTool[];
}

/** `lesson_studio_assignments.rubric`: learner-safe criteria wording and the modes the rubric accepts as evidence. */
export interface StudioRubric {
  id: string;
  version: string;
  /** Where the criteria came from: written by the host that authorized the assignment, or a registered constructed-response definition. */
  source: "host_authored" | "registered_definition";
  criteria: StudioCriterion[];
  allowedModes: StudioResponseMode[];
  /** The registered constructed-response definition the criteria were taken from, when `source` says so. */
  definition?: { formId: string; version: number };
}

export type StudioResourceStatus = "ready" | "pending" | "withdrawn";
export interface StudioResources {
  images?: Record<string, { status: StudioResourceStatus; uri: string; alt: string; width: number; height: number }>;
  audio?: Record<string, { status: StudioResourceStatus; clips: Array<{ label: string; text?: string; uri?: string; language?: string }> }>;
  instruments?: Record<string, { status: StudioResourceStatus; instrument: Instrument }>;
}

/** `lesson_studio_assignments.plan`: what the generation is asked for. */
export interface StudioPlanRecord {
  subject: string;
  subjectSlug: string;
  /** The subject-specific target grade; absent = the learner's own grade for the subject. */
  targetGrade?: string | null;
  stepCount: number;
  allowedTools: GeneratedTool[];
  /** An approved cap on mark alternatives. The access plan's choice count can lower it. */
  maxChoices?: number;
  /** The instruction language, by name ("English", "Spanish"). Absent = English, the only language this service teaches in today. */
  language?: string;
  /** Host-approved audience for legacy rosters with no usable birth date. */
  audienceBand?: string;
  /** A de-identified prior-evidence summary the host approved. Never derived here from learner records. */
  priorEvidence?: string;
  /** Teaching supports the host approved for this assignment (model-facing). */
  supports?: string[];
  /** Approved source passages (exactly `label` and `text`). */
  sourceMaterials?: Array<{ label: string; text: string }>;
  resources?: StudioResources;
  /** Zero-based step positions the host marks as practice: their work is kept and never assessed. */
  practiceStepIndexes?: number[];
}

/** `lesson_studio_assignments.scoring`: the host-held key. Never served, never sent to a model. */
export interface StudioHostKey {
  contract: typeof STUDIO_HOST_KEY_CONTRACT;
  /** Quantities the material determines, by referent: a counter, a board row or a phrase names the referent with one of `referent`'s words. */
  quantities?: Array<{ referent: string[]; value: number; unit?: string }>;
  /** mark: words that identify each correct option (one entry per correct option). */
  choices?: { correct: string[] };
  /** order: words that identify each tile, first to last. */
  sequence?: string[];
  /** Result statements the material determines. A hint or feedback that states one discloses it. */
  disclosures?: string[];
  /**
   * model: constraints the learner's recorded counters must keep, when more
   * than one model is right (for example "the two counters make 10", "twice
   * as many red as blue"). Each term names one counter with one of
   * `referent`'s words; `op` compares the sum of `coefficient × count` with
   * `value`. A model that keeps every constraint (and every `quantities`
   * entry the key also names) is met; there is no single canonical model.
   */
  constraints?: StudioModelConstraint[];
  /**
   * LS2 compose: the subject-native checker (`@aivo/scoring` subject-checker/1)
   * that reads the learner's written work — math equivalence, science CER,
   * ELA text evidence, traced code output, a rhythm or a world-language phrase.
   */
  subject?: SubjectCheckSpec;
  /**
   * S5 compose answered in ink or aloud: the utterances a met answer says (any
   * one of them, every word, punctuation and case ignored).
   */
  utterances?: string[];
}

/** One linear constraint over a model's counters (`aivo.studio-host-key.v1` `constraints`). */
export interface StudioModelConstraint {
  terms: Array<{ referent: string[]; coefficient: number }>;
  op: "eq" | "le" | "ge";
  value: number;
}

/**
 * Whether a set of model constraints is kept by the empty model (every
 * counter at 0). Such a key would credit a learner who built nothing, so it
 * is refused when the assignment is authorized.
 */
export function studioConstraintsKeptByZero(constraints: readonly StudioModelConstraint[]): boolean {
  return constraints.every((c) => (c.op === "eq" ? c.value === 0 : c.op === "le" ? 0 <= c.value : 0 >= c.value));
}

export type StudioAssignmentRow = typeof lessonStudioAssignments.$inferSelect;

/* ---------------------------------- Pins ---------------------------------- */

const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

/** The opaque learner scope: names the tenant and learner without being either. */
export function studioLearnerKey(tenantId: string, learnerId: string): string {
  return `lk_${sha256(stableStringify(["aivo.lesson-studio.learner-scope/1", tenantId, learnerId])).slice(0, 40)}`;
}

/** The opaque profile pin over the approved revision and the access plan the lesson is served under. */
export function studioProfileRevisionPin(input: { tenantId: string; learnerId: string; revision: { id: string; profileVersion: number } | null; access: unknown }): string {
  return `pr_${sha256(stableStringify(["aivo.lesson-studio.profile-pin/1", input.tenantId, input.learnerId, input.revision?.id ?? "none", input.revision?.profileVersion ?? 0, input.access])).slice(0, 40)}`;
}

/** The pins the assignment is served under (the approval version is part of the occurrence pin). */
export function occurrencePinOf(assignment: Pick<StudioAssignmentRow, "occurrenceId" | "approvalVersion">): string {
  return assignment.approvalVersion > 1 ? `${assignment.occurrenceId}:a${assignment.approvalVersion}` : assignment.occurrenceId;
}

/** The step (child) occurrences of an assignment occurrence: stable for the occurrence, opaque, 1 to 8. */
export function studioStepOccurrences(assignmentRowId: string, count: number): string[] {
  const stem = sha256(`aivo.lesson-studio.step-occurrence/1|${assignmentRowId}`).slice(0, 20);
  return Array.from({ length: count }, (_, index) => `so_${stem}_${index + 1}`);
}

/** The presentations that must be equivalent: same tenant, assignment, objective and rubric. */
export function studioScopeFamily(input: { tenantId: string; assignmentId: string; objective: Pick<StudioObjective, "id" | "version">; rubric: Pick<StudioRubric, "id" | "version"> }): string {
  return sha256(stableStringify(["aivo.lesson-studio.scope-family/1", input.tenantId, input.assignmentId, input.objective.id, input.objective.version, input.rubric.id, input.rubric.version]));
}

/** The runtime's scope string for a plan (`scopeFor` in the installed generate.ts, which does not export it). */
export function studioScopeOf(request: TrustedLessonPlan["request"]): string {
  return JSON.stringify(["aivo.lesson.v1", request.learnerKey, request.assignmentId, request.occurrenceId, request.profileRevision, request.objectiveId, request.objectiveVersion, request.rubricId, request.rubricVersion]);
}

/* ------------------------------ Presentation ------------------------------ */

/** The runtime modes a learner works in for each access-plan response mode, preferred first. */
const MODES_FOR_RESPONSE: Readonly<Record<AccessPlan["responseMode"], readonly StudioResponseMode[]>> = {
  typing: ["type", "manipulate", "ink"],
  touch: ["manipulate", "ink", "type"],
  speech: ["dictate", "type", "manipulate"],
  aac: ["aac", "manipulate"],
  switch: ["manipulate"],
  eye_gaze: ["manipulate"],
  partner_assisted: ["partner", "manipulate"],
};

const CHUNK_FOR_STEP_SIZE: Readonly<Record<AccessPlan["stepSize"], number>> = { micro: 1, small: 2, standard: 3 };

export interface StudioPresentationFacts {
  presentation: TrustedLessonPlan["presentation"];
  allowedModes: StudioResponseMode[];
  maxChoices?: number;
  /** The access-plan facts the profile pin and the supports are read from. */
  access: Pick<AccessPlan, "responseMode" | "readingDemand" | "languageComplexity" | "stepSize" | "audioSupport" | "visualSupport" | "choiceCount" | "hintPolicy" | "breakPolicy">;
}

/**
 * The approved presentation for one learner on one assignment: the access
 * plan's response mode and accommodations, limited to the modes the rubric
 * accepts. Null when no mode is left (the learner's approved route is not
 * one this rubric takes as evidence).
 */
export function studioPresentationFor(input: { functioningLevel?: TrustedLessonPlan["presentation"]["functioningLevel"]; access: AccessPlan; accommodations: readonly string[]; rubricModes: readonly StudioResponseMode[]; plan: Pick<StudioPlanRecord, "allowedTools" | "maxChoices"> }): StudioPresentationFacts | null {
  const tokens = input.accommodations.map((token) => token.toLowerCase());
  const has = (pattern: RegExp) => tokens.some((token) => pattern.test(token));
  const modes = new Set<StudioResponseMode>(MODES_FOR_RESPONSE[input.access.responseMode] ?? MODES_FOR_RESPONSE.typing);
  if (has(/dictat|speech_to_text|voice/)) modes.add("dictate");
  if (has(/scribe|partner/)) modes.add("partner");
  if (has(/\baac\b|aac_/)) modes.add("aac");
  if (input.functioningLevel === "NON_VERBAL") modes.add("aac");
  const inputModes = STUDIO_RESPONSE_MODES.filter((mode) => modes.has(mode) && input.rubricModes.includes(mode));
  if (inputModes.length === 0) return null;
  const markAllowed = input.plan.allowedTools.includes("mark");
  const cap = markAllowed ? Math.min(input.plan.maxChoices ?? 12, Math.max(2, input.access.choiceCount)) : input.plan.maxChoices;
  const access = input.access;
  const baseChunkSize = CHUNK_FOR_STEP_SIZE[access.stepSize] ?? 3;
  const chunkSize = has(/micro_?step/)
    ? 1
    : has(/chunk|small_?step|checklist/)
      ? Math.min(baseChunkSize, 2)
      : baseChunkSize;
  return {
    presentation: {
      chunkSize,
      ...(input.functioningLevel ? { functioningLevel: input.functioningLevel } : {}),
      ...(access.responseMode === "switch" || has(/(?:^|_)switch(?:_|$)/) ? { switchScan: true } : {}),
      ...(has(/^(extended[_ -]?time|extra[_ -]?wait[_ -]?time|additional[_ -]?time)$/i) ? { extraWaitTime: true } : {}),
      readAloud: access.audioSupport || has(/read_?aloud|text_to_speech|tts/),
      reducedMotion: has(/reduced_?motion|motion/),
      focusMode: has(/focus|distraction/) || access.breakPolicy === "frequent",
      inputModes,
    },
    allowedModes: STUDIO_RESPONSE_MODES.filter((mode) => input.rubricModes.includes(mode)),
    ...(cap !== undefined ? { maxChoices: cap } : {}),
    access: {
      responseMode: access.responseMode,
      readingDemand: access.readingDemand,
      languageComplexity: access.languageComplexity,
      stepSize: access.stepSize,
      audioSupport: access.audioSupport,
      visualSupport: access.visualSupport,
      choiceCount: access.choiceCount,
      hintPolicy: access.hintPolicy,
      breakPolicy: access.breakPolicy,
    },
  };
}

/**
 * The teaching supports the access plan approves, as the model is told them.
 * Model-facing directions, never shown to a learner.
 */
export function accessPlanSupports(facts: StudioPresentationFacts): string[] {
  const out: string[] = [];
  const { presentation, access } = facts;
  if (presentation.chunkSize <= 2) out.push("Use short source blocks, one idea per block.");
  if (presentation.readAloud) out.push("Directions and source text can be read aloud to the learner.");
  if (access.visualSupport === "high" || access.visualSupport === "moderate") out.push("Present data as a labeled table where the material allows.");
  if (presentation.inputModes.includes("partner")) out.push("A partner may place or transcribe exactly what the learner indicates; the learner makes every decision.");
  if (presentation.inputModes.includes("dictate")) out.push("Permit a dictated response.");
  if (presentation.inputModes.includes("aac")) out.push("Permit a response through the learner's AAC board.");
  if (presentation.inputModes.includes("type")) out.push("Allow a typed response.");
  if (access.hintPolicy === "immediate") out.push("Make the hint a first next move the learner can try at once.");
  if (presentation.focusMode) out.push("Keep each step to one task with no extra material.");
  return out;
}

/* ------------------------------- Plan build ------------------------------- */

const VARIATION_SUPPORT_LINES: Record<string, string> = {
  more_visual_support: "Lead each step with a picture, diagram or model before the words.",
  shorter_sessions: "Keep the lesson short: fewer, smaller tasks.",
  slower_pacing: "Give extra time between steps; never rush the learner.",
  extra_worked_examples: "Show one more worked example before the learner tries alone.",
  read_aloud_emphasis: "Write directions so they read clearly aloud.",
  fewer_items_per_page: "Show one item at a time.",
  check_in_breaks: "Offer a short check-in break between tasks.",
};

/** D-08: what an approved variation tells generation, as support lines. */
function appliedVariationSupports(variation: ActiveAppliedVariation | null): string[] {
  if (!variation) return [];
  const lines: string[] = [];
  if (variation.kind === "smaller_step") lines.push("Approved smaller step: break every task into one action at a time, with a check after each.");
  if (variation.kind === "narrower_scope" && variation.skillStrand) {
    lines.push(`Approved narrower scope: keep every task inside the ${variation.skillStrand} strand of this objective.`);
  }
  if (variation.kind === "later_start" && variation.deferred) lines.push("Approved later start: stay at the current level; the new level has not begun yet.");
  for (const token of variation.supports) {
    const line = VARIATION_SUPPORT_LINES[token];
    if (line) lines.push(line);
  }
  return lines.map((line) => safeStudioSupportLine(line)).filter((line): line is string => Boolean(line));
}

/** D-08: the approved presentation with a variation's render flags turned on (never off). */
function presentationWithAppliedVariation(facts: StudioPresentationFacts, variation: ActiveAppliedVariation | null): StudioPresentationFacts {
  if (!variation || variation.renderFlags.length === 0) return facts;
  const flags = new Set(variation.renderFlags);
  const p = facts.presentation;
  return {
    ...facts,
    presentation: {
      ...p,
      ...(flags.has("chunking") && p.chunkSize > 2 ? { chunkSize: 2 as typeof p.chunkSize } : {}),
      ...(flags.has("readAloudAuto") ? { readAloud: true } : {}),
      ...(flags.has("extraWaitTime") ? { extraWaitTime: true } : {}),
    },
  };
}

const STUDIO_LANGUAGE_CODES: Record<string, string> = { english: "en", spanish: "es", "español": "es", french: "fr", "français": "fr" };

/** D-07: the BCP-47 code of a plan's instruction language ("English" -> "en"). An unknown name stays as given, so readability reports it unsupported and fails closed. */
export function studioLocaleCode(language: string | null | undefined): string {
  const value = (language ?? "").trim().toLowerCase();
  if (!value) return "en";
  return STUDIO_LANGUAGE_CODES[value] ?? value.replace(/_/g, "-");
}

function gradeOf(value: string | null | undefined): Grade | null {
  if (!value) return null;
  const v = String(value).trim();
  if (/^pre-?k/i.test(v)) return "Pre-K";
  if (/^k(indergarten)?$/i.test(v)) return "K";
  const n = /^(?:grade\s*)?(\d{1,2})$/i.exec(v);
  if (n && Number(n[1]) >= 1 && Number(n[1]) <= 12) return String(Number(n[1])) as Grade;
  return null;
}

const gradePhrase = (grade: string): string => (grade === "K" ? "Kindergarten" : grade === "Pre-K" ? "Pre-K" : `Grade ${grade}`);

/** A resource map entry the plan may grant: ready, and an audio clip only with a text equivalent. */
export function authorizedAssets(resources: StudioResources | undefined): NonNullable<TrustedLessonPlan["assets"]> {
  const images: Record<string, { uri: string; alt: string; width: number; height: number }> = {};
  const audio: Record<string, Array<{ label: string; text?: string; language?: string; uri?: string }>> = {};
  const instruments: Record<string, Instrument> = {};
  for (const [alias, entry] of Object.entries(resources?.images ?? {})) {
    if (entry?.status === "ready") images[alias] = { uri: entry.uri, alt: entry.alt, width: entry.width, height: entry.height };
  }
  for (const [alias, entry] of Object.entries(resources?.audio ?? {})) {
    // An audio entry is offered only when every clip carries the words it says (its text equivalent).
    if (entry?.status !== "ready" || !Array.isArray(entry.clips) || entry.clips.length === 0) continue;
    if (!entry.clips.every((clip) => typeof clip?.text === "string" && clip.text.trim().length > 0)) continue;
    audio[alias] = entry.clips.map((clip) => ({ label: clip.label, ...(clip.text ? { text: clip.text } : {}), ...(clip.language ? { language: clip.language } : {}), ...(clip.uri ? { uri: clip.uri } : {}) }));
  }
  for (const [alias, entry] of Object.entries(resources?.instruments ?? {})) {
    if (entry?.status === "ready" && entry.instrument) instruments[alias] = entry.instrument;
  }
  return { images, audio, instruments };
}

export type StudioPlanRefusal = { ok: false; code: LessonErrorCode; reason: string; permitted?: StudioResponseMode[] };

/** Executive-function supports derived via `@aivo/executive-function` (`breakDownTask`). */
export interface StudioExecutiveFunctionPlan {
  chunkingRequired: boolean;
  chunkSize: number;
  maxStepCount: number;
  breakdown: TaskBreakdown;
  checklist: string[];
  /** Model-facing executive-function supports appended to `ModelLessonContext.supports`. */
  supports: string[];
}

export interface ResolvedStudioPlan {
  ok: true;
  plan: TrustedLessonPlan;
  context: ModelLessonContext;
  presentation: StudioPresentationFacts;
  /** The de-identified goal statements generation was told (for the review's disclosure check). Never logged. */
  goalStatements: string[];
  iepInForce: boolean;
  /** Governed interest theme passed into generation context (setting only), or null. */
  interestTheme: string | null;
  /** Executive-function task breakdown, step bounds, and micro-step checklist (`@aivo/executive-function`). */
  executiveFunction: StudioExecutiveFunctionPlan;
  /** Required accommodations from the governing profile + active accommodations that must be verified on output. */
  requiredAccommodations: string[];
  /**
   * CC7: the `support_context` sent to ai-svc with every turn, or null for a
   * learner without a valid support profile. Closed codes only. Its digest is
   * part of the profile pin, so the Studio scope and reserve change with it.
   */
  supportContext?: SupportContextWire | null;
  /** Ids for the server's own records (lesson_sessions columns). Never sent to a client or a model. */
  server: {
    profileRevisionId: string | null;
    brainStateId: string | null;
    brainVersion: number | null;
    functioningLevel: string;
    targetGrade: Grade;
    /** The served subject placement, distinct from the reading-demand cap. */
    deliveryLevel: string;
    /** D-07: the grade the readability gate measures against ("K", "1"…"12"), never a descriptive phrase. */
    readingLevel: string;
    /** D-07: the BCP-47 code of the instruction language ("en", "es"). */
    locale: string;
    /** D-08: the approved difficulty variation this plan applied, if any. */
    appliedVariation: Pick<ActiveAppliedVariation, "kind" | "recommendationId" | "servedBand" | "deferred"> | null;
    learnerContextFingerprint: string | null;
    learnerHistory?: LearnerHistoryForGeneration | null;
  };
}

export interface ResolveStudioPlanOptions {
  /** CR-E's IEP reader dependencies (tests inject a fixed goal set). */
  iepDeps?: LoadGovernedIepGoalsDeps;
  /** The generation id to reopen (a pinned resume). */
  expectedGenerationId?: string;
  /** Offline validation resolves placement without updating learner markers. */
  recordPlacementMarker?: boolean;
  /** WS4.7: custom governed interest-theme resolver; defaults to reading profile/brain context if available. */
  resolveInterestTheme?: () => Promise<string | null>;
  /** WS4.1: optional learner-context resolver override (tests can inject a throwing or fixed resolver). */
  learnerContextResolver?: (lesson: { skillCode: string; standardCodes: readonly string[] }) => Promise<GenerationLearnerContext>;
  /** WS4.6: optional expanded per-learner PII denylist merged with profile records. */
  learnerPiiDenylist?: LearnerPiiDenylist | null;
  /** WS4.5: optional pluggable prompt-injection classifier hook for IEP goal statements. */
  injectionClassifier?: PromptInjectionClassifier;
  /** Optional override for governing-profile lookup (for unit tests without a database). */
  lookupProfile?: (db: any, args: { tenantId: string; learnerId: string }) => Promise<GoverningProfileLookup>;
  /** Optional override for accessibility preference lookup (for unit tests without a database). */
  readAccessibilityPrefs?: (db: any, learnerId: string) => ReturnType<typeof readLearnerAccessibilityPrefs>;
}

const CHUNKING_ACCOMMODATION_PATTERN = /chunk|micro_?step|small_?step|checklist|executive_?function|task_?breakdown/i;

function stringListOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((s) => s.trim());
}

/** Sanitize a candidate interest theme so only a short, safe, non-injection plain phrase reaches the model. */
function sanitizeInterestTheme(raw: unknown, denylist: LearnerPiiDenylist | null): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 40) return null;
  if (LESSON_STUDIO_DENY_SENSITIVE.test(cleaned)) return null;
  if (screenTextForPromptInjectionSync(cleaned).flagged) return null;
  const redacted = denylist ? redactTextWithLearnerDenylist(cleaned, denylist) : cleaned;
  if (!redacted || /\[redacted\]|\b(the learner|a family member|the school)\b/i.test(redacted)) return null;
  return redacted.slice(0, 40);
}

/**
 * The interests the approved brain carries. brain-svc's clone writes them to
 * `functioning_level_profile.interests` as `{ label, source }`, the parent's
 * report first, then liked interest signals (clone_pipeline.py `_build_interests`).
 */
function brainInterestLabels(brainRow: Record<string, unknown> | null | undefined): string[] {
  const profile = (brainRow?.functioningLevelProfile ?? {}) as Record<string, unknown>;
  if (!Array.isArray(profile.interests)) return [];
  return profile.interests
    .map((entry) => (typeof entry === "string" ? entry : entry && typeof entry === "object" ? (entry as { label?: unknown }).label : null))
    .filter((label): label is string => typeof label === "string" && label.trim().length > 0)
    .map((label) => label.trim());
}

/**
 * Extract an interest theme from learner support preferences, the brain state's visual identity or alignment, or
 * the interests the approved brain carries. Every candidate passes the same sanitizer; the first safe one wins.
 */
export function extractInterestThemeFromProfile(input: {
  learnerRow?: Record<string, unknown> | null;
  brainRow?: Record<string, unknown> | null;
  denylist?: LearnerPiiDenylist | null;
}): string | null {
  const supportPrefs = (input.learnerRow?.supportPreferences ?? {}) as Record<string, unknown>;
  const visualIdentity = (input.brainRow?.visualIdentity ?? {}) as Record<string, unknown>;
  const alignment = (input.brainRow?.curriculumAlignment ?? input.learnerRow?.curriculumAlignment ?? {}) as Record<string, unknown>;
  const interests = stringListOf(supportPrefs.interests ?? visualIdentity.interests);
  const candidates: unknown[] = [
    supportPrefs.interestTheme,
    supportPrefs.preferredInterestTheme,
    visualIdentity.interestTheme,
    visualIdentity.theme,
    alignment.interestTheme,
    interests[0],
    // E2E-10: before this, the brain's own interests had no reader, so a Studio lesson never used them.
    ...brainInterestLabels(input.brainRow),
  ];
  for (const candidate of candidates) {
    const safe = sanitizeInterestTheme(candidate, input.denylist ?? null);
    if (safe) return safe;
  }
  return null;
}

/** Build a merged per-learner PII denylist from learner records and any caller-provided override. */
export function extractLearnerPiiDenylist(input: {
  learnerId: string;
  learnerRow?: Record<string, unknown> | null;
  override?: LearnerPiiDenylist | null;
}): LearnerPiiDenylist {
  const supportPrefs = (input.learnerRow?.supportPreferences ?? {}) as Record<string, unknown>;
  const externalSchool = (input.learnerRow?.externalSchool ?? null) as Record<string, unknown> | null;
  const legalName =
    input.override?.legalName ??
    (typeof input.learnerRow?.name === "string" ? input.learnerRow.name : null);
  const preferredName =
    input.override?.preferredName ??
    (typeof supportPrefs.preferredName === "string" ? supportPrefs.preferredName : null);
  const nicknames = [
    ...stringListOf(supportPrefs.nicknames),
    ...(input.override?.nicknames ?? []),
  ];
  const guardianNames = [
    ...stringListOf(supportPrefs.guardianNames),
    ...(input.override?.guardianNames ?? []),
  ];
  const siblingNames = [
    ...stringListOf(supportPrefs.siblingNames),
    ...(input.override?.siblingNames ?? []),
  ];
  const schoolName =
    input.override?.schoolName ??
    (typeof externalSchool?.name === "string" ? externalSchool.name : null) ??
    (typeof supportPrefs.schoolName === "string" ? supportPrefs.schoolName : null);
  const identifiers = [
    input.learnerId,
    ...stringListOf(supportPrefs.identifiers),
    ...(input.override?.identifiers ?? []),
  ];
  return { legalName, preferredName, nicknames, guardianNames, siblingNames, schoolName, identifiers };
}

function safeStudioSupportLine(line: string): string | null {
  const cleaned = line
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  const bounded = cleaned.length <= LESSON_STUDIO_SUPPORT_MAX_CHARS ? cleaned : `${cleaned.slice(0, LESSON_STUDIO_SUPPORT_MAX_CHARS - 1).trimEnd()}.`;
  if (bounded.length > LESSON_STUDIO_SUPPORT_MAX_CHARS || LESSON_STUDIO_DENY_SENSITIVE.test(bounded)) return null;
  return bounded;
}

/**
 * Derive executive-function supports (`@aivo/executive-function` `breakDownTask`)
 * for a Studio assignment: chunking flag, max step count, micro-step breakdown,
 * checklist, and model-facing support lines.
 */
export function buildStudioExecutiveFunctionPlan(input: {
  assignmentId: string;
  objectiveText: string;
  planStepCount: number;
  presentation: StudioPresentationFacts;
  accommodations: readonly string[];
}): StudioExecutiveFunctionPlan {
  const chunkSize = input.presentation.presentation.chunkSize;
  const hasChunkToken = input.accommodations.some((token) => CHUNKING_ACCOMMODATION_PATTERN.test(token));
  const chunkingRequired = chunkSize <= 2 || input.presentation.presentation.focusMode || hasChunkToken;
  const breakdown = breakDownTask({
    taskId: input.assignmentId,
    title: input.objectiveText,
  });
  const checklist = breakdown.steps.map((step) => step.label);
  const maxStepCount = chunkingRequired
    ? Math.max(1, Math.min(input.planStepCount, chunkSize <= 1 || hasChunkToken ? breakdown.steps.length : 6))
    : input.planStepCount;

  const supports: string[] = [];
  if (chunkingRequired) {
    const chunkDirective = safeStudioSupportLine(
      `Chunk tasks into short micro-steps (at most ${maxStepCount} steps, chunk size ${chunkSize}).`,
    );
    if (chunkDirective) supports.push(chunkDirective);
    const checklistDirective = safeStudioSupportLine(
      `Provide a step-by-step micro-step checklist: ${checklist.join("; ")}.`,
    );
    if (checklistDirective) supports.push(checklistDirective);
  }
  return {
    chunkingRequired,
    chunkSize,
    maxStepCount,
    breakdown,
    checklist,
    supports,
  };
}

/**
 * Verify a generated or authored Studio lesson against the resolved plan's
 * required accommodations and executive-function chunking bounds (WS4.4 / WS4.7).
 */
export function verifyStudioLessonAccommodations(
  resolved: ResolvedStudioPlan,
  lesson: VerifiableLesson,
  renderProfileOverrides: Partial<VerifiableRenderProfile> = {},
  options: AccommodationVerificationOptions = {},
): AccommodationVerificationResult {
  const effectiveRenderProfile: VerifiableRenderProfile = {
    readAloud: resolved.presentation.presentation.readAloud,
    readAloudAuto: resolved.presentation.presentation.readAloud,
    reducedMotion: resolved.presentation.presentation.reducedMotion,
    chunking: resolved.executiveFunction.chunkingRequired,
    chunkSize: resolved.executiveFunction.chunkSize,
    visualsFirst:
      resolved.presentation.access.visualSupport === "high" ||
      resolved.presentation.access.visualSupport === "moderate",
    ...renderProfileOverrides,
  };
  const enrichedLesson: VerifiableLesson = {
    ...lesson,
    presentation: {
      chunkSize: resolved.presentation.presentation.chunkSize,
      readAloud: resolved.presentation.presentation.readAloud,
      reducedMotion: resolved.presentation.presentation.reducedMotion,
      focusMode: resolved.presentation.presentation.focusMode,
      ...(lesson.presentation ?? {}),
    },
    executiveFunction: lesson.executiveFunction ?? {
      chunked: resolved.executiveFunction.chunkingRequired,
      chunkSize: resolved.executiveFunction.chunkSize,
      maxStepCount: resolved.executiveFunction.maxStepCount,
      checklist: resolved.executiveFunction.checklist,
    },
  };
  const required = [...resolved.requiredAccommodations];
  if (resolved.executiveFunction.chunkingRequired && !required.some((t) => CHUNKING_ACCOMMODATION_PATTERN.test(t))) {
    required.push("chunking");
  }
  return verifyAccommodationsOnLesson(enrichedLesson, effectiveRenderProfile, required, {
    ...(resolved.presentation.maxChoices !== undefined ? { maxChoices: resolved.presentation.maxChoices } : {}),
    maxStepsForChunking: resolved.executiveFunction.maxStepCount,
    ...options,
  });
}

/**
 * The trusted plan and the model context for one learner's studio
 * assignment, from server records only. Refusals are typed with the
 * contract's codes.
 */
export async function resolveStudioPlan(db: any, assignment: StudioAssignmentRow, options: ResolveStudioPlanOptions = {}): Promise<ResolvedStudioPlan | StudioPlanRefusal> {
  const tenantId = assignment.tenantId;
  const learnerId = assignment.learnerId;
  const objective = assignment.objective as StudioObjective;
  const rubric = assignment.rubric as StudioRubric;
  const planRecord = assignment.plan as StudioPlanRecord;

  const [learnerRow] = await db
    .select({
      id: learners.id,
      name: learners.name,
      gradeLevel: learners.gradeLevel,
      curriculumAlignment: learners.curriculumAlignment,
      supportPreferences: learners.supportPreferences,
      externalSchool: learners.externalSchool,
      supportProfile: learners.supportProfile,
      dateOfBirth: learners.dateOfBirth,
    })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
    .limit(1);
  if (!learnerRow) return { ok: false, code: "generation_not_found", reason: "learner_inactive" };

  // Consent: the same teach gate as lesson-shell prepare (an approved or amended brain state).
  const [brainRow] = await db.select().from(brainStates)
    .where(and(eq(brainStates.tenantId, tenantId), eq(brainStates.learnerId, learnerId)))
    .orderBy(desc(brainStates.version)).limit(1);
  if (!brainRow) return { ok: false, code: "lesson_generation_unavailable", reason: "no_brain_state" };
  if (brainRow.approvalStatus && brainRow.approvalStatus !== "approved" && brainRow.approvalStatus !== "amended") {
    return { ok: false, code: "lesson_generation_unavailable", reason: "pending_parent_approval" };
  }

  const lookup = await (options.lookupProfile ?? lookupGoverningProfile)(db, { tenantId, learnerId });
  if (lookup.status === "temporarily_unavailable") return { ok: false, code: "lesson_generation_unavailable", reason: "profile_temporarily_unavailable" };
  if (lookup.status === "authority_withdrawn") return { ok: false, code: "lesson_generation_withheld", reason: "profile_authority_withdrawn" };

  const prefs = options.readAccessibilityPrefs
    ? await options.readAccessibilityPrefs(db, learnerId)
    : await readLearnerAccessibilityPrefs(db, learnerId, learningRouteLog.logger);
  const brainAccommodations = ((brainRow.activeAccommodations as string[] | null) ?? []).filter((token) => typeof token === "string");
  const governed = governedPlanningInputs({ lookup, tutorSlug: assignment.tutorSlug, brainAccommodations, prefs });

  const subjectKey = planRecord.subjectSlug;
  const subject = canonicalSubjectKey(planRecord.subject) === canonicalSubjectKey(subjectKey)
    ? planRecord.subject
    : subjectKey;
  const release = await readDiscoveryRelease(db, tenantId, learnerId).catch(() => null);
  if (!release) return { ok: false, code: "lesson_generation_unavailable", reason: "discovery_release_unavailable" };
  if (release.managed && (
    !release.active_revision_id ||
    brainRow.id !== release.brain_id ||
    brainRow.learningProfileRevisionId !== release.active_revision_id ||
    lookup.status !== "approved" ||
    lookup.revision.id !== release.active_revision_id
  )) {
    return { ok: false, code: "lesson_generation_unavailable", reason: "pending_parent_approval" };
  }
  const [profileRow] = await db
    .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learnerId))
    .limit(1);
  const { baselineGate, alignment, appliedVariation } = await resolveServedLessonPlacement(db, {
    learnerId,
    subject,
    mode: "lesson",
    learner: learnerRow,
    brainAlignment: brainRow.curriculumAlignment,
    baselineCompleted: Boolean(release.active_revision_id || profileRow?.baselineCompletedAt),
    recordMarker: options.recordPlacementMarker ?? true,
  });
  if (baselineGate.kind === "baseline_required") {
    return { ok: false, code: "lesson_generation_unavailable", reason: "baseline_required" };
  }
  const targets = resolveServedGradeTargets({
    alignment,
    academicPlacements: governed.plannerInputs.academicPlacements,
    learnerGradeLevel: learnerRow.gradeLevel,
    subject,
  });
  if (!targets.ok) return { ok: false, code: "lesson_generation_unavailable", reason: "grade_target_unresolvable" };
  // The assignment still owns its objective grade. The learner's delivery
  // and reading levels govern how that objective is taught.
  const enrolled = gradeOf(typeof alignment.grade_band === "string" ? alignment.grade_band : learnerRow.gradeLevel);
  const targetGrade = gradeOf(planRecord.targetGrade) ?? enrolled ?? gradeOf(targets.gradeTarget);
  if (!targetGrade) return { ok: false, code: "lesson_generation_unavailable", reason: "grade_target_unresolvable" };
  const deliveryLevel = targets.deliveryLevel;
  const functioningLevel = ((brainRow.functioningLevelProfile as { level?: string } | null)?.level as string | undefined) ?? "STANDARD";

  // CC5 (D1): choice and reading load come from the support profile; the
  // legacy level is read only without one and never caps.
  const storedSupportProfile = readStoredSupportProfile(learnerRow.supportProfile, learnerId);
  if (storedSupportProfile.state === "invalid") {
    learningRouteLog.logger.warn({ learnerId, reason: storedSupportProfile.reason }, "learners.support_profile does not validate; Studio plans without it");
  }
  const { plan: rawAccess } = resolveAccessLevel({
    subjectKey,
    targetGrade: targetGrade === "Pre-K" ? "K" : targetGrade,
    deliveryLevel,
    accessProfile: governed.plannerInputs.accessProfile,
    cognitiveProfile: governed.plannerInputs.cognitiveProfile,
    functioningLevel,
    supportProfile: supportProfileOrNull(storedSupportProfile),
    activeAccommodations: governed.plannerInputs.activeAccommodations,
    baseline: null,
    scaffoldRung: 1,
  });
  const access = applyRequiredSupportFloor(rawAccess, governed.earlySupports);
  const reportedLevel = (brainRow.functioningLevelProfile as { level?: unknown } | null)?.level;
  const approvedLevel = (["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const).find(level => level === reportedLevel);
  // The profile's stated access and communication supports (AAC, a switch,
  // a scribe) add answer modes the same way an itemized accommodation does.
  const studioAccommodations = Array.from(new Set([
    ...governed.plannerInputs.activeAccommodations,
    ...supportProfileAccommodations(supportProfileOrNull(storedSupportProfile)),
  ]));
  const approvedPresentation = studioPresentationFor({ functioningLevel: approvedLevel, access, accommodations: studioAccommodations, rubricModes: rubric.allowedModes, plan: planRecord });
  if (!approvedPresentation) return { ok: false, code: "response_mode_not_permitted", reason: "no_approved_mode_in_rubric", permitted: [...rubric.allowedModes] };
  const presentation = presentationWithAppliedVariation(approvedPresentation, appliedVariation);

  const learnerPiiDenylist = extractLearnerPiiDenylist({
    learnerId,
    learnerRow: learnerRow as Record<string, unknown>,
    override: options.learnerPiiDenylist ?? null,
  });

  const defaultResolveInterestTheme = async (): Promise<string | null> =>
    extractInterestThemeFromProfile({
      learnerRow: learnerRow as Record<string, unknown>,
      brainRow: brainRow as Record<string, unknown>,
      denylist: learnerPiiDenylist,
    });

  // WS4.1 + CR-E: resolve learner context and fail closed on any thrown error
  // or unavailable IEP — never catch-to-null and generate without IEP context.
  let learnerContext: GenerationLearnerContext;
  try {
    const resolve =
      options.learnerContextResolver ??
      createLearnerContextResolver(db, {
        tenantId,
        learnerId,
        subject: planRecord.subject,
        lookup,
        accessPlan: access,
        functioningLevel,
        activeAccommodations: governed.plannerInputs.activeAccommodations,
        resolveInterestTheme: options.resolveInterestTheme ?? defaultResolveInterestTheme,
        learnerNames: [learnerRow.name],
        learnerPiiDenylist,
        ...(options.injectionClassifier ? { injectionClassifier: options.injectionClassifier } : {}),
        ...(options.iepDeps ? { iepDeps: options.iepDeps } : {}),
      });
    learnerContext = await resolve({ skillCode: objective.graphSkillId ?? objective.id, standardCodes: objective.standardCodes ?? [] });
  } catch {
    return { ok: false, code: "lesson_generation_unavailable", reason: "learner_context_resolver_failed" };
  }
  const servable = assertIepContextServable(learnerContext);
  if (!servable.ok) {
    // The IEP could not be read: a lesson is never generated without what the plan requires.
    return { ok: false, code: servable.code, reason: servable.reason };
  }

  const goalSupports = iepGoalSupportsForLessonStudio(learnerContext);
  const goalStatements = learnerContext.iep.state === "in_force" ? [...learnerContext.iep.goalSummary.statements] : [];

  // WS4.7: wire governed interest theme and @aivo/executive-function supports.
  const interestTheme = sanitizeInterestTheme(learnerContext.interestTheme, learnerPiiDenylist);
  const themeSupports: string[] = [];
  if (interestTheme) {
    const line = safeStudioSupportLine(
      `Scenario theme (setting only; never change the task or objective): ${interestTheme}.`,
    );
    if (line) themeSupports.push(line);
  }

  const executiveFunction = buildStudioExecutiveFunctionPlan({
    assignmentId: assignment.assignmentId,
    objectiveText: objective.text,
    planStepCount: planRecord.stepCount,
    presentation,
    accommodations: governed.plannerInputs.activeAccommodations,
  });

  // Use the same instant for the presentation register and support age band.
  const asOf = new Date();
  const audienceBand = studioAudienceBand(
    learnerRegisterForBirthDate(learnerRow.dateOfBirth, asOf),
    planRecord.audienceBand,
  );

  // CC7: the learner's closed support codes, sent with every turn, with the
  // choice load no higher than the plan's.
  const supportContext = supportContextForCell(
    lessonSupportContextFor({
      subject,
      supportProfile: supportProfileOrNull(storedSupportProfile),
      adultAccommodations: governed.plannerInputs.activeAccommodations,
      dateOfBirth: learnerRow.dateOfBirth,
      asOf,
    }),
    access.choiceCount,
  );
  // ai-svc adds this exact line when it is missing, and the message digests
  // cover the supports, so it is written here first.
  const exclusionSupport = studioContentExclusionSupport(supportContext);

  // The exclusion and variation lines come first so the 18-line cap never
  // drops them.
  const supports = [
    ...new Set([
      ...(exclusionSupport ? [exclusionSupport] : []),
      ...appliedVariationSupports(appliedVariation),
      ...accessPlanSupports(presentation),
      ...executiveFunction.supports,
      ...themeSupports,
      ...(planRecord.supports ?? []),
      ...goalSupports,
      ...functioningLevelSupports(approvedLevel),
    ]),
  ].slice(0, 18);
  const readingGrade = gradeOf(access.readingDemand) ?? targetGrade;
  const instructionalLevel = readingGrade === deliveryLevel && deliveryLevel === targetGrade
    ? gradePhrase(targetGrade)
    : [
        `${gradePhrase(readingGrade)} reading level`,
        ...(readingGrade === deliveryLevel ? [] : [`${gradePhrase(deliveryLevel)} delivery level`]),
        `${gradePhrase(targetGrade)} objective`,
      ].join(", ");

  const profileScope = {
    tenantId,
    learnerId,
    revision: governed.plannerInputs.profileRevision,
    access: {
      presentation: presentation.presentation,
      access: presentation.access,
      maxChoices: presentation.maxChoices ?? null,
      supports,
      // Reading demand already pins the delivery level when they match.
      ...(deliveryLevel === access.readingDemand ? {} : { deliveryLevel }),
      // CC7: present only with a support context, so other pins are unchanged.
      ...(supportContext ? { supportContext: supportContextDigest(supportContext) } : {}),
    },
  };
  // Existing accepted work is immutable. Only its exact pre-audience pin
  // may reopen it. Every new generation and reserve binds the register,
  // even if no support profile exists or the support age band is unchanged.
  const profileRevision =
    assignment.authorizedGenerationId && assignment.profileRevisionPin === studioProfileRevisionPin(profileScope)
      ? assignment.profileRevisionPin
      : studioProfileRevisionPin({ ...profileScope, access: { ...profileScope.access, audienceBand } });
  const effectiveStepCount = Math.min(planRecord.stepCount, executiveFunction.maxStepCount);
  const stepOccurrences = (assignment.stepOccurrences as string[]).slice(0, effectiveStepCount);

  const plan: TrustedLessonPlan = {
    request: {
      learnerKey: studioLearnerKey(tenantId, learnerId),
      assignmentId: assignment.assignmentId,
      occurrenceId: assignment.occurrenceId,
      profileRevision,
      objectiveId: objective.id,
      objectiveVersion: objective.version,
      rubricId: rubric.id,
      rubricVersion: rubric.version,
      ...(options.expectedGenerationId ? { expectedGenerationId: options.expectedGenerationId } : {}),
    },
    grade: targetGrade,
    subject: planRecord.subject,
    subjectSlug: planRecord.subjectSlug,
    presentation: presentation.presentation,
    allowedModes: presentation.allowedModes,
    allowedTools: planRecord.allowedTools,
    ...(presentation.maxChoices !== undefined ? { maxChoices: presentation.maxChoices } : {}),
    stepOccurrences,
    assets: authorizedAssets(planRecord.resources),
  };

  // Reopening an accepted occurrence must keep its immutable content.
  // A newly prepared occurrence is free to use the latest bounded history.
  const levels = brainRow.masteryLevels as Record<string, unknown> | null;
  const subjectMastery = levels?.[subjectFamilyKey(subject)];
  const estimate = typeof subjectMastery === "number" ? subjectMastery
    : (subjectMastery as { mastery?: unknown } | null)?.mastery;
  const learnerHistory = assignment.authorizedGenerationId || options.recordPlacementMarker === false
    ? null
    : await readLessonLearnerHistory(db, {
        tenantId,
        learnerId,
        subject,
        enrolledBand: targets.gradeTarget,
        fallbackMastery: typeof estimate === "number" && Number.isFinite(estimate)
          ? Math.max(0, Math.min(1, estimate > 1 ? estimate / 100 : estimate))
          : null,
      });
  const priorEvidence = planRecord.priorEvidence ??
    (assignment.taskOccurrenceId && learnerHistory ? learnerHistoryPriorEvidence(learnerHistory) : null);

  const context: ModelLessonContext = {
    objective: objective.text,
    rubricCriteria: rubric.criteria.map((criterion) => criterion.text),
    instructionalLevel,
    language: planRecord.language ?? "English",
    supports,
    audienceBand,
    ...(priorEvidence ? { priorEvidence } : {}),
    ...(planRecord.sourceMaterials?.length ? { sourceMaterials: planRecord.sourceMaterials.map((m) => ({ label: m.label, text: m.text })) } : {}),
  };

  const requiredAccommodations =
    lookup.status === "approved"
      ? [...new Set([...lookup.requiredAccommodations])]
      : [];

  return {
    ok: true,
    plan,
    context,
    presentation,
    goalStatements,
    iepInForce: learnerContext.iep.state === "in_force",
    interestTheme,
    executiveFunction,
    requiredAccommodations,
    supportContext,
    server: {
      profileRevisionId: governed.plannerInputs.profileRevision?.id ?? null,
      brainStateId: brainRow.id ? String(brainRow.id) : null,
      brainVersion: typeof brainRow.version === "number" ? brainRow.version : null,
      functioningLevel,
      targetGrade,
      deliveryLevel,
      readingLevel: readingGrade === "Pre-K" ? "K" : readingGrade,
      locale: studioLocaleCode(planRecord.language),
      appliedVariation: appliedVariation
        ? { kind: appliedVariation.kind, recommendationId: appliedVariation.recommendationId, servedBand: appliedVariation.servedBand, deferred: appliedVariation.deferred }
        : null,
      learnerContextFingerprint: learnerContext.fingerprint ?? null,
      ...(learnerHistory ? { learnerHistory } : {}),
    },
  };
}

/** The evidence ceiling of each step of a lesson, from the host's practice marks and the step's tool. */
export function stepEvidenceCeilings(planRecord: Pick<StudioPlanRecord, "practiceStepIndexes">, tools: readonly GeneratedTool[]): Array<"practice" | "observed" | "review"> {
  const practice = new Set(planRecord.practiceStepIndexes ?? []);
  return tools.map((tool, index) => (practice.has(index) ? "practice" : tool === "observe" ? "observed" : "review"));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CANONICAL_SUBJECT_LABELS: Record<string, string> = {
  math: "Mathematics",
  mathematics: "Mathematics",
  ela: "English Language Arts",
  reading: "Reading",
  writing: "Writing",
  science: "Science",
  social_studies: "Social Studies",
  history: "History",
  spanish: "Spanish",
  world_languages: "World Languages",
  computer_science: "Computer Science",
  music: "Music",
  art: "Art",
  sel: "Social-Emotional Learning",
  life_skills: "Life Skills",
  life: "Life Skills",
  executive_function: "Executive Function",
  speech: "Speech & Language",
  health: "Health & Wellness",
};

let servingSkills: Map<string, Skill> | null = null;
function servingSkillById(id: string): Skill | null {
  if (!servingSkills) {
    servingSkills = new Map();
    for (const graph of SERVING_GRAPHS) for (const skill of graph.skills) {
      const key = normalizeCurriculumSkillId(skill.id);
      if (!servingSkills.has(key)) servingSkills.set(key, skill);
    }
  }
  return servingSkills.get(normalizeCurriculumSkillId(id)) ?? null;
}

function tutorSubjectKeys(subjectId: string): Array<string | null> {
  const meta = isSubjectId(subjectId) ? getSubjectMeta(subjectId) : null;
  return [canonicalSubjectKey(subjectId), ...(meta ? [canonicalSubjectKey(meta.name)] : [])];
}

function subjectDisplayForSlug(slug: string): string {
  const key = slug.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return CANONICAL_SUBJECT_LABELS[key] ?? slug.trim();
}

/**
 * LS1.5 — Ensure an active `lesson_studio_assignments` row exists for a Today
 * `learner_plan_task_occurrences` record.
 *
 * Reads the subject and objective from the objective's structured curriculum
 * record (`curriculum_unit_objectives` -> `curriculum_version_units` ->
 * `curriculum_versions`) or the canonical tutor-to-subject registry
 * (`getSubjectsForTutor`), never by guessing from free text. Idempotent per
 * `(tenantId, learnerId, taskOccurrenceId)`.
 */
export async function ensureStudioAssignmentForOccurrence(
  db: any,
  input: {
    tenantId: string;
    learnerId: string;
    taskOccurrenceId: string;
    createdBy?: string;
  },
): Promise<{ outcome: "existing" | "created"; assignment: StudioAssignmentRow } | null> {
  const [existing] = (await db
    .select()
    .from(lessonStudioAssignments)
    .where(
      and(
        eq(lessonStudioAssignments.tenantId, input.tenantId),
        eq(lessonStudioAssignments.learnerId, input.learnerId),
        eq(lessonStudioAssignments.taskOccurrenceId, input.taskOccurrenceId),
        eq(lessonStudioAssignments.status, "active"),
      ),
    )
    .limit(1)) as StudioAssignmentRow[];
  if (existing) return { outcome: "existing", assignment: existing };

  if (!UUID_RE.test(input.taskOccurrenceId)) return null;

  const [occurrence] = await db
    .select()
    .from(learnerPlanTaskOccurrences)
    .where(
      and(
        eq(learnerPlanTaskOccurrences.id, input.taskOccurrenceId),
        eq(learnerPlanTaskOccurrences.tenantId, input.tenantId),
        eq(learnerPlanTaskOccurrences.learnerId, input.learnerId),
      ),
    )
    .limit(1);
  if (!occurrence || !occurrence.tutorSlug || !isTutorKey(occurrence.tutorSlug)) {
    return null;
  }

  const tutorSlug = occurrence.tutorSlug as TutorKey;
  // SUB-05: the subject is the one of the tutor's subjects the skill belongs to, not always the first.
  // STU-02: the objective is the skill graph's title and description, never the raw id; a skill of a subject
  // another tutor teaches gets no studio assignment from this one.
  const tutorSubjects: string[] = getSubjectsForTutor(tutorSlug);
  const graphSkill = occurrence.graphSkillId ? servingSkillById(occurrence.graphSkillId) : null;
  const skillSubjectKey = graphSkill ? canonicalSubjectKey(graphSkill.subject) : null;
  const skillSubject = skillSubjectKey ? tutorSubjects.find((s) => tutorSubjectKeys(s).includes(skillSubjectKey)) : undefined;
  const otherTutorsSubject =
    !skillSubject && skillSubjectKey
      ? ALL_SUBJECT_IDS.find((id) => getTutorKeyForSubject(id) !== tutorSlug && tutorSubjectKeys(id).includes(skillSubjectKey))
      : undefined;
  if (otherTutorsSubject) {
    learningRouteLog.logger.warn(
      { event: "lesson_studio.objective_subject_mismatch", tutorSlug, graphSkillId: occurrence.graphSkillId, skillSubject: skillSubjectKey },
      "studio assignment not created: the skill is not in a subject this tutor teaches",
    );
    return null;
  }
  let subjectSlug: string = skillSubject ?? tutorSubjects[0] ?? "math";
  let subject = subjectDisplayForSlug(subjectSlug);
  let targetGrade: string | null = null;
  let objectiveText = graphSkill
    ? `${graphSkill.title}: ${graphSkill.description}`
    : occurrence.graphSkillId
      ? `Demonstrate mastery of curriculum skill ${occurrence.graphSkillId}`
      : `Demonstrate mastery of assigned ${subject} objective`;
  const standardCodes: string[] = [];

  if (occurrence.objectiveId && UUID_RE.test(occurrence.objectiveId)) {
    try {
      const [curriculumRow] = await db
        .select({
          objectiveText: curriculumUnitObjectives.objectiveText,
          subject: curriculumVersions.subject,
          gradeLevel: curriculumVersions.gradeLevel,
        })
        .from(curriculumUnitObjectives)
        .innerJoin(curriculumVersionUnits, eq(curriculumVersionUnits.id, curriculumUnitObjectives.unitId))
        .innerJoin(curriculumVersions, eq(curriculumVersions.id, curriculumVersionUnits.versionId))
        .where(eq(curriculumUnitObjectives.id, occurrence.objectiveId))
        .limit(1);
      if (curriculumRow) {
        const rawSubject = String(curriculumRow.subject ?? "").trim();
        if (rawSubject) {
          subjectSlug = canonicalSubjectKey(rawSubject) ?? subjectSlug;
          subject = subjectDisplayForSlug(rawSubject);
        }
        if (curriculumRow.gradeLevel) targetGrade = String(curriculumRow.gradeLevel);
        if (curriculumRow.objectiveText) objectiveText = String(curriculumRow.objectiveText);
      }
    } catch {
      /* curriculum tables optional in lightweight unit test DBs; tutor subject registry remains authoritative */
    }
  }

  const assignmentId = `planner:${occurrence.assignmentId ?? occurrence.planId}:${occurrence.slotKey}`;
  const occurrenceId = occurrence.id;
  const stepCount = 4;
  const objective: StudioObjective = {
    id: occurrence.objectiveId ?? occurrence.graphSkillId ?? `obj:${occurrence.slotKey}`,
    version: occurrence.contentVersion ?? "1",
    text: objectiveText,
    graphSkillId: occurrence.graphSkillId ?? null,
    standardCodes,
  };
  const rubric: StudioRubric = {
    id: `rubric:${subjectSlug}:v1`,
    version: "1",
    source: "host_authored",
    criteria: [
      {
        id: "c1",
        text: `Produce observable evidence demonstrating: ${objectiveText}`.slice(0, 450),
        tools: ["mark", "order", "model", "compose", "sketch", "board"],
      },
    ],
    allowedModes: ["manipulate", "type", "ink", "dictate"],
  };
  const plan: StudioPlanRecord = {
    subject,
    subjectSlug,
    ...(targetGrade ? { targetGrade } : {}),
    stepCount,
    allowedTools: ["mark", "order", "model", "compose", "sketch", "board"],
  };

  const inserted = await db
    .insert(lessonStudioAssignments)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      assignmentId,
      occurrenceId,
      taskOccurrenceId: occurrence.id,
      tutorSlug,
      status: "active",
      objective,
      rubric,
      scoring: null,
      plan,
      stepOccurrences: [],
      createdBy: (input.createdBy ?? "planner").slice(0, 64),
    })
    .returning();
  const row = inserted[0] as StudioAssignmentRow | undefined;
  if (!row) return null;
  const stepOccurrences = studioStepOccurrences(row.id, stepCount);
  const updated = await db
    .update(lessonStudioAssignments)
    .set({ stepOccurrences })
    .where(eq(lessonStudioAssignments.id, row.id))
    .returning();
  return {
    outcome: "created",
    assignment: (updated[0] as StudioAssignmentRow | undefined) ?? { ...row, stepOccurrences },
  };
}

export { sha256 as studioSha256 };
