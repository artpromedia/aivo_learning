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
 * pin covers the approved revision AND the access plan derived from it, so a
 * change to either (a new approved revision, a changed accommodation, a
 * changed preference) is a new pin: work saved under the old pin stays with
 * it and the client is told `profile_revision_changed`.
 *
 * Every generation scope carries `learnerKey`, so a studio generation is
 * never shared between learners: the CR-E rule that a learner with an IEP in
 * force gets a private scope holds for every learner by construction.
 */
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { brainStates, learners, type lessonStudioAssignments } from "@aivo/db";
import { applyRequiredSupportFloor, resolveAccessLevel, type AccessPlan } from "@aivo/pedagogy";
import { stableStringify } from "@aivo/lesson-shell";
import { STUDIO_RESPONSE_MODES, type LessonErrorCode, type StudioResponseMode } from "@aivo/lesson-studio";
import type { ModelLessonContext, TrustedLessonPlan } from "./generated-studio-v1/index.js";
import type { GeneratedTool } from "./generated-studio-v1/model-kit/validate.js";
import type { Instrument } from "./generated-studio-v1/src/core/instrument.js";
import { lookupGoverningProfile } from "./governing-profile-lookup.js";
import { governedPlanningInputs, readLearnerAccessibilityPrefs } from "./governed-planning-inputs.js";
import { createLearnerContextResolver, type GenerationLearnerContext, type LoadGovernedIepGoalsDeps } from "./generation-learner-context.js";
import { iepGoalSupportsForLessonStudio } from "./iep-goal-summary.js";
import { learningRouteLog } from "../lib/route-log.js";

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
export function studioPresentationFor(input: { access: AccessPlan; accommodations: readonly string[]; rubricModes: readonly StudioResponseMode[]; plan: Pick<StudioPlanRecord, "allowedTools" | "maxChoices"> }): StudioPresentationFacts | null {
  const tokens = input.accommodations.map((token) => token.toLowerCase());
  const has = (pattern: RegExp) => tokens.some((token) => pattern.test(token));
  const modes = new Set<StudioResponseMode>(MODES_FOR_RESPONSE[input.access.responseMode] ?? MODES_FOR_RESPONSE.typing);
  if (has(/dictat|speech_to_text|voice/)) modes.add("dictate");
  if (has(/scribe|partner/)) modes.add("partner");
  if (has(/\baac\b|aac_/)) modes.add("aac");
  const inputModes = STUDIO_RESPONSE_MODES.filter((mode) => modes.has(mode) && input.rubricModes.includes(mode));
  if (inputModes.length === 0) return null;
  const markAllowed = input.plan.allowedTools.includes("mark");
  const cap = markAllowed ? Math.min(input.plan.maxChoices ?? 12, Math.max(2, input.access.choiceCount)) : input.plan.maxChoices;
  const access = input.access;
  return {
    presentation: {
      chunkSize: CHUNK_FOR_STEP_SIZE[access.stepSize] ?? 3,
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

function gradeOf(value: string | null | undefined): Grade | null {
  if (!value) return null;
  const v = String(value).trim();
  if (/^pre-?k/i.test(v)) return "Pre-K";
  if (/^k(indergarten)?$/i.test(v)) return "K";
  const n = /^(?:grade\s*)?(\d{1,2})$/i.exec(v);
  if (n && Number(n[1]) >= 1 && Number(n[1]) <= 12) return String(Number(n[1])) as Grade;
  return null;
}

const audienceFor = (grade: Grade): string =>
  grade === "Pre-K" || grade === "K" || grade === "1" || grade === "2"
    ? "Early elementary"
    : ["3", "4", "5"].includes(grade)
      ? "Upper elementary"
      : ["6", "7", "8"].includes(grade)
        ? "Middle school"
        : "High school";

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

export interface ResolvedStudioPlan {
  ok: true;
  plan: TrustedLessonPlan;
  context: ModelLessonContext;
  presentation: StudioPresentationFacts;
  /** The de-identified goal statements generation was told (for the review's disclosure check). Never logged. */
  goalStatements: string[];
  iepInForce: boolean;
  /** Ids for the server's own records (lesson_sessions columns). Never sent to a client or a model. */
  server: {
    profileRevisionId: string | null;
    brainStateId: string | null;
    brainVersion: number | null;
    functioningLevel: string;
    targetGrade: Grade;
    learnerContextFingerprint: string | null;
  };
}

export interface ResolveStudioPlanOptions {
  /** CR-E's IEP reader dependencies (tests inject a fixed goal set). */
  iepDeps?: LoadGovernedIepGoalsDeps;
  /** The generation id to reopen (a pinned resume). */
  expectedGenerationId?: string;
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
    .select({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
    .limit(1);
  if (!learnerRow) return { ok: false, code: "generation_not_found", reason: "learner_inactive" };

  // Consent: the same teach gate as lesson-shell prepare (an approved or amended brain state).
  const [brainRow] = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerId)).orderBy(desc(brainStates.version)).limit(1);
  if (!brainRow) return { ok: false, code: "lesson_generation_unavailable", reason: "no_brain_state" };
  if (brainRow.approvalStatus && brainRow.approvalStatus !== "approved" && brainRow.approvalStatus !== "amended") {
    return { ok: false, code: "lesson_generation_unavailable", reason: "pending_parent_approval" };
  }

  const lookup = await lookupGoverningProfile(db, { tenantId, learnerId });
  if (lookup.status === "temporarily_unavailable") return { ok: false, code: "lesson_generation_unavailable", reason: "profile_temporarily_unavailable" };
  if (lookup.status === "authority_withdrawn") return { ok: false, code: "lesson_generation_withheld", reason: "profile_authority_withdrawn" };

  const prefs = await readLearnerAccessibilityPrefs(db, learnerId, learningRouteLog.logger);
  const brainAccommodations = ((brainRow.activeAccommodations as string[] | null) ?? []).filter((token) => typeof token === "string");
  const governed = governedPlanningInputs({ lookup, tutorSlug: assignment.tutorSlug, brainAccommodations, prefs });

  const alignment = (brainRow.curriculumAlignment ?? learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>;
  const enrolled = gradeOf((typeof alignment.grade_band === "string" ? alignment.grade_band : null) ?? learnerRow.gradeLevel);
  const targetGrade = gradeOf(planRecord.targetGrade ?? null) ?? enrolled;
  if (!targetGrade) return { ok: false, code: "lesson_generation_unavailable", reason: "grade_target_unresolvable" };
  const deliveryLevels = (alignment.delivery_levels ?? {}) as Record<string, unknown>;
  const subjectKey = planRecord.subjectSlug;
  const deliveryLevel =
    (typeof deliveryLevels[subjectKey] === "string" ? (deliveryLevels[subjectKey] as string) : null) ??
    (typeof alignment.delivery_level === "string" ? alignment.delivery_level : null) ??
    (targetGrade === "Pre-K" ? "K" : targetGrade);
  const functioningLevel = ((brainRow.functioningLevelProfile as { level?: string } | null)?.level as string | undefined) ?? "STANDARD";

  const { plan: rawAccess } = resolveAccessLevel({
    subjectKey,
    targetGrade: targetGrade === "Pre-K" ? "K" : targetGrade,
    deliveryLevel,
    accessProfile: governed.plannerInputs.accessProfile,
    cognitiveProfile: governed.plannerInputs.cognitiveProfile,
    functioningLevel,
    activeAccommodations: governed.plannerInputs.activeAccommodations,
    baseline: null,
    scaffoldRung: 1,
  });
  const access = applyRequiredSupportFloor(rawAccess, governed.earlySupports);
  const presentation = studioPresentationFor({ access, accommodations: governed.plannerInputs.activeAccommodations, rubricModes: rubric.allowedModes, plan: planRecord });
  if (!presentation) return { ok: false, code: "response_mode_not_permitted", reason: "no_approved_mode_in_rubric", permitted: [...rubric.allowedModes] };

  // CR-E: the de-identified goal statements, for the model payload only.
  let learnerContext: GenerationLearnerContext | null = null;
  try {
    const resolve = createLearnerContextResolver(db, {
      tenantId,
      learnerId,
      subject: planRecord.subject,
      lookup,
      accessPlan: access,
      functioningLevel,
      activeAccommodations: governed.plannerInputs.activeAccommodations,
      // No interest theme: the studio context carries no scenario theme.
      resolveInterestTheme: async () => null,
      learnerNames: [learnerRow.name],
      ...(options.iepDeps ? { iepDeps: options.iepDeps } : {}),
    });
    learnerContext = await resolve({ skillCode: objective.graphSkillId ?? objective.id, standardCodes: objective.standardCodes ?? [] });
  } catch {
    learnerContext = null;
  }
  if (learnerContext?.iep.state === "unavailable") {
    // The IEP could not be read: a lesson is never generated without what the plan requires.
    return { ok: false, code: "lesson_generation_unavailable", reason: "iep_temporarily_unavailable" };
  }
  const goalSupports = iepGoalSupportsForLessonStudio(learnerContext);
  const goalStatements = learnerContext?.iep.state === "in_force" ? [...learnerContext.iep.goalSummary.statements] : [];

  const supports = [...new Set([...accessPlanSupports(presentation), ...(planRecord.supports ?? []), ...goalSupports])].slice(0, 18);
  const readingGrade = gradeOf(access.readingDemand) ?? targetGrade;
  const instructionalLevel =
    readingGrade === targetGrade ? gradePhrase(targetGrade) : `${gradePhrase(readingGrade)} reading level; ${gradePhrase(targetGrade)} objective`;

  const profileRevision = studioProfileRevisionPin({
    tenantId,
    learnerId,
    revision: governed.plannerInputs.profileRevision,
    access: { presentation: presentation.presentation, access: presentation.access, maxChoices: presentation.maxChoices ?? null, supports },
  });
  const stepOccurrences = (assignment.stepOccurrences as string[]).slice(0, planRecord.stepCount);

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

  const context: ModelLessonContext = {
    objective: objective.text,
    rubricCriteria: rubric.criteria.map((criterion) => criterion.text),
    instructionalLevel,
    language: planRecord.language ?? "English",
    supports,
    audienceBand: planRecord.audienceBand ?? audienceFor(targetGrade),
    ...(planRecord.priorEvidence ? { priorEvidence: planRecord.priorEvidence } : {}),
    ...(planRecord.sourceMaterials?.length ? { sourceMaterials: planRecord.sourceMaterials.map((m) => ({ label: m.label, text: m.text })) } : {}),
  };

  return {
    ok: true,
    plan,
    context,
    presentation,
    goalStatements,
    iepInForce: learnerContext?.iep.state === "in_force",
    server: {
      profileRevisionId: governed.plannerInputs.profileRevision?.id ?? null,
      brainStateId: brainRow.id ? String(brainRow.id) : null,
      brainVersion: typeof brainRow.version === "number" ? brainRow.version : null,
      functioningLevel,
      targetGrade,
      learnerContextFingerprint: learnerContext?.fingerprint ?? null,
    },
  };
}

/** The evidence ceiling of each step of a lesson, from the host's practice marks and the step's tool. */
export function stepEvidenceCeilings(planRecord: Pick<StudioPlanRecord, "practiceStepIndexes">, tools: readonly GeneratedTool[]): Array<"practice" | "observed" | "review"> {
  const practice = new Set(planRecord.practiceStepIndexes ?? []);
  return tools.map((tool, index) => (practice.has(index) ? "practice" : tool === "observe" ? "observed" : "review"));
}

export { sha256 as studioSha256 };
