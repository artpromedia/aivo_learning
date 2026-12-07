/**
 * aivo.lesson.v1 (LESSON_STUDIO_V1): the studio runtime's ports, bound to
 * this service (order LS-3).
 *
 * `createLessonGenerator(ports)` (the installed runtime, never edited) owns
 * the flow: redaction and size checks of the model context, the message
 * build, one bounded repair, validation, the feasibility compile, the review
 * call, the digests, the canonical compare-and-publish and the reopen. This
 * file supplies the five ports:
 *
 *   invoke          ai-svc `POST /api/ai/generate` with content type
 *                   LESSON_STUDIO_V1 (`generateLessonStudioTurn`), the
 *                   runtime's own system and user strings pinned by digest;
 *   review          the deterministic policy (`lesson-studio-review.ts`),
 *                   recorded as a `lesson_studio_reviews` row whose id is the
 *                   receipt;
 *   lookup          the committed row for the full scope string;
 *   publishOnce     insert-if-absent on the unique scope in one transaction,
 *                   returning the winner, and in the same transaction the
 *                   assignment's generation id, profile pin and the lesson
 *                   session that holds the learner's work;
 *   newGenerationId an opaque random id (`lsg_<32 hex>`).
 *
 * The runtime's ports carry no request context (`invoke(messages, signal)`),
 * so the context of the request that started a flight is carried by
 * AsyncLocalStorage. The runtime coalesces simultaneous requests for the same
 * scope, binding and context into one flight inside a process; the unique
 * scope index is the authority across processes.
 *
 * Nothing in this file logs lesson text, a model context, a goal statement or
 * a learner identifier. ai-svc's typed outcomes, issue codes and rule names
 * are content-free and are kept in the generation's provenance.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { and, eq, sql } from "drizzle-orm";
import { lessonSessions, lessonStudioAssignments, lessonStudioGenerations, lessonStudioReviews } from "@aivo/db";
import { TUTOR_KEY_TO_SKU, type TutorKey } from "@aivo/billing-entitlements";
import type { StudioCompletionRecord } from "./lesson-completion-effects.js";
import { learnerHistoryWire } from "./lesson-learner-history.js";
import { studioCurriculumColumns } from "./lesson-studio-provenance.js";
import { queuePublishedStudioOverview } from "./lesson-studio-overview-prewarm.js";
import { overviewLevelForLessonCell, readStoredOverviewLevel } from "./lesson-overview-level.js";
import { groundStudioResolution, studioClassGroundingContext, studioClassGroundingProvenance, studioGroundingPassages, type StudioClassGrounding } from "./studio-class-grounding.js";
import { timingSafeEqualString } from "@aivo/security";
import {
  LESSON_ERROR_CONTRACT,
  LESSON_ERROR_FOR_COMPILE_ERROR,
  LESSON_ERROR_FOR_GENERATION_ERROR,
  LESSON_ERROR_STATES,
  LESSON_STUDIO_FORMAT,
  lessonErrorSchema,
  type LessonErrorCode,
  type StudioEvidenceCeiling,
} from "@aivo/lesson-studio";
import type { ConstructedResponseDefinition } from "@aivo/lesson-shell";
import {
  createLessonGenerator,
  LessonCompileError,
  LessonGenerationError,
  type CompiledLesson,
  type GenerationMessages,
  type GenerationPorts,
  type ModelLessonContext,
  type PublicLessonContext,
  type StoredGeneratedLesson,
  type TrustedLessonPlan,
} from "./generated-studio-v1/index.js";
import type { GeneratedLesson } from "./generated-studio-v1/model-kit/validate.js";
import { systemPrompt as STUDIO_SYSTEM_PROMPT } from "./generated-studio-v1/model-kit/prompt.js";
import { generateLessonStudioTurn, type GenerationServing, type LessonStudioBlock } from "./content-generator.js";
import { buildLessonServingDecisionReceipt, type LessonServingDecisionReceipt } from "./lesson-serving-receipt.js";
import {
  isTestBridgeTenant,
  lessonScriptMode,
  lessonServingDecision,
  type EnvSource,
  type LessonServingDecision,
} from "./lesson-script-mode.js";
import {
  LESSON_STUDIO_AUTOMATED_REVIEWER,
  LESSON_STUDIO_REVIEW_NOT_JUDGED,
  LESSON_STUDIO_REVIEW_POLICY_VERSION,
  lessonStudioSecondReviewer,
  reviewStudioLesson,
  type StudioReviewCheck,
  type StudioReviewInput,
  type StudioSiblingCoverage,
} from "./lesson-studio-review.js";
import {
  stepEvidenceCeilings,
  studioLocaleCode,
  studioScopeFamily,
  studioScopeOf,
  type ResolvedStudioPlan,
  type StudioAssignmentRow,
  type StudioHostKey,
  type StudioObjective,
  type StudioPlanRecord,
  type StudioRubric,
} from "./lesson-studio-plan.js";
import { constructedDefinitionFor } from "./work-evidence.js";
import { studioParticipationCheck } from "./participation-gate.js";

export const LESSON_STUDIO_SESSION_FORMAT = LESSON_STUDIO_FORMAT;
const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

/** SHA-256 of the runtime's system prompt text (the kit's `docs/system-prompt.txt`). */
export const LESSON_STUDIO_SYSTEM_PROMPT_SHA256 = sha256(STUDIO_SYSTEM_PROMPT);

/* ------------------------------ Wire refusals ----------------------------- */

/**
 * The platform's discovery release hold. NOT an `aivo.lesson-error.v1` code:
 * every learner learning surface (lesson shell, homework, studio) answers a
 * managed learner whose discovery is not complete with the same body,
 * 409 { error: "discovery_review_required", state: "missing_brain" }, before
 * its own contract is consulted.
 */
export const DISCOVERY_REVIEW_REQUIRED = "discovery_review_required" as const;

/** A refusal in the `aivo.lesson-error.v1` vocabulary (or the discovery hold), with what the body carries beyond the base fields. */
export interface LessonStudioRefusal {
  code: LessonErrorCode | typeof DISCOVERY_REVIEW_REQUIRED;
  reason?: string;
  extra?: Record<string, unknown>;
}

