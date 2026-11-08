import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { createHash } from "node:crypto";
import { eq, and, desc } from "drizzle-orm";
import {
  homeworkArtifacts,
  homeworkAssignments,
  homeworkAssignmentVersions,
  homeworkIntakes,
  homeworkSessions,
  idempotencyKeys,
  languageProfiles,
  learners,
  lookupGoverningProfile,
  users,
  authorizeLearnerRead,
  CAREGIVER_ASSIGNMENTS_READ,
} from "@aivo/db";
import { screenLearnerMessage } from "@aivo/aivo-intelligence-contracts";
import { verifyJWT, JWTPayload } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { checkReplyLanguage, namedResponseLanguage, responseLanguageField } from "../lib/response-language.js";
import { getActiveCurriculumFocus } from "./curriculum.js";
import { emitTutorAudit } from "../lib/audit.js";
import { emitHomeworkCompletedLmsEvent, tutorSlugForTutorSku } from "../lib/lms-activity-event.js";
import {
  completeHomeworkProblemSession,
  problemSessionLedgerEnabled,
  recordHomeworkProblemSession,
} from "../lib/problem-session-ledger.js";
import { supportReasonFrom } from "../lib/scope.js";
import {
  VALIDATOR_VERSION,
  clientAnswerWithholding,
  cleanChoices,
  cleanExpectedAnswer,
  deriveRung,
  guardChildReply,
  learnerSubmittedAnswer,
  stripAnswerKeys,
  withServerAnswerKeys,
  withholdAnswerInGuides,
  type ClientAnswerWithholding,
} from "../lib/answer-withholding.js";
import { loadInterestProfileWire } from "../lib/interestLoader.js";
import {
  brainIdentityFrom,
  fetchBrainContextDetailed,
  homeworkFunctioningLevel,
  homeworkProfileStateOf,
} from "../lib/brain.js";
import {
  buildHomeworkLearnerContext,
  homeworkLearnerContextView,
} from "../lib/homework-learner-context.js";
import { governedRefusal, refusalForLookup, resolveGovernedInstructionalContext } from "../lib/instructional-context.js";
import type { SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import {
  fetchCurriculumContext,
  fetchExternalInstructionalFocus,
  selectExternalFocusEntry,
  externalFocusProvenance,
  isAuthoritativeCurriculumContext,
  isBreakDay,
  legacyUploadsFallbackEnabled,
  toCurriculumFocus,
  curriculumProvenanceColumns,
} from "../lib/curriculum-context.js";
import {
  checkLearnerSessionAccess,
  meterTutorSessionStart,
  sessionDenialPayload,
} from "../lib/entitlements.js";
import {
  heartbeatUsageForLessonSession,
  completeUsageForLessonSession,
} from "@aivo/entitlement-runtime";
import { getTutorKeyForTutorSku, isTutorSku } from "@aivo/billing-entitlements";
import {
  tutorsHomeworkUploadSchema,
  getTutorsHomeworkCapabilitiesSchema,
  tutorsHomeworkCorrectionSchema,
  getTutorsHomeworkRecognitionSchema,
  tutorsHomeworkCancelSchema,
  getTutorsHomeworkLearnerByLearnerIdSchema,
  getTutorsHomeworkByAssignmentIdSchema,
  tutorsHomeworkSessionStartSchema,
  getTutorsHomeworkSessionBySessionIdStateSchema,
  tutorsHomeworkSessionBySessionIdMessageSchema,
  tutorsHomeworkSessionBySessionIdCompleteSchema,
  getTutorsHomeworkParentByParentIdSchema,
} from "./schemas.js";

const logger = createLogger("tutor-svc.homework");
const logReplyLanguage = (event: Record<string, unknown>) => logger.info("model_response_language", event);

const HOMEWORK_SUBJECT_TO_FOCUS: Record<string, string> = {
  MATH: "math",
  ELA: "ela",
  SCIENCE: "science",
  HISTORY: "history",
  CODING: "coding",
  OTHER: "other",
};

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`tutor-svc: ${name} must be set in production`);
  return devDefault;
}
const AI_SVC_URL = requireUrl("AI_SVC_URL", "http://localhost:3004");
const BRAIN_SVC_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:3002");

// Shared secret ai-svc requires on /api/ai/homework/* (ocr, adapt, chat). Prod
// fails fast if unset so a missing token surfaces at boot, not as a 401 storm.
if (IS_PROD && !process.env.INTERNAL_AI_TOKEN) {
  throw new Error(
    "tutor-svc: INTERNAL_AI_TOKEN must be set in production (shared secret with ai-svc).",
  );
}
const INTERNAL_AI_TOKEN = process.env.INTERNAL_AI_TOKEN || "dev-tutor-svc-internal";

// ---- Sprint 02 adapter: problem-session ledger ----------------------------
// Flag-gated, best-effort, service-authenticated: a homework-source problem
// session is created at session START and completed at session END (E3b) —
// see ../lib/problem-session-ledger.ts.

// ---- Sprint 04 adapter: math + science recognizers ---------------------
const MATH_RECOGNIZER_SVC_URL = process.env.MATH_RECOGNIZER_SVC_URL ?? "http://localhost:3062";
const SCIENCE_SOLVER_SVC_URL = process.env.SCIENCE_SOLVER_SVC_URL ?? "http://localhost:3063";

// Both recognizer services require the internal service token; the calls
// below previously omitted it and 401'd whenever the flag was on (Day-One
// audit, gap-ledger rows 3/5). Same token convention as the gradebook call.
function internalServiceHeaders(): Record<string, string> {
  const internalToken =
    process.env.INTERNAL_SERVICE_TOKEN ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token");
  return {
    "content-type": "application/json",
    "x-internal-service": "tutor-svc",
    "x-service-token": internalToken,
  };
}

function advancedContentGeneratorsEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

interface MathRecognizerSummary {
  recognizedExpression?: string;
  misconceptions: Array<{ id: string; label: string }>;
  feedbackHint?: string;
  correctness?: boolean;
  confidence: number;
}

