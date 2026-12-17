import type { LearnerHistoryForGeneration } from "@aivo/aivo-intelligence-contracts";
import { generationTopicFor, usesContractTopic } from "./lesson-generation-topic.js";
import { servedObjectiveContextOf } from "./served-objective-context.js";
import { learnerHistoryWire } from "./lesson-learner-history.js";
/**
 * Generated leveled lesson scripts (Phase 2, G1 → ADR 0014 Decision 6) —
 * the heart of the promise.
 *
 * The deterministic planner picks curriculum target, skill, grade target,
 * delivery level and access plan; this service asks ai-svc for a complete
 * shell script inside that plan. A result must survive three independent
 * gates before a learner ever sees it:
 *
 *   1. ai-svc's quality gates (safety, PII, real Flesch-Kincaid readability
 *      against the delivery level, with one corrective regeneration);
 *   2. realization of the model's content into its generated-activity/v1
 *      templates (the cell's activity plan names the template of every
 *      slot; the realizer compiles the carrier step and its work contract
 *      and invents nothing), then strict schema validation against
 *      @aivo/lesson-shell `lessonSchema` (welcome-first, reflect stage,
 *      scored steps — anything malformed is discarded, never patched);
 *   3. the cache row's `status`/`retired_at` — operators/reviewers retire a
 *      script with a DB update, no deploy.
 *
 * HONESTY CONTRACT (Decision 6): resolveLeveledTemplate never returns a
 * bare null. Every failure is a TYPED outcome with a machine reason; the
 * caller decides — per AIVO_LESSON_SCRIPT_MODE — whether that reason becomes
 * an authored_fallback serve (persisted + evented, never silent) or an
 * explicit 503 "preparing" state.
 *
 * Scripts are cached per CELL, keyed by
 * (tutorSlug, skillCode, gradeTarget, deliveryLevel, readingDemand,
 *  accessPlanClass, locale, promptVersion, modelPolicyVersion,
 *  status='active') — cross-learner by design; the key may NEVER contain
 * learner ids/PII. readingDemand (four-area Discovery P04) keeps a cell
 * written at a higher reading demand from being re-served to a learner with
 * a lower reading access at the same delivery band. Bumping
 * LESSON_PROMPT_VERSION or MODEL_POLICY_VERSION naturally invalidates cells.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { generatedLessonScripts } from "@aivo/db";
import { isRealizedLesson, lessonSchema, realizeGeneratedLesson, type LessonActivityPlan, type LessonTemplate } from "@aivo/lesson-shell";
import { canonicalSubjectKey } from "@aivo/scoring";
import { sha256Hex, stableStringify, teacherMaterialKeyPart, teacherMaterialWire, type SupportContextWire, type TeacherMaterialExcerpt } from "@aivo/aivo-intelligence-contracts";
import { supportContextDigest } from "./support-context.js";
import type { AccessPlan, LessonInstructionContract } from "@aivo/pedagogy";
import { generateLessonContent, type GenerationServing } from "./content-generator.js";
import { learningRouteLog } from "../lib/route-log.js";
import {
  recordLessonGenerationFailure,
  recordLessonGenerationLatency,
} from "../lib/metrics.js";
import { lessonScriptMode } from "./lesson-script-mode.js";
import { decideServingLocale, lessonSubjectsFor } from "./instructional-locale.js";
import { LESSON_PROMPT_VERSION, LESSON_SCHEMA_VERSION, MODEL_POLICY_VERSION, lessonPromptVersionFor } from "./lesson-script-versions.js";
import {
  GROUNDING_GATES_VERSION,
  extractCitedSourceChunks,
  extractModelDeclaredTarget,
  runGroundingGates,
  type PinnedSourceChunk,
} from "./grounding-gates.js";
import { buildGroundingReceipt, type GroundingReceipt } from "./grounding-receipt.js";
import { activityPlanDigest, activityPlanForCell, activityPlanSummary, type ActivityPlanSummary } from "./generated-activity.js";
import { learnerContextKeyPart, type GenerationLearnerContext } from "./generation-learner-context.js";
import type { GenerationSourceMaterial } from "./concepts/grounding.js";

export { LESSON_PROMPT_VERSION, MODEL_POLICY_VERSION };

/**
 * Back-compat view of the kill switch + mode: true iff the effective mode
 * allows generation at all. Prefer lessonScriptMode() at new call sites.
 */
export function generatedLessonsEnabled(): boolean {
  return lessonScriptMode() !== "authored_only";
}

/**
 * Access-plan CLASS for the cache key — a coarse presentation bucket, never
 * a learner identity. Derived purely from the resolved AccessPlan shape:
 *
 *   aac_first       — the learner responds through AAC or an equivalent
 *                     assisted mode; scripts must lead with symbol-friendly,
 *                     choice-first interactions.
 *   reduced_choices — heavily constrained choice sets / micro-stepped
 *                     pacing; scripts must keep ≤2 options per step.
 *   standard        — everything else.
 */
export type AccessPlanClass = "standard" | "reduced_choices" | "aac_first";

const AAC_FIRST_RESPONSE_MODES: ReadonlySet<string> = new Set([
  "aac",
  "partner_assisted",
  "eye_gaze",
  "switch",
]);

export function classifyAccessPlan(plan: Pick<AccessPlan, "responseMode" | "choiceCount" | "stepSize">): AccessPlanClass {
  if (AAC_FIRST_RESPONSE_MODES.has(plan.responseMode)) return "aac_first";
  if (plan.choiceCount <= 2 || plan.stepSize === "micro") return "reduced_choices";
  return "standard";
}

export interface LeveledCell {
  /** Negotiated renderer support, bound to the plan's grounding digest. */
  accessibleActions?: true;
  /** D7-B3/B4/B7: Resolved experience version for this prepare cell ("v1" default). */
  experienceVersion?: "v1" | "v2";
  tutorSlug: string;
  subject: string;
  skillCode: string;
  /** Topic anchor for generation (the authored template's title works well). */
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  functioningLevel: string;
  difficultyBand: LessonTemplate["difficultyBand"];
  /** BCP-47-ish language tag of the script text (generation is en-only today). */
  locale: string;
  /** Access-plan CLASS (classifyAccessPlan) — never a learner id. */
  accessPlanClass: AccessPlanClass;
  /** Published curriculum version the objectives are grounded in, when any. */
  curriculumVersionRef?: string | null;
  /**
   * Curriculum-svc's own version+digest pin (Workstream 8, point 4) — see
   * curriculum-version-client.ts. Distinct from `curriculumVersionRef`
   * above (a standard-code-derived stopgap set by the caller today):
   * this, when present, is the REAL curriculum-svc snapshot binding the
   * GroundingReceipt cites as `curriculumVersionId`/`curriculumSource`.
   */
  curriculumVersionId?: string | null;
  /**
   * Curriculum source chunks the request pinned for this generation, with
   * their content digests — the source-integrity gate verifies every
   * citation the served artifact makes against exactly this list. Empty
   * (the default) when no chunk-level curriculum retrieval was bound to
   * this request, which is honestly the case for every caller today (see
   * grounding-gates.ts `runSourceIntegrityGate`).
   */
  pinnedSources?: PinnedSourceChunk[];
  /**
   * CR-E: reviewed source material forwarded to the generator as quoted
   * data, each line under one of the pinned sources above. Set for a concept
   * request under `llm_required`, where the concept bundle's reviewed
   * content grounds a generated lesson instead of being served as the
   * lesson (concepts/grounding.ts). Reviewed AIVO content, never learner
   * data. Its digest is part of the cache key.
   */
  sourceMaterials?: GenerationSourceMaterial[];
  /**
   * CC6: the teacher's uploaded material for the unit and objective this
   * lesson teaches (services/teacher-material.ts), already capped. Sent to
   * ai-svc as `curriculum_context.teacher_material`; the excerpts' content
   * hashes are part of the grounding key. Absent for every other lesson.
   */
  teacherMaterial?: TeacherMaterialExcerpt[];
  /**
   * The access plan's reading-demand band for this cell, when known — the
   * readability gate's comparison target. Optional and additive: omitting
   * it makes the gate honestly report "not-run" rather than guessing.
   */
  readingDemand?: string | null;
  brainContext: Record<string, unknown>;
  currentMastery?: number;
  masteryTrend?: string;
  learnerHistory?: LearnerHistoryForGeneration | null;
  /**
   * Devin mission WS1/WS3 — the LessonInstructionContract built BEFORE
   * content selection. When present it is THE source of the canonical
   * objective/standards/prerequisite plan/access constraints forwarded to
   * ai-svc (R03), and of the grounding key the cache binds to (R04). A
   * cell without it keys on the legacy coordinates plus whatever
   * curriculum pins it carries, and forwards no curriculum context — the
   * prepare route always supplies one for lesson mode.
   */
  instructionContract?: LessonInstructionContract | null;
  /**
   * C9 / CR-E: the de-identified learner context (generation-learner-context/3)
   * the lesson is generated for: response method, reading load, supports,
   * accommodations, a scenario theme, the learner's IEP goal links and the
   * bounded, de-identified statements of the goals relevant to this lesson.
   * It carries no id. It is sent to ai-svc and never logged or stored; its
   * fingerprint is part of the cache key, so a script written for one
   * profile or one set of goals is never read for another.
   * Absent for a program-authored cell (pre-generation, evals).
   */
  learnerContext?: GenerationLearnerContext | null;
  /**
   * CC7: the learner's `support_context` (services/support-context.ts),
   * closed codes only. Sent to ai-svc beside the access plan. Its digest is
   * part of the grounding key, so a change in low stimulation, reading load,
   * content exclusions or any other field never serves a script written for
   * the old block. Absent for a learner without a support profile and for a
   * program-authored cell; such cells keep their keys.
   */
  supportContext?: SupportContextWire | null;
}