/** The HTTP status and the validated `aivo.lesson-error.v1` body of a refusal. */
const NON_RETRYABLE_STUDIO_REASONS: ReadonlySet<string> = new Set(["authored_only_no_studio_equivalent"]);

export function lessonStudioErrorReply(refusal: LessonStudioRefusal): { status: number; body: Record<string, unknown> } {
  if (refusal.code === DISCOVERY_REVIEW_REQUIRED) return { status: 409, body: { error: DISCOVERY_REVIEW_REQUIRED, state: "missing_brain" } };
  const state = LESSON_ERROR_STATES[refusal.code];
  const reason = refusal.reason && /^[a-z][a-z0-9_]{0,79}$/.test(refusal.reason) ? refusal.reason : undefined;
  // STU-01: a deployment with no studio equivalent never starts serving on a retry.
  const retryable = reason && NON_RETRYABLE_STUDIO_REASONS.has(reason) ? false : state.retryable;
  const body = {
    contract: LESSON_ERROR_CONTRACT,
    error: refusal.code,
    code: refusal.code,
    retryable,
    state: state.state,
    ...(reason ? { reason } : {}),
    ...(refusal.extra ?? {}),
  };
  const parsed = lessonErrorSchema.safeParse(body);
  if (!parsed.success) {
    // A refusal this service built wrongly is still answered with its code; never with an unchecked extra.
    const bare = { contract: LESSON_ERROR_CONTRACT, error: refusal.code, code: refusal.code, retryable, state: state.state, ...(reason ? { reason } : {}) };
    return { status: state.httpStatus, body: bare };
  }
  return { status: state.httpStatus, body: parsed.data as Record<string, unknown> };
}

/** The wire refusal for a failure of the installed runtime. `superseded` and `profileChanged` are the service's own knowledge. */
export function refusalForRuntimeError(err: unknown, known: { superseded?: { generationId: string } | null; profileChanged?: boolean } = {}): LessonStudioRefusal {
  if (err instanceof LessonGenerationError) {
    const row = LESSON_ERROR_FOR_GENERATION_ERROR[err.code];
    if ((err.code === "resume_mismatch") && known.superseded) return { code: "stale_generation", reason: err.code, extra: { current: known.superseded } };
    if (err.code === "binding_conflict" && known.profileChanged) return { code: "profile_revision_changed", reason: err.code };
    return { code: row.code, reason: err.code };
  }
  if (err instanceof LessonCompileError) {
    const row = LESSON_ERROR_FOR_COMPILE_ERROR[err.code];
    if (err.code === "generation_mismatch" && known.superseded) return { code: "stale_generation", reason: err.code, extra: { current: known.superseded } };
    return { code: row.code, reason: err.code };
  }
  return { code: "lesson_generation_unavailable", reason: "storage_unavailable" };
}

/* ------------------------ Serving and certification ----------------------- */

function prodLike(env: EnvSource): boolean {
  return [env.NODE_ENV, env.ENV].some((value) => value === "production" || value === "staging");
}

/**
 * Whether this process may GENERATE an aivo.lesson.v1 lesson.
 *
 * The generated-lesson scorecard (`verify-lesson-scorecard.ts`, schema v1) is
 * sealed for ONE prompt: `promptVersion` must equal the LESSON_SHELL build's
 * `LESSON_PROMPT_VERSION`, and nothing in it names the studio system prompt,
 * the aivo.lesson.v1 schema or this review policy. A scorecard sealed for
 * the LESSON_SHELL prompt certifies nothing about this format, and schema v1
 * has no field that could. So a production-like environment refuses every
 * fresh studio generation with `studio_prompt_not_certified`, whatever
 * scorecard is mounted. What an evaluation must seal before this can change
 * (a scorecard schema revision, not an edit of v1):
 *   - the studio system prompt SHA-256 (`LESSON_STUDIO_SYSTEM_PROMPT_SHA256`)
 *     and the aivo.lesson.v1 schema SHA-256, with ai-svc's studio prompt
 *     version;
 *   - the review policy version (`LESSON_STUDIO_REVIEW_POLICY_VERSION`);
 *   - the image digest and the model policy, as v1 does;
 *   - every required gate of v1, run on studio output, plus evidence
 *     equivalence of paired presentations and source fidelity.
 * Reopening a generation that was already accepted is not generation and is
 * not refused here.
 */
export interface StudioCertificationRecord {
  schemaVersion?: string;
  status?: string;
  kind?: string | null;
  servedBy?: string | null;
  promptVersion?: string;
  reviewPolicyVersion?: string;
  modelRoles?: {
    generator?: { modelId?: string; family?: string };
    reviewer?: { modelId?: string; family?: string };
  };
  ws9Calibration?: { passed?: boolean; precision?: number; recall?: number };
  ls5Gate?: { passed?: boolean; matrixVersion?: string };
  sealedAt?: string;
  expiresAt?: string;
  signature?: string;
}

export interface LessonStudioCertificationOptions {
  tenantId?: string | null;
  now?: Date;
  certificationRecord?: StudioCertificationRecord | null;
}

function canonicalSortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalSortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const next = (value as Record<string, unknown>)[key];
      if (next !== undefined) out[key] = canonicalSortKeys(next);
    }
    return out;
  }
  return value;
}

function computeStudioCertificationSignature(
  record: StudioCertificationRecord,
  secret: string,
): string {
  const { signature: _sig, ...unsigned } = record;
  const canonical = JSON.stringify(canonicalSortKeys(unsigned));
  const digest = createHmac("sha256", secret).update(canonical).digest("hex");
  return `hmac-sha256:${digest}`;
}

function loadStudioCertificationRecord(
  env: EnvSource,
  options?: LessonStudioCertificationOptions,
): StudioCertificationRecord | null {
  if (options?.certificationRecord) return options.certificationRecord;
  const certPath = env.LESSON_STUDIO_CERTIFICATION_PATH?.trim();
  if (!certPath) return null;
  try {
    const raw = readFileSync(certPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as StudioCertificationRecord)
      : null;
  } catch {
    return null;
  }
}