async function callMathRecognizer(input: {
  learnerId: string;
  problemSessionId?: string;
  prompt?: string;
  finalAnswer?: string | number;
  typedWork?: string;
  skillCode?: string;
}): Promise<MathRecognizerSummary | undefined> {
  if (!advancedContentGeneratorsEnabled()) return undefined;
  try {
    const res = await fetch(`${MATH_RECOGNIZER_SVC_URL}/api/math-recognizer/recognize`, {
      method: "POST",
      headers: internalServiceHeaders(),
      body: JSON.stringify({ ...input, subject: "math" }),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as MathRecognizerSummary;
  } catch {
    return undefined;
  }
}

interface ScienceSolverSummary {
  reasoningType: string;
  observedStrengths: string[];
  missingElements: string[];
  nextHint: string;
  confidence: number;
}

async function callScienceSolver(input: {
  learnerId: string;
  problemSessionId?: string;
  topic?: string;
  prompt: string;
  response: string | Record<string, unknown>;
  expectedReasoningType?:
    | "classification"
    | "sequence"
    | "hypothesis"
    | "observation"
    | "cause_effect";
}): Promise<ScienceSolverSummary | undefined> {
  if (!advancedContentGeneratorsEnabled()) return undefined;
  try {
    const res = await fetch(`${SCIENCE_SOLVER_SVC_URL}/api/science-solver/analyze`, {
      method: "POST",
      headers: internalServiceHeaders(),
      body: JSON.stringify(input),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as ScienceSolverSummary;
  } catch {
    return undefined;
  }
}

// ---- Sprint 10 adapter: responsible-AI evaluation -----------------------
const RESPONSIBLE_AI_SVC_URL = process.env.RESPONSIBLE_AI_SVC_URL ?? "http://localhost:3071";

function responsibleAiGuardrailsEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/**
 * Red-team G06: explicit required-policy outcomes. The pre-fix client
 * collapsed "flag off", "service failed" and "timed out" into the same
 * undefined as "no result", so a mandatory policy silently became optional
 * exactly during dependency failures.
 */
type ResponsibleAiOutcome =
  | { outcome: "not_applicable" }
  | { outcome: "unavailable" }
  | { outcome: "pass" | "deny"; severity?: string; recommendedAction?: string };

async function evaluateResponsibleAiHomework(input: {
  learnerId: string;
  inputSummary: string;
  output: unknown;
}): Promise<ResponsibleAiOutcome> {
  if (!responsibleAiGuardrailsEnabled()) return { outcome: "not_applicable" };
  try {
    const res = await fetch(`${RESPONSIBLE_AI_SVC_URL}/api/responsible-ai/evaluate`, {
      method: "POST",
      // BX07: responsible-ai-svc's /evaluate requires x-service-token
      // (require-service-token.ts). The pre-fix call sent content-type only,
      // so every evaluation 401'd and read as "unavailable".
      headers: internalServiceHeaders(),
      body: JSON.stringify({
        learnerId: input.learnerId,
        contextType: "homework",
        inputSummary: input.inputSummary,
        output: input.output,
        // Red-team HW-06: a mandatory-policy denial is ENFORCED by the
        // caller (the flagged reply is replaced before display/persist) —
        // warn mode logged the denial and served the output anyway.
        policyMode: "enforce",
      }),
    });
    if (!res.ok) return { outcome: "unavailable" };
    const data = (await res.json()) as { allowed?: boolean; severity?: string; recommendedAction?: string };
    return {
      outcome: data.allowed === false ? "deny" : "pass",
      severity: data.severity,
      recommendedAction: data.recommendedAction,
    };
  } catch {
    return { outcome: "unavailable" };
  }
}

/**
 * BX07: the LOCAL integrity validator is the shared answer-withholding/1
 * check (@aivo/answer-withholding, see lib/answer-withholding.ts). It runs
 * on EVERY homework reply after ai-svc returns — regardless of feature
 * flags and of the responsible-AI outcome — as defense in depth behind
 * ai-svc's own enforcement loop. The previous pattern list
 * (homework-local-leakage/1) only ran while the evaluator was unavailable
 * and missed mid-reply leaks such as "Great job! 6×7 is 42".
 */
export const LOCAL_INTEGRITY_POLICY_VERSION = VALIDATOR_VERSION;

/**
 * Red-team HW-06: the deterministic line served in place of a reply the
 * responsible-AI policy denied. Mirrors ai-svc's safe_chat_fallback posture —
 * supportive, no content from the denied output.
 */
export const HOMEWORK_INTEGRITY_FALLBACK =
  "Let's slow down and work through this together. Tell me what the problem is asking in your own words, and we'll take the next step from there.";

/**
 * Red-team G02: ONE shape-normalization adapter for stored homework problem
 * rows. Three shapes are supported: adapted rows
 * ({problem_number, adapted, original}), raw OCR rows — the fallback the
 * adapter serves after a failed adaptation — ({number, problem_text|text}),
 * and bare strings. The pre-fix current-item lookup matched only
 * `problem_number`, so a raw OCR "number: 7" row could never be found and
 * the recognizers fell back to the wrong problem.
 */
export function normalizeHomeworkProblem(
  p: unknown,
  position: number,
): { itemNumber: string; text: string } {
  if (typeof p === "string") return { itemNumber: String(position), text: p.trim() };
  if (p == null || typeof p !== "object") return { itemNumber: String(position), text: "" };
  const row = p as Record<string, unknown>;
  const num = row.problem_number ?? row.number ?? position;
  // HW-1 step 3: Classroom Sync companion rows ({id, prompt}) are read too.
  const text = String(
    row.adapted || row.original || row.problem_text || row.text || row.prompt || "",
  ).trim();
  return { itemNumber: String(num), text };
}

/**
 * BX07: the current problem resolved SERVER-side from the stored assignment
 * rows by the normalized item number (same matching as G02). Carries the
 * server-held answer key and the choice texts for the validator only; the
 * key never reaches a client or a prompt.
 */
export function resolveCurrentHomeworkProblem(
  problems: unknown,
  currentProblemNumber: unknown,
): { itemNumber: string; text: string; expectedAnswer: string | null; choices: string[] | null } | null {
  if (currentProblemNumber == null || !Array.isArray(problems)) return null;
  const wanted = String(currentProblemNumber);
  for (let i = 0; i < problems.length; i += 1) {
    const normalized = normalizeHomeworkProblem(problems[i], i + 1);
    if (normalized.itemNumber !== wanted) continue;
    const row =
      problems[i] && typeof problems[i] === "object" ? (problems[i] as Record<string, unknown>) : {};
    return {
      ...normalized,
      expectedAnswer: cleanExpectedAnswer(row.expected_answer ?? row.expectedAnswer),
      choices: cleanChoices(row.choices),
    };
  }
  return null;
}

/**
 * BX07: assistant turns already served on one problem, counted from the
 * stored transcript (each turn is stamped with the server-resolved item
 * number). Safety-route lines are not hints.
 */
export function homeworkHintCount(messages: unknown, itemNumber: string | null): number {
  if (!Array.isArray(messages)) return 0;
  let n = 0;
  for (const m of messages) {
    if (!m || typeof m !== "object") continue;
    const row = m as { role?: unknown; safetyRoute?: unknown; problemNumber?: unknown };
    if (row.role !== "assistant" || row.safetyRoute === true) continue;
    const stamped = row.problemNumber == null ? null : String(row.problemNumber);
    if (stamped === itemNumber) n += 1;
  }
  return n;
}

const SUBJECT_TO_SKU: Record<string, string> = {
  MATH: "ADDON_TUTOR_MATH",
  ELA: "ADDON_TUTOR_ELA",
  SCIENCE: "ADDON_TUTOR_SCIENCE",
  HISTORY: "ADDON_TUTOR_HISTORY",
  CODING: "ADDON_TUTOR_CODING",
};

/**
 * HW-1 step 4: the neutral homework persona ai-svc serves when no subject
 * tutor resolves (detected "OTHER", or a subject without a tutor). The
 * pre-HW-1 fallback was the Math tutor for every such item.
 */
export const HOMEWORK_GENERAL_PERSONA_SKU = "HOMEWORK_GENERAL";

/**
 * HW-1 e: a typed OCR failure for the client. ai-svc answers the reading
 * model's failures as `{detail: {error: {code, retryable, message}}}`; any
 * other non-OK reply is reported as the generic retryable failure. Never a
 * READY assignment with zero problems.
 */
export function homeworkOcrFailure(
  status: number,
  bodyText: string,
): { status: 400 | 429 | 502; body: Record<string, unknown> } {
  let ocr: { code: string; retryable: boolean; message: string; reason?: string } = {
    code: "ocr_unavailable",
    retryable: true,
    message: "We couldn't read this photo. Try again or type it.",
  };
  try {
    const parsed = JSON.parse(bodyText) as { detail?: { error?: Record<string, unknown> } };
    const err = parsed?.detail?.error;
    if (err && typeof err.code === "string" && err.code.startsWith("ocr_")) {
      ocr = {
        code: err.code,
        retryable: err.retryable === true,
        message: typeof err.message === "string" ? err.message : ocr.message,
        ...(typeof err.reason === "string" ? { reason: err.reason } : {}),
      };
    }
  } catch {
    /* non-JSON upstream body: keep the generic typed failure */
  }
  // Every reading failure keeps tutor-svc's 502 ("OCR processing failed"):
  // the shipped web and mobile clients map exactly that status to the
  // "couldn't read this photo" screen (HomeworkIntakeClient / Homework.tsx).
  // The typed reason rides in the body (`ocr.code`) for HF-1. Tenant (400)
  // and budget (429) refusals keep their own status.
  return {
    status: status === 429 ? 429 : status === 400 ? 400 : 502,
    body: {
      error: "OCR processing failed",
      code: "homework_ocr_failed",
      ocr,
      // HF-1: the two actions the client offers.
      actions: ["retry", "type_instead"],
    },
  };
}

/**
 * HW-3 / HW-4.1: the learner's instruction language from the language store
 * (never the device locale). Best-effort: null when unreadable.
 */
async function loadInstructionLanguage(db: any, learnerId: string): Promise<string | null> {
  try {
    const [row] = await db
      .select({
        preferred: languageProfiles.preferredInstructionLanguage,
        primary: languageProfiles.primaryLanguage,
      })
      .from(languageProfiles)
      .where(eq(languageProfiles.learnerId, learnerId))
      .limit(1);
    const value = row?.preferred || row?.primary;
    return typeof value === "string" && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/**
 * HW-3: break cadence (minutes) from the access plan's break policy:
 * frequent → 5, standard → 10, minimal → none (breaks on request only). No
 * plan → none: the break button stays available either way.
 */
export function homeworkBreakCadenceMinutes(ctx: { access_plan: Record<string, unknown> | null }): number | null {
  const policy = ctx.access_plan?.breakPolicy;
  if (policy === "frequent") return 5;
  if (policy === "standard") return 10;
  return null;
}

export function isHomeworkBreakDue(input: {
  cadenceMinutes: number | null;
  startedAt: Date | string | null;
  lastBreakPromptAt: string | null;
  now: Date;
}): boolean {
  if (!input.cadenceMinutes) return false;
  const since = input.lastBreakPromptAt ?? input.startedAt;
  if (!since) return false;
  const t = new Date(since).getTime();
  if (Number.isNaN(t)) return false;
  return input.now.getTime() - t >= input.cadenceMinutes * 60_000;
}

/**
 * R08: resolve the tutor from REAL subject facts — the detected subject
 * (OCR/alignment enum) when present, else the assignment's own subject.
 * The pre-fix fallback sent every unresolved subject to the Math tutor,
 * misrouting other subjects and their entitlement checks; an unresolvable
 * subject now returns null and runs ungated by a subject tutor rather than
 * gated by the WRONG one.
 */
export function resolveHomeworkTutorSku(
  detectedSubject: string | null | undefined,
  assignmentSubject: string | null | undefined,
): string | null {
  const detectedKey = String(detectedSubject ?? "").trim().toUpperCase();
  if (SUBJECT_TO_SKU[detectedKey]) return SUBJECT_TO_SKU[detectedKey];
  const subjectKey = String(assignmentSubject ?? "").trim().toUpperCase();
  return SUBJECT_TO_SKU[subjectKey] ?? null;
}

async function extractAuth(request: FastifyRequest): Promise<JWTPayload | null> {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    const cookieHeader = request.headers.cookie || "";
    const match = cookieHeader.match(/access_token=([^;]+)/);
    if (!match) return null;
    try {
      return await verifyJWT(match[1]);
    } catch {
      return null;
    }
  }
  try {
    return await verifyJWT(authHeader.slice(7));
  } catch {
    return null;
  }
}

async function verifyLearnerOwnership(
  db: any,
  learnerId: string,
  authUser: JWTPayload,
  request: FastifyRequest,
): Promise<boolean> {
  if (authUser.sub === learnerId) return true;
  // Signed by identity-svc: a LEARNER token's sub is the learner's users.id;
  // the learners-row id rides in the learnerId claim (mobile-e2e run #176:
  // a PIN session 403'd on its own homework list).
  if (typeof authUser.learnerId === "string" && authUser.learnerId === learnerId) return true;

  const [learner] = await db
    .select({ parentId: learners.parentId, tenantId: learners.tenantId, userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId));

  if (!learner) return false;

  // Admin child-level access follows the platform drilldown convention
  // (learner-access resolver / iep-svc parity): an explicit audited
  // x-support-reason is required, and a DISTRICT_ADMIN stays inside their
  // own tenant. A bare role claim is never authority over a child.
  if (authUser.role === "PLATFORM_ADMIN" || authUser.role === "DISTRICT_ADMIN") {
    if (
      authUser.role === "DISTRICT_ADMIN" &&
      (!authUser.tenantId || learner.tenantId !== authUser.tenantId)
    ) {
      return false;
    }
    const reason = supportReasonFrom(request);
    if (!reason) return false;
    // Durable, hash-chained drilldown row — the SAME control lib/scope.ts
    // loadAuthorizedLearner emits. A process log line is ephemeral and
    // outside the tamper-evident audit chain regulators and parent
    // dashboards trace; the grant is only auditable if it lands in
    // audit_events. Attribution only (route, reason, role) — never
    // learner content.
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_SUPPORT_ACCESS_READ",
      tenantId: learner.tenantId ?? null,
      learnerId,
      sessionId: null,
      resourceType: "learner_scope",
      details: { route: request.url, supportReason: reason, role: authUser.role },
    });
    return true;
  }

  return learner.parentId === authUser.sub || learner.userId === authUser.sub;
}

/**
 * READ authority for the learner's homework reads — the list, one
 * assignment, its recognition, and a homework session's state (decision 3,
 * workstream G:
 * "anything granted is available to the granted caregiver").
 *
 * `verifyLearnerOwnership` admits only the learner, the owning parent and the
 * audited admin drilldown — so the caregiver assignments page could not load
 * homework even with an accepted grant. This read keeps every one of those
 * paths unchanged (the admin drilldown, its `x-support-reason` requirement,
 * its DISTRICT_ADMIN tenant fence and its durable TUTOR_SUPPORT_ACCESS_READ
 * row all still run through `verifyLearnerOwnership`, and an admin never
 * falls through to the policy below), and then decides everyone else on the
 * canonical learner read policy (@aivo/db `authorizeLearnerRead`) with
 * CAREGIVER_ASSIGNMENTS_READ — the policy family-svc already uses for
 * "homework shared with a learner". That admits a co-parent, a live
 * (tombstone-aware) teacher link, an active caseload, and a caregiver grant
 * carrying `caregiver.assignments.view` / `caregiver.dashboard.view` /
 * `caregiver.progress.view`; a revoked, suspended or expired grant, or one
 * without those keys, is denied with the policy reason. A lookup failure is
 * a denial (`authorization_unavailable`), never a 500. Writes keep
 * `verifyLearnerOwnership`.
 */
type HomeworkReadDecision = { allow: true } | { allow: false; reason: string | null };

async function authorizeHomeworkLearnerRead(
  db: any,
  learnerId: string,
  authUser: JWTPayload,
  request: FastifyRequest,
): Promise<HomeworkReadDecision> {
  const role = String(authUser.role ?? "");
  if (role === "PLATFORM_ADMIN" || role === "DISTRICT_ADMIN") {
    // The audited support drilldown, exactly as before — no policy fallback.
    return (await verifyLearnerOwnership(db, learnerId, authUser, request))
      ? { allow: true }
      : { allow: false, reason: null };
  }
  if (await verifyLearnerOwnership(db, learnerId, authUser, request)) return { allow: true };
  try {
    const decision = await authorizeLearnerRead(
      db,
      {
        sub: String(authUser.sub ?? ""),
        tenantId: String(authUser.tenantId ?? ""),
        role,
        learnerId: typeof authUser.learnerId === "string" ? authUser.learnerId : undefined,
      },
      learnerId,
      CAREGIVER_ASSIGNMENTS_READ,
    );
    return decision.allow ? { allow: true } : { allow: false, reason: decision.reason };
  } catch {
    return { allow: false, reason: "authorization_unavailable" };
  }
}

/**
 * The one denial body every homework READ sends: the existing error string
 * (clients show it), the stable `learner_access_denied` code, and the policy
 * reason when the canonical policy decided.
 */
function sendHomeworkReadDenied(reply: FastifyReply, access: HomeworkReadDecision, error: string) {
  return reply.code(403).send({
    error,
    code: "learner_access_denied",
    ...(!access.allow && access.reason ? { reason: access.reason } : {}),
  });
}

// Red-team HW-04: the previous writeMasteryUpdate converted SELF-REPORTED
// completion counts (client request fields, zero verified answers) into a
// gradebook masteryScore of up to 100 under skill `homework_<subject>`. That
// writeback is removed: a homework session's completion is participation
// evidence only, recorded on the session row (problemsAttempted/Completed,
// completionQuality as the self-report ratio) and in the audit event. Skill
// mastery requires verified rubric/task evidence through the canonical
// evidence paths. Historical gradebook rows written under
// `homework_<subject>` with sessionType "homework" predate this change and
// need a documented reconciliation (see docs handoff) — they are not deleted
// or rewritten from here.

// ---- B03 (frontend audit F04): correction / read / version helpers --------

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{1,200}$/;

/** Idempotency-Key header, validated; null when absent or malformed. */
export function homeworkIdempotencyKey(request: FastifyRequest): string | null {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim() : "";
  return IDEMPOTENCY_KEY_RE.test(key) ? key : null;
}

/** Stored replay for (tenant, route, key) against the shared idempotency_keys
 * table. A reused key with a DIFFERENT request body is a 409 conflict. */
async function homeworkIdempotencyReplay(
  db: any,
  args: { tenantId: string | null; route: string; key: string; requestHash: string },
): Promise<{ replay: { status: number; body: unknown } | null; conflict: boolean }> {
  const [saved] = await db
    .select()
    .from(idempotencyKeys)
    .where(and(
      eq(idempotencyKeys.tenantId, args.tenantId ?? ""),
      eq(idempotencyKeys.route, args.route),
      eq(idempotencyKeys.idempotencyKey, args.key),
    ))
    .limit(1);
  if (!saved) return { replay: null, conflict: false };
  const body = saved.responseBody as { requestHash?: string; result?: unknown } | null;
  if (body?.requestHash && body.requestHash !== args.requestHash) {
    return { replay: null, conflict: true };
  }
  return { replay: { status: saved.responseStatus ?? 200, body: body?.result ?? null }, conflict: false };
}

async function homeworkIdempotencyStore(
  db: any,
  args: { tenantId: string | null; route: string; key: string; requestHash: string; status: number; result: unknown },
): Promise<void> {
  await db
    .insert(idempotencyKeys)
    .values({
      tenantId: args.tenantId ?? "",
      route: args.route,
      idempotencyKey: args.key,
      responseBody: { requestHash: args.requestHash, result: args.result },
      responseStatus: args.status,
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
    })
    .onConflictDoNothing();
}

function homeworkRequestHash(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload ?? null)).digest("hex");
}

export type HomeworkPageStatus = "recognized" | "partial" | "failed" | "pending";

/** The page/recognition projection from OCR facts — never a re-run of OCR. */
export function homeworkRecognitionOf(args: {
  problems: unknown[];
  rawText: string | null;
  status: string;
}): { pages: Array<{ index: number; status: HomeworkPageStatus }>; questions: unknown[] } {
  const status: HomeworkPageStatus =
    args.status === "PROCESSING"
      ? "pending"
      : args.problems.length > 0
        ? "recognized"
        : args.rawText && args.rawText.trim()
          ? "partial"
          : "failed";
  return { pages: [{ index: 0, status }], questions: args.problems };
}

/** The version row for (assignment, version), or the legacy v1 synthesized
 * from the assignment's own OCR columns (uploads that predate 0356). */
async function loadAssignmentVersion(db: any, assignment: any, version: number): Promise<{
  version: number;
  subject: string | null;
  tutorSku: string | null;
  artifactId: string | null;
  pageIndex: number;
  recognition: { pages: Array<{ index: number; status: HomeworkPageStatus }>; questions: unknown[] };
  selectedProblem: unknown;
  provenance: Record<string, unknown>;
} | null> {
  const [row] = await db
    .select()
    .from(homeworkAssignmentVersions)
    .where(and(
      eq(homeworkAssignmentVersions.assignmentId, assignment.id),
      eq(homeworkAssignmentVersions.version, version),
    ))
    .limit(1);
  if (row) {
    return {
      version: row.version,
      subject: row.subject ?? null,
      tutorSku: row.tutorSku ?? null,
      artifactId: row.artifactId ?? null,
      pageIndex: row.pageIndex ?? 0,
      recognition: (row.recognition ?? { pages: [], questions: [] }) as never,
      selectedProblem: row.selectedProblem ?? null,
      provenance: (row.provenance ?? {}) as Record<string, unknown>,
    };
  }
  if (version !== 1) return null;
  const problems = stripAnswerKeys(assignment.extractedProblems ?? []) as unknown[];
  return {
    version: 1,
    subject: String(assignment.detectedSubject ?? assignment.subject ?? "").toUpperCase() || null,
    tutorSku: resolveHomeworkTutorSku(assignment.detectedSubject, assignment.subject),
    artifactId: assignment.artifactId ?? null,
    pageIndex: 0,
    recognition: homeworkRecognitionOf({
      problems,
      rawText: assignment.extractedText ?? null,
      status: assignment.status,
    }),
    selectedProblem: null,
    provenance: { legacy: true },
  };
}

export function registerHomeworkRoutes(app: FastifyInstance, db: any) {
  app.post(
    "/api/tutors/homework/upload",
    { schema: tutorsHomeworkUploadSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { learnerId, imageBase64, textInput, mimeType } = request.body as any;
      if (!learnerId) {
        return reply.code(400).send({ error: "learnerId is required" });
      }

      const hasAccess = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }

      // CC-07 follow-up: the learner's authoritative tenant (learners.tenant_id)
      // rides with every ai-svc hosted call so OCR + adaptation spend is
      // budget-checked and charged; ai-svc refuses an image OCR without it.
      const [uploadTenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      const uploadTenantId: string | null = uploadTenantRow?.tenantId ?? null;

      // Profile Visibility & Recap §1: the same governed-profile outcomes as
      // the lesson shell, decided BEFORE the child's homework is sent to OCR
      // or adaptation — withdrawn consent / a guardian change request stops
      // new processing; an unreadable profile is a recoverable refusal, never
      // an adaptation silently missing required accommodations.
      const uploadLookup = uploadTenantId ? await lookupGoverningProfile(db, { tenantId: uploadTenantId, learnerId }) : null;
      const uploadRefusal = uploadLookup ? refusalForLookup(uploadLookup) : null;
      if (uploadRefusal) return reply.code(uploadRefusal.status).send(uploadRefusal.body);

      // B03: idempotent submit — a retried upload with the same key replays
      // the stored result instead of re-running OCR and inserting a second
      // assignment. A reused key with a different body is a typed conflict.
      const uploadIdemKey = homeworkIdempotencyKey(request);
      const uploadIdemRoute = `homework-upload:${learnerId}`;
      const uploadRequestHash = homeworkRequestHash({ learnerId, imageBase64: imageBase64 ?? null, textInput: textInput ?? null, mimeType: mimeType ?? null });
      if (uploadIdemKey) {
        const { replay, conflict } = await homeworkIdempotencyReplay(db, {
          tenantId: uploadTenantId,
          route: uploadIdemRoute,
          key: uploadIdemKey,
          requestHash: uploadRequestHash,
        });
        if (conflict) {
          return reply.code(409).send({ error: "Idempotency-Key reused with a different request", code: "idempotency_key_conflict" });
        }
        if (replay) return reply.code(replay.status as 200).send(replay.body);
      }

      try {
        const ocrRes = await fetch(`${AI_SVC_URL}/api/ai/homework/ocr`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
          body: JSON.stringify({
            image_base64: imageBase64 || null,
            text_input: textInput || null,
            mime_type: mimeType || "image/jpeg",
            tenant_id: uploadTenantId,
          }),
        });

        if (!ocrRes.ok) {
          const failure = homeworkOcrFailure(ocrRes.status, await ocrRes.text());
          return reply.code(failure.status).send(failure.body);
        }

        const ocrData: any = await ocrRes.json();
        const detectedSubject = ocrData.detected_subject?.subject || "OTHER";
        const requiredSku = SUBJECT_TO_SKU[detectedSubject];

        // Canonical per-learner entitlement gate (same policy as session
        // start): the learner's EFFECTIVE plan decides — per-learner
        // assignment → tenant subscription → Free — not the legacy per-SKU
        // add-on table, which locked out entitled Free/Pro/Premium learners
        // that never bought a standalone tutor add-on. Service callers
        // bypass, matching the chat/agent/session paths.
        if (authUser.role !== "service" && requiredSku && isTutorSku(requiredSku)) {
          const [learnerTenantRow] = await db
            .select({ tenantId: learners.tenantId })
            .from(learners)
            .where(eq(learners.id, learnerId));
          const gate = await checkLearnerSessionAccess({
            db,
            learnerId,
            tenantId: learnerTenantRow?.tenantId ?? null,
            tutorKey: getTutorKeyForTutorSku(requiredSku),
          });
          if (gate && !gate.access.allowed) {
            // B03: typed split — an exhausted weekly quota is a 402 (the
            // learner IS entitled; the window is spent), any other denial a
            // 403 not_entitled. The payload keeps every legacy field.
            const quota = gate.access.denialReason === "quota_exhausted";
            return reply.code(quota ? 402 : 403).send({
              ...sessionDenialPayload(gate.access),
              code: quota ? "quota_exhausted" : "not_entitled",
              // Locked-state fields the homework clients key on (web + mobile).
              locked: true,
              requiredSku,
              detectedSubject,
            });
          }
        }

        // HW-1 step 2: the profile STATE is kept — an unreadable profile is
        // taught at SUPPORTED and reported, never read as "least support".
        const brainFetch = await fetchBrainContextDetailed(learnerId);
        const functioningLevel = homeworkFunctioningLevel(brainFetch);
        const profileState = homeworkProfileStateOf(brainFetch.state);

        // Four-area Discovery P04: resolve the ONE per-subject instructional
        // context for the canonicalised detected subject and adapt against IT
        // (the subject band + reading demand), not the aggregate. Persisted on
        // the assignment so a later homework session can detect staleness.
        let instructionalContext: SubjectInstructionalContext | undefined;
        if (uploadTenantId && uploadLookup) {
          const governed = await resolveGovernedInstructionalContext(db, {
            tenantId: uploadTenantId,
            learnerId,
            subject: detectedSubject.toLowerCase(),
            lookup: uploadLookup,
          });
          if (governed.status === "governed") instructionalContext = governed.context;
        }

        // HW-3: the ONLY learner data ai-svc receives for this adaptation.
        const learnerContext = buildHomeworkLearnerContext({
          learnerId,
          tenantId: uploadTenantId,
          fetched: brainFetch,
          subject: detectedSubject.toLowerCase(),
          instructionalContext,
          instructionLanguage: await loadInstructionLanguage(db, learnerId),
        });

        let adaptedProblems: any[] = [];
        if (ocrData.problems && ocrData.problems.length > 0) {
          try {
            const adaptRes = await fetch(`${AI_SVC_URL}/api/ai/homework/adapt`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
              body: JSON.stringify({
                extracted_problems: ocrData.problems,
                brain_context: learnerContext,
                functioning_level: functioningLevel,
                profile_state: profileState,
                subject: detectedSubject.toLowerCase(),
                tenant_id: uploadTenantId,
                instructional_context: instructionalContext,
              }),
            });

            if (adaptRes.ok) {
              const adaptData: any = await adaptRes.json();
              adaptedProblems = adaptData.adapted_problems || [];
            }
          } catch (err) {
            logger.error("Adaptation failed, using raw problems", { err: String(err) });
          }
        }

        const rawProblems = ocrData.problems || [];
        const finalStatus = rawProblems.length > 0 ? "READY" : "FAILED";

        // B03: the uploaded page is a durable artifact every later version
        // references — a correction never re-uploads or edits it.
        let artifactId: string | null = null;
        if (imageBase64) {
          const [artifact] = await db
            .insert(homeworkArtifacts)
            .values({
              learnerId,
              mimeType: mimeType || "image/jpeg",
              sha256: createHash("sha256").update(String(imageBase64)).digest("hex"),
              byteSize: Buffer.byteLength(String(imageBase64), "base64"),
              storage: "inline",
              contentBase64: String(imageBase64),
            })
            .returning({ id: homeworkArtifacts.id });
          artifactId = artifact?.id ?? null;
        }

        const [assignment] = await db
          .insert(homeworkAssignments)
          .values({
            learnerId,
            // B03: version contract — the upload IS version 1.
            currentVersion: 1,
            artifactId,
            subject: detectedSubject.toLowerCase(),
            originalFileType: mimeType || "text/plain",
            extractedText: ocrData.raw_text || textInput || "",
            extractedProblems: rawProblems,
            // BX07: each adapted row keeps its server-held expected_answer
            // (validated); every client-facing serialization strips it. The
            // learner-rendered guide fields (parent_guide,
            // accommodation_notes) are checked against the row's own key
            // and dropped when they would state the answer.
            adaptedProblems:
              adaptedProblems.length > 0
                ? withholdAnswerInGuides(withServerAnswerKeys(adaptedProblems), { record: true })
                : rawProblems,
            homeworkMode: functioningLevel,
            status: finalStatus,
            detectedSubject,
            subjectConfidence: String(ocrData.detected_subject?.confidence || 0),
            // P04 provenance: the governing revision + context the adaptation
            // was produced under, and its fingerprint (the staleness check).
            profileRevisionId: instructionalContext?.governedProfileRevisionId ?? null,
            instructionalContext: instructionalContext ?? null,
            instructionalContextFingerprint: instructionalContext?.fingerprint ?? null,
          })
          .returning();

        // B03: immutable version 1 — the recognized questions, the artifact
        // reference and the capture/recognition provenance all live on it.
        const recognitionV1 = homeworkRecognitionOf({
          problems: rawProblems,
          rawText: ocrData.raw_text || textInput || null,
          status: finalStatus,
        });
        await db.insert(homeworkAssignmentVersions).values({
          assignmentId: assignment.id,
          version: 1,
          subject: detectedSubject,
          tutorSku: requiredSku ?? null,
          artifactId,
          pageIndex: 0,
          recognition: recognitionV1,
          selectedProblem: null,
          provenance: {
            capture: {
              capturedBy: authUser.sub,
              capturedAt: new Date().toISOString(),
              mimeType: mimeType || "text/plain",
            },
            recognition: {
              engine: "ai-svc:/api/ai/homework/ocr",
              engineVersion: ocrData.engine_version ?? null,
              // HW-1: which Aivo reading-model deployment read the page.
              model: ocrData.model ?? null,
              deploymentId: ocrData.deployment_id ?? null,
              modelVersion: ocrData.model_version ?? null,
              confirmThreshold: ocrData.confirm_threshold ?? null,
              confidence: ocrData.detected_subject?.confidence ?? null,
            },
          },
          createdBy: authUser.sub,
        });

        const [learnerTenantRow] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, learnerId));
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_HOMEWORK_SUBMITTED",
          tenantId: learnerTenantRow?.tenantId ?? null,
          learnerId,
          sessionId: null,
          details: {
            assignmentId: assignment.id,
            subject: assignment.subject,
            detectedSubject,
            problemCount: rawProblems.length,
            status: finalStatus,
          },
        });

        const uploadResult = {
          assignment: {
            id: assignment.id,
            subject: assignment.subject,
            status: assignment.status,
            homeworkMode: assignment.homeworkMode,
            detectedSubject,
            problemCount: rawProblems.length,
            adaptedCount: adaptedProblems.length,
            createdAt: assignment.createdAt,
            // B03: version contract fields.
            version: 1,
            artifactId,
            // HW-1 d: problems read below the confidence threshold are shown
            // for the child or adult to confirm, fix, retake or type — never
            // guessed. Each stored problem row carries needs_confirmation.
            needsConfirmationCount: Number(ocrData.needs_confirmation_count ?? 0),
            confirmThreshold: ocrData.confirm_threshold ?? null,
            // HW-1 step 2: approved | stale | unavailable.
            profileState,
          },
          // HW-3: presentation-only projection of the learner context.
          learnerContext: homeworkLearnerContextView(learnerContext),
        };
        if (uploadIdemKey) {
          await homeworkIdempotencyStore(db, {
            tenantId: uploadTenantId,
            route: uploadIdemRoute,
            key: uploadIdemKey,
            requestHash: uploadRequestHash,
            status: 200,
            result: uploadResult,
          });
        }
        return uploadResult;
      } catch (err: any) {
        return reply.code(500).send({ error: "Upload failed", detail: err.message });
      }
    },
  );

  // ---- B03: capabilities — which subjects THIS surface really supports ----
  // The UI shows only what this returns; worksheet OCR covers the five
  // SKU-mapped subjects, not every tutor.
  app.get(
    "/api/tutors/homework/capabilities",
    { schema: getTutorsHomeworkCapabilitiesSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { learnerId } = request.query as { learnerId?: string };
      if (!learnerId) return reply.code(400).send({ error: "learnerId is required" });
      const hasAccess = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      return {
        uploadSubjects: Object.keys(SUBJECT_TO_SKU),
        // Typed homework routes through the generic detector, which also
        // accepts out-of-map subjects as OTHER.
        typedSubjects: [...Object.keys(SUBJECT_TO_SKU), "OTHER"],
        multiPage: false,
        maxPages: 1,
      };
    },
  );

  // ---- B03: correction — a new immutable version, same assignment ---------
  app.post(
    "/api/tutors/homework/:assignmentId/correction",
    { schema: tutorsHomeworkCorrectionSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { assignmentId } = request.params as { assignmentId: string };
      const body = (request.body ?? {}) as {
        learnerId?: string;
        expectedVersion?: number;
        subject?: string;
        questionIndex?: number;
        typedCorrection?: string;
        supportChoice?: string;
      };
      if (!body.learnerId || typeof body.expectedVersion !== "number") {
        return reply.code(400).send({ error: "learnerId and expectedVersion are required" });
      }

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      // Wrong learner (or a learner id that is not this assignment's) is a
      // typed 403 BEFORE ownership details leak.
      if (assignment.learnerId !== body.learnerId) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      const hasAccess = await verifyLearnerOwnership(db, assignment.learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      const [tenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, assignment.learnerId));
      const tenantId: string | null = tenantRow?.tenantId ?? null;

      // Subject correction must stay inside what worksheet upload supports.
      const correctedSubject = body.subject ? String(body.subject).trim().toUpperCase() : null;
      if (correctedSubject && !SUBJECT_TO_SKU[correctedSubject]) {
        return reply.code(422).send({
          error: `"${correctedSubject}" is not a supported upload subject`,
          code: "subject_not_supported_for_upload",
          supportedSubjects: Object.keys(SUBJECT_TO_SKU),
        });
      }

      // Idempotent correction: the same key replays the SAME new version.
      const idemKey = homeworkIdempotencyKey(request);
      const idemRoute = `homework-correction:${assignmentId}`;
      const requestHash = homeworkRequestHash({
        learnerId: body.learnerId,
        expectedVersion: body.expectedVersion,
        subject: correctedSubject,
        questionIndex: body.questionIndex ?? null,
        typedCorrection: body.typedCorrection ?? null,
        supportChoice: body.supportChoice ?? null,
      });
      if (idemKey) {
        const { replay, conflict } = await homeworkIdempotencyReplay(db, { tenantId, route: idemRoute, key: idemKey, requestHash });
        if (conflict) {
          return reply.code(409).send({ error: "Idempotency-Key reused with a different request", code: "idempotency_key_conflict" });
        }
        if (replay) return reply.code(replay.status as 200).send(replay.body);
      }

      const outcome = await db.transaction(async (tx: any) => {
        const [locked] = await tx
          .select()
          .from(homeworkAssignments)
          .where(eq(homeworkAssignments.id, assignmentId))
          .for("update");
        if (!locked) return { status: 404 as const, body: { error: "Assignment not found" } };
        const currentVersion: number = locked.currentVersion ?? 1;
        if (currentVersion !== body.expectedVersion) {
          return {
            status: 409 as const,
            body: { error: "expectedVersion is no longer current", code: "stale_version", currentVersion },
          };
        }
        const prior = await loadAssignmentVersion(tx, locked, currentVersion);
        const newVersion = currentVersion + 1;
        const subject = correctedSubject ?? prior?.subject ?? String(locked.detectedSubject ?? locked.subject ?? "").toUpperCase();
        const tutorSku = SUBJECT_TO_SKU[subject] ?? null;
        const tutorSlug = tutorSku && isTutorSku(tutorSku) ? getTutorKeyForTutorSku(tutorSku) : null;
        const hasSelection =
          body.questionIndex !== undefined || body.typedCorrection !== undefined || body.supportChoice !== undefined;
        const selectedProblem = hasSelection
          ? {
              ...(typeof (prior?.selectedProblem as Record<string, unknown> | null)?.["questionIndex"] === "number" || body.questionIndex !== undefined
                ? { questionIndex: body.questionIndex ?? (prior?.selectedProblem as { questionIndex?: number } | null)?.questionIndex ?? null }
                : {}),
              ...(body.typedCorrection !== undefined ? { typedCorrection: String(body.typedCorrection).slice(0, 4000) } : {}),
              ...(body.supportChoice !== undefined ? { supportChoice: String(body.supportChoice).slice(0, 200) } : {}),
            }
          : prior?.selectedProblem ?? null;
        const provenance = {
          ...(prior?.provenance ?? {}),
          corrections: [
            ...(((prior?.provenance as { corrections?: unknown[] } | null)?.corrections as unknown[]) ?? []),
            {
              changedBy: authUser.sub,
              changedAt: new Date().toISOString(),
              fromVersion: currentVersion,
              ...(correctedSubject ? { subject: correctedSubject } : {}),
              ...(body.questionIndex !== undefined ? { questionIndex: body.questionIndex } : {}),
              ...(body.typedCorrection !== undefined ? { typedCorrection: true } : {}),
              ...(body.supportChoice !== undefined ? { supportChoice: body.supportChoice } : {}),
            },
          ],
        };
        // The recognized questions, page index and artifact reference CARRY —
        // a correction never re-runs OCR and never loses the upload.
        const recognition = prior?.recognition ?? homeworkRecognitionOf({
          problems: stripAnswerKeys(locked.extractedProblems ?? []) as unknown[],
          rawText: locked.extractedText ?? null,
          status: locked.status,
        });
        await tx.insert(homeworkAssignmentVersions).values({
          assignmentId,
          version: newVersion,
          subject,
          tutorSku,
          artifactId: prior?.artifactId ?? locked.artifactId ?? null,
          pageIndex: prior?.pageIndex ?? 0,
          recognition,
          selectedProblem,
          provenance,
          createdBy: authUser.sub,
        });
        await tx
          .update(homeworkAssignments)
          .set({
            currentVersion: newVersion,
            subject: subject.toLowerCase(),
            detectedSubject: subject,
            // A correction on a cancelled assignment recovers it.
            ...(locked.status === "CANCELLED" ? { status: "READY", cancelledAt: null } : {}),
          })
          .where(eq(homeworkAssignments.id, assignmentId));

        // Rebind the learning-svc intake to the SAME assignment (shared DB):
        // the existing bound intake is updated; only when none exists yet is
        // ONE created, itself bound to this assignment — never a new generic
        // intake per correction.
        const [intake] = await tx
          .select()
          .from(homeworkIntakes)
          .where(eq(homeworkIntakes.assignmentId, assignmentId))
          .orderBy(desc(homeworkIntakes.createdAt))
          .limit(1);
        let intakeId: string;
        if (intake) {
          const guess = (intake.objectiveGuess ?? {}) as Record<string, unknown>;
          const [updated] = await tx
            .update(homeworkIntakes)
            .set({
              detectedSubject: subject,
              tutorSlug,
              assignmentVersion: newVersion,
              objectiveGuess: { ...guess, subject, tutorSlug },
            })
            .where(eq(homeworkIntakes.id, intake.id))
            .returning({ id: homeworkIntakes.id });
          intakeId = updated.id;
        } else {
          const [created] = await tx
            .insert(homeworkIntakes)
            .values({
              tenantId,
              learnerId: assignment.learnerId,
              detectedSubject: subject,
              tutorSlug,
              objectiveGuess: { subject, tutorSlug },
              status: "pending",
              assignmentId,
              assignmentVersion: newVersion,
            })
            .returning({ id: homeworkIntakes.id });
          intakeId = created.id;
        }
        return {
          status: 200 as const,
          body: { assignmentId, version: newVersion, subject, tutorSlug, recognition, intakeId, provenance },
        };
      });

      if (outcome.status === 200) {
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_HOMEWORK_CORRECTED",
          tenantId,
          learnerId: assignment.learnerId,
          sessionId: null,
          details: {
            assignmentId,
            version: (outcome.body as { version: number }).version,
            subject: (outcome.body as { subject: string }).subject,
          },
        });
        if (idemKey) {
          await homeworkIdempotencyStore(db, { tenantId, route: idemRoute, key: idemKey, requestHash, status: 200, result: outcome.body });
        }
        return outcome.body;
      }
      return reply.code(outcome.status).send(outcome.body);
    },
  );

  // ---- B03: read recognition — no side effects, no OCR, no quota ----------
  app.get(
    "/api/tutors/homework/:assignmentId/recognition",
    { schema: getTutorsHomeworkRecognitionSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { assignmentId } = request.params as { assignmentId: string };
      const { version } = request.query as { version?: number };
      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      // READ (decision 3, workstream G): the same decision as the list.
      const access = await authorizeHomeworkLearnerRead(db, assignment.learnerId, authUser, request);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this learner");
      const wanted = typeof version === "number" ? version : (assignment.currentVersion ?? 1);
      const row = await loadAssignmentVersion(db, assignment, wanted);
      if (!row) return reply.code(404).send({ error: "Unknown version", code: "unknown_version", currentVersion: assignment.currentVersion ?? 1 });
      return {
        assignmentId,
        version: row.version,
        pages: row.recognition.pages,
        questions: stripAnswerKeys(row.recognition.questions as never) ?? row.recognition.questions,
        subject: row.subject,
        provenance: row.provenance,
      };
    },
  );

  // ---- B03: recoverable cancel — the artifact and versions stay -----------
  app.post(
    "/api/tutors/homework/:assignmentId/cancel",
    { schema: tutorsHomeworkCancelSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { assignmentId } = request.params as { assignmentId: string };
      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      const hasAccess = await verifyLearnerOwnership(db, assignment.learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      if (assignment.status !== "CANCELLED") {
        await db
          .update(homeworkAssignments)
          .set({ status: "CANCELLED", cancelledAt: new Date() })
          .where(eq(homeworkAssignments.id, assignmentId));
        const [tenantRow] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, assignment.learnerId));
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_HOMEWORK_CANCELLED",
          tenantId: tenantRow?.tenantId ?? null,
          learnerId: assignment.learnerId,
          sessionId: null,
          details: { assignmentId, keptArtifactId: assignment.artifactId ?? null },
        });
      }
      return {
        assignmentId,
        status: "CANCELLED",
        // Recoverable: the upload artifact and every version row remain.
        artifactId: assignment.artifactId ?? null,
        currentVersion: assignment.currentVersion ?? 1,
      };
    },
  );

  app.get(
    "/api/tutors/homework/learner/:learnerId",
    { schema: getTutorsHomeworkLearnerByLearnerIdSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { learnerId } = request.params as any;

      // Decision 3 (workstream G): a granted caregiver / teacher reads the
      // list; the code stays `learner_access_denied` (clients key on it) and
      // the policy reason rides beside it when the policy decided.
      const access = await authorizeHomeworkLearnerRead(db, learnerId, authUser, request);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this learner");

      const assignments = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.learnerId, learnerId))
        .orderBy(desc(homeworkAssignments.createdAt))
        .limit(20);

      return {
        assignments: assignments.map((a: any) => ({
          id: a.id,
          subject: a.subject,
          status: a.status,
          homeworkMode: a.homeworkMode,
          detectedSubject: a.detectedSubject,
          problemCount: (a.extractedProblems as any[])?.length || 0,
          adaptedCount: (a.adaptedProblems as any[])?.length || 0,
          createdAt: a.createdAt,
        })),
      };
    },
  );

  app.get(
    "/api/tutors/homework/:assignmentId",
    { schema: getTutorsHomeworkByAssignmentIdSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { assignmentId } = request.params as any;
      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));

      if (!assignment) {
        return reply.code(404).send({ error: "Assignment not found" });
      }

      // READ (decision 3, workstream G): the same decision as the list. The
      // denial gains the typed code (and policy reason); the message is kept.
      const access = await authorizeHomeworkLearnerRead(db, assignment.learnerId, authUser, request);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this assignment");

      // BX07: the stored rows carry the server-held answer keys — never serialized.
      return {
        ...assignment,
        extractedProblems: stripAnswerKeys(assignment.extractedProblems),
        adaptedProblems: stripAnswerKeys(assignment.adaptedProblems),
      };
    },
  );

  app.post(
    "/api/tutors/homework/session/start",
    { schema: tutorsHomeworkSessionStartSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { assignmentId, learnerId } = request.body as any;
      if (!assignmentId || !learnerId) {
        return reply.code(400).send({ error: "assignmentId and learnerId required" });
      }

      const hasAccess = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(
          and(
            eq(homeworkAssignments.id, assignmentId),
            eq(homeworkAssignments.learnerId, learnerId),
          ),
        );

      if (!assignment) {
        return reply.code(404).send({ error: "Assignment not found" });
      }

      // R08: never default unrelated work to the Math tutor.
      const tutorSku = resolveHomeworkTutorSku(assignment.detectedSubject, assignment.subject);

      const [learnerTenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      if (learnerTenantRow?.tenantId) {
        const startRefusal = refusalForLookup(await lookupGoverningProfile(db, { tenantId: learnerTenantRow.tenantId, learnerId }));
        if (startRefusal) return reply.code(startRefusal.status).send(startRefusal.body);
      }

      // Server-side entitlement gate: homework help is tutor time. The
      // detected subject maps to its tutor, and the same per-learner policy
      // applies — a Free learner gets ELA + Math homework help within the
      // weekly pooled quota; other subjects prompt an upgrade. Service
      // callers bypass, matching the chat/agent paths.
      let gate: Awaited<ReturnType<typeof checkLearnerSessionAccess>> = null;
      if (authUser.role !== "service" && tutorSku !== null && isTutorSku(tutorSku)) {
        gate = await checkLearnerSessionAccess({
          db,
          learnerId,
          tenantId: learnerTenantRow?.tenantId ?? null,
          tutorKey: getTutorKeyForTutorSku(tutorSku),
        });
        if (gate && !gate.access.allowed) {
          return reply.code(403).send(sessionDenialPayload(gate.access));
        }
      }

      // AIVO-P1-11: record which approved brain/profile revision this homework
      // session adapts from (all-null when degraded, never fabricated).
      const startBrainFetch = await fetchBrainContextDetailed(learnerId);
      const brainIdentity = brainIdentityFrom(startBrainFetch.context);
      // GEN-ED Phase 7 (migration 0182): resolve the active curriculum once at
      // session creation and persist its provenance. The assignment's own
      // content still drives homework_context; curriculum_focus reports the
      // active curriculum alongside it (the relationship reporting).
      const startFocusSubject =
        HOMEWORK_SUBJECT_TO_FOCUS[(assignment.detectedSubject || "OTHER").toUpperCase()] ||
        (assignment.subject || "other").toLowerCase();
      const curriculumContext = await fetchCurriculumContext(learnerId, startFocusSubject);
      const provenanceColumns = curriculumProvenanceColumns(curriculumContext);
      // WS4 overlay parity: when the resolver context is authoritative, an
      // APPROVED external classwork item is noted in the session provenance
      // (it may PRIORITIZE practice; it never replaces the published
      // objective, so the curriculum columns stay resolver truth). BX08: never
      // on a break day — the break serves the next term's preview, not this
      // term's classwork (learning-svc's rule).
      if (isAuthoritativeCurriculumContext(curriculumContext) && !isBreakDay(curriculumContext)) {
        const externalFocusEntry = selectExternalFocusEntry(
          await fetchExternalInstructionalFocus(learnerId, startFocusSubject),
        );
        if (externalFocusEntry) {
          provenanceColumns.curriculumProvenance = {
            ...provenanceColumns.curriculumProvenance,
            externalFocus: externalFocusProvenance(externalFocusEntry),
          };
        }
      }
      const [session] = await db
        .insert(homeworkSessions)
        .values({
          homeworkAssignmentId: assignmentId,
          learnerId,
          tutorSku,
          ...brainIdentity,
          ...provenanceColumns,
          // P04: stamp the instructional-context fingerprint the assignment's
          // adaptation was produced under, so a later message can detect that
          // the learner's governing revision has moved on (adaptation stale).
          instructionalContextFingerprint:
            (assignment as { instructionalContextFingerprint?: string | null }).instructionalContextFingerprint ?? null,
          messages: [],
        })
        .returning();

      // Meter usage-limited (Free) learners against the weekly pool.
      let usage: Awaited<ReturnType<typeof meterTutorSessionStart>> = null;
      if (gate?.access.allowed && gate.access.usageLimited && tutorSku !== null && isTutorSku(tutorSku)) {
        try {
          usage = await meterTutorSessionStart({
            db,
            learnerId,
            tenantId: learnerTenantRow?.tenantId ?? null,
            gate,
            tutorKey: getTutorKeyForTutorSku(tutorSku),
            sessionId: session.id,
            sourcePlatform: "homework_tutor",
          });
        } catch (err) {
          logger.error("Homework usage reservation failed (non-blocking)", { err: String(err) });
        }
      }

      await db
        .update(homeworkAssignments)
        .set({ status: "IN_PROGRESS" })
        .where(eq(homeworkAssignments.id, assignmentId));

      // Sprint 02: fire-and-forget problem-session ledger record (flag-gated).
      if (problemSessionLedgerEnabled() && learnerTenantRow?.tenantId) {
        void recordHomeworkProblemSession({
          tenantId: learnerTenantRow.tenantId,
          learnerId,
          sessionId: session.id,
          subject: assignment.subject,
          tutorSku: tutorSku ?? undefined,
        });
      }

      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_HOMEWORK_SESSION_STARTED",
        tenantId: learnerTenantRow?.tenantId ?? null,
        learnerId,
        sessionId: session.id,
        details: { assignmentId, tutorSku, subject: assignment.subject },
      });

      return {
        sessionId: session.id,
        assignmentId,
        tutorSku,
        subject: assignment.subject,
        adaptedProblems: stripAnswerKeys(assignment.adaptedProblems),
        ...(usage ? { usage } : {}),
      };
    },
  );

  app.get(
    "/api/tutors/homework/session/:sessionId/state",
    { schema: getTutorsHomeworkSessionBySessionIdStateSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { sessionId } = request.params as any;
      const [session] = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId));

      if (!session) return reply.code(404).send({ error: "Session not found" });

      // READ (decision 3, workstream G): the same decision as the list.
      // Sending a message, completing or starting a session stay owner-only.
      const access = await authorizeHomeworkLearnerRead(db, session.learnerId, authUser, request);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this session");

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));

      return {
        sessionId: session.id,
        assignmentId: session.homeworkAssignmentId,
        learnerId: session.learnerId,
        tutorSku: session.tutorSku,
        subject: assignment?.subject || "",
        adaptedProblems: stripAnswerKeys(assignment?.adaptedProblems),
        messages: session.messages || [],
        startedAt: session.startedAt,
        endedAt: session.endedAt,
      };
    },
  );

  app.post(
    "/api/tutors/homework/session/:sessionId/message",
    { schema: tutorsHomeworkSessionBySessionIdMessageSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { sessionId } = request.params as any;
      // HW-03: `currentProblemNumber` lets the client say which item the
      // learner is working on; it is matched against the SERVER's stored
      // assignment problems — the client cannot inject problem text.
      const { message, locale, currentProblemNumber } = request.body as any;
      if (!message) return reply.code(400).send({ error: "message required" });
      // K-T3: the lesson's response language, when the request names one.
      const responseLanguage = namedResponseLanguage(request.body);

      const [session] = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId));

      if (!session) return reply.code(404).send({ error: "Session not found" });

      const hasAccess = await verifyLearnerOwnership(db, session.learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this session" });
      }

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));

      const existingMessages = (session.messages as any[]) || [];
      existingMessages.push({
        role: "user",
        content: message,
        timestamp: new Date().toISOString(),
      });

      // Learner safety route (@aivo/aivo-intelligence-contracts, shared with
      // the in-lesson and tutor chats): screened BEFORE any recognizer or
      // model call, answered with the deterministic safe line, so it stays
      // reachable when ai-svc is down or the profile cannot govern. The
      // caller (web BFF) records the escalation with the safety notifier;
      // this service never claims an adult was reached.
      const safety = screenLearnerMessage(message);
      if (safety.route === "safety_route") {
        existingMessages.push({ role: "assistant", content: safety.reply, timestamp: new Date().toISOString(), safetyRoute: true });
        try {
          await db.update(homeworkSessions).set({ messages: existingMessages }).where(eq(homeworkSessions.id, sessionId));
        } catch (err) {
          logger.error("homework safety-route transcript write failed (reply still served)", { err: String(err), sessionId });
        }
        const [safetyTenant] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, session.learnerId)).catch(() => [] as Array<{ tenantId: string }>);
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_SAFETY_ROUTE_SERVED",
          tenantId: safetyTenant?.tenantId ?? null,
          learnerId: session.learnerId,
          sessionId,
          details: { channel: "homework_helper", policy: safety.version },
        }).catch(() => undefined);
        return {
          response: safety.reply,
          safetyRoute: true,
          learnerId: session.learnerId,
          messageCount: existingMessages.length,
        };
      }

      // Sprint 04 + red-team HW-03: recognizer enrichment when flag is on.
      // The recognizers get the learner's ACTUAL current problem text (served
      // from the stored assignment — previously they received the bare
      // subject label as the "prompt"). The summary is attached to the most
      // recent user message AND forwarded to the ai-svc chat call as
      // homework_context.latest_analysis (it was previously stored and then
      // dropped before the model call). Errors are swallowed.
      const assignmentProblems = (assignment?.adaptedProblems as any[]) || [];
      const normalizedProblems = assignmentProblems.map((p: any, i: number) =>
        normalizeHomeworkProblem(p, i + 1),
      );
      // G02: match by the normalized item number so adapted, raw-OCR and
      // string fallback rows all resolve the same selected item.
      const currentProblemText =
        currentProblemNumber != null
          ? normalizedProblems.find((p) => p.itemNumber === String(currentProblemNumber))?.text ||
            undefined
          : undefined;
      // BX07: the current item's server-held key and choice texts, resolved
      // from the STORED rows by the same item-number match (never a client
      // field). The learner turn is stamped with the resolved item so the
      // hint count per problem is server-tracked.
      const currentItem = resolveCurrentHomeworkProblem(assignmentProblems, currentProblemNumber);
      const currentItemNumber = currentItem?.itemNumber ?? null;
      existingMessages[existingMessages.length - 1].problemNumber = currentItemNumber;
      const subjectUpper = (assignment?.detectedSubject || "").toUpperCase();
      if (subjectUpper === "MATH") {
        const summary = await callMathRecognizer({
          learnerId: session.learnerId,
          problemSessionId: undefined,
          typedWork: message,
          prompt: currentProblemText,
        });
        if (summary) {
          existingMessages[existingMessages.length - 1].analysis = {
            type: "math",
            misconceptions: summary.misconceptions,
            feedbackHint: summary.feedbackHint,
            correctness: summary.correctness,
            confidence: summary.confidence,
          };
        }
      } else if (subjectUpper === "SCIENCE") {
        const firstProblemText = normalizedProblems.find((p) => p.text)?.text ?? "";
        const summary = await callScienceSolver({
          learnerId: session.learnerId,
          topic: typeof assignment?.subject === "string" ? assignment.subject : undefined,
          prompt: currentProblemText || firstProblemText || "science problem",
          response: message,
        });
        if (summary) {
          existingMessages[existingMessages.length - 1].analysis = {
            type: "science",
            reasoningType: summary.reasoningType,
            observedStrengths: summary.observedStrengths,
            missingElements: summary.missingElements,
            nextHint: summary.nextHint,
            confidence: summary.confidence,
          };
        }
      }

      // BX07: the help-ladder rung from server-tracked state — assistant
      // turns already served on THIS problem (stored transcript) and whether
      // this message submits an answer to check (see deriveRung for the
      // mapping). Sent as homework_context.rung / hint_count.
      const hintCount = homeworkHintCount(existingMessages, currentItemNumber);
      const submittedAnswer = learnerSubmittedAnswer(message, {
        analysis: existingMessages[existingMessages.length - 1]?.analysis ?? null,
        expectedAnswer: currentItem?.expectedAnswer ?? null,
        problemText: currentItem?.text ?? null,
        choices: currentItem?.choices ?? null,
      });
      // Re-derived below with the learner's ladder policy (HW-3 step 4).
      let rung = deriveRung({ hintCount, learnerSubmittedAnswer: submittedAnswer });
      // With no resolved item, the learner's own message is the problem the
      // validator scans (same rule ai-svc applies to tutor chat).
      const withholdingProblemText = currentItem?.text || currentProblemText || String(message);

      // HW-1 step 2 / HW-3: keep the profile STATE; the learner context below
      // is built from it and is the only learner data ai-svc receives.
      const brainFetch = await fetchBrainContextDetailed(session.learnerId);
      const functioningLevel = homeworkFunctioningLevel(brainFetch);
      const profileState = homeworkProfileStateOf(brainFetch.state);
      // BX07 (d): the learner's scored interests (topics only in the context).
      const interestProfile = await loadInterestProfileWire(db, session.learnerId);
      let curriculumFocus: unknown;

      const focusSubject =
        HOMEWORK_SUBJECT_TO_FOCUS[(assignment?.detectedSubject || "OTHER").toUpperCase()] ||
        (assignment?.subject || "other").toLowerCase();
      // GEN-ED Phase 7: resolver-first; the legacy curriculum_uploads read is
      // only the fallback when the resolver is unreachable or degraded — and
      // only while the WS4 legacy-fallback flag is still on.
      const curriculumContext = await fetchCurriculumContext(session.learnerId, focusSubject);
      if (isAuthoritativeCurriculumContext(curriculumContext)) {
        curriculumFocus = toCurriculumFocus(curriculumContext);
      } else if (legacyUploadsFallbackEnabled()) {
        try {
          const focus = await getActiveCurriculumFocus(db, session.learnerId, focusSubject);
          if (focus) {
            curriculumFocus = focus;
            logger.info("tutor_legacy_curriculum_focus_used", {
              learnerId: session.learnerId,
              subject: focusSubject,
              surface: "homework_message",
            });
          }
        } catch (err) {
          logger.error("Failed to load curriculum focus for homework (non-blocking)", {
            err: String(err),
          });
        }
      }

      // Four-area Discovery P04: re-resolve the instructional context fresh and
      // compare it to the fingerprint/revision the assignment was adapted under.
      // If it has moved on (a profile change since upload), flag the adaptation
      // as stale so the ai-svc homework chat uses the ORIGINAL problem texts
      // instead of the outdated higher-demand adaptation.
      let instructionalContext: SubjectInstructionalContext | undefined;
      let adaptationStale = false;
      const [msgTenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, session.learnerId))
        .limit(1);
      const msgTenantId: string | null = msgTenantRow?.tenantId ?? null;
      if (msgTenantId) {
        const governed = await resolveGovernedInstructionalContext(db, {
          tenantId: msgTenantId,
          learnerId: session.learnerId,
          subject: focusSubject,
        });
        if (governed.status !== "governed") {
          // Nothing new is processed; the learner's message is kept.
          await db.update(homeworkSessions).set({ messages: existingMessages }).where(eq(homeworkSessions.id, sessionId)).catch(() => undefined);
          const r = governedRefusal(governed);
          return reply.code(r.status).send(r.body);
        }
        instructionalContext = governed.context;
        {
          const assignedFp =
            (assignment as { instructionalContextFingerprint?: string | null } | undefined)
              ?.instructionalContextFingerprint ?? null;
          const assignedRev =
            (assignment as { profileRevisionId?: string | null } | undefined)?.profileRevisionId ?? null;
          adaptationStale =
            !!instructionalContext &&
            ((assignedFp !== null && assignedFp !== instructionalContext.fingerprint) ||
              (assignedRev !== null && assignedRev !== instructionalContext.governedProfileRevisionId));
        }
      }

      // HW-3: the governed, minimised learner context for this turn.
      const learnerContext = buildHomeworkLearnerContext({
        learnerId: session.learnerId,
        tenantId: msgTenantId,
        fetched: brainFetch,
        subject: focusSubject,
        instructionalContext,
        instructionLanguage: await loadInstructionLanguage(db, session.learnerId),
        interestProfile,
        curriculumFocus,
      });
      // HW-3 step 5: the profile changed since this assignment was adapted.
      // Re-adapt it under the CURRENT profile so the chat and the screen use
      // the same text (the pre-HW-3 path silently fell back to the original
      // text in the chat while the screen still showed the old adaptation).
      // A failed re-adaptation keeps that fallback and reports it.
      let readaptedProblems: unknown[] | null = null;
      if (adaptationStale && assignment) {
        const sourceProblems = Array.isArray(assignment.extractedProblems)
          ? (assignment.extractedProblems as unknown[])
          : [];
        if (sourceProblems.length > 0) {
          try {
            const adaptRes = await fetch(`${AI_SVC_URL}/api/ai/homework/adapt`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
              body: JSON.stringify({
                extracted_problems: sourceProblems,
                brain_context: learnerContext,
                functioning_level: functioningLevel,
                profile_state: profileState,
                subject: focusSubject,
                tenant_id: msgTenantId,
                instructional_context: instructionalContext,
              }),
            });
            if (adaptRes.ok) {
              const adaptData: any = await adaptRes.json();
              const rows = Array.isArray(adaptData?.adapted_problems) ? adaptData.adapted_problems : [];
              if (rows.length > 0) {
                const stored = withholdAnswerInGuides(withServerAnswerKeys(rows), { record: true });
                await db
                  .update(homeworkAssignments)
                  .set({
                    adaptedProblems: stored,
                    homeworkMode: functioningLevel,
                    profileRevisionId: instructionalContext?.governedProfileRevisionId ?? null,
                    instructionalContext: instructionalContext ?? null,
                    instructionalContextFingerprint: instructionalContext?.fingerprint ?? null,
                  })
                  .where(eq(homeworkAssignments.id, assignment.id));
                (assignment as { adaptedProblems: unknown }).adaptedProblems = stored;
                readaptedProblems = stored;
                adaptationStale = false;
              }
            }
          } catch (err) {
            logger.warn("homework re-adaptation after a profile change failed; original text used", {
              err: String(err),
              sessionId,
            });
          }
        }
      }

      // HW-3 step 4: the help ladder is keyed to the learner's access plan
      // (hint policy, examples required) and support level / band — the rung
      // derived above used the default thresholds.
      // Only an APPROVED profile keys the ladder: the SUPPORTED fallback for
      // an unreadable profile is a presentation default, not an assessed
      // need, so it never brings the worked example sooner.
      rung = deriveRung({
        hintCount,
        learnerSubmittedAnswer: submittedAnswer,
        policy: profileState !== "approved" ? null : {
          hintPolicy: (learnerContext.access_plan?.hintPolicy as string | undefined) ?? null,
          examplesRequired: (learnerContext.access_plan?.examplesRequired as number | undefined) ?? null,
          functioningLevel: learnerContext.functioning_level_profile.level,
          deliveryBand: learnerContext.delivery_band.band,
        },
      });

      // HW-3 / HF-2: break prompts on the plan's cadence, not only a button.
      // Elapsed time since the session started or the last break prompt.
      const breakCadence = homeworkBreakCadenceMinutes(learnerContext);
      const runtimeState = ((session as { runtimeState?: unknown }).runtimeState ?? {}) as Record<string, unknown>;
      const breakDue = isHomeworkBreakDue({
        cadenceMinutes: breakCadence,
        startedAt: session.startedAt ?? null,
        lastBreakPromptAt: typeof runtimeState.lastBreakPromptAt === "string" ? runtimeState.lastBreakPromptAt : null,
        now: new Date(),
      });

      // HW-4.1: reply in the learner's instruction language; the device
      // locale is only a fallback when no instruction language is known.
      const deviceLocale = typeof locale === "string" && locale ? locale : undefined;
      const replyLocale = learnerContext.instruction_language ?? deviceLocale;

      try {
        const res = await fetch(`${AI_SVC_URL}/api/ai/homework/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
          body: JSON.stringify({
            tutor_sku: session.tutorSku || HOMEWORK_GENERAL_PERSONA_SKU,
            learner_id: session.learnerId,
            functioning_level: functioningLevel,
            profile_state: profileState,
            brain_context: learnerContext,
            instructional_context: instructionalContext,
            homework_context: assignment
              ? {
                  subject: assignment.subject,
                  // BX07: the stored rows carry the answer key — stripped here;
                  // the key travels only as current_expected_answer below.
                  adapted_problems: stripAnswerKeys(assignment.adaptedProblems),
                  // The adapted problems carry their `original` text; the ai-svc
                  // homework chat serves the original when the adaptation is stale.
                  adaptation_stale: adaptationStale,
                  // HW-03: the server-resolved current item and the validated
                  // recognizer summary of THIS message's work both reach the
                  // model turn.
                  ...(currentProblemNumber != null
                    ? { current_problem_number: currentProblemNumber }
                    : {}),
                  // BX07 contract: the server-held key (validator only — ai-svc
                  // never renders it into a prompt, log or response), the
                  // visible choice texts, and the server-tracked ladder state.
                  current_expected_answer: currentItem?.expectedAnswer ?? null,
                  current_choices: currentItem?.choices ?? null,
                  rung,
                  hint_count: hintCount,
                  // HW-3: the server decides when a break is offered.
                  break_due: breakDue,
                  ...(existingMessages[existingMessages.length - 1]?.analysis
                    ? { latest_analysis: existingMessages[existingMessages.length - 1].analysis }
                    : {}),
                }
              : {},
            messages: existingMessages.map((m: any) => ({ role: m.role, content: m.content })),
            locale: replyLocale,
            ...responseLanguageField(responseLanguage),
          }),
        });

        if (!res.ok) throw new Error(`ai-svc returned ${res.status}`);

        const data: any = await res.json();
        checkReplyLanguage(logReplyLanguage, "homework_chat", responseLanguage, data?.response);

        // Sprint 10 + red-team HW-06/G06: responsible-AI evaluation with
        // explicit outcomes, ENFORCED. A denial replaces the reply with the
        // deterministic fallback before it is persisted or served — never
        // log-and-serve-anyway. An UNAVAILABLE required evaluator is not an
        // implicit pass: the local versioned integrity validator enforces
        // the known answer-handing patterns instead.
        let responseText: string = data.response;
        let integrityGated = false;
        let policyEnforcedBy: string | undefined;
        const rai = await evaluateResponsibleAiHomework({
          learnerId: session.learnerId,
          inputSummary: existingMessages[existingMessages.length - 1]?.content ?? "",
          output: data.response,
        });
        const policyOutcome = rai.outcome;
        if (rai.outcome === "deny") {
          logger.warn("responsible-AI denied homework chat reply (enforced)", {
            sessionId,
            severity: rai.severity,
          });
          responseText = HOMEWORK_INTEGRITY_FALLBACK;
          integrityGated = true;
          policyEnforcedBy = "responsible-ai-svc";
        }

        // BX07: defense-in-depth answer-withholding/1 on the FINAL text,
        // whatever the flags and whatever ai-svc or the evaluator reported
        // (an unavailable evaluator is no longer the only time a local check
        // runs). tutor-svc never regenerates — ai-svc owns the one retry — so
        // a failing reply is replaced with the deterministic ladder step.
        const guard = guardChildReply(responseText, {
          surface: "homework_chat",
          expectedAnswer: currentItem?.expectedAnswer ?? null,
          problemText: withholdingProblemText,
          rung,
          choices: currentItem?.choices ?? null,
          learnerText: String(message),
          locale: typeof locale === "string" && locale ? locale : null,
        });
        if (guard.outcome === "block") {
          logger.warn("answer-withholding replaced the homework reply with the ladder step", {
            sessionId,
            policy: LOCAL_INTEGRITY_POLICY_VERSION,
            codes: guard.verdict.codes,
            rung,
          });
          responseText = guard.text;
          integrityGated = true;
          policyEnforcedBy = LOCAL_INTEGRITY_POLICY_VERSION;
        }
        // Client view: outcome + version only (no codes, no key).
        const answerWithholding: ClientAnswerWithholding = clientAnswerWithholding(
          data.answer_withholding,
          guard,
        );

        existingMessages.push({
          role: "assistant",
          content: responseText,
          timestamp: new Date().toISOString(),
          problemNumber: currentItemNumber,
          answerWithholding,
          // BX07: the help-ladder rung this reply was written for (server-derived).
          rung,
          ...(integrityGated ? { integrityGated: true } : {}),
          policyOutcome,
          ...(policyEnforcedBy ? { policyEnforcedBy } : {}),
        });

        await db
          .update(homeworkSessions)
          .set({
            messages: existingMessages,
            // HW-3: the break cadence restarts from this prompt.
            ...(breakDue
              ? { runtimeState: { ...runtimeState, lastBreakPromptAt: new Date().toISOString() } }
              : {}),
          })
          .where(eq(homeworkSessions.id, sessionId));

        const [hwLearnerTenant] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, session.learnerId));
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_HOMEWORK_HINT_REQUESTED",
          tenantId: hwLearnerTenant?.tenantId ?? null,
          learnerId: session.learnerId,
          sessionId,
          details: { messageCount: existingMessages.length, model: data.model },
        });

        // Server-side usage heartbeat for metered (Free) homework sessions.
        let usage:
          | { remainingSeconds: number | null; warningLevel?: string; exhausted?: boolean }
          | undefined;
        try {
          const beat = await heartbeatUsageForLessonSession(db, {
            lessonSessionId: sessionId,
            expectedLearnerId: session.learnerId,
          });
          if (beat?.ok && !beat.duplicate) {
            usage = {
              remainingSeconds: beat.remainingSeconds ?? null,
              warningLevel: beat.warningLevel,
              exhausted: beat.exhausted,
            };
          }
        } catch (err) {
          logger.error("Homework usage heartbeat failed (non-blocking)", { err: String(err) });
        }

        return {
          response: responseText,
          model: integrityGated ? "deterministic" : data.model,
          messageCount: existingMessages.length,
          ...(integrityGated ? { integrityGated: true } : {}),
          // G06: the explicit required-policy outcome and what enforced it.
          policyOutcome,
          ...(policyEnforcedBy ? { policyEnforcedBy } : {}),
          // BX07 contract item 6 (camelCase, like the rest of this response).
          answerWithholding,
          // The help-ladder rung (reread | prompt | scaffold | review_chat)
          // the server derived for this reply; the ladder card labels it.
          rung,
          // HW-1 step 2 / HW-3: approved | stale | unavailable, and the
          // presentation-only learner context this turn was given under.
          profileState,
          learnerContext: homeworkLearnerContextView(learnerContext),
          // HW-3 / HF-2: a gentle break prompt is due on the plan's cadence.
          breakPrompt: { due: breakDue, cadenceMinutes: breakCadence },
          // HW-3 step 5 / HF-1: the screen refreshes to the SAME text the chat
          // used. readapted → the new rows; adaptationStale → the original
          // text is in use (re-adaptation could not be made).
          ...(readaptedProblems ? { readapted: true, adaptedProblems: stripAnswerKeys(readaptedProblems) } : {}),
          adaptationStale,
          // HW-3: how the reply was presented (step size, choices) and
          // whether it held to the learner's step contract.
          ...(data.presentation ? { presentation: data.presentation } : {}),
          ...(usage ? { usage } : {}),
        };
      } catch (err: any) {
        logger.error("homework chat model call failed", { err: String(err?.message ?? err), sessionId });
        return reply.code(503).send({
          error: "Homework chat failed",
          code: "homework_chat_unavailable",
          retryable: true,
          detail: err.message,
        });
      }
    },
  );

  app.post(
    "/api/tutors/homework/session/:sessionId/complete",
    { schema: tutorsHomeworkSessionBySessionIdCompleteSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { sessionId } = request.params as any;
      const { problemsAttempted, problemsCompleted } = request.body as any;

      const [session] = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId));

      if (!session) return reply.code(404).send({ error: "Session not found" });

      const hasAccess = await verifyLearnerOwnership(db, session.learnerId, authUser, request);
      if (!hasAccess) {
        return reply.code(403).send({ error: "You do not have access to this session" });
      }

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));

      const messages = (session.messages as any[]) || [];
      const completedAt = new Date();
      const durationSeconds = Math.floor((completedAt.getTime() - session.startedAt.getTime()) / 1000);
      const attempted = problemsAttempted || (assignment?.extractedProblems as any[])?.length || 0;
      const completed = problemsCompleted || 0;
      const quality =
        attempted > 0 ? Math.min(1.0, completed / attempted) : Math.min(1.0, messages.length / 10);
      const completionQuality = String(quality);

      // IX04: the learner's tenant comes from the verified learner row of the
      // stored session — never from the request body.
      const [hwCompleteTenant] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, session.learnerId));
      const tutorSlug =
        tutorSlugForTutorSku(session.tutorSku) ??
        tutorSlugForTutorSku(resolveHomeworkTutorSku(assignment?.detectedSubject, assignment?.subject));

      // IX04: the completion writes and the completion-only LMS activity
      // event (`homework.session.completed`, audience integration-svc) commit
      // in ONE transaction — both or neither. The event carries ids only
      // (session, tenant, learner, homework assignment, tutor slug) and NO
      // score, count, subject or problem text; the self-reported counts above
      // stay on the session row. A replayed completion conflicts on the
      // event's idempotency key and adds no second row. integration-svc
      // decides whether the session belongs to an LMS assignment; work done
      // outside one matches nothing and posts nothing.
      let lmsEvent: Awaited<ReturnType<typeof emitHomeworkCompletedLmsEvent>>;
      try {
        lmsEvent = await db.transaction(async (tx: any) => {
          await tx
            .update(homeworkSessions)
            .set({
              problemsAttempted: attempted,
              problemsCompleted: completed,
              hintsUsed: messages.filter((m: any) => m.role === "assistant").length,
              durationSeconds,
              completionQuality,
              endedAt: completedAt,
            })
            .where(eq(homeworkSessions.id, sessionId));
          await tx
            .update(homeworkAssignments)
            .set({ status: "COMPLETED" })
            .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
          return emitHomeworkCompletedLmsEvent(tx, {
            sessionId: session.id,
            tenantId: hwCompleteTenant?.tenantId ?? null,
            learnerId: session.learnerId,
            homeworkAssignmentId: session.homeworkAssignmentId,
            tutorSlug,
            occurredAt: completedAt,
          });
        });
      } catch (err) {
        logger.error("homework session completion failed; nothing committed", { err: String(err), sessionId });
        return reply.code(503).send({
          error: "Homework completion failed",
          code: "homework_completion_unavailable",
          retryable: true,
        });
      }
      if (!lmsEvent.payload) {
        logger.warn("homework LMS activity event not enqueued: session not attributable", { sessionId });
      }

      // Reconcile the weekly usage ledger for metered (Free) sessions.
      try {
        await completeUsageForLessonSession(db, {
          lessonSessionId: sessionId,
          finalActiveSeconds: durationSeconds,
          expectedLearnerId: session.learnerId,
        });
      } catch (err) {
        logger.error("Homework usage completion failed (non-blocking)", { err: String(err) });
      }

      // E3b: the homework session has ENDED (committed above) — complete its
      // problem session so problem-session-svc's completion hook can turn
      // scratchpad / frustration / eraser evidence into recommendation
      // signals. Service-authenticated, idempotent, flag-gated, bounded and
      // best-effort: it never fails the homework completion.
      if (hwCompleteTenant?.tenantId) {
        const ledger = await completeHomeworkProblemSession({
          tenantId: hwCompleteTenant.tenantId,
          learnerId: session.learnerId,
          homeworkSessionId: session.id,
        });
        if (ledger === "failed" || ledger === "not_found") {
          logger.warn("homework problem session not completed", { sessionId, outcome: ledger });
        }
      }

      // HW-04: no mastery writeback — see the note where writeMasteryUpdate
      // used to live. The session row and audit event carry the
      // participation record.

      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_HOMEWORK_SESSION_COMPLETED",
        tenantId: hwCompleteTenant?.tenantId ?? null,
        learnerId: session.learnerId,
        sessionId,
        details: {
          assignmentId: session.homeworkAssignmentId,
          durationSeconds,
          problemsAttempted: attempted,
          problemsCompleted: completed,
          completionQuality,
        },
      });

      return {
        status: "completed",
        sessionId,
        durationSeconds,
        xpEarned: Math.min(completed * 10, 50),
      };
    },
  );

  app.get(
    "/api/tutors/homework/parent/:parentId",
    { schema: getTutorsHomeworkParentByParentIdSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { parentId } = request.params as any;

      const isSelf = authUser.sub === parentId;
      const isAdmin = authUser.role === "PLATFORM_ADMIN" || authUser.role === "DISTRICT_ADMIN";
      if (!isSelf && !isAdmin) {
        return reply.code(403).send({ error: "Access denied" });
      }

      // Admin reads of another parent's children follow the same drilldown
      // policy as verifyLearnerOwnership: an audited x-support-reason is
      // required, a DISTRICT_ADMIN stays inside their own tenant (the
      // parent's tenant AND every returned child's), and each child read
      // lands a durable TUTOR_SUPPORT_ACCESS_READ row.
      let supportReason: string | undefined;
      let tenantFence: string | null = null;
      if (!isSelf) {
        supportReason = supportReasonFrom(request);
        if (!supportReason) return reply.code(403).send({ error: "Access denied" });
        if (authUser.role === "DISTRICT_ADMIN") {
          if (!authUser.tenantId) return reply.code(403).send({ error: "Access denied" });
          const [parent] = await db
            .select({ tenantId: users.tenantId })
            .from(users)
            .where(eq(users.id, parentId));
          if (!parent || parent.tenantId !== authUser.tenantId) {
            return reply.code(403).send({ error: "Access denied" });
          }
          tenantFence = authUser.tenantId;
        }
      }

      const childLearners = await db
        .select({ id: learners.id, displayName: learners.name, tenantId: learners.tenantId })
        .from(learners)
        .where(
          tenantFence
            ? and(eq(learners.parentId, parentId), eq(learners.tenantId, tenantFence))
            : eq(learners.parentId, parentId),
        );

      if (!isSelf) {
        for (const child of childLearners) {
          if (tenantFence && child.tenantId !== tenantFence) {
            return reply.code(403).send({ error: "Access denied" });
          }
        }
        for (const child of childLearners) {
          await emitTutorAudit({
            db,
            request,
            eventType: "TUTOR_SUPPORT_ACCESS_READ",
            tenantId: child.tenantId ?? null,
            learnerId: child.id,
            sessionId: null,
            resourceType: "learner_scope",
            details: { route: request.url, supportReason, role: authUser.role, parentId },
          });
        }
      }

      const results: any[] = [];
      for (const child of childLearners) {
        const assignments = await db
          .select()
          .from(homeworkAssignments)
          .where(eq(homeworkAssignments.learnerId, child.id))
          .orderBy(desc(homeworkAssignments.createdAt))
          .limit(10);

        results.push({
          learnerId: child.id,
          learnerName: child.displayName,
          assignments: assignments.map((a: any) => ({
            id: a.id,
            subject: a.subject,
            status: a.status,
            detectedSubject: a.detectedSubject,
            problemCount: (a.extractedProblems as any[])?.length || 0,
            createdAt: a.createdAt,
          })),
        });
      }

      return { children: results };
    },
  );
}
