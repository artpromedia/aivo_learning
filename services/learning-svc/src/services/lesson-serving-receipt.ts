/**
 * Lesson serving-decision receipt (C10): for every lesson this process
 * serves or refuses, one record of
 *   - the scope the decision applied to,
 *   - the flag precedence that was in force and which rule decided,
 *   - the source the learner got (generated / authored…) or, for a refusal,
 *     its typed code and reason,
 *   - the prompt, model-policy, lesson-schema, template and scorer versions.
 *
 * `stage` (CR-E) says what KIND of thing the start is: a `lesson`, or the
 * `homework_socratic_stage`. Read it before `source`. The persisted content
 * source of a homework session is `authored` (nothing generated the stage,
 * and the value is a closed union clients and reports share), which on its
 * own would read as "an authored lesson was served". It was not: OmniEdu
 * Homework's typed stage is compiled from the learner's own confirmed
 * question and is not governed by the lesson serving mode.
 * `stage.authoredLesson` is true only when a LESSON-mode start was served an
 * authored template, which under `llm_required` never happens.
 *
 * It carries identifiers, versions, modes and reason codes ONLY — never the
 * lesson's words, a learner's answer, a name or a raw tenant/learner id. The
 * tenant appears as `tenantRef` (sha256 of the tenant id), the same reference
 * the journey-evidence candidate manifest uses (`aivo.journey-candidate/1`,
 * scripts/curriculum/journey-evidence.mjs), so receipts can be matched to a
 * candidate without exporting the id.
 *
 * Where it is kept:
 *   - a SERVED lesson: inside `lesson_sessions.quality_gate_result` under
 *     `lessonServingDecision`, written with the session row, so an in-flight
 *     session stays attributable to the configuration and versions it was
 *     served under whatever the deployment does afterwards;
 *   - a REFUSED start: no session row exists by contract (a blocked prepare
 *     creates no session), so the receipt is the structured log event
 *     `lesson_serving_refused` plus the `lesson_serving_refusal_total`
 *     counter.
 *
 * Scope: the serving mode is selected per PROCESS (env), not per tenant or
 * cohort — `scope.selection` says so. An isolated candidate is therefore a
 * separate environment; `AIVO_LESSON_CANDIDATE_ID` only labels its receipts.
 *
 * Build (C12): `scope.buildCommit` is the commit this process was built from
 * (GIT_SHA, baked into the image; the same value `/health` reports as `sha`).
 * The journey server-evidence exporter
 * (scripts/release/journey-server-evidence-export.mjs) refuses a session whose
 * receipt names another commit than the candidate manifest, so a session can
 * be bound to a build from the database alone. It is null when the process
 * does not know its commit, and absent on receipts written before the field
 * existed; the exporter treats both as "build not recorded".
 */
import { createHash } from "node:crypto";
import { SCORER_VERSION } from "./domain-scorers.js";
import {
  HOMEWORK_STAGE_KIND,
  LESSON_CANDIDATE_ID_ENV,
  LESSON_SERVING_PRECEDENCE,
  servedStageKind,
  type EnvSource,
  type LessonServingDecision,
  type ServedStageKind,
} from "./lesson-script-mode.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "./lesson-script-versions.js";

export const LESSON_SERVING_DECISION_SCHEMA = "aivo.lesson-serving-decision/1";

const CANDIDATE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:@/+-]{0,159}$/;
const BUILD_COMMIT_RE = /^[0-9a-f]{40}$/;

export interface LessonServingDecisionReceipt {
  schema: typeof LESSON_SERVING_DECISION_SCHEMA;
  outcome: "served" | "refused";
  /** The persisted contentSource of a serve; null for a refusal. */
  source: string | null;
  /** The typed refusal; null for a serve. `reason` is a closed reason code. */
  refusal: { code: string; reason: string } | null;
  /** An authored_fallback serve's typed reason (development/test only); null otherwise. */
  fallbackReason: string | null;
  /**
   * CR-E: what kind of thing this start is. Absent on receipts written before
   * the field existed (read those by `scope.start.mode`).
   */
  stage: {
    kind: ServedStageKind;
    /** Whether AIVO_LESSON_SCRIPT_MODE governs this start. It never governs the homework stage. */
    lessonServingMode: "governs" | "not_applicable";
    /** True only when a lesson-mode start was SERVED an authored template. Never true for the homework stage or a refusal. */
    authoredLesson: boolean;
    /** A fixed sentence for the homework stage; null for a lesson. */
    note: string | null;
  };
  serving: {
    state: LessonServingDecision["state"];
    configuredMode: LessonServingDecision["configuredMode"];
    configuredSource: LessonServingDecision["configuredSource"];
    generationMode: LessonServingDecision["generationMode"];
    killSwitch: LessonServingDecision["killSwitch"];
    decidedBy: LessonServingDecision["decidedBy"];
    targetMode: LessonServingDecision["targetMode"];
    pendingCertification: boolean;
    /** The full resolution order, first applicable rule wins. */
    precedence: readonly string[];
  };
  scope: {
    /** The mode is chosen per process, never per tenant or cohort. */
    selection: "environment";
    environment: string | null;
    candidateId: string | null;
    /** The full commit sha this process was built from, or null when it is not known. */
    buildCommit: string | null;
    tenantRef: string;
    start: { mode: "lesson" | "homework"; tutorSlug: string };
  };
  versions: {
    /** This build's generation prompt / model-policy / lesson-schema pins. */
    buildPromptVersion: string;
    buildModelPolicyVersion: string;
    lessonSchemaVersion: string;
    scorerVersion: string;
    /** What the SERVED content was produced under (null for authored and for a refusal). */
    servedPromptVersion: string | null;
    servedModelPolicyVersion: string | null;
    generatedScriptId: string | null;
    template: { id: string; version: number | string } | null;
  };
}