function verifySignedStudioCertification(
  record: StudioCertificationRecord,
  env: EnvSource,
  now: Date,
): { ok: true } | { ok: false; detail: string } {
  if (record.schemaVersion !== "aivo.studio-certification.v1") {
    return { ok: false, detail: "unsupported_schema_version" };
  }
  if (record.status !== "certified") {
    return { ok: false, detail: "status_not_certified" };
  }
  if (record.promptVersion !== LESSON_STUDIO_SYSTEM_PROMPT_SHA256) {
    return { ok: false, detail: "prompt_sha_mismatch" };
  }
  if (record.reviewPolicyVersion !== LESSON_STUDIO_REVIEW_POLICY_VERSION) {
    return { ok: false, detail: "review_policy_mismatch" };
  }
  const genFamily = record.modelRoles?.generator?.family?.trim().toLowerCase() ?? "";
  const revFamily = record.modelRoles?.reviewer?.family?.trim().toLowerCase() ?? "";
  if (!genFamily || !revFamily || genFamily === revFamily) {
    return { ok: false, detail: "reviewer_not_independent" };
  }
  if (record.ws9Calibration?.passed !== true) {
    return { ok: false, detail: "ws9_calibration_failed" };
  }
  if (record.ls5Gate?.passed !== true) {
    return { ok: false, detail: "ls5_gate_failed" };
  }
  const sealedMs = Date.parse(record.sealedAt ?? "");
  const expiresMs = Date.parse(record.expiresAt ?? "");
  const nowMs = now.getTime();
  if (!Number.isFinite(sealedMs) || !Number.isFinite(expiresMs)) {
    return { ok: false, detail: "invalid_timestamps" };
  }
  if (sealedMs > nowMs + 5 * 60_000) {
    return { ok: false, detail: "sealed_in_future" };
  }
  if (expiresMs <= nowMs) {
    return { ok: false, detail: "certification_expired" };
  }
  const secret =
    env.AIVO_STUDIO_CERTIFICATION_SECRET?.trim() ||
    env.AIVO_REDTEAM_VERDICT_SECRET?.trim() ||
    "";
  if (!secret) {
    return { ok: false, detail: "certification_secret_missing" };
  }
  const provided = record.signature?.trim() ?? "";
  const expected = computeStudioCertificationSignature(record, secret);
  if (!timingSafeEqualString(provided, expected)) {
    return { ok: false, detail: "signature_invalid" };
  }
  return { ok: true };
}

export function lessonStudioCertification(
  env: EnvSource = process.env as EnvSource,
  options?: LessonStudioCertificationOptions,
):
  | { generate: true; servedBy?: "test_bridge" | "certified" }
  | { generate: false; reason: "studio_prompt_not_certified"; detail?: string } {
  if (!prodLike(env)) return { generate: true };
  // Prompt T0 item 4: accept a test_bridge certification record (or active
  // llm_test_bridge mode) for explicitly allow-listed bridge tenants ONLY.
  const bridgeTenant = isTestBridgeTenant(options?.tenantId, env);
  const record = loadStudioCertificationRecord(env, options);
  const recordIsTestBridge =
    record?.kind === "test_bridge" || record?.servedBy === "test_bridge";
  if (bridgeTenant && (lessonScriptMode(env) === "llm_test_bridge" || recordIsTestBridge)) {
    return { generate: true, servedBy: "test_bridge" };
  }
  // LS1.4: Verify a signed, non-stale studio certification record with
  // matching prompt SHA, independent model roles, WS9 calibration & LS5 gate.
  if (record && !recordIsTestBridge) {
    const verdict = verifySignedStudioCertification(record, env, options?.now ?? new Date());
    if (verdict.ok) {
      return { generate: true, servedBy: "certified" };
    }
    return { generate: false, reason: "studio_prompt_not_certified", detail: verdict.detail };
  }
  return { generate: false, reason: "studio_prompt_not_certified", detail: "certification_missing" };
}

/** The serving gate for a FRESH studio generation (C10 + Prompt T0). Null = generate. */
export function studioServingRefusal(
  decision: LessonServingDecision,
  env: EnvSource = process.env as EnvSource,
  options?: LessonStudioCertificationOptions,
): LessonStudioRefusal | null {
  if (decision.state === "paused") return { code: "lesson_generation_paused", reason: "generation_paused" };
  // There is no authored equivalent of a generated studio lesson: an authored_only deployment has nothing to serve.
  if (decision.state === "authored_only") return { code: "lesson_generation_unavailable", reason: "authored_only_no_studio_equivalent" };
  if (decision.state === "llm_test_bridge" && !isTestBridgeTenant(options?.tenantId, env)) {
    return { code: "lesson_generation_unavailable", reason: "authored_only_no_studio_equivalent" };
  }
  const cert = lessonStudioCertification(env, options);
  if (!cert.generate) return { code: "lesson_generation_unavailable", reason: cert.reason };
  return null;
}

export function studioServingReceipt(input: {
  decision: LessonServingDecision;
  tenantId: string;
  tutorSlug: string;
  served?: { promptVersion: string | null; generationId: string };
  refusal?: { code: string; reason: string };
}): LessonServingDecisionReceipt {
  return buildLessonServingDecisionReceipt({
    decision: input.decision,
    tenantId: input.tenantId,
    start: { mode: "lesson", tutorSlug: input.tutorSlug },
    ...(input.served
      ? {
          served: {
            contentSource: "generated",
            fallbackReason: null,
            promptVersion: input.served.promptVersion,
            modelPolicyVersion: null,
            generatedScriptId: null,
            template: { id: "aivo.lesson.v1", version: input.served.generationId },
          },
        }
      : {}),
    ...(input.refusal ? { refusal: input.refusal } : {}),
  });
}

/* --------------------------- Per-request context -------------------------- */

export interface StudioAiCall {
  attempt: number;
  httpStatus: number;
  outcome: string;
  /** ai-svc's precise repair issue codes and rule names: content-free. */
  issues: string[];
  rules: string[];
  modelVersion: string | null;
  providerRequestId: string | null;
  receiptId: string | null;
  promptVersion: string | null;
}