/**
 * The exact inputs a cached script was generated FROM — persisted beside the
 * row so a cache hit can be verified against the CURRENT contract instead
 * of re-minting a receipt that implies the cached words were grounded in
 * whatever the current request says (R04).
 */
export interface GenerationInputsRecord {
  groundingKey: string;
  instructionContractVersion: string | null;
  instructionContractDigest: string | null;
  curriculumVersionId: string | null;
  curriculumDigest: string | null;
  objectiveId: string | null;
  objectiveText: string | null;
  standardCodes: string[];
  targetGrade: string;
  deliveryLevel: string;
  readingDemand: string | null;
  languagePair: string | null;
  accessPolicyFingerprint: string | null;
  authorizationScope: string;
  pinnedSources: PinnedSourceChunk[];
  curriculumContextSent: Record<string, unknown> | null;
  promptVersion: string;
  modelPolicyVersion: string;
  schemaVersion: string;
  groundingGatesVersion: string;
  generatedAt: string;
  /**
   * C9: the generated-activity plan the lesson was written and realized
   * under (versions, digest and template tags; no content). Absent on rows
   * written before the template contract.
   */
  activityPlan?: ActivityPlanSummary | null;
  /**
   * C9: sha256 of the learner context the lesson was generated for; null
   * for a program-authored cell. The digest only: the context itself (IEP
   * links, accommodations, interest) is never stored with the script.
   */
  learnerContextFingerprint?: string | null;
}

export interface GeneratedScriptRow {
  id: string;
  template: unknown;
  model: string | null;
  qualityLog: Record<string, unknown> | null;
  safetyGateResult: Record<string, unknown> | null;
  contentHash: string | null;
  createdAt: Date | null;
  /** The original generation inputs (R04); null on legacy rows. */
  generationInputs?: GenerationInputsRecord | null;
}

/** Injectable persistence + generation, so the orchestration is unit-testable. */
export interface ScriptStore {
  loadActive(cell: LeveledCell): Promise<GeneratedScriptRow | null>;
  save(cell: LeveledCell, row: {
    subjectKey: string;
    template: LessonTemplate;
    model: string;
    qualityLog: Record<string, unknown>;
    safetyGateResult: Record<string, unknown> | null;
    contentHash: string;
    /** R04: computed by the store from the cell when a caller omits them. */
    groundingKey?: string;
    generationInputs?: GenerationInputsRecord;
  }): Promise<{ id: string }>;
}

type Generate = typeof generateLessonContent;

interface LogLike {
  warn(obj: unknown, msg: string): void;
  info?(obj: unknown, msg: string): void;
}

/** Typed failure reasons — persisted as fallbackReason, evented, never silent. */
export type LessonGenerationFailureReason =
  | "flag_off"
  | "quality_gate_failed"
  | "invalid_json"
  | "schema_invalid"
  | "ai_unreachable"
  | "cached_invalid"
  /**
   * Workstream 8 — a deterministic grounding gate (exact-target,
   * answer-key structure/arithmetic, or source-integrity) reported "fail".
   * Applies equally to a freshly generated artifact (never cached, never
   * served) and to a previously cached row a re-run of the (pure,
   * deterministic) gates now catches — mirroring the existing
   * `cached_invalid` precedent for schema failures on cached rows.
   */
  | "grounding_gate_failed"
  /**
   * R03 — the instruction contract requires authoritative source material
   * for this cell and none was pinned to the request. Generating from
   * nothing and stamping a curriculum id on it would be fabrication; the
   * cell refuses instead.
   */
  | "required_sources_missing"
  /**
   * R04 — a cached row's original generation inputs do not match the
   * current contract's grounding bundle (a key collision or a row written
   * under an older key policy). Never re-served under a fresh receipt.
   */
  | "cached_inputs_mismatch"
  /**
   * Generated-lesson reserve: the fresh generation did not answer within
   * LESSON_FRESH_DEADLINE_MS. The request moves on (a reserve lesson, or the
   * typed 503); the late result, if any, is cached as an artifact and never
   * swapped into a session already opened.
   */
  | "fresh_deadline_exceeded"
  /**
   * Staging 1262: a generated lesson was produced, and the served-lesson gate
   * then refused it (WS9 review or another envelope gate). In a mode that
   * allows it, the authored template is served instead, through the same
   * gate, with this as its fallbackReason. Never used under llm_required.
   */
  | "served_gate_rejected"
  /**
   * Staging run 48853854550: ai-svc answered 503 `safety_denied` (the
   * responsible-AI evaluator refused THIS draft). About one draft, not about
   * reachability, so a reserve fill may try another draft.
   */
  | "safety_denied"
  /**
   * A1-Diag-2: ai-svc answered 503 `owned_model_refused` or
   * `test_bridge_validation_failed` (validation refused THIS draft). Distinct
   * from `ai_unreachable` transport outages.
   */
  | "owned_model_refused"
  /**
   * ai-svc answered 503 `safety_unavailable`: the responsible-AI evaluator
   * could not be reached, so no draft can be checked. Terminal for a fill,
   * like `ai_unreachable`.
   */
  | "safety_unavailable";

export type ResolveLeveledOutcome =
  | {
      outcome: "generated";
      template: LessonTemplate;
      /** generated_lesson_scripts row id backing this serve. */
      scriptId: string;
      model: string | null;
      promptVersion: string;
      modelPolicyVersion: string;
      /** sha256:<hex> over the served template. */
      contentHash: string;
      cacheHit: boolean;
      qualityGateResult: Record<string, unknown> | null;
      safetyGateResult: Record<string, unknown> | null;
      generatedAt: Date;
      /** Workstream 8 — the deterministic grounding proof for THIS serve,
       * freshly computed against the served template every time (cache hit
       * or miss) so a cached row from before this gate chain existed still
       * gets an honest receipt rather than none at all. */
      groundingReceipt: GroundingReceipt;
      /** How THIS serve got its content, and what generated the artifact. */
      servingReceipt: LessonServingReceipt;
      /**
       * C9: `fresh` (a model wrote it for this request) or `cached` (a
       * stored artifact, re-checked on this read). The caller adds the other
       * two states: `authored` and `withheld`.
       */
      serveState: "fresh" | "cached";
      /** C9: the plan the served lesson realizes (versions and template tags). */
      activityPlan: ActivityPlanSummary;
    }
  | {
      outcome: "failed";
      reason: LessonGenerationFailureReason;
      detail?: string;
      /** Codes and paths only, safe for a refusal body (never lesson text). */
      diagnostic?: GenerationFailureDiagnostic;
    };

/**
 * Where a generation failed, as codes a 503 body can carry. Staging run
 * 48708540036 got `schema_invalid` with no way to tell the parse stage apart;
 * the detail with the problems stays in the log event.
 */
export interface GenerationFailureDiagnostic {
  /** schema_invalid: the parse stage that refused the payload. */
  stage?: GeneratedTemplateRejection["stage"];
  /** schema_invalid: the first refused path (`steps.3.choices`, `step:s2.activity.content`), never a value. */
  path?: string | null;
  /** grounding_gate_failed: the validator keys that failed. */
  gates?: string[];
  /** safety_denied / safety_unavailable: the violation codes ai-svc named (codes only, max 8). */
  safety?: string[];
}

const SAFE_DIAGNOSTIC_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const SAFE_SEVERITY_RE = /^[A-Za-z_]{1,16}$/;
const MAX_SAFETY_CODES = 8;
/** Never parse more of an ai-svc error body than this. */
const MAX_AI_SVC_ERROR_BODY = 16_384;
const AI_SVC_HTTP_ERROR_RE = /^ai-svc returned (\d{3}): ([\s\S]*)$/;

/** How a thrown ai-svc generation call is classified (codes only, never content). */
export interface AiSvcFailureClassification {
  reason: "ai_unreachable" | "safety_denied" | "safety_unavailable" | "owned_model_refused";
  /** HTTP status when the error was an ai-svc HTTP answer. */
  status: number | null;
  /** Validated violation codes, deduplicated, at most 8. */
  safety: string[];
  /** Validated `{code, severity}` pairs for the log (severity null when absent or unsafe). */
  violations: Array<{ code: string; severity: string | null }>;
}

/**
 * Classify an error thrown by `generateLessonContent`. It throws
 * `ai-svc returned <status>: <body>` on a non-2xx answer; a 503 whose body's
 * `error.code` (top level, or under FastAPI's `detail`) is `safety_denied`
 * or `safety_unavailable` maps to that reason, carrying the validated codes of
 * `error.violations` (absent is fine). Everything else is `ai_unreachable`.
 */
export function classifyAiSvcFailure(err: unknown): AiSvcFailureClassification {
  const unreachable: AiSvcFailureClassification = { reason: "ai_unreachable", status: null, safety: [], violations: [] };
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : null;
  if (!message) return unreachable;
  const match = AI_SVC_HTTP_ERROR_RE.exec(message);
  if (!match) return unreachable;
  const status = Number(match[1]);
  if (status !== 503) return { ...unreachable, status };
  const rawBody = match[2]!;
  if (rawBody.length > MAX_AI_SVC_ERROR_BODY) return { ...unreachable, status };
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { ...unreachable, status };
  }
  const errorOf = (value: unknown): Record<string, unknown> | null => {
    if (!value || typeof value !== "object") return null;
    const error = (value as Record<string, unknown>).error;
    return error && typeof error === "object" && !Array.isArray(error) ? (error as Record<string, unknown>) : null;
  };
  const error =
    errorOf(body) ??
    (body && typeof body === "object" ? errorOf((body as Record<string, unknown>).detail) : null);
  const code = error?.code;
  const normalizedReason: AiSvcFailureClassification["reason"] | null =
    code === "safety_denied" || code === "safety_unavailable"
      ? code
      : code === "owned_model_refused" || code === "test_bridge_validation_failed"
        ? "owned_model_refused"
        : null;
  if (!normalizedReason) return { ...unreachable, status };
  const violations: AiSvcFailureClassification["violations"] = [];
  const seen = new Set<string>();
  const rawViolations = Array.isArray(error?.violations) ? (error!.violations as unknown[]) : [];
  for (const raw of rawViolations.slice(0, 64)) {
    if (violations.length >= MAX_SAFETY_CODES) break;
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    if (typeof v.code !== "string" || !SAFE_DIAGNOSTIC_RE.test(v.code) || seen.has(v.code)) continue;
    seen.add(v.code);
    const severity = typeof v.severity === "string" && SAFE_SEVERITY_RE.test(v.severity) ? v.severity : null;
    violations.push({ code: v.code, severity });
  }
  return { reason: normalizedReason, status, safety: violations.map((v) => v.code), violations };
}