/** The fixed note a homework-stage receipt carries. No learner content. */
export const HOMEWORK_STAGE_NOTE =
  "OmniEdu Homework's dedicated Socratic stage, compiled from the learner's own confirmed question (homework-step/v1). " +
  "Not an authored lesson and not a generated lesson: the lesson serving mode does not apply.";

const AUTHORED_LESSON_SOURCES = new Set(["authored", "authored_variant", "authored_fallback"]);

/** sha256 of the tenant id — the journey-evidence `tenantRef`. */
export function tenantRefOf(tenantId: string): string {
  return createHash("sha256").update(tenantId).digest("hex");
}

function candidateIdFrom(env: EnvSource): string | null {
  const raw = env[LESSON_CANDIDATE_ID_ENV]?.trim();
  return raw && CANDIDATE_ID_RE.test(raw) ? raw : null;
}

/** The running build's commit: the value `/health` reports as `sha`, kept only when it is a full sha. */
function buildCommitFrom(env: EnvSource): string | null {
  const raw = (env.GIT_SHA || env.AGENT_BUILD_SHA || "").trim().toLowerCase();
  return BUILD_COMMIT_RE.test(raw) ? raw : null;
}

export function buildLessonServingDecisionReceipt(input: {
  decision: LessonServingDecision;
  tenantId: string;
  start: { mode: "lesson" | "homework"; tutorSlug: string };
  served?: {
    contentSource: string;
    fallbackReason: string | null;
    promptVersion: string | null;
    modelPolicyVersion: string | null;
    generatedScriptId: string | null;
    template: { id: string; version: number | string } | null;
  };
  refusal?: { code: string; reason: string };
  env?: EnvSource;
}): LessonServingDecisionReceipt {
  const env = input.env ?? (process.env as EnvSource);
  const { decision, served } = input;
  const stageKind = servedStageKind(input.start.mode);
  const homeworkStage = stageKind === HOMEWORK_STAGE_KIND;
  return {
    schema: LESSON_SERVING_DECISION_SCHEMA,
    outcome: served ? "served" : "refused",
    source: served?.contentSource ?? null,
    refusal: served ? null : (input.refusal ?? null),
    fallbackReason: served?.fallbackReason ?? null,
    stage: {
      kind: stageKind,
      lessonServingMode: homeworkStage ? "not_applicable" : "governs",
      authoredLesson: !homeworkStage && Boolean(served) && AUTHORED_LESSON_SOURCES.has(served!.contentSource),
      note: homeworkStage ? HOMEWORK_STAGE_NOTE : null,
    },
    serving: {
      state: decision.state,
      configuredMode: decision.configuredMode,
      configuredSource: decision.configuredSource,
      generationMode: decision.generationMode,
      killSwitch: decision.killSwitch,
      decidedBy: decision.decidedBy,
      targetMode: decision.targetMode,
      pendingCertification: decision.pendingCertification,
      precedence: LESSON_SERVING_PRECEDENCE,
    },
    scope: {
      selection: "environment",
      environment: env.ENV ?? env.NODE_ENV ?? null,
      candidateId: candidateIdFrom(env),
      buildCommit: buildCommitFrom(env),
      tenantRef: tenantRefOf(input.tenantId),
      start: input.start,
    },
    versions: {
      buildPromptVersion: LESSON_PROMPT_VERSION,
      buildModelPolicyVersion: MODEL_POLICY_VERSION,
      lessonSchemaVersion: LESSON_SCHEMA_VERSION,
      scorerVersion: SCORER_VERSION,
      servedPromptVersion: served?.promptVersion ?? null,
      servedModelPolicyVersion: served?.modelPolicyVersion ?? null,
      generatedScriptId: served?.generatedScriptId ?? null,
      template: served?.template ?? null,
    },
  };
}