export interface StudioGenerationContext {
  db: any;
  assignment: StudioAssignmentRow;
  resolved: ResolvedStudioPlan;
  decision: LessonServingDecision;
  calls: StudioAiCall[];
  accepted: LessonStudioBlock | null;
  acceptedServing?: GenerationServing | null;
  reviews: Array<{ receipt: string; decision: "accepted" | "rejected"; coverage: StudioSiblingCoverage["coverage"] }>;
  /** Set by publishOnce: the lesson session that holds the learner's work. */
  lessonSessionId: string | null;
  /** CC6: the class source this generation was grounded in (null: grounding off, a reopen, or no curriculum objective). */
  classGrounding?: StudioClassGrounding | null;
  /** The generation row is new (this flight won), as opposed to an earlier winner. */
  published: boolean;
  /**
   * Generated-lesson reserve. `capture`: the reserve filler's flight — the
   * accepted candidate is captured here instead of published. `served`: the
   * publication of a claimed reserve lesson (its session records the origin).
   */
  reserve?: {
    capture?: { stored: StoredGeneratedLesson; provenance: Record<string, unknown> } | null;
    served?: { itemId: string; createdAt: Date; contentHash: string };
  };
}

/* ------------------------------ Definitions ------------------------------- */

/** The registered constructed-response definition the rubric names, when one is registered. */
export function rubricDefinition(rubric: StudioRubric): ConstructedResponseDefinition | null {
  if (!rubric.definition) return null;
  return constructedDefinitionFor(rubric.definition);
}

function definitionValues(definition: ConstructedResponseDefinition | null): StudioReviewInput["definitionValues"] {
  if (!definition) return null;
  return definition.criteria.flatMap((criterion) =>
    criterion.check.kind === "number" ? criterion.check.accept.map((target) => ({ value: target.value, units: target.units ?? [] })) : [],
  );
}

/* ---------------------------------- Ports --------------------------------- */

const studioContext = new AsyncLocalStorage<StudioGenerationContext>();
const requireContext = (): StudioGenerationContext => {
  const ctx = studioContext.getStore();
  if (!ctx) throw new Error("lesson studio port called outside a request");
  return ctx;
};

/** The BCP-47 instruction language; a name with no code stays English, as before. */
function instructionLanguageOf(language: string): string {
  const code = studioLocaleCode(language);
  return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(code) ? code : "en";
}

const LANGUAGE_CODE: Record<string, string> = { spanish: "es", español: "es", french: "fr", english: "en" };

function curriculumContextFor(ctx: StudioGenerationContext): Record<string, unknown> {
  const objective = ctx.assignment.objective as StudioObjective;
  const facts = ctx.resolved.presentation;
  return {
    curriculumSource: "lesson_studio_assignment",
    objectives: [{ id: objective.id, text: objective.text, standardCodes: objective.standardCodes ?? [] }],
    standards: objective.standardCodes ?? [],
    gradeTarget: ctx.resolved.server.targetGrade,
    targetSkill: objective.graphSkillId ? { id: objective.graphSkillId } : null,
    accessConstraints: {
      readingDemand: facts.access.readingDemand,
      languageComplexity: facts.access.languageComplexity,
      responseModes: facts.presentation.inputModes,
      audioSupport: facts.access.audioSupport,
      visualSupport: facts.access.visualSupport,
      choiceCount: facts.access.choiceCount,
      stepSize: facts.access.stepSize,
      hintPolicy: facts.access.hintPolicy,
    },
    instructionLanguage: instructionLanguageOf(ctx.resolved.context.language),
    ...(ctx.resolved.server.learnerHistory ? { learner_history: learnerHistoryWire(ctx.resolved.server.learnerHistory) } : {}),
    // CC6: the Lesson Shell's unit, class-objective and class-source blocks.
    ...studioClassGroundingContext(ctx.classGrounding ?? null),
  };
}

function aiCallOf(attempt: number, httpStatus: number, studio: LessonStudioBlock | null, fallbackOutcome: string): StudioAiCall {
  return {
    attempt,
    httpStatus,
    outcome: studio?.outcome ?? fallbackOutcome,
    issues: studio?.issues ?? [],
    rules: (studio?.violations ?? []).map((v) => v.rule),
    modelVersion: studio?.modelVersion ?? null,
    providerRequestId: studio?.providerRequestId ?? null,
    receiptId: studio?.receiptId ?? null,
    promptVersion: studio?.promptVersion ?? null,
  };
}

const invokePort: GenerationPorts["invoke"] = async (messages: GenerationMessages, signal: AbortSignal) => {
  const ctx = requireContext();
  const kitRequest = JSON.parse(messages.user) as { context: Record<string, unknown>; repair?: { issues: string[] } };
  // S13: the approved functioning level rides on the request itself, never
  // only as a support line the 18-line cap can drop. The user message digest
  // is of the bytes actually sent.
  const studioRequest = { ...kitRequest, context: { ...kitRequest.context, functioningLevel: ctx.resolved.server.functioningLevel } };
  const user = JSON.stringify(studioRequest);
  const attempt = ctx.calls.length + 1;
  const language = ctx.resolved.context.language.toLowerCase();
  const turn = await generateLessonStudioTurn({
    subject: ctx.resolved.plan.subject,
    topic: (ctx.assignment.objective as StudioObjective).text.slice(0, 200),
    gradeTarget: ctx.resolved.server.targetGrade,
    deliveryLevel: ctx.resolved.server.deliveryLevel,
    functioningLevel: ctx.resolved.server.functioningLevel,
    brainContext: {},
    curriculumContext: curriculumContextFor(ctx),
    ...(LANGUAGE_CODE[language] && LANGUAGE_CODE[language] !== "en" ? { responseLanguage: LANGUAGE_CODE[language] } : {}),
    // CC7: the context already carries ai-svc's exclusion line, so the digests hold.
    ...(ctx.resolved.supportContext ? { supportContext: ctx.resolved.supportContext } : {}),
    studioRequest,
    studioMessageDigests: { system_sha256: sha256(messages.system), user_sha256: sha256(user) },
    signal,
  });
  if (turn.status === "accepted") {
    ctx.calls.push(aiCallOf(attempt, 200, turn.studio, "accepted"));
    ctx.accepted = turn.studio;
    ctx.acceptedServing = turn.serving;
    return {
      json: turn.content,
      modelVersion: turn.studio.modelVersion ?? turn.studio.model ?? "",
      providerRequestId: turn.studio.providerRequestId ?? turn.studio.receiptId ?? "",
    };
  }
  if (turn.status === "repairable") {
    ctx.calls.push(aiCallOf(attempt, turn.httpStatus, turn.studio, "repairable"));
    // LS-2 mapping: an unparseable reply is `invalid_json`; any other mismatch is an invalid payload.
    const json = turn.studio.issues.includes("invalid_json") ? "" : "{}";
    return {
      json,
      modelVersion: turn.studio.modelVersion ?? turn.studio.model ?? "unreported",
      providerRequestId: turn.studio.providerRequestId ?? turn.studio.receiptId ?? "unreported",
    };
  }
  ctx.calls.push(aiCallOf(attempt, turn.httpStatus, turn.studio, turn.code ?? "stopped"));
  throw new Error("lesson studio generation stopped");
};