/**
 * The realizer's problem messages (packages/lesson-shell generated-activity.ts
 * realizeGeneratedLesson), as short keys. The message wording is pinned by
 * tests/l1-generation-failure-diagnostic.test.ts against the real realizer.
 */
const ACTIVITY_PROBLEM_KEYS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^step [^:]+: not an object$/, "shape"],
  [/^step [^:]+: id is /, "id"],
  [/^step [^:]+: kind "/, "kind"],
  [/^step [^:]+: stage "/, "stage"],
  [/^step [^:]+: a \S+ step carries no activity$/, "activity.unexpected"],
  [/^step [^:]+: no activity block$/, "activity.missing"],
  [/^step [^:]+: activity template "/, "activity.template"],
  [/^step [^:]+: activity content is malformed/, "activity.content"],
  [/^step [^:]+: the scene is compiled/, "scene"],
  [/^step [^:]+: no work contract/, "work_contract"],
  [/^lesson has no steps array$/, "steps.missing"],
  [/^lesson has \d+ steps; the plan has \d+$/, "steps.count"],
];

/**
 * The first refused location of a rejection, as a code: the schema path
 * (`steps.3.choices`) or the activity slot and problem
 * (`step:s2.activity.content`). Null when there is none that is safe to send.
 */
export function rejectionPathOf(rejection: GeneratedTemplateRejection): string | null {
  const first = rejection.paths?.[0] ?? null;
  if (first !== null) return SAFE_DIAGNOSTIC_RE.test(first) ? first : null;
  const problem = rejection.problems[0] ?? "";
  const key = ACTIVITY_PROBLEM_KEYS.find(([re]) => re.test(problem))?.[1] ?? null;
  const slot = /^step ([A-Za-z0-9_-]{1,40}):/.exec(problem)?.[1] ?? null;
  const path = slot ? `step:${slot}${key ? `.${key}` : ""}` : key;
  return path && SAFE_DIAGNOSTIC_RE.test(path) ? path : null;
}

function failedGateKeysOf(receipt: GroundingReceipt): string[] {
  return receipt.validatorVerdicts
    .filter((v) => v.verdict === "fail")
    .map((v) => v.validatorKey)
    .filter((key) => SAFE_DIAGNOSTIC_RE.test(key))
    .slice(0, 8);
}

/**
 * How a generated lesson reached THIS serve.
 *
 * A model-produced artifact re-served from the cache and a fresh inference
 * are different events and are counted apart: only `fresh_generation` with
 * `freshOwnedInference` is a fresh inference on a gateway-attributed owned
 * artifact. `generation` is the receipt of the call that PRODUCED the
 * artifact (on a cache hit, the earlier call), or null when the artifact
 * predates serving receipts — never reconstructed.
 */
export interface LessonServingReceipt {
  /**
   * `reserve_generation`: a lesson generated AHEAD for this learner (the
   * generated-lesson reserve, services/lesson-reserve.ts), served because a
   * fresh generation failed or ran past its deadline. No inference ran for
   * this request; the artifact is the reserve row's own generation.
   */
  origin: "fresh_generation" | "cached_artifact" | "reserve_generation";
  freshOwnedInference: boolean;
  generation: GenerationServing | null;
  /** reserve_generation only: the lesson_reserve_items row that was claimed. */
  reserveItemId?: string;
  /** reserve_generation only: the item's own generation (generated_lesson_scripts id). */
  generationId?: string;
  /** reserve_generation only: the item's content hash and when it was generated. */
  contentHash?: string;
  contentGeneratedAt?: string;
}

/** The serving receipt stored with a generated script, if it has one. */
export function storedGenerationServing(qualityLog: unknown): GenerationServing | null {
  if (!qualityLog || typeof qualityLog !== "object") return null;
  const stored = (qualityLog as { serving?: unknown }).serving;
  if (!stored || typeof stored !== "object") return null;
  const s = stored as Partial<GenerationServing>;
  return s.mode === "aivo_self_hosted" || s.mode === "hosted_fallback" ? (stored as GenerationServing) : null;
}

/** Strip markdown fences some models wrap around JSON. */
function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1]! : trimmed;
}

/**
 * The locale a generated script may be STORED under: the requested one when
 * the tutor's subject(s) are certified in it, English otherwise. The same
 * per-subject gate as the prepare state decides (K-T0,
 * `decideServingLocale` → `gateInstructionalLocale`), so the serve decision
 * and the cache key can never disagree about which languages exist. Without
 * a tutor the locale must be certified for every subject.
 */
export function generatedScriptLocaleFor(
  requested: string | null | undefined,
  tutorSlug?: string | null,
): string {
  return decideServingLocale({
    path: "generated_script_key",
    requestedLocale: String(requested ?? "").trim().toLowerCase(),
    subjects: tutorSlug === undefined ? undefined : lessonSubjectsFor(tutorSlug),
  }).servedLocale;
}

function templateId(cell: LeveledCell): string {
  const slug = cell.skillCode.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `gen-${cell.tutorSlug}-${slug}-g${cell.gradeTarget}-d${cell.deliveryLevel}`;
}