async function siblingCoverages(db: any, ctx: StudioGenerationContext): Promise<StudioSiblingCoverage[]> {
  const family = scopeFamilyOf(ctx.assignment);
  const rows = await db
    .select({ provenance: lessonStudioGenerations.provenance, scope: lessonStudioGenerations.scope })
    .from(lessonStudioGenerations)
    .where(and(eq(lessonStudioGenerations.tenantId, ctx.assignment.tenantId), eq(lessonStudioGenerations.scopeFamily, family)))
    .limit(16);
  const own = studioScopeOf(ctx.resolved.plan.request);
  return rows
    .filter((row: { scope: string }) => row.scope !== own)
    .flatMap((row: { provenance: unknown }) => {
      const coverage = (row.provenance as { coverage?: StudioSiblingCoverage["coverage"] } | null)?.coverage;
      return coverage ? [{ coverage }] : [];
    });
}

const reviewPort: GenerationPorts["review"] = async (plan: TrustedLessonPlan, lesson: GeneratedLesson, signal: AbortSignal, publicContext?: Readonly<PublicLessonContext>) => {
  const ctx = requireContext();
  const rubric = ctx.assignment.rubric as StudioRubric;
  const planRecord = ctx.assignment.plan as StudioPlanRecord;
  const input: StudioReviewInput = {
    plan,
    lesson,
    publicContext,
    criteria: rubric.criteria,
    hostKey: (ctx.assignment.scoring as StudioHostKey | null) ?? null,
    definitionValues: definitionValues(rubricDefinition(rubric)),
    goalStatements: ctx.resolved.goalStatements,
    siblings: await siblingCoverages(ctx.db, ctx),
    practiceStepIndexes: planRecord.practiceStepIndexes ?? [],
    ...(ctx.classGrounding ? { classSourcePassages: studioGroundingPassages(ctx.classGrounding) } : {}),
  };
  const policy = reviewStudioLesson(input);
  // LS4: a generated lesson whose working steps are under 40% production is refused.
  const participation = studioParticipationCheck(lesson);
  const checks: StudioReviewCheck[] = [...policy.checks, participation];
  let decision = participation.outcome === "failed" ? "rejected" : policy.decision;
  let reviewer: string = LESSON_STUDIO_AUTOMATED_REVIEWER;
  const second = lessonStudioSecondReviewer();
  if (decision === "accepted" && second) {
    const verdict = await second.review(input, signal);
    checks.push({ id: "second_review", outcome: verdict.accepted ? "passed" : "failed", ...(verdict.code ? { code: verdict.code } : {}) });
    if (!verdict.accepted) decision = "rejected";
    reviewer = `${LESSON_STUDIO_AUTOMATED_REVIEWER}+${second.reviewer}`;
  }
  const receipt = `lsrv_${randomBytes(16).toString("hex")}`;
  await ctx.db.insert(lessonStudioReviews).values({
    tenantId: ctx.assignment.tenantId,
    learnerId: ctx.assignment.learnerId,
    assignmentRowId: ctx.assignment.id,
    receipt,
    reviewer,
    policyVersion: LESSON_STUDIO_REVIEW_POLICY_VERSION,
    decision,
    checks: { checks, notJudged: LESSON_STUDIO_REVIEW_NOT_JUDGED },
    contentSha256: sha256(canonicalJson(lesson)),
  });
  ctx.reviews.push({ receipt, decision, coverage: policy.coverage });
  return decision === "accepted" ? { accepted: true as const, receipt } : { accepted: false as const };
};

const lookupPort: GenerationPorts["lookup"] = async (scope: string) => {
  const ctx = requireContext();
  const [row] = await ctx.db
    .select({ record: lessonStudioGenerations.record })
    .from(lessonStudioGenerations)
    .where(and(eq(lessonStudioGenerations.scope, scope), eq(lessonStudioGenerations.tenantId, ctx.assignment.tenantId)))
    .limit(1);
  return (row?.record as StoredGeneratedLesson | undefined) ?? null;
};

export function scopeFamilyOf(assignment: StudioAssignmentRow): string {
  return studioScopeFamily({
    tenantId: assignment.tenantId,
    assignmentId: assignment.assignmentId,
    objective: assignment.objective as StudioObjective,
    rubric: assignment.rubric as StudioRubric,
  });
}

/** The format marker and studio state of a lesson session that holds aivo.lesson.v1 work. */
export interface StudioSessionData {
  format: typeof LESSON_STUDIO_FORMAT;
  studio: {
    version: 1;
    assignmentRowId: string;
    generationId: string;
    /** The immutable generation winner's served level. Absent on older sessions. */
    overviewLevel?: OverviewLevelInput;
    contentLocale?: string;
    stepOccurrences: string[];
    cursor: { stepIndex: number; complete: boolean };
    /** Per step occurrence: the learner-work/v1 ledger of the step (revision, digests, receipts, attempts). */
    steps: Record<string, unknown>;
    updatedAt: string;
    completedAt: string | null;
    /** CC4: what the completion established, written with the COMPLETED claim (read by the reconciler). */
    completion?: StudioCompletionRecord;
  };
}

/** The content-free provenance a published generation row carries (also captured with a reserve lesson). */
function studioProvenanceOf(ctx: StudioGenerationContext, candidate: StoredGeneratedLesson): Record<string, unknown> {
  const { assignment, resolved } = ctx;
  const planRecord = assignment.plan as StudioPlanRecord;
  const tools = candidate.lesson.steps.map((step) => step.tool);
  const evidence = stepEvidenceCeilings(planRecord, tools);
  const accepted = ctx.accepted;
  const review = ctx.reviews.find((r) => r.receipt === candidate.reviewReceipt) ?? null;
  const overviewLevel = overviewLevelForLessonCell({
    deliveryLevel: resolved.server.deliveryLevel,
    readingDemand: resolved.presentation.access.readingDemand,
  });
  const mode = ctx.decision.generationMode;
  const serving = ctx.acceptedServing;
  const eligibleOverviewWriter = (mode === "llm_required" || mode === "llm_preferred") &&
    serving?.mode === "aivo_self_hosted" && /^sha256:[0-9a-f]{64}$/.test(serving.artifactDigest ?? "") &&
    Boolean(serving.deploymentId && serving.receiptId) &&
    (serving.servingStage === "canary" || serving.servingStage === "production") &&
    !resolved.iepInForce && resolved.goalStatements.length === 0 && !ctx.classGrounding;
  return {
    format: LESSON_STUDIO_FORMAT,
    calls: ctx.calls,
    ai: accepted
      ? {
          promptVersion: accepted.promptVersion,
          systemSha256: accepted.systemSha256,
          systemPromptSha256: accepted.systemPromptSha256,
          schemaVersion: accepted.schemaVersion,
          schemaSha256: accepted.schemaSha256,
          canonicalContentSha256: accepted.canonicalContentSha256,
          modelVersionSource: accepted.modelVersionSource,
          providerRequestIdSource: accepted.providerRequestIdSource,
          reconciled: accepted.reconciled,
        }
      : null,
    review: { policyVersion: LESSON_STUDIO_REVIEW_POLICY_VERSION, reviewer: LESSON_STUDIO_AUTOMATED_REVIEWER, receipts: ctx.reviews.map((r) => ({ receipt: r.receipt, decision: r.decision })) },
    coverage: review?.coverage ?? null,
    evidence,
    planAssets: resolved.plan.assets ?? {},
    profileRevision: resolved.plan.request.profileRevision,
    learnerContextFingerprint: resolved.server.learnerContextFingerprint,
    contentLocale: studioLocaleCode(resolved.context.language),
    ...(overviewLevel ? { overviewLevel } : {}),
    ...(eligibleOverviewWriter ? { overviewWriterMode: mode } : {}),
    ...(ctx.classGrounding ? { classGrounding: studioClassGroundingProvenance(ctx.classGrounding) } : {}),
  };
}

const publishPort: GenerationPorts["publishOnce"] = async (scope: string, candidate: StoredGeneratedLesson) => {
  const ctx = requireContext();
  if (ctx.reserve?.capture !== undefined) {
    // The reserve filler: the same generator, gates and review, captured
    // instead of published (no generation row, no assignment binding, no session).
    ctx.reserve.capture = { stored: candidate, provenance: studioProvenanceOf(ctx, candidate) };
    return candidate;
  }
  const { assignment } = ctx;
  const accepted = ctx.accepted;
  const provenance = studioProvenanceOf(ctx, candidate);
  const published = await ctx.db.transaction(async (tx: any) => {
    const inserted = await tx
      .insert(lessonStudioGenerations)
      .values({
        tenantId: assignment.tenantId,
        learnerId: assignment.learnerId,
        assignmentRowId: assignment.id,
        scope,
        scopeFamily: scopeFamilyOf(assignment),
        generationId: candidate.generationId,
        record: candidate,
        promptSha256: candidate.promptSha256,
        contentSha256: candidate.contentSha256,
        schemaVersion: candidate.schemaVersion,
        modelVersion: candidate.modelVersion,
        providerRequestId: candidate.providerRequestId,
        reviewReceipt: candidate.reviewReceipt,
        repairCount: Math.max(0, ctx.calls.length - 1),
        servingReceiptId: accepted?.receiptId ?? null,
        provenance,
      })
      .onConflictDoNothing({ target: lessonStudioGenerations.scope })
      .returning();
    const [winner] = inserted.length
      ? inserted
      : await tx.select().from(lessonStudioGenerations).where(eq(lessonStudioGenerations.scope, scope)).limit(1);
    if (!winner) throw new Error("publication lost its row");
    ctx.published = inserted.length > 0;
    await bindAssignmentToGeneration(tx, ctx, winner);
    return winner.record as StoredGeneratedLesson;
  });
  if (ctx.published) queuePublishedStudioOverview(ctx.db, { tenantId: assignment.tenantId, tutorSlug: assignment.tutorSlug, stored: published, provenance });
  return published;
};

/**
 * In the publication transaction: the assignment names the winning
 * generation and its profile pin, a superseded one moves to the history, and
 * the lesson session that holds the learner's work exists. Idempotent: a
 * loser of the race finds the winner already bound and changes nothing.
 */