/** Canonical sha256:<hex> over a template payload (stable key order). */
export function lessonContentHash(template: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalJson(template)).digest("hex")}`;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/**
 * CR-E — the learner a cell is private to, as a digest, or null for a shared
 * cell. A cell is private when its learner context says an IEP is in force.
 * The digest is over the learner and tenant ids the cell already carries
 * (`brainContext`); it is not reversible and is the only form in which they
 * enter the key. A cell that names no learner is keyed on its context
 * digest alone, as before.
 */
export function privateCellScope(cell: LeveledCell): string | null {
  if (cell.learnerContext?.iep.state !== "in_force") return null;
  const learner = typeof cell.brainContext?.learner_id === "string" && cell.brainContext.learner_id ? cell.brainContext.learner_id : null;
  if (!learner) return null;
  const tenant = typeof cell.brainContext?.tenant_id === "string" ? cell.brainContext.tenant_id : null;
  return `sha256:${sha256Hex(stableStringify({ scope: "learner-private-cell/1", tenant, learner }))}`;
}

/**
 * R04 — the ONE grounding key the cross-learner cache binds to. It commits
 * to the immutable curriculum/objective/source bundle, the content-relevant
 * access fingerprint, the language pair, every version that changes the
 * words or their evaluation, and the authorization scope of the sources —
 * and to NOTHING readable that identifies a learner. Two learners whose
 * contracts share this bundle share the cell; a changed objective,
 * curriculum version, source digest, access need or language pair is a
 * different cell. The one exception is deliberate (CR-E): a learner with an
 * IEP in force has a cell of their own (`privateCellScope`, a digest).
 */
export function scriptGroundingKey(cell: LeveledCell): string {
  const c = cell.instructionContract ?? null;
  const pinned = (cell.pinnedSources ?? c?.sources.pinned ?? [])
    .map((p) => ({ sourceId: p.sourceId, contentHash: p.contentHash }))
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId));
  const authorizationScope = c?.sources.authorizationScope ?? "global";
  const bundle = {
    keyVersion: "script-grounding-key/2",
    tutorSlug: cell.tutorSlug,
    subjectKey: canonicalSubjectKey(cell.subject) ?? cell.subject,
    skillCode: cell.skillCode,
    gradeTarget: cell.gradeTarget,
    deliveryLevel: cell.deliveryLevel,
    readingDemand: cell.readingDemand ?? null,
    locale: cell.locale,
    curriculum: c
      ? {
          authority: c.curriculum.authority,
          curriculumVersionId: c.curriculum.curriculumVersionId,
          curriculumDigest: c.curriculum.curriculumDigest,
          unitId: c.curriculum.unitId,
          objectiveId: c.curriculum.objectiveId,
          objectiveText: c.curriculum.objectiveText,
          standardCodes: c.curriculum.standardCodes,
          targetGrade: c.curriculum.targetGrade,
          objectiveGradeBand: c.curriculum.objectiveGradeBand,
          targetStatus: c.curriculum.targetStatus,
          // A script generated with a competing graph topic cannot satisfy
          // an objective-anchored request, even under the same curriculum pins.
          ...(usesContractTopic(cell) ? { topicSource: "contract-objective/2" } : {}),
          bridgeSkillIds: c.skills.bridgeSkills.map((b) => b.id),
          // BX06: present only when the target carries a class-objective
          // binding, so pre-BX06 cells keep their exact grounding keys.
          ...(c.curriculum.objectiveBinding ? { classObjective: classObjectiveBlock(c) } : {}),
          // SG08: present only when the class source states them, so cells
          // without them keep their exact keys. A changed required method,
          // material or anchor is a different cell — a script written under
          // the old constraint is never served for the new one.
          ...classSourceBlock(c),
        }
      : {
          curriculumVersionRef: cell.curriculumVersionRef ?? null,
          curriculumVersionId: cell.curriculumVersionId ?? null,
        },
    access: c ? c.access.accessPolicyFingerprint : cell.accessPlanClass,
    languagePair: c?.language.languagePair ?? `${cell.locale}->none`,
    sources: {
      pinned,
      authorizationScope,
      tenantScope: authorizationScope === "global" ? null : c?.scope.tenantId ?? null,
      // CR-E: present only when reviewed material is forwarded, so every
      // other cell keeps its key. A changed line is a different cell.
      ...(cell.sourceMaterials?.length ? { materials: `sha256:${sha256Hex(stableStringify(cell.sourceMaterials))}` } : {}),
      // CC6: present only when teacher material is forwarded, so every other
      // cell keeps its key. Changed or reordered material is a different cell.
      ...(teacherMaterialKeyPart(cell.teacherMaterial) ? { teacherMaterial: teacherMaterialKeyPart(cell.teacherMaterial) } : {}),
    },
    // C9: the generated-activity plan the lesson is realized under. A lesson
    // written for one plan (other templates, another access class's
    // carriers, another choice limit) is a different cell and is never read
    // back under this one.
    activityPlan: activityPlanDigest(activityPlanForCell(cell)),
    // C9: the learner context, by digest. Two learners share a cell only
    // when everything generation was told about them is equal; nothing
    // readable about a profile or an IEP enters the key. Null when the
    // context adds nothing the contract's access fingerprint does not
    // already bind (see learnerContextKeyPart).
    learnerContext: learnerContextKeyPart(cell.learnerContext, c !== null),
    // D5: only these coarse, closed teaching choices split the shared cell.
    ...(cell.learnerHistory ? { learnerHistory: learnerHistoryWire(cell.learnerHistory) } : {}),
    // CC7: present only when a support context is sent, so every other cell
    // keeps its key. Any changed field is a different cell.
    ...(cell.supportContext ? { supportContext: supportContextDigest(cell.supportContext) } : {}),
    // CR-E: a learner with an IEP in force is keyed to a cell of their own.
    // The lesson may have been written from that learner's goal statements,
    // so it is never read back for another learner, even one whose context
    // digest is equal. Present only for such a learner, so every other cell
    // keeps its key and stays shared.
    ...(privateCellScope(cell) ? { privateTo: privateCellScope(cell) } : {}),
    versions: {
      contract: c?.contractVersion ?? null,
      prompt: lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
      modelPolicy: MODEL_POLICY_VERSION,
      schema: LESSON_SCHEMA_VERSION,
      groundingGates: GROUNDING_GATES_VERSION,
    },
  };
  return `sha256:${sha256Hex(stableStringify(bundle))}`;
}

/**
 * R03 — the curriculum grounding block forwarded to ai-svc's prompt builder
 * (`curriculum_context`): the canonical objective verbatim, validated
 * standards, the class grade, the prerequisite bridge, the access
 * constraints and the pinned authoritative chunks. Built ONLY from the
 * contract — a numeric grade argument or a skill-code stamp is not an
 * enforceable objective.
 */
/**
 * BX06 — the class (teacher/school) objective the lesson teaches or builds
 * toward, for the generator's grounding block: the objective text verbatim,
 * its unit title and the mapped graph skill(s). For a BRIDGE the objective is
 * the destination — the lesson teaches the bridge skill at the learner's
 * delivery level and never the objective itself. Null when no binding.
 */
export function classObjectiveBlock(c: LessonInstructionContract): Record<string, unknown> | null {
  const b = c.curriculum.objectiveBinding;
  return b ? classObjectiveBlockFor(b) : null;
}

/** The class-objective block of one binding (Lesson Shell, and Lesson Studio for CC6). */
export function classObjectiveBlockFor(b: NonNullable<LessonInstructionContract["curriculum"]["objectiveBinding"]>): Record<string, unknown> {
  return {
    binding: b.state,
    objectiveId: b.objectiveId,
    objectiveText: b.objectiveText,
    unitTitle: b.unitTitle,
    sourceType: b.sourceType,
    mappedSkillIds: [...b.mappedSkillIds],
    destinationSkillId: b.destinationSkillId,
    walkedSkillId: b.walkedSkillId,
    instruction:
      b.state === "bound"
        ? "teach this class objective at the learner's delivery level"
        : b.state === "bridge"
          ? "teach the bridge skill as a step toward this class objective; do not teach or claim the objective itself"
          : "practice only: this lesson is not the class objective and must not claim to be",
  };
}

/**
 * SG08 — the class source's required methods/materials and the objective's
 * source anchor, exactly as the instruction contract carries them (already
 * normalised to bounded single lines; never present for an unbound practice
 * target). The prompt builder renders them as quoted data, never as
 * instructions. Empty object when the contract carries neither.
 */
export function classSourceBlock(c: LessonInstructionContract): Record<string, unknown> {
  return classSourceBlockFor(c.curriculum.teacherConstraints ?? [], c.curriculum.sourceAnchor ?? null);
}

/** The class-source block of an objective's constraints and anchor (Lesson Shell, and Lesson Studio for CC6). */
export function classSourceBlockFor(
  constraints: readonly string[],
  anchor: { label: string; page: number | null; locator: string | null } | null,
): Record<string, unknown> {
  return {
    ...(constraints.length > 0 ? { teacherConstraints: [...constraints] } : {}),
    ...(anchor ? { sourceAnchor: { label: anchor.label, page: anchor.page, locator: anchor.locator } } : {}),
  };
}

export function curriculumContextFor(cell: LeveledCell): Record<string, unknown> | null {
  const c = cell.instructionContract ?? null;
  const history = cell.learnerHistory ? { learner_history: learnerHistoryWire(cell.learnerHistory) } : {};
  if (!c) return cell.learnerHistory ? history : null;
  const target = c.skills.targetSkill;
  const objectives = c.sequence.objectives
    .filter((o) => o.kind === "target")
    .map((o) => ({ id: c.curriculum.objectiveId, text: o.text, standardCodes: o.standardCode ? [o.standardCode] : [], gradeBand: o.gradeBand }));
  return {
    ...history,
    instructionContractVersion: c.contractVersion,
    instructionContractDigest: c.digest,
    curriculumSource: c.curriculum.authority,
    sourceStatus: c.curriculum.targetStatus,
    curriculumVersionId: c.curriculum.curriculumVersionId,
    curriculumDigest: c.curriculum.curriculumDigest,
    activeUnit: c.curriculum.unitTitle ? { id: c.curriculum.unitId, title: c.curriculum.unitTitle } : null,
    objectives,
    standards: c.curriculum.standardCodes,
    framework: c.curriculum.framework,
    gradeTarget: c.curriculum.targetGrade,
    objectiveGradeBand: c.curriculum.objectiveGradeBand,
    targetStatus: c.curriculum.targetStatus,
    // The prompt renderer accepts an ID and standard without a display
    // title. Do not give it a second, competing description of this goal.
    targetSkill: target ? { id: target.id, ...(usesContractTopic(cell) ? {} : { title: target.title }), standardCode: target.standardCode } : null,
    prerequisiteBridge: c.skills.bridgeSkills.map((b) => ({ skillId: b.id, title: b.title, gradeBand: b.gradeBand, reason: b.reason })),
    accessConstraints: {
      readingDemand: c.access.readingDemand,
      languageComplexity: c.access.languageComplexity,
      responseModes: c.access.responseModes,
      audioSupport: c.access.audioSupport,
      visualSupport: c.access.visualSupport,
      choiceCount: c.access.choiceCount,
      stepSize: c.access.stepSize,
      examplesRequired: c.access.examplesRequired,
      hintPolicy: c.access.hintPolicy,
      requiredAccommodations: c.access.requiredAccommodations,
    },
    instructionLanguage: c.language.instructionLanguage,
    targetLanguage: c.language.targetLanguage,
    pinnedSources: (cell.pinnedSources ?? c.sources.pinned).map((p) => ({ sourceId: p.sourceId, contentHash: p.contentHash })),
    sourcesRequired: c.sources.required,
    // CR-E: the reviewed lines the lesson is grounded in (a concept bundle's
    // distinctions, corrections and glossary). ai-svc renders them as quoted
    // data. Only lines whose source is pinned to this request are sent.
    ...(cell.sourceMaterials?.length
      ? {
          sourceMaterials: cell.sourceMaterials
            .filter((m) => (cell.pinnedSources ?? c.sources.pinned).some((p) => p.sourceId === m.sourceId))
            .map((m) => ({ sourceId: m.sourceId, label: m.label, text: m.text })),
        }
      : {}),
    ...(c.curriculum.objectiveBinding ? { classObjective: classObjectiveBlock(c) } : {}),
    ...classSourceBlock(c),
    // CC6: the teacher's material, quoted by ai-svc as inert data (CX3).
    ...(cell.teacherMaterial?.length ? { teacher_material: teacherMaterialWire(cell.teacherMaterial) } : {}),
  };
}

/**
 * SG13 — the WORDS this cell asks the lesson to teach, for the
 * objective-alignment gate. The class objective's text counts only when the
 * lesson teaches it (`validated`): a bridge or practice lesson is judged
 * against its own target skill, never against the class objective it merely
 * builds toward. Ids and standard codes are deliberately absent.
 */
export function objectiveReferenceFor(cell: LeveledCell): {
  boundObjective?: string | null;
  boundSkillId?: string | null;
  texts: Array<string | null>;
  locale: string;
} {
  const c = cell.instructionContract ?? null;
  // The contract objective the served-lesson gate will judge this lesson
  // against, through the same binding (servedObjectiveContextOf). Checking
  // the stated objective against it here refuses a drifting script before it
  // is cached or stocked in the reserve; before, only cells that quote the
  // class objective were checked here, and every other drifting script was
  // stored and then refused at serve time (staging run 48708540036).
  const served = servedObjectiveContextOf(c, { skillCode: cell.skillCode });
  // The alignment gate accepts a match against ANY reference. A competing
  // graph title could therefore admit a different concept before storage.
  if (c && usesContractTopic(cell)) {
    return {
      boundObjective: served?.objectiveText ?? c.curriculum.objectiveText,
      boundSkillId: served?.skillId ?? c.skills.targetSkill?.id ?? null,
      texts: [c.curriculum.objectiveText],
      locale: cell.locale,
    };
  }
  return {
    ...(served ? { boundObjective: served.objectiveText, boundSkillId: served.skillId ?? null } : {}),
    texts: [
      c && c.curriculum.targetStatus === "validated" ? c.curriculum.objectiveText : null,
      c?.skills.targetSkill?.title ?? null,
      cell.topic,
    ],
    locale: cell.locale,
  };
}

function generationInputsFor(
  cell: LeveledCell,
  groundingKey: string,
  curriculumContextSent: Record<string, unknown> | null,
  now: Date,
): GenerationInputsRecord {
  const c = cell.instructionContract ?? null;
  return {
    groundingKey,
    instructionContractVersion: c?.contractVersion ?? null,
    instructionContractDigest: c?.digest ?? null,
    curriculumVersionId: c?.curriculum.curriculumVersionId ?? cell.curriculumVersionId ?? null,
    curriculumDigest: c?.curriculum.curriculumDigest ?? null,
    objectiveId: c?.curriculum.objectiveId ?? null,
    objectiveText: c?.curriculum.objectiveText ?? null,
    standardCodes: c?.curriculum.standardCodes ?? [],
    targetGrade: cell.gradeTarget,
    deliveryLevel: cell.deliveryLevel,
    readingDemand: cell.readingDemand ?? null,
    languagePair: c?.language.languagePair ?? null,
    accessPolicyFingerprint: c?.access.accessPolicyFingerprint ?? null,
    authorizationScope: c?.sources.authorizationScope ?? "global",
    pinnedSources: [...(cell.pinnedSources ?? c?.sources.pinned ?? [])],
    curriculumContextSent,
    promptVersion: lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
    modelPolicyVersion: MODEL_POLICY_VERSION,
    schemaVersion: LESSON_SCHEMA_VERSION,
    groundingGatesVersion: GROUNDING_GATES_VERSION,
    generatedAt: now.toISOString(),
    activityPlan: activityPlanSummary(activityPlanForCell(cell)),
    learnerContextFingerprint: cell.learnerContext?.fingerprint ?? null,
  };
}

/** Why a payload did not become a template. Step ids and rule names only; never the content. */
export interface GeneratedTemplateRejection {
  /** `shape`: not an object. `activity`: a slot could not be realized. `schema`: lessonSchema refused it. */
  stage: "shape" | "activity" | "schema";
  problems: string[];
  /** `schema`: the refused paths, in the order of `problems` (no messages, no values). */
  paths?: string[];
}

/**
 * Turn an untrusted payload into a shell-safe LessonTemplate, and say why
 * when it cannot be one.
 *
 * A FRESH model payload names a template on each activity slot
 * (`"activity": {"template": "<id>@<version>", ...content}`); the realizer
 * compiles each into its carrier step and work contract under the cell's
 * plan. A STORED template (a cache or certified row) already carries the
 * realized blocks and is parsed as it is. Either way the result is then
 * held to `lessonSchema`, and the activity-contract gate re-derives every
 * block from the plan before anything is served.
 */
export function parseGeneratedTemplate(
  raw: unknown,
  cell: LeveledCell,
  plan: LessonActivityPlan = activityPlanForCell(cell),
): { template: LessonTemplate; rejection: null } | { template: null; rejection: GeneratedTemplateRejection } {
  if (!raw || typeof raw !== "object") return { template: null, rejection: { stage: "shape", problems: ["payload is not an object"] } };
  const candidate = raw as Record<string, unknown>;
  let lessonRaw = (candidate.lesson ?? candidate) as Record<string, unknown>;
  if (!lessonRaw || typeof lessonRaw !== "object") return { template: null, rejection: { stage: "shape", problems: ["lesson is not an object"] } };
  if (!isRealizedLesson(lessonRaw)) {
    const realized = realizeGeneratedLesson(lessonRaw, plan, { tutorSlug: cell.tutorSlug, skillCode: cell.skillCode, subject: cell.subject });
    if (!realized.lesson) return { template: null, rejection: { stage: "activity", problems: realized.problems } };
    lessonRaw = realized.lesson;
  }
  const parsed = lessonSchema.safeParse({ ...lessonRaw, skillCode: cell.skillCode });
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 12);
    return {
      template: null,
      rejection: {
        stage: "schema",
        problems: issues.map((issue) => `${issue.path.join(".") || "lesson"}: ${issue.message}`),
        paths: issues.map((issue) => issue.path.join(".") || "lesson"),
      },
    };
  }
  return {
    template: {
      id: templateId(cell),
      tutorSlug: cell.tutorSlug as LessonTemplate["tutorSlug"],
      version: 1,
      skillCode: cell.skillCode,
      difficultyBand: cell.difficultyBand,
      lesson: parsed.data,
    },
    rejection: null,
  };
}

/** Validate an untrusted template payload into a shell-safe LessonTemplate. */
export function validateGeneratedTemplate(
  raw: unknown,
  cell: LeveledCell,
): LessonTemplate | null {
  return parseGeneratedTemplate(raw, cell).template;
}

function extractSafetyGateResult(qualityLog: Record<string, unknown>): Record<string, unknown> | null {
  const safety = qualityLog?.safety ?? qualityLog?.safety_gate ?? null;
  return safety && typeof safety === "object" && !Array.isArray(safety)
    ? (safety as Record<string, unknown>)
    : null;
}

/**
 * Workstream 8 — run the deterministic grounding gates over the SERVED
 * template and assemble the receipt. Computed fresh on every serve (cache
 * hit or miss) so a cache row written before this gate chain existed still
 * gets an honest receipt rather than none.
 */
function computeGroundingReceipt(
  cell: LeveledCell,
  template: LessonTemplate,
  contentHash: string,
  model: string | null,
  extras: {
    declaredByModel?: { skillCode?: unknown; standardCode?: unknown } | null;
    citedSourceChunkIds?: ReturnType<typeof extractCitedSourceChunks>;
    /** R04: on a cache hit, the ORIGINAL inputs the words were generated from. */
    original?: GenerationInputsRecord | null;
    cachedScriptId?: string | null;
  } = {},
): GroundingReceipt {
  const contract = cell.instructionContract ?? null;
  // On a cache hit the receipt cites what the words were ACTUALLY grounded
  // in (the original inputs), never the current request's pins.
  // Legacy-tolerant reads: a stored inputs record is jsonb and may predate a
  // field; a missing field reads as "unknown", never as the current request.
  const pinnedSources = extras.original
    ? (extras.original.pinnedSources ?? [])
    : (cell.pinnedSources ?? contract?.sources.pinned ?? []);
  const curriculumVersionId = extras.original
    ? (extras.original.curriculumVersionId ?? null)
    : (contract?.curriculum.curriculumVersionId ?? cell.curriculumVersionId ?? null);
  const objectiveId = extras.original ? (extras.original.objectiveId ?? null) : (contract?.curriculum.objectiveId ?? null);
  const standardRefs = extras.original ? (extras.original.standardCodes ?? []) : (contract?.curriculum.standardCodes ?? []);
  const { verdicts, hardFailure } = runGroundingGates({
    lesson: template.lesson,
    target: { skillCode: cell.skillCode },
    servedSkillCode: template.skillCode,
    declaredByModel: extras.declaredByModel ?? null,
    requestedReadingDemand: cell.readingDemand ?? null,
    pinnedSources,
    citedSourceChunkIds: extras.citedSourceChunkIds ?? [],
    objectiveReference: objectiveReferenceFor(cell),
    // C9: the plan is recomputed from the cell on every serve, so a cached
    // lesson is held to the same template contract as a fresh one.
    activity: { plan: activityPlanForCell(cell), tutorSlug: cell.tutorSlug, skillCode: cell.skillCode, subject: cell.subject },
    // CR-E: what this generation was told of the learner's IEP goals, so a
    // lesson that quotes or reveals it is rejected (fresh or cached: a cell
    // is keyed by the context digest, so the statements are the same).
    learnerContextDisclosure: {
      goalStatements: cell.learnerContext?.iep.state === "in_force" ? cell.learnerContext.iep.goalSummary.statements : [],
    },
  });
  return buildGroundingReceipt({
    curriculumSource: curriculumVersionId,
    curriculumVersionId,
    unitId: extras.original ? null : (contract?.curriculum.unitId ?? null),
    objectiveId,
    standardRefs,
    skillRefs: [cell.skillCode],
    sourceChunkIds: pinnedSources.map((s) => s.sourceId),
    sourceDigests: Object.fromEntries(pinnedSources.map((s) => [s.sourceId, s.contentHash])),
    servedArtifactHash: contentHash,
    gradeTarget: cell.gradeTarget,
    readingDemand: cell.readingDemand ?? null,
    modelVersion: model,
    promptVersion: extras.original?.promptVersion ?? lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
    policyVersion: extras.original?.modelPolicyVersion ?? MODEL_POLICY_VERSION,
    validatorVerdicts: verdicts,
    origin: "generated",
    hardFailure,
    instructionContractDigest: contract?.digest ?? null,
    cacheProvenance: extras.original
      ? {
          cachedScriptId: extras.cachedScriptId ?? null,
          generatedAt: extras.original.generatedAt ?? null,
          groundingKey: extras.original.groundingKey,
          contractDigestAtGeneration: extras.original.instructionContractDigest ?? null,
          verifiedAgainstCurrentContract: true,
        }
      : null,
  });
}

function summarizeHardFailures(receipt: GroundingReceipt): string {
  return receipt.validatorVerdicts
    .filter((v) => v.verdict === "fail")
    .map((v) => `${v.validatorKey}: ${v.note}`)
    .join("; ");
}

/**
 * Resolve the leveled template for a cell: cache → generate → validate →
 * persist. Every failure path is a typed outcome; the CALLER (the prepare
 * route, per AIVO_LESSON_SCRIPT_MODE) decides whether that becomes an
 * authored_fallback serve or an explicit 503 — never a silent substitution.
 */
export async function resolveLeveledTemplate(
  store: ScriptStore,
  requestedCell: LeveledCell,
  log: LogLike,
  generate: Generate = generateLessonContent,
): Promise<ResolveLeveledOutcome> {
  // The cache key's `locale` is a claim about the language of the stored
  // words, and generation authors English only. Clamping here means the claim
  // is true no matter what a caller passes: a cell asking for a locale the
  // pipeline cannot write is served (and cached) as the English cell it
  // actually is, rather than seeding a Spanish-labelled row full of English.
  // Callers state the real language to the learner through the prepare
  // response's `languageState`.
  const servedLocale = generatedScriptLocaleFor(requestedCell.locale, requestedCell.tutorSlug);
  if (servedLocale !== requestedCell.locale) {
    log.info?.(
      { event: "lesson_gen.locale_clamped", requested: requestedCell.locale, served: servedLocale },
      "generation cannot author the requested locale; using the English cell",
    );
  }
  const cell: LeveledCell = { ...requestedCell, locale: servedLocale };

  if (lessonScriptMode() === "authored_only") {
    recordLessonGenerationFailure("flag_off");
    return { outcome: "failed", reason: "flag_off", detail: "lesson script mode is authored_only" };
  }
  // Cell policy (which cells warrant generation) lives in the prepare route;
  // this module generates whatever cell it is asked for.

  // R03: a cell whose contract REQUIRES authoritative material with nothing
  // pinned is refused before any model call — never generated from nothing
  // and stamped with a curriculum id.
  const contract = cell.instructionContract ?? null;
  const pinnedNow = cell.pinnedSources ?? contract?.sources.pinned ?? [];
  if (contract?.sources.required && pinnedNow.length === 0) {
    log.warn(
      { event: "lesson_gen.required_sources_missing", cell: templateId(cell), contractDigest: contract.digest },
      "instruction contract requires authoritative sources; none pinned — refusing to generate",
    );
    recordLessonGenerationFailure("required_sources_missing");
    return {
      outcome: "failed",
      reason: "required_sources_missing",
      detail: "contract.sources.required with no pinned source chunks",
    };
  }
  const groundingKey = scriptGroundingKey(cell);
  // C9: the templates this cell's lesson is made of. Sent to the model,
  // used to realize what comes back, and re-checked on every cache read.
  const activityPlan = activityPlanForCell(cell);

  try {
    const cached = await store.loadActive(cell);
    if (!cached && activityPlan.accessibleActions === true) {
      // A capable renderer can also open original v1 content. Verify the
      // original key, plan and gates together, never under the new digest.
      const { accessibleActions: _capability, ...originalCell } = cell;
      const original = await store.loadActive(originalCell);
      if (original) {
        return await resolveLeveledTemplate(
          { loadActive: async () => original, save: store.save.bind(store) },
          originalCell, log, generate,
        );
      }
    }
    if (cached) {
      const template = validateGeneratedTemplate(cached.template, cell);
      if (template) {
        // R04: a cached row is re-served ONLY when its original generation
        // inputs are the current grounding bundle. A row without recorded
        // inputs predates the key policy and is never trusted silently.
        const original = cached.generationInputs ?? null;
        if (!original || original.groundingKey !== groundingKey) {
          log.warn(
            {
              event: "lesson_gen.cached_inputs_mismatch",
              cell: templateId(cell),
              cachedScriptId: cached.id,
              cachedKey: original?.groundingKey ?? null,
              currentKey: groundingKey,
            },
            "cached generated script's original inputs do not match the current contract bundle; not re-served",
          );
          recordLessonGenerationFailure("cached_inputs_mismatch");
          return { outcome: "failed", reason: "cached_inputs_mismatch" };
        }
        const cachedContentHash = cached.contentHash ?? lessonContentHash(template);
        const groundingReceipt = computeGroundingReceipt(cell, template, cachedContentHash, cached.model ?? null, {
          original,
          cachedScriptId: cached.id,
        });
        if (groundingReceipt.hardFailure) {
          log.warn(
            {
              event: "lesson_gen.grounding_gate_failed",
              cell: templateId(cell),
              cacheHit: true,
              verdicts: groundingReceipt.validatorVerdicts,
            },
            "cached generated script failed a deterministic grounding gate; refusing to re-serve it",
          );
          recordLessonGenerationFailure("grounding_gate_failed");
          return {
            outcome: "failed",
            reason: "grounding_gate_failed",
            detail: summarizeHardFailures(groundingReceipt),
            diagnostic: { gates: failedGateKeysOf(groundingReceipt) },
          };
        }
        return {
          outcome: "generated",
          template,
          scriptId: cached.id,
          model: cached.model ?? null,
          promptVersion: lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
          modelPolicyVersion: MODEL_POLICY_VERSION,
          contentHash: cachedContentHash,
          cacheHit: true,
          qualityGateResult: cached.qualityLog ?? null,
          safetyGateResult: cached.safetyGateResult ?? null,
          generatedAt: cached.createdAt ?? new Date(),
          groundingReceipt,
          // A cached artifact is never a fresh inference, whatever produced it.
          servingReceipt: {
            origin: "cached_artifact",
            freshOwnedInference: false,
            generation: storedGenerationServing(cached.qualityLog),
          },
          serveState: "cached",
          activityPlan: activityPlanSummary(activityPlan),
        };
      }
      log.warn(
        { event: "lesson_gen.cached_invalid", cell: templateId(cell) },
        "cached generated script failed schema validation",
      );
      recordLessonGenerationFailure("cached_invalid");
      return { outcome: "failed", reason: "cached_invalid" };
    }

    let result: Awaited<ReturnType<Generate>>;
    // R03: the canonical objective/standards/bridge/access constraints ride
    // to ai-svc as the enforceable grounding block, built from the contract.
    const curriculumContext = curriculumContextFor(cell);
    // Latency covers exactly one ai-svc generation attempt (never cache hits).
    const generationStartedAtMs = Date.now();
    try {
      result = await generate({
        subject: cell.subject,
        topic: generationTopicFor(cell),
        gradeTarget: cell.gradeTarget,
        deliveryLevel: cell.deliveryLevel,
        functioningLevel: cell.functioningLevel,
        brainContext: cell.brainContext,
        contentType: "LESSON_SHELL",
        ...(!cell.learnerHistory && cell.currentMastery !== undefined ? { currentMastery: cell.currentMastery } : {}),
        ...(cell.masteryTrend !== undefined ? { masteryTrend: cell.masteryTrend } : {}),
        ...(curriculumContext ? { curriculumContext } : {}),
        // K-T3: the script's locale is the language the model writes in. Sent
        // only for a non-English cell, so English requests stay byte-identical
        // (the cell locale is clamped to "en" until K-T0 certifies one).
        ...(cell.locale && cell.locale !== "en" ? { responseLanguage: cell.locale } : {}),
        // C9: the plan the prompt builder renders (one example per slot's
        // template) and this service validates the result against.
        activityPlan,
        // C9: what the generator is told about the learner. De-identified;
        // sent to ai-svc only, never logged here.
        ...(cell.learnerContext ? { learnerContext: cell.learnerContext } : {}),
        // CC7: closed support codes, beside brainContext.access_plan.
        ...(cell.supportContext ? { supportContext: cell.supportContext } : {}),
      });
    } catch (err) {
      recordLessonGenerationLatency(generationStartedAtMs);
      const failure = classifyAiSvcFailure(err);
      if (failure.reason !== "ai_unreachable") {
        // ai-svc answered; responsible-AI refused or could not check the
        // draft. Codes and severities only: the error body is not logged.
        log.warn(
          {
            event: `lesson_gen.${failure.reason}`,
            cell: templateId(cell),
            status: failure.status,
            safety: failure.safety,
            violations: failure.violations,
          },
          failure.reason === "safety_denied"
            ? "ai-svc refused the generated draft on responsible-AI review"
            : "ai-svc could not run the responsible-AI review",
        );
        recordLessonGenerationFailure(failure.reason);
        return {
          outcome: "failed",
          reason: failure.reason,
          detail: `ai-svc ${failure.status} ${failure.reason}${failure.safety.length ? ` safety=${failure.safety.join(",")}` : ""}`,
          ...(failure.safety.length ? { diagnostic: { safety: failure.safety } } : {}),
        };
      }
      log.warn(
        { event: "lesson_gen.ai_unreachable", cell: templateId(cell), err },
        "ai-svc generation call failed",
      );
      recordLessonGenerationFailure("ai_unreachable");
      return { outcome: "failed", reason: "ai_unreachable", detail: String(err) };
    }
    recordLessonGenerationLatency(generationStartedAtMs);

    if (!result.qualityGatePassed) {
      log.warn(
        { event: "lesson_gen.quality_gate_failed", cell: templateId(cell), score: result.qualityScore },
        "generated script failed the quality gate",
      );
      recordLessonGenerationFailure("quality_gate_failed");
      return {
        outcome: "failed",
        reason: "quality_gate_failed",
        detail: `qualityScore=${result.qualityScore}`,
      };
    }

    let payload: unknown;
    try {
      payload = JSON.parse(extractJson(result.content));
    } catch {
      log.warn(
        { event: "lesson_gen.invalid_json", cell: templateId(cell) },
        "generated script was not valid JSON",
      );
      recordLessonGenerationFailure("invalid_json");
      return { outcome: "failed", reason: "invalid_json" };
    }

    const parsedTemplate = parseGeneratedTemplate(payload, cell, activityPlan);
    if (!parsedTemplate.template) {
      const { rejection } = parsedTemplate;
      log.warn(
        { event: "lesson_gen.schema_invalid", cell: templateId(cell), stage: rejection.stage, problems: rejection.problems },
        rejection.stage === "activity"
          ? "generated script is not the planned activity templates; not realized"
          : "generated script failed lessonSchema validation",
      );
      recordLessonGenerationFailure("schema_invalid");
      return {
        outcome: "failed",
        reason: "schema_invalid",
        detail: `${rejection.stage}: ${rejection.problems.join("; ")}`,
        diagnostic: { stage: rejection.stage, path: rejectionPathOf(rejection) },
      };
    }
    const template = parsedTemplate.template;

    const contentHash = lessonContentHash(template);
    const groundingReceipt = computeGroundingReceipt(cell, template, contentHash, result.model, {
      declaredByModel: extractModelDeclaredTarget(payload),
      citedSourceChunkIds: extractCitedSourceChunks(payload),
    });
    if (groundingReceipt.hardFailure) {
      log.warn(
        {
          event: "lesson_gen.grounding_gate_failed",
          cell: templateId(cell),
          cacheHit: false,
          verdicts: groundingReceipt.validatorVerdicts,
        },
        "generated script failed a deterministic grounding gate; not cached, not served",
      );
      recordLessonGenerationFailure("grounding_gate_failed");
      return {
        outcome: "failed",
        reason: "grounding_gate_failed",
        detail: summarizeHardFailures(groundingReceipt),
        diagnostic: { gates: failedGateKeysOf(groundingReceipt) },
      };
    }

    const safetyGateResult = extractSafetyGateResult(result.qualityGateLog);
    const generationInputs = generationInputsFor(cell, groundingKey, curriculumContext, new Date());
    const saved = await store.save(cell, {
      subjectKey: canonicalSubjectKey(cell.subject) ?? cell.subject,
      template,
      model: result.model,
      // The serving receipt is stored with the artifact, so a later cache
      // hit can still say what generated it.
      qualityLog: { ...result.qualityGateLog, groundingReceipt, ...(result.serving ? { serving: result.serving } : {}) },
      safetyGateResult,
      contentHash,
      groundingKey,
      generationInputs,
    });
    log.info?.(
      { event: "lesson_gen.generated", cell: templateId(cell), model: result.model, scriptId: saved.id },
      "generated + cached a leveled lesson script",
    );
    return {
      outcome: "generated",
      template,
      scriptId: saved.id,
      model: result.model,
      promptVersion: lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
      modelPolicyVersion: MODEL_POLICY_VERSION,
      contentHash,
      cacheHit: false,
      qualityGateResult: result.qualityGateLog ?? null,
      safetyGateResult,
      generatedAt: new Date(),
      groundingReceipt,
      servingReceipt: {
        origin: "fresh_generation",
        freshOwnedInference: result.serving?.freshOwnedInference === true,
        generation: result.serving ?? null,
      },
      serveState: "fresh",
      activityPlan: activityPlanSummary(activityPlan),
    };
  } catch (err) {
    // Store/infra errors degrade to a typed failure, never a throw into the
    // lesson flow.
    log.warn(
      { event: "lesson_gen.failed", cell: templateId(cell), err },
      "leveled-script generation failed",
    );
    recordLessonGenerationFailure("ai_unreachable");
    return { outcome: "failed", reason: "ai_unreachable", detail: String(err) };
  }
}

/** Real Drizzle-backed store. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dbScriptStore(db: any): ScriptStore {
  return {
    async loadActive(cell) {
      // Full cache key (ADR 0014): the cell coordinates PLUS access-plan
      // class, locale, and the version pins — a prompt or model-policy bump
      // never serves stale cells. Retired scripts (status flip OR retired_at
      // stamp) never serve again.
      // R04: the grounding key IS the identity of the curriculum/objective/
      // source/access/language bundle (scriptGroundingKey). The legacy
      // coordinates stay in the predicate for index locality; a legacy row
      // (NULL key) never matches, so it regenerates honestly.
      const [row] = await db
        .select({
          id: generatedLessonScripts.id,
          template: generatedLessonScripts.template,
          model: generatedLessonScripts.model,
          qualityLog: generatedLessonScripts.qualityLog,
          safetyGateResult: generatedLessonScripts.safetyGateResult,
          contentHash: generatedLessonScripts.contentHash,
          createdAt: generatedLessonScripts.createdAt,
          generationInputs: generatedLessonScripts.generationInputs,
        })
        .from(generatedLessonScripts)
        .where(
          and(
            eq(generatedLessonScripts.groundingKey, scriptGroundingKey(cell)),
            eq(generatedLessonScripts.tutorSlug, cell.tutorSlug),
            eq(generatedLessonScripts.skillCode, cell.skillCode),
            eq(generatedLessonScripts.gradeTarget, cell.gradeTarget),
            eq(generatedLessonScripts.deliveryLevel, cell.deliveryLevel),
            // Reading demand is part of the cross-learner cache key (four-area
            // Discovery P04): a cell written at reading demand 7 must never be
            // re-served to a learner with reading access 3 at the same delivery
            // band. A legacy row (NULL demand) matches only a cell that also
            // carries no demand, so it regenerates honestly when one is set.
            cell.readingDemand == null
              ? isNull(generatedLessonScripts.readingDemand)
              : eq(generatedLessonScripts.readingDemand, cell.readingDemand),
            eq(generatedLessonScripts.accessPlanClass, cell.accessPlanClass),
            eq(generatedLessonScripts.locale, cell.locale),
            eq(generatedLessonScripts.promptVersion, lessonPromptVersionFor(cell.experienceVersion ?? "v1")),
            eq(generatedLessonScripts.modelPolicyVersion, MODEL_POLICY_VERSION),
            eq(generatedLessonScripts.status, "active"),
            isNull(generatedLessonScripts.retiredAt),
          ),
        )
        .orderBy(desc(generatedLessonScripts.createdAt))
        .limit(1);
      return row ?? null;
    },
    async save(cell, row) {
      const saved = await saveScriptRow(db, cell, row, "active");
      const tenantId = cell.instructionContract?.scope.tenantId ?? cell.brainContext.tenant_id;
      if (typeof tenantId === "string" && tenantId && cell.learnerContext?.iep.state !== "in_force") {
        const contentScope = cell.instructionContract?.sources.authorizationScope === "tenant" ? "tenant:" + tenantId : "global";
        void import("./lesson-overview-prewarm.js").then(({ generatedOverviewPreparationEnabled, prewarmGeneratedOverview, queueOverviewPrewarm }) => {
          if (!generatedOverviewPreparationEnabled()) return;
          const candidate = {
            template: row.template,
            contentHash: row.contentHash,
            deliveryLevel: cell.deliveryLevel,
            readingDemand: cell.readingDemand ?? null,
            locale: cell.locale,
            tutorSlug: cell.tutorSlug,
          };
          const key = JSON.stringify([contentScope, candidate.contentHash, candidate.deliveryLevel, candidate.readingDemand, candidate.locale]);
          queueOverviewPrewarm(key, () =>
            prewarmGeneratedOverview(db, candidate, { tenantId, contentScope }),
          );
        }).catch((error: unknown) => {
          learningRouteLog.logger.warn({
            event: "lesson_overview.prewarm_unavailable",
            errorType: error instanceof Error ? error.name : "unknown",
          }, "overview preparation could not start");
        });
      }
      return saved;
    },
  };
}

const SCRIPT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SERVED_GATE_RETIREMENT_PREFIX = "served_gate_rejected:";

/**
 * Withdraw a cached generated script the served-lesson gate rejected, so the
 * cell regenerates instead of serving (and failing on) the same words again.
 *
 * Bounded on purpose. A generator can return the same words twice; retiring
 * each identical copy would buy a model call per request for content already
 * known to be refused. So a script whose content was already withdrawn once
 * for this reason is KEPT: it stays the cell's cached script, the gate refuses
 * it from the verdict cache at no model cost, and the authored fallback
 * serves. A new prompt or model-policy version changes the cache key and
 * generates again.
 *
 * Only an `active` row is touched: a certified row is a promoted artifact
 * with its own review trail and is never retired from the serve path.
 * Returns whether a row was retired.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function retireRejectedGeneratedScript(db: any, input: { scriptId: string; reason: string }): Promise<boolean> {
  if (!SCRIPT_ID_RE.test(input.scriptId)) return false;
  const [row] = await db
    .select({ contentHash: generatedLessonScripts.contentHash })
    .from(generatedLessonScripts)
    .where(and(eq(generatedLessonScripts.id, input.scriptId), eq(generatedLessonScripts.status, "active"), isNull(generatedLessonScripts.retiredAt)))
    .limit(1);
  if (!row) return false;
  if (row.contentHash) {
    const [alreadyWithdrawn] = await db
      .select({ id: generatedLessonScripts.id })
      .from(generatedLessonScripts)
      .where(
        and(
          eq(generatedLessonScripts.contentHash, row.contentHash),
          eq(generatedLessonScripts.status, "retired"),
          sql`${generatedLessonScripts.retirementReason} LIKE ${`${SERVED_GATE_RETIREMENT_PREFIX}%`}`,
        ),
      )
      .limit(1);
    if (alreadyWithdrawn) return false;
  }
  const rows = await db
    .update(generatedLessonScripts)
    .set({
      status: "retired",
      retiredAt: sql`now()`,
      retirementReason: `${SERVED_GATE_RETIREMENT_PREFIX}${input.reason}`.slice(0, 300),
    })
    .where(
      and(
        eq(generatedLessonScripts.id, input.scriptId),
        eq(generatedLessonScripts.status, "active"),
        isNull(generatedLessonScripts.retiredAt),
      ),
    )
    .returning({ id: generatedLessonScripts.id });
  return Array.isArray(rows) && rows.length > 0;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function saveScriptRow(
  db: any,
  cell: LeveledCell,
  row: Parameters<ScriptStore["save"]>[1],
  status: "active" | "candidate" | "reserve",
): Promise<{ id: string }> {
  // R04: every row written through this store carries its grounding key
  // and original inputs — a direct caller that omits them still gets a
  // row the keyed lookup can find and verify.
  const groundingKey = row.groundingKey ?? scriptGroundingKey(cell);
  const generationInputs = row.generationInputs ?? generationInputsFor(cell, groundingKey, curriculumContextFor(cell), new Date());
  const [inserted] = await db
    .insert(generatedLessonScripts)
    .values({
      tutorSlug: cell.tutorSlug,
      subjectKey: row.subjectKey,
      skillCode: cell.skillCode,
      gradeTarget: cell.gradeTarget,
      deliveryLevel: cell.deliveryLevel,
      readingDemand: cell.readingDemand ?? null,
      template: row.template,
      model: row.model,
      qualityLog: row.qualityLog,
      status,
      locale: cell.locale,
      accessPlanClass: cell.accessPlanClass,
      promptVersion: lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
      modelPolicyVersion: MODEL_POLICY_VERSION,
      curriculumVersionRef: cell.curriculumVersionRef ?? null,
      contentHash: row.contentHash,
      safetyGateResult: row.safetyGateResult,
      groundingKey,
      generationInputs,
    })
    .returning({ id: generatedLessonScripts.id });
  return { id: inserted.id };
}

/**
 * The full cross-learner cache-key predicate (ADR 0014 + R04) minus status —
 * shared by the serving lookup, the certified lookup and the pre-generation
 * idempotency check so the three can never drift apart.
 */
function cacheKeyPredicate(cell: LeveledCell) {
  return and(
    eq(generatedLessonScripts.groundingKey, scriptGroundingKey(cell)),
    eq(generatedLessonScripts.tutorSlug, cell.tutorSlug),
    eq(generatedLessonScripts.skillCode, cell.skillCode),
    eq(generatedLessonScripts.gradeTarget, cell.gradeTarget),
    eq(generatedLessonScripts.deliveryLevel, cell.deliveryLevel),
    cell.readingDemand == null
      ? isNull(generatedLessonScripts.readingDemand)
      : eq(generatedLessonScripts.readingDemand, cell.readingDemand),
    eq(generatedLessonScripts.accessPlanClass, cell.accessPlanClass),
    eq(generatedLessonScripts.locale, cell.locale),
    eq(generatedLessonScripts.promptVersion, lessonPromptVersionFor(cell.experienceVersion ?? "v1")),
    eq(generatedLessonScripts.modelPolicyVersion, MODEL_POLICY_VERSION),
    isNull(generatedLessonScripts.retiredAt),
  );
}

const SCRIPT_ROW_COLUMNS = {
  id: generatedLessonScripts.id,
  template: generatedLessonScripts.template,
  model: generatedLessonScripts.model,
  qualityLog: generatedLessonScripts.qualityLog,
  safetyGateResult: generatedLessonScripts.safetyGateResult,
  contentHash: generatedLessonScripts.contentHash,
  createdAt: generatedLessonScripts.createdAt,
  generationInputs: generatedLessonScripts.generationInputs,
} as const;

/**
 * BX03 item 2 — the PRE-GENERATION store: `save` writes `status: 'candidate'`
 * (never selected by prepare, whose lookups bind to 'active' / 'certified'),
 * and `loadActive` answers the idempotency question "does this cell already
 * hold a live script in ANY state" — so a resumed run re-generates nothing
 * that exists as a candidate, a certified script, or a live-generated row.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function candidateScriptStore(db: any): ScriptStore {
  return {
    async loadActive(cell) {
      const [row] = await db
        .select(SCRIPT_ROW_COLUMNS)
        .from(generatedLessonScripts)
        .where(
          and(
            cacheKeyPredicate(cell),
            inArray(generatedLessonScripts.status, ["candidate", "certified", "active"]),
          ),
        )
        .orderBy(desc(generatedLessonScripts.createdAt))
        .limit(1);
      return row ?? null;
    },
    async save(cell, row) {
      return saveScriptRow(db, cell, row, "candidate");
    },
  };
}

/**
 * The generated-lesson RESERVE store (services/lesson-reserve.ts): `save`
 * writes `status: 'reserve'` — the same row format, answer keys and
 * generation inputs as a cached artifact, but never selected by the serving
 * lookup (it binds to 'active') or the certified lookup — and `loadActive`
 * answers null, so every reserve lesson is a FRESH generation for the
 * learner's current cell (a cached artifact would already serve the cell).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function reserveScriptStore(db: any): ScriptStore {
  return {
    async loadActive() {
      return null;
    },
    async save(cell, row) {
      return saveScriptRow(db, cell, row, "reserve");
    },
  };
}

export interface CertifiedScriptRow extends GeneratedScriptRow {
  scorecardSha256: string | null;
  scorecardImageDigest: string | null;
  certifiedAt: Date | null;
}

/** The serve-ready resolution of a PROMOTED (certified) script — the same
 * fields the generated outcome carries, plus the promotion record prepare
 * persists into the serve provenance. */
export interface ResolvedCertifiedScript {
  template: LessonTemplate;
  scriptId: string;
  model: string | null;
  promptVersion: string;
  modelPolicyVersion: string;
  contentHash: string;
  qualityGateResult: Record<string, unknown> | null;
  safetyGateResult: Record<string, unknown> | null;
  generatedAt: Date;
  groundingReceipt: GroundingReceipt;
  certified: {
    scorecardSha256: string | null;
    scorecardImageDigest: string | null;
    certifiedAt: Date | null;
  };
  /** C9: the plan the served lesson realizes (versions and template tags). */
  activityPlan: ActivityPlanSummary;
}

/**
 * BX03 item 4 — resolve the certified script for a cell, with the SAME
 * re-serve honesty rules as the active-cache path: schema re-validation,
 * original-inputs match, and a fresh deterministic grounding receipt whose
 * hard failure refuses the re-serve. Returns null when no certified row
 * exists for this cell on THIS image, or when the row no longer passes —
 * the caller then falls through to the next source in the selection order.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function resolveCertifiedTemplate(
  db: any,
  requestedCell: LeveledCell,
  log: LogLike,
): Promise<ResolvedCertifiedScript | null> {
  // K-T0: the promoted-script cache is keyed by locale exactly like the
  // active cache, so it takes the same per-subject clamp before the read.
  const cell: LeveledCell = {
    ...requestedCell,
    locale: generatedScriptLocaleFor(requestedCell.locale, requestedCell.tutorSlug),
  };
  const row = await loadCertifiedScript(db, cell);
  if (!row) return null;
  const template = validateGeneratedTemplate(row.template, cell);
  if (!template) {
    log.warn(
      { event: "lesson_gen.certified_invalid", cell: templateId(cell), scriptId: row.id },
      "certified script failed schema validation; falling through",
    );
    return null;
  }
  const groundingKey = scriptGroundingKey(cell);
  const original = row.generationInputs ?? null;
  if (!original || original.groundingKey !== groundingKey) {
    log.warn(
      { event: "lesson_gen.certified_inputs_mismatch", cell: templateId(cell), scriptId: row.id },
      "certified script's original inputs do not match the current contract bundle; falling through",
    );
    return null;
  }
  const contentHash = row.contentHash ?? lessonContentHash(template);
  const groundingReceipt = computeGroundingReceipt(cell, template, contentHash, row.model ?? null, {
    original,
    cachedScriptId: row.id,
  });
  if (groundingReceipt.hardFailure) {
    log.warn(
      {
        event: "lesson_gen.certified_grounding_gate_failed",
        cell: templateId(cell),
        scriptId: row.id,
        verdicts: groundingReceipt.validatorVerdicts,
      },
      "certified script failed a deterministic grounding gate; refusing to serve it",
    );
    return null;
  }
  return {
    template,
    scriptId: row.id,
    model: row.model ?? null,
    promptVersion: lessonPromptVersionFor(cell.experienceVersion ?? "v1"),
    modelPolicyVersion: MODEL_POLICY_VERSION,
    contentHash,
    qualityGateResult: row.qualityLog ?? null,
    safetyGateResult: row.safetyGateResult ?? null,
    generatedAt: row.createdAt ?? new Date(),
    groundingReceipt,
    certified: {
      scorecardSha256: row.scorecardSha256,
      scorecardImageDigest: row.scorecardImageDigest,
      certifiedAt: row.certifiedAt,
    },
    activityPlan: activityPlanSummary(activityPlanForCell(cell)),
  };
}

/**
 * BX03 item 4 — the serving lookup for a PROMOTED script: `status:
 * 'certified'` AND the promotion's scorecard was sealed for exactly the
 * image this process is running (`LESSON_IMAGE_DIGEST`). A certified row
 * from an earlier image never serves — every release needs a fresh sealed
 * scorecard and a fresh promotion, same as the boot verifier's rule.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadCertifiedScript(
  db: any,
  cell: LeveledCell,
  imageDigest: string | undefined = process.env.LESSON_IMAGE_DIGEST,
): Promise<CertifiedScriptRow | null> {
  if (!imageDigest || !/^sha256:[0-9a-f]{64}$/.test(imageDigest)) return null;
  const [row] = await db
    .select({
      ...SCRIPT_ROW_COLUMNS,
      scorecardSha256: generatedLessonScripts.scorecardSha256,
      scorecardImageDigest: generatedLessonScripts.scorecardImageDigest,
      certifiedAt: generatedLessonScripts.certifiedAt,
    })
    .from(generatedLessonScripts)
    .where(
      and(
        cacheKeyPredicate(cell),
        eq(generatedLessonScripts.status, "certified"),
        eq(generatedLessonScripts.scorecardImageDigest, imageDigest),
      ),
    )
    .orderBy(desc(generatedLessonScripts.certifiedAt))
    .limit(1);
  return row ?? null;
}