async function bindAssignmentToGeneration(tx: any, ctx: StudioGenerationContext, winner: typeof lessonStudioGenerations.$inferSelect): Promise<void> {
  const [current] = await tx.select().from(lessonStudioAssignments).where(eq(lessonStudioAssignments.id, ctx.assignment.id)).for("update");
  if (!current) throw new Error("assignment vanished");
  if (current.authorizedGenerationId === winner.generationId && current.lessonSessionId) {
    ctx.lessonSessionId = current.lessonSessionId;
    return;
  }
  const record = winner.record as StoredGeneratedLesson;
  const planRecord = current.plan as StudioPlanRecord;
  const objective = current.objective as StudioObjective;
  const tutorSku = TUTOR_KEY_TO_SKU[current.tutorSlug as TutorKey] ?? current.tutorSlug;
  const accepted = ctx.accepted;
  // CC4 (I1): the curriculum objective the assignment was made for, so the
  // teacher's objective coverage counts the Studio lesson (null: not a curriculum objective).
  const curriculum = await studioCurriculumColumns(tx, { tenantId: current.tenantId, learnerId: current.learnerId, objective });
  const provenance = winner.provenance as { overviewLevel?: unknown; contentLocale?: string } | null;
  const overviewLevel = readStoredOverviewLevel(provenance?.overviewLevel);
  const sessionData: StudioSessionData = {
    format: LESSON_STUDIO_FORMAT,
    studio: {
      version: 1,
      assignmentRowId: current.id,
      generationId: winner.generationId,
      ...(overviewLevel ? { overviewLevel } : {}),
      ...(provenance?.contentLocale ? { contentLocale: provenance.contentLocale } : {}),
      stepOccurrences: ctx.resolved.plan.stepOccurrences.slice(0, record.lesson.steps.length),
      cursor: { stepIndex: 0, complete: false },
      steps: {},
      updatedAt: new Date().toISOString(),
      completedAt: null,
    },
  };
  const [session] = await tx
    .insert(lessonSessions)
    .values({
      tenantId: current.tenantId,
      learnerId: current.learnerId,
      tutorSku,
      subject: planRecord.subject.slice(0, 100),
      status: "CONTENT_READY",
      contentType: "LESSON",
      functioningLevel: ctx.resolved.server.functioningLevel.slice(0, 30),
      deliveryLevel: ctx.resolved.presentation.access.readingDemand.slice(0, 30),
      brainStateId: ctx.resolved.server.brainStateId,
      brainVersion: ctx.resolved.server.brainVersion,
      profileRevisionId: ctx.resolved.server.profileRevisionId,
      contentSource: "generated",
      generationMode: ctx.decision.generationMode,
      contentModel: record.modelVersion.slice(0, 100),
      promptVersion: (accepted?.promptVersion ?? "aivo.lesson.v1").slice(0, 60),
      skillId: (objective.graphSkillId ?? objective.id).slice(0, 128),
      qualityGateResult: {
        format: LESSON_STUDIO_FORMAT,
        generationId: winner.generationId,
        reviewReceipt: record.reviewReceipt,
        // Generated-lesson reserve: the session was opened from a lesson made ahead.
        ...(ctx.reserve?.served
          ? {
              serveState: "reserve",
              servingReceipt: {
                origin: "reserve_generation",
                freshOwnedInference: false,
                reserveItemId: ctx.reserve.served.itemId,
                generationId: winner.generationId,
                contentHash: ctx.reserve.served.contentHash,
                contentGeneratedAt: ctx.reserve.served.createdAt.toISOString(),
              },
            }
          : {}),
        lessonServingDecision: studioServingReceipt({
          decision: ctx.decision,
          tenantId: current.tenantId,
          tutorSlug: current.tutorSlug,
          served: { promptVersion: accepted?.promptVersion ?? null, generationId: winner.generationId },
        }),
      },
      contentGeneratedAt: ctx.reserve?.served?.createdAt ?? new Date(),
      contentHash: `sha256:${record.contentSha256}`,
      sessionData,
      taskOccurrenceId: current.taskOccurrenceId,
      assignmentId: current.assignmentId,
      ...(curriculum ?? {}),
    })
    .returning({ id: lessonSessions.id });
  const superseded = Array.isArray(current.supersededGenerations) ? [...(current.supersededGenerations as unknown[])] : [];
  if (current.authorizedGenerationId && current.authorizedGenerationId !== winner.generationId) {
    superseded.push({ generationId: current.authorizedGenerationId, approvalVersion: current.approvalVersion, lessonSessionId: current.lessonSessionId, supersededAt: new Date().toISOString() });
  }
  await tx
    .update(lessonStudioAssignments)
    .set({
      authorizedGenerationId: winner.generationId,
      profileRevisionPin: ctx.resolved.plan.request.profileRevision,
      lessonSessionId: session.id,
      supersededGenerations: superseded,
      updatedAt: new Date(),
    })
    .where(eq(lessonStudioAssignments.id, current.id));
  ctx.lessonSessionId = session.id;
}

const newGenerationIdPort: GenerationPorts["newGenerationId"] = () => `lsg_${randomBytes(16).toString("hex")}`;

/** Canonical JSON (sorted keys, no undefined): the runtime's `canonical`, which it does not export. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/* ------------------------------ The service ------------------------------- */

export interface StudioGenerationResult {
  compiled: CompiledLesson;
  stored: StoredGeneratedLesson;
  evidence: StudioEvidenceCeiling[];
  lessonSessionId: string | null;
  overviewLevel: OverviewLevelInput | null;
  contentLocale: string | null;
  published: boolean;
  calls: StudioAiCall[];
}

/**
 * One generator per process (the runtime's in-process coalescing is per
 * instance). A test that simulates two workers creates two.
 */
export function createLessonStudioGenerationService() {
  const generate = createLessonGenerator({
    lookup: lookupPort,
    publishOnce: publishPort,
    invoke: invokePort,
    review: reviewPort,
    newGenerationId: newGenerationIdPort,
  });

  async function run(input: { db: any; assignment: StudioAssignmentRow; resolved: ResolvedStudioPlan; decision?: LessonServingDecision; signal?: AbortSignal }): Promise<StudioGenerationResult> {
    // CC6: the class source joins the model context (a reopen fetches nothing).
    const grounded = await groundStudioResolution(input.db, input.assignment, input.resolved);
    const ctx: StudioGenerationContext = {
      db: input.db,
      assignment: input.assignment,
      resolved: grounded.resolved,
      decision: input.decision ?? lessonServingDecision(),
      calls: [],
      accepted: null,
      reviews: [],
      lessonSessionId: input.assignment.lessonSessionId ?? null,
      published: false,
      classGrounding: grounded.grounding,
    };
    const compiled = await studioContext.run(ctx, () => generate(grounded.resolved.plan, grounded.resolved.context as ModelLessonContext, input.signal));
    const [row] = await input.db
      .select({ record: lessonStudioGenerations.record, provenance: lessonStudioGenerations.provenance })
      .from(lessonStudioGenerations)
      .where(eq(lessonStudioGenerations.generationId, compiled.generationId))
      .limit(1);
    const stored = row?.record as StoredGeneratedLesson;
    const evidence = ((row?.provenance as { evidence?: StudioEvidenceCeiling[] } | null)?.evidence ??
      stepEvidenceCeilings(input.assignment.plan as StudioPlanRecord, compiled.steps.map((s) => s.studio.tool))) as StudioEvidenceCeiling[];
    const provenance = row?.provenance as { overviewLevel?: unknown; contentLocale?: string } | null;
    const overviewLevel = readStoredOverviewLevel(provenance?.overviewLevel);
    let lessonSessionId = ctx.lessonSessionId;
    if (!lessonSessionId || !ctx.published) {
      const [current] = await input.db.select({ lessonSessionId: lessonStudioAssignments.lessonSessionId }).from(lessonStudioAssignments).where(eq(lessonStudioAssignments.id, input.assignment.id)).limit(1);
      lessonSessionId = current?.lessonSessionId ?? lessonSessionId;
    }
    return { compiled, stored, evidence, lessonSessionId, overviewLevel, contentLocale: provenance?.contentLocale ?? null, published: ctx.published, calls: ctx.calls };
  }

  return { run };
}

/* ------------------------- Generated-lesson reserve ------------------------ */

/**
 * The reserve filler's studio generator: the SAME runtime, invoke and review
 * ports as a fresh serve, with a lookup that finds nothing and a publish that
 * captures the accepted candidate (and the provenance its row would carry)
 * instead of publishing it. A rejected candidate captures nothing.
 */
export function createLessonStudioReserveGenerator() {
  const generate = createLessonGenerator({
    lookup: async () => null,
    publishOnce: publishPort,
    invoke: invokePort,
    review: reviewPort,
    newGenerationId: newGenerationIdPort,
  });
  return async function run(input: { db: any; assignment: StudioAssignmentRow; resolved: ResolvedStudioPlan; decision?: LessonServingDecision; signal?: AbortSignal }): Promise<{ stored: StoredGeneratedLesson; provenance: Record<string, unknown>; calls: StudioAiCall[] } | null> {
    // CC6: grounded as a fresh serve would be; the filler only picks occurrences with no generation.
    const grounded = await groundStudioResolution(input.db, input.assignment, input.resolved, { reopenCheck: false });
    const ctx: StudioGenerationContext = {
      db: input.db,
      assignment: input.assignment,
      resolved: grounded.resolved,
      decision: input.decision ?? lessonServingDecision(),
      calls: [],
      accepted: null,
      reviews: [],
      lessonSessionId: null,
      published: false,
      reserve: { capture: null },
      classGrounding: grounded.grounding,
    };
    await studioContext.run(ctx, () => generate(grounded.resolved.plan, grounded.resolved.context as ModelLessonContext, input.signal));
    const captured = ctx.reserve?.capture ?? null;
    return captured ? { ...captured, calls: ctx.calls } : null;
  };
}

/**
 * Publish a CLAIMED reserve lesson for its own assignment occurrence: the
 * insert-if-absent on the unique scope and the assignment binding (with the
 * lesson session that holds the learner's work) in one transaction, exactly
 * as a fresh publication. A fresh generation that won the scope first wins;
 * the caller then reopens whatever generation the scope holds.
 */
export async function publishStudioReserve(input: {
  db: any;
  assignment: StudioAssignmentRow;
  resolved: ResolvedStudioPlan;
  decision: LessonServingDecision;
  stored: StoredGeneratedLesson;
  provenance: Record<string, unknown>;
  reserve: { itemId: string; createdAt: Date; contentHash: string };
}): Promise<{ generationId: string; lessonSessionId: string | null; published: boolean; row: typeof lessonStudioGenerations.$inferSelect }> {
  const ai = (input.provenance as { ai?: { promptVersion?: string | null } | null }).ai ?? null;
  const ctx: StudioGenerationContext = {
    db: input.db,
    assignment: input.assignment,
    resolved: input.resolved,
    decision: input.decision,
    calls: [],
    accepted: ai ? ({ promptVersion: ai.promptVersion ?? null } as unknown as LessonStudioBlock) : null,
    reviews: [],
    lessonSessionId: input.assignment.lessonSessionId ?? null,
    published: false,
    reserve: { served: input.reserve },
  };
  const scope = input.stored.scope;
  const candidate = input.stored;
  return input.db.transaction(async (tx: any) => {
    const inserted = await tx
      .insert(lessonStudioGenerations)
      .values({
        tenantId: input.assignment.tenantId,
        learnerId: input.assignment.learnerId,
        assignmentRowId: input.assignment.id,
        scope,
        scopeFamily: scopeFamilyOf(input.assignment),
        generationId: candidate.generationId,
        record: candidate,
        promptSha256: candidate.promptSha256,
        contentSha256: candidate.contentSha256,
        schemaVersion: candidate.schemaVersion,
        modelVersion: candidate.modelVersion,
        providerRequestId: candidate.providerRequestId,
        reviewReceipt: candidate.reviewReceipt,
        repairCount: Math.max(0, (((input.provenance as { calls?: unknown[] }).calls ?? []).length) - 1),
        servingReceiptId: null,
        provenance: { ...input.provenance, reserve: { itemId: input.reserve.itemId, generatedAt: input.reserve.createdAt.toISOString() } },
      })
      .onConflictDoNothing({ target: lessonStudioGenerations.scope })
      .returning();
    const [winner] = inserted.length
      ? inserted
      : await tx.select().from(lessonStudioGenerations).where(eq(lessonStudioGenerations.scope, scope)).limit(1);
    if (!winner) throw new Error("publication lost its row");
    ctx.published = inserted.length > 0;
    if (!ctx.published) ctx.reserve = {};
    await bindAssignmentToGeneration(tx, ctx, winner);
    return { generationId: winner.generationId, lessonSessionId: ctx.lessonSessionId, published: ctx.published, row: winner };
  });
}

let defaultService: ReturnType<typeof createLessonStudioGenerationService> | null = null;
export function lessonStudioGenerationService(): ReturnType<typeof createLessonStudioGenerationService> {
  defaultService ??= createLessonStudioGenerationService();
  return defaultService;
}

/** Lock-free count, for tests and the staging case: how many generation rows a scope family holds. */
export async function generationRowsForAssignment(db: any, assignmentRowId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(lessonStudioGenerations).where(eq(lessonStudioGenerations.assignmentRowId, assignmentRowId));
  return Number(row?.n ?? 0);
}
