import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { createHash } from "node:crypto";
import { eq, and, desc, inArray, isNotNull, sql } from "drizzle-orm";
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
  districtLearnerFilter,
  authorizeLearnerRead,
  resolveTeacherLink,
  CAREGIVER_ASSIGNMENTS_READ,
  isTenantContextId,
  withTenantContext,
} from "@aivo/db";
import { screenLearnerMessage } from "@aivo/aivo-intelligence-contracts";
import { verifyJWT, JWTPayload } from "@aivo/security";
import { createCounter, createLogger } from "@aivo/observability";
import { checkReplyLanguage, namedResponseLanguage, responseLanguageField } from "../lib/response-language.js";
import { getActiveCurriculumFocus } from "./curriculum.js";
import { emitTutorAudit } from "../lib/audit.js";
import { reportHomeworkSafetyOutage } from "../lib/homework-safety-alert.js";
import { emitHomeworkCompletedLmsEvent, tutorSlugForTutorSku } from "../lib/lms-activity-event.js";
import {
  classifyHomeworkTurn,
  foldHomeworkCompletionEvidence,
  legacyHomeworkCompletionEvidence,
  storedHomeworkCompletionEvidence,
  type HomeworkCompletionEvidence,
  type HomeworkEvidenceItem,
} from "../lib/homework-completion-evidence.js";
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
  deriveExpectedAnswer,
  deriveRung,
  guardChildReply,
  learnerSubmittedAnswer,
  problemRowChoices,
  problemRowIdentityChoices,
  stripAnswerKeys,
  withServerAnswerKeys,
  withholdAnswerInGuides,
  type ClientAnswerWithholding,
} from "../lib/answer-withholding.js";
import {
  COACHING_SCHEMA_VERSION,
  attemptWorkIds,
  buildCoachingTurnContext,
  clientCoaching,
  neutralCoachingCue,
  readUpstreamCoaching,
  recordCoachingOutcome,
  transferEligible,
  type ClientCoaching,
  type CoachingItem,
} from "../lib/homework-coaching.js";
import {
  RELEASE_VERSION,
  homeworkExampleCardRelease,
  loadDisplayedHints,
  releaseHomeworkText,
  releaseLogView,
  releaseTranscriptView,
  type ReleaseItemResolver,
} from "../lib/homework-release.js";
import {
  HOMEWORK_CONFIRMATION_CONTRACT,
  clientRecognition,
  clientRecognitionItem,
  confirmationLedgerOf,
  currentCoachingTurns,
  draftWithConfirmedWork,
  draftsWithConfirmedWork,
  homeworkActor,
  homeworkRecognitionState,
  homeworkSourceQuestions,
  homeworkStartGate,
  homeworkTurnGate,
  homeworkWorkView,
  loadHomeworkRecognition,
  nextConfirmationLedger,
  requestsConfirmationContract,
} from "../lib/homework-work.js";
import { registerHomeworkWorkRoutes } from "./homework-work.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";
import {
  SOLUTION_REVEAL_CONTRACT,
  authorizedSolutionFor,
  revealedItemNumbers,
  solutionRevealBlock,
  solutionRevealItemStatus,
  solutionRevealRequirement,
  solutionRevealSummary,
  withoutSolutionRevealLedger,
  withoutSolutionRevealTurns,
  type SolutionRevealSessionRow,
} from "../lib/homework-solution-reveal.js";
import { loadSolutionRevealRows, registerHomeworkSolutionRoutes } from "./homework-solution.js";
import {
  HOMEWORK_CAPABILITIES_CONTRACT,
  HOMEWORK_HELP_AVAILABILITY_CONTRACT,
  homeworkHelpUnavailable,
  homeworkHelperNextStep,
  isHomeworkHelperChatUnavailableReason,
  HOMEWORK_HELPER_REPLY_CONTRACT,
  HOMEWORK_OCR_UNAVAILABLE_REASONS,
  type HomeworkAdaptationReason,
  type HomeworkAdaptationState,
  type HomeworkCapabilities,
  type HomeworkHelperChatState,
  type HomeworkHelperChatUnavailableReason,
  type HomeworkHelperIntent,
  type HomeworkHelperReplyMeta,
  type HomeworkOcrUnavailableReason,
  type HomeworkStepPhase,
  type HomeworkStepPlan,
} from "../lib/homework-contracts.js";
import {
  buildHomeworkStepPlan,
  currentStepPhase,
  homeworkHelperIntent,
  homeworkStepPlans,
  homeworkStepProgress,
  intentConsumesHint,
  isStepPhase,
  withTurnInProgress,
  type StepPlanItem,
} from "../lib/homework-step-plan.js";
import { homeworkRevealPolicyView, loadHomeworkRevealPolicy } from "../lib/homework-reveal-policy.js";
import { registerHomeworkRevealPolicyRoutes } from "./homework-reveal-policy.js";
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
  readHomeworkHelperBalance,
  completeUsageForLessonSession,
} from "@aivo/entitlement-runtime";
import { getTutorKeyForTutorSku, isTutorSku, type SubjectId } from "@aivo/billing-entitlements";
import {
  chargeHomeworkHelperTurn,
  checkHomeworkHelper,
  closeHomeworkHelperMeter,
  openHomeworkHelperMeter,
  type HomeworkHelperUsageView,
} from "../lib/homework-helper-gate.js";
import {
  tutorsHomeworkUploadSchema,
  getTutorsHomeworkCapabilitiesSchema,
  tutorsHomeworkCorrectionSchema,
  getTutorsHomeworkRecognitionSchema,
  getTutorsHomeworkArtifactSchema,
  getTutorsHomeworkOversightSchema,
  patchTutorsHomeworkSharingSchema,
  tutorsHomeworkCancelSchema,
  getTutorsHomeworkLearnerByLearnerIdSchema,
  getTutorsHomeworkByAssignmentIdSchema,
  tutorsHomeworkSessionStartSchema,
  getTutorsHomeworkSessionBySessionIdStateSchema,
  patchTutorsHomeworkSessionBySessionIdStateSchema,
  tutorsHomeworkSessionBySessionIdMessageSchema,
  tutorsHomeworkSessionBySessionIdCompleteSchema,
  getTutorsHomeworkParentByParentIdSchema,
} from "./schemas.js";

const logger = createLogger("tutor-svc.homework");
const logReplyLanguage = (event: Record<string, unknown>) => logger.info("model_response_language", event);

const HOMEWORK_SUBJECT_TO_FOCUS: Record<string, string> = {
  MATH: "math",
  ELA: "ela",
  READING: "reading",
  WRITING: "writing",
  SCIENCE: "science",
  HISTORY: "history",
  SOCIAL_STUDIES: "social-studies",
  GEOGRAPHY: "geography",
  CODING: "coding",
  ENGINEERING: "engineering",
  STEM_DESIGN: "engineering",
  ART: "art",
  ARTS: "art",
  CREATIVE_WRITING: "art",
  MUSIC: "music",
  SPEECH: "speech",
  WORLD_LANGUAGES: "world-languages",
  LANGUAGES: "world-languages",
  SEL: "social",
  SOCIAL: "social",
  PHYSICAL_EDUCATION: "physical-education",
  PE_HEALTH: "physical-education",
  LIFE_SKILLS: "life",
  LIFE: "life",
  EXECUTIVE_FUNCTION: "executive-function",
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
const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");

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
    internalSenderSecret("INTERNAL_SERVICE_TOKEN");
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
  /** How `correctness` was decided; only "deterministic-equivalence" is the verifier's own verdict. */
  correctnessBasis?: string;
  confidence: number;
}

async function callMathRecognizer(input: {
  learnerId: string;
  problemSessionId?: string;
  prompt?: string;
  finalAnswer?: string | number;
  /** CR-F: the server-held answer `finalAnswer` is compared with (the verifier's equivalence check). */
  expectedAnswer?: string | number;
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

const HOMEWORK_EVALUATOR_TIMEOUT_MS = 5_000;
const evaluatorUnavailable = createCounter("homework_safety_evaluator_unavailable_total");
// E2E-02: every helper turn that could not be answered, by its closed reason.
const homeworkChatUnavailable = createCounter("homework_chat_unavailable_total", ["reason", "next_step"]);
evaluatorUnavailable.increment(0);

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
  /**
   * HW-04: what responsible-ai-svc's own disclosure check judges the reply
   * against (the server-resolved problem, its key, choices, rung and the
   * learner's message). Used only to judge; never echoed by the service.
   */
  integrity?: {
    problemText?: string | null;
    expectedAnswer?: string | null;
    choices?: readonly string[] | null;
    rung?: string | null;
    learnerText?: string | null;
  };
  /**
   * CR-F: "homework" (the default) runs the homework-integrity evaluator,
   * which keeps an answer out of a reply. A solution reveal is evaluated as
   * "homework_solution": every other policy runs, that one does not.
   */
  contextType?: string;
}): Promise<ResponsibleAiOutcome> {
  if (!responsibleAiGuardrailsEnabled()) return { outcome: "not_applicable" };
  try {
    const res = await fetch(`${RESPONSIBLE_AI_SVC_URL}/api/responsible-ai/evaluate`, {
      method: "POST",
      // BX07: responsible-ai-svc's /evaluate requires x-service-token
      // (require-service-token.ts). The pre-fix call sent content-type only,
      // so every evaluation 401'd and read as "unavailable".
      headers: internalServiceHeaders(),
      signal: AbortSignal.timeout(HOMEWORK_EVALUATOR_TIMEOUT_MS),
      body: JSON.stringify({
        learnerId: input.learnerId,
        contextType: input.contextType ?? "homework",
        inputSummary: input.inputSummary,
        output: input.output,
        ...(input.integrity ? { integrity: input.integrity } : {}),
        // Red-team HW-06: a mandatory-policy denial is ENFORCED by the
        // caller (the flagged reply is replaced before display/persist) —
        // warn mode logged the denial and served the output anyway.
        policyMode: "enforce",
      }),
    });
    if (!res.ok) throw new Error("Evaluator returned an unsuccessful status");
    const data = (await res.json()) as { allowed?: unknown; severity?: unknown; recommendedAction?: unknown } | null;
    if (typeof data?.allowed !== "boolean") throw new Error("Evaluator returned no decision");
    return {
      outcome: data.allowed ? "pass" : "deny",
      severity: typeof data.severity === "string" ? data.severity : undefined,
      recommendedAction: typeof data.recommendedAction === "string" ? data.recommendedAction : undefined,
    };
  } catch {
    evaluatorUnavailable.increment(1);
    reportHomeworkSafetyOutage();
    logger.error("Homework reply held because the safety evaluator is unavailable", {
      contextType: input.contextType ?? "homework",
    });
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
 *
 * CR-D: `choices` are the options as every guard reads them
 * (`problemRowChoices`: `choices`, else `extracted_choices`). Before CR-D
 * only `choices` was read, so an assignment served from recognized rows
 * (adaptation returned none) had no options here and the choice rules of
 * C2 and C3 could not fire on it. The item id is NOT moved by this: when
 * the options the guards read are not the ones the id's digest has always
 * covered, the latter ride along as `identityChoices` and `coachingItemId`
 * uses them (see `problemRowIdentityChoices` for why).
 */
export function resolveCurrentHomeworkProblem(
  problems: unknown,
  currentProblemNumber: unknown,
): {
  itemNumber: string;
  text: string;
  expectedAnswer: string | null;
  choices: string[] | null;
  identityChoices?: string[] | null;
} | null {
  if (currentProblemNumber == null || !Array.isArray(problems)) return null;
  const wanted = String(currentProblemNumber);
  for (let i = 0; i < problems.length; i += 1) {
    const normalized = normalizeHomeworkProblem(problems[i], i + 1);
    if (normalized.itemNumber !== wanted) continue;
    const row =
      problems[i] && typeof problems[i] === "object" ? (problems[i] as Record<string, unknown>) : {};
    const choices = problemRowChoices(row);
    const identityChoices = problemRowIdentityChoices(row);
    return {
      ...normalized,
      expectedAnswer: cleanExpectedAnswer(row.expected_answer ?? row.expectedAnswer),
      choices,
      ...(JSON.stringify(identityChoices) === JSON.stringify(choices) ? {} : { identityChoices }),
    };
  }
  return null;
}

/**
 * C3: the stored items of an assignment as the release decision reads them
 * — the same rows the message route coaches from (adapted, else extracted),
 * each with its server-held key and choices. The keys stay here: only
 * decisions leave.
 */
export function homeworkReleaseItems(
  assignment: { adaptedProblems?: unknown; extractedProblems?: unknown } | null | undefined,
): { items: CoachingItem[]; resolveItem: ReleaseItemResolver } {
  const adapted = assignment?.adaptedProblems;
  const rows: unknown[] =
    Array.isArray(adapted) && adapted.length > 0
      ? adapted
      : Array.isArray(assignment?.extractedProblems)
        ? (assignment.extractedProblems as unknown[])
        : [];
  const resolveItem: ReleaseItemResolver = (itemNumber) =>
    itemNumber == null ? null : resolveCurrentHomeworkProblem(rows, itemNumber);
  const items = rows
    .map((row, i) => resolveItem(normalizeHomeworkProblem(row, i + 1).itemNumber))
    .filter((item): item is NonNullable<typeof item> => item !== null);
  return { items, resolveItem };
}

/**
 * HW-02: the problem rows a client is shown: the adapted rows, or, for an
 * assignment whose adaptation failed, the recognized rows as they were read
 * (flagged `adaptation.state: "unadapted"` beside them). The recognized rows
 * are never stored as adapted.
 */
export function servedProblemRows(assignment: { adaptedProblems?: unknown; extractedProblems?: unknown } | null | undefined): unknown[] {
  const adapted = Array.isArray(assignment?.adaptedProblems) ? (assignment!.adaptedProblems as unknown[]) : [];
  if (adapted.length > 0) return adapted;
  return Array.isArray(assignment?.extractedProblems) ? (assignment!.extractedProblems as unknown[]) : [];
}

export function homeworkAdaptationOf(
  assignment: { adaptedProblems?: unknown } | null | undefined,
  reason: HomeworkAdaptationReason | null = null,
): HomeworkAdaptationState {
  const adapted = Array.isArray(assignment?.adaptedProblems) && (assignment!.adaptedProblems as unknown[]).length > 0;
  return adapted ? { state: "adapted", reason: null } : { state: "unadapted", reason };
}

const OCR_CAPABILITY_TIMEOUT_MS = 3_000;

const HELPER_CHAT_CHECK_FAILED: HomeworkHelperChatState = {
  contract: HOMEWORK_HELP_AVAILABILITY_CONTRACT,
  state: "unavailable",
  reason: "capability_check_failed",
  nextStep: homeworkHelperNextStep("capability_check_failed"),
  servedBy: null,
};

function helperChatStateOf(body: { chat?: unknown; chat_reason?: unknown; chat_served_by?: unknown } | null): HomeworkHelperChatState {
  if (body?.chat === "available") {
    return {
      contract: HOMEWORK_HELP_AVAILABILITY_CONTRACT,
      state: "available",
      reason: null,
      nextStep: null,
      servedBy: body.chat_served_by === "hosted_backup" ? "hosted_backup" : "owned",
    };
  }
  if (body?.chat !== "unavailable") return HELPER_CHAT_CHECK_FAILED;
  const reason: HomeworkHelperChatUnavailableReason = isHomeworkHelperChatUnavailableReason(body.chat_reason) ? body.chat_reason : "unknown";
  return { contract: HOMEWORK_HELP_AVAILABILITY_CONTRACT, state: "unavailable", reason, nextStep: homeworkHelperNextStep(reason), servedBy: null };
}

/**
 * E2E-02: what the Homework Helper can do now for one learner, as ai-svc
 * decides it without calling a model: photo reading (LJ-D4) and typed helper
 * chat (owned model, or the consented hosted backup under decision D2).
 * Anything but a clear answer reads as unavailable with
 * `capability_check_failed`.
 */
export async function fetchHomeworkHelperAvailability(
  tenantId: string | null,
  learnerId: string | null,
): Promise<{ ocr: "available" | "unavailable"; ocrReason: HomeworkOcrUnavailableReason | null; helperChat: HomeworkHelperChatState }> {
  try {
    const params = new URLSearchParams();
    if (tenantId) params.set("tenant_id", tenantId);
    if (learnerId) params.set("learner_id", learnerId);
    const qs = params.size > 0 ? `?${params.toString()}` : "";
    const res = await fetch(`${AI_SVC_URL}/api/ai/homework/capabilities${qs}`, {
      headers: { "X-Internal-Auth": INTERNAL_AI_TOKEN },
      signal: AbortSignal.timeout(OCR_CAPABILITY_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`ai-svc capabilities ${res.status}`);
    const body = (await res.json()) as { ocr?: unknown; ocr_reason?: unknown; chat?: unknown; chat_reason?: unknown; chat_served_by?: unknown } | null;
    const helperChat = helperChatStateOf(body);
    if (body?.ocr === "available") return { ocr: "available", ocrReason: null, helperChat };
    const reason = (HOMEWORK_OCR_UNAVAILABLE_REASONS as readonly unknown[]).includes(body?.ocr_reason)
      ? (body!.ocr_reason as HomeworkOcrUnavailableReason)
      : "capability_check_failed";
    return { ocr: "unavailable", ocrReason: reason, helperChat };
  } catch {
    return { ocr: "unavailable", ocrReason: "capability_check_failed", helperChat: HELPER_CHAT_CHECK_FAILED };
  }
}

/**
 * The typed reason of an ai-svc homework chat failure. ai-svc names it in
 * `detail.error.details.homeworkHelp.reason`; a 429 is the tenant's AI
 * budget; anything else is `unknown`. The body is read defensively: an
 * unreadable or untyped answer is never an error here.
 */
export async function readAiSvcHomeworkChatFailure(res: Response): Promise<HomeworkHelperChatUnavailableReason> {
  if (res.status === 429) return "tenant_budget_exhausted";
  try {
    const body = (await res.json()) as { detail?: { error?: { details?: { homeworkHelp?: { reason?: unknown } } } } } | null;
    const reason = body?.detail?.error?.details?.homeworkHelp?.reason;
    return isHomeworkHelperChatUnavailableReason(reason) ? reason : "unknown";
  } catch {
    return "unknown";
  }
}

/** HW-05: the plan items of an assignment: the recognition items, else its stored rows. */
function stepPlanItemsOf(
  recognition: Awaited<ReturnType<typeof loadHomeworkRecognition>> | null | undefined,
  assignment: { adaptedProblems?: unknown; extractedProblems?: unknown } | null | undefined,
): StepPlanItem[] {
  if (recognition?.items?.length) {
    return recognition.items.map((item) => ({
      itemNumber: item.itemNumber,
      questionId: item.questionId,
      revision: item.revision,
      coachingBlocked: item.coachingBlocked,
      text: item.question.text,
    }));
  }
  return homeworkReleaseItems(assignment).items.map((item) => ({ itemNumber: String(item.itemNumber), text: item.text ?? null }));
}

/** C3: most earlier hints, and most characters of each, sent to ai-svc for its early cumulative check. */
const AI_DISPLAYED_HINTS_MAX = 24;
const AI_DISPLAYED_HINT_CHARS = 600;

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
    const row = m as { role?: unknown; safetyRoute?: unknown; problemNumber?: unknown; consumesHint?: unknown };
    if (row.role !== "assistant" || row.safetyRoute === true) continue;
    // HW-05: a reply to "why?", "another way" or the learner's own work is
    // stamped `consumesHint: false` and does not move the ladder. Turns stored
    // before the stamp existed count as before.
    if (row.consumesHint === false) continue;
    const stamped = row.problemNumber == null ? null : String(row.problemNumber);
    if (stamped === itemNumber) n += 1;
  }
  return n;
}

export function normalizeSubjectKey(raw: string | null | undefined): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return cleaned;
}

/**
 * BH01: all 16 canonical homework domains across all 14 AIVO tutors, plus
 * standard subject aliases so entitlement gating and tutor persona routing
 * cover every canonical subject rather than only the initial 5.
 */
export const CANONICAL_UPLOAD_SUBJECTS = [
  "MATH",
  "ELA",
  "WRITING",
  "SCIENCE",
  "HISTORY",
  "GEOGRAPHY",
  "CODING",
  "ENGINEERING",
  "ART",
  "MUSIC",
  "SPEECH",
  "WORLD_LANGUAGES",
  "SEL",
  "PHYSICAL_EDUCATION",
  "LIFE_SKILLS",
  "EXECUTIVE_FUNCTION",
] as const;

export const SUBJECT_TO_SKU: Record<string, string> = {
  MATH: "ADDON_TUTOR_MATH",
  ELA: "ADDON_TUTOR_ELA",
  READING: "ADDON_TUTOR_ELA",
  WRITING: "ADDON_TUTOR_ELA",
  SCIENCE: "ADDON_TUTOR_SCIENCE",
  HISTORY: "ADDON_TUTOR_HISTORY",
  SOCIAL_STUDIES: "ADDON_TUTOR_HISTORY",
  GEOGRAPHY: "ADDON_TUTOR_SOCIAL_STUDIES",
  CODING: "ADDON_TUTOR_CODING",
  ENGINEERING: "ADDON_TUTOR_STEM_DESIGN",
  STEM_DESIGN: "ADDON_TUTOR_STEM_DESIGN",
  STEM: "ADDON_TUTOR_STEM_DESIGN",
  ART: "ADDON_TUTOR_CREATIVE_WRITING",
  ARTS: "ADDON_TUTOR_CREATIVE_WRITING",
  CREATIVE_WRITING: "ADDON_TUTOR_CREATIVE_WRITING",
  MUSIC: "ADDON_TUTOR_ARTS",
  SPEECH: "ADDON_TUTOR_SPEECH",
  WORLD_LANGUAGES: "ADDON_TUTOR_LANGUAGES",
  LANGUAGES: "ADDON_TUTOR_LANGUAGES",
  SEL: "ADDON_TUTOR_SEL",
  SOCIAL: "ADDON_TUTOR_SEL",
  SOCIAL_EMOTIONAL: "ADDON_TUTOR_SEL",
  PHYSICAL_EDUCATION: "ADDON_TUTOR_PE_HEALTH",
  PE_HEALTH: "ADDON_TUTOR_PE_HEALTH",
  PE: "ADDON_TUTOR_PE_HEALTH",
  HEALTH: "ADDON_TUTOR_PE_HEALTH",
  LIFE_SKILLS: "ADDON_TUTOR_LIFE_SKILLS",
  LIFE: "ADDON_TUTOR_LIFE_SKILLS",
  EXECUTIVE_FUNCTION: "ADDON_TUTOR_LIFE_SKILLS",
  STUDY_SKILLS: "ADDON_TUTOR_LIFE_SKILLS",
};

export const SUBJECT_TO_SUBJECT_ID: Record<string, SubjectId> = {
  MATH: "math",
  ELA: "reading",
  READING: "reading",
  WRITING: "writing",
  SCIENCE: "science",
  HISTORY: "social-studies",
  SOCIAL_STUDIES: "social-studies",
  GEOGRAPHY: "geography",
  CODING: "coding",
  ENGINEERING: "engineering",
  STEM_DESIGN: "engineering",
  STEM: "engineering",
  ART: "art",
  ARTS: "art",
  CREATIVE_WRITING: "art",
  MUSIC: "music",
  SPEECH: "speech",
  WORLD_LANGUAGES: "world-languages",
  LANGUAGES: "world-languages",
  SEL: "social",
  SOCIAL: "social",
  SOCIAL_EMOTIONAL: "social",
  PHYSICAL_EDUCATION: "physical-education",
  PE_HEALTH: "physical-education",
  PE: "physical-education",
  HEALTH: "physical-education",
  LIFE_SKILLS: "life",
  LIFE: "life",
  EXECUTIVE_FUNCTION: "executive-function",
  STUDY_SKILLS: "executive-function",
};

/**
 * HW-1 step 4: the neutral homework persona ai-svc serves when no subject
 * tutor resolves (detected "OTHER", or a subject without a tutor).
 */
export const HOMEWORK_GENERAL_PERSONA_SKU = "HOMEWORK_GENERAL";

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
  return {
    status: status === 429 ? 429 : status === 400 ? 400 : 502,
    body: {
      error: "OCR processing failed",
      code: "homework_ocr_failed",
      ocr,
      actions: ["retry", "type_instead"],
    },
  };
}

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
 * C3: the release blocks of a session response (start, resume, state): the
 * stored transcript as it may be shown again, and the client example cards
 * cleared for each item. Reason codes stay in the log line.
 */
async function homeworkSessionReleaseView(
  db: any,
  input: {
    assignment:
      | { id?: string | null; adaptedProblems?: unknown; extractedProblems?: unknown; subject?: string | null; detectedSubject?: string | null }
      | null
      | undefined;
    sessionId: string;
    learnerId: string;
    messages: unknown;
    /** C18: the recognition state the caller already loaded (CR-F reads the reveal state against it). */
    recognition?: Awaited<ReturnType<typeof loadHomeworkRecognition>> | null;
    runtimeState?: unknown;
  },
): Promise<{
  messages: unknown[];
  exampleCards: ReturnType<typeof homeworkExampleCardRelease>;
  solutionReveal: ReturnType<typeof solutionRevealBlock>;
  stepPlans: Record<string, HomeworkStepPlan>;
}> {
  const locale = await loadInstructionLanguage(db, input.learnerId);
  const { items, resolveItem } = homeworkReleaseItems(input.assignment);
  const assignmentId = input.assignment?.id ?? null;
  // CR-F: the reveal state of every item, from the stored rows of every
  // session this learner has on the assignment. Rows that cannot be read
  // offer nothing: every item reads "keep_going". LJ-D3: nor does a learner
  // whose adults have not turned the reveal on.
  const revealRows: SolutionRevealSessionRow[] = assignmentId
    ? await loadSolutionRevealRows(db, assignmentId, input.learnerId).catch(() => [])
    : [];
  const revealPolicy = await loadHomeworkRevealPolicy(db, { learnerId: input.learnerId });
  const solutionReveal = solutionRevealBlock({
    rows: revealRows.some((row) => row.id === input.sessionId)
      ? revealRows
      : [...revealRows, { id: input.sessionId, messages: input.messages, runtimeState: input.runtimeState ?? {} }],
    recognition: input.recognition ?? null,
    items,
    now: new Date(),
    policy: revealPolicy,
  });
  // HW-05: the step plan of every question the learner can be coached on,
  // with the steps they have done, from this attempt's stored turns.
  const stepPlans = homeworkStepPlans({
    items: stepPlanItemsOf(input.recognition, input.assignment),
    turns: currentCoachingTurns(Array.isArray(input.messages) ? input.messages : [], input.recognition ?? null),
    subject: input.assignment?.detectedSubject ?? input.assignment?.subject ?? null,
    locale,
    runtimeState: input.runtimeState,
  });
  // A stored solution is not a chat turn: a client reads it from
  // `solutionReveal`, never from `messages`.
  const chatTurns = withoutSolutionRevealTurns(Array.isArray(input.messages) ? input.messages : []);
  const transcript = releaseTranscriptView(chatTurns, {
    assignmentId,
    sessionId: input.sessionId,
    resolveItem,
    locale,
  });
  if (transcript.withheld > 0) {
    logger.warn("homework release showed the neutral cue in place of stored turns on replay", {
      sessionId: input.sessionId,
      release: RELEASE_VERSION,
      judged: transcript.judged,
      withheld: transcript.withheld,
    });
  }
  return {
    messages: transcript.messages,
    exampleCards: homeworkExampleCardRelease(items, { assignmentId, sessionId: input.sessionId, locale }),
    solutionReveal,
    stepPlans,
  };
}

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
 * R08 + BH01: resolve the tutor SKU from REAL subject facts across all 16
 * canonical domains (14 tutors). Never defaults `OTHER` or free-form topic
 * text to the Math tutor.
 */
export function resolveHomeworkTutorSku(
  detectedSubject: string | null | undefined,
  assignmentSubject: string | null | undefined,
): string | null {
  const detectedKey = normalizeSubjectKey(detectedSubject);
  if (SUBJECT_TO_SKU[detectedKey]) return SUBJECT_TO_SKU[detectedKey];
  const subjectKey = normalizeSubjectKey(assignmentSubject);
  return SUBJECT_TO_SKU[subjectKey] ?? null;
}

export function resolveHomeworkSubjectId(
  detectedSubject: string | null | undefined,
  assignmentSubject: string | null | undefined,
): SubjectId | null {
  const detectedKey = normalizeSubjectKey(detectedSubject);
  if (SUBJECT_TO_SUBJECT_ID[detectedKey]) return SUBJECT_TO_SUBJECT_ID[detectedKey];
  const subjectKey = normalizeSubjectKey(assignmentSubject);
  return SUBJECT_TO_SUBJECT_ID[subjectKey] ?? null;
}

/** A users.id; anything else can never name a parent row. */
const PARENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/**
 * The single-learner ownership decision. `audit_unavailable` (X30): an
 * admitted admin drilldown whose durable audit row could not be written —
 * the read is served only as an AUDITED read, so the caller answers 503
 * "Audit trail unavailable" and serves nothing (the parent list route's
 * rule).
 */
type OwnershipDecision = "allowed" | "denied" | "audit_unavailable";

/** The 503 every homework route sends when an admin read cannot be audited. */
function sendAuditUnavailable(reply: FastifyReply) {
  return reply.code(503).send({ error: "Audit trail unavailable" });
}

async function verifyLearnerOwnership(
  db: any,
  learnerId: string,
  authUser: JWTPayload,
  request: FastifyRequest,
): Promise<OwnershipDecision> {
  if (authUser.sub === learnerId) return "allowed";
  // Signed by identity-svc: a LEARNER token's sub is the learner's users.id;
  // the learners-row id rides in the learnerId claim (mobile-e2e run #176:
  // a PIN session 403'd on its own homework list).
  if (typeof authUser.learnerId === "string" && authUser.learnerId === learnerId) return "allowed";

  const learnerLookup = (q: any) =>
    q
      .select({
        parentId: learners.parentId,
        tenantId: learners.tenantId,
        userId: learners.userId,
        districtReleasedAt: learners.districtReleasedAt,
      })
      .from(learners)
      .where(eq(learners.id, learnerId));
  // X29: a DISTRICT_ADMIN's lookup runs inside the admin's own tenant context
  // (learners has row-level security, 0106; under app_runtime a lookup with
  // no context reads nothing). Another tenant's learner is invisible there,
  // which the fence below already refuses. A tenant claim that is not a
  // tenant id matches nobody and never reaches the database.
  let learner:
    | { parentId: string | null; tenantId: string | null; userId: string | null; districtReleasedAt: Date | string | null }
    | undefined;
  if (authUser.role === "DISTRICT_ADMIN") {
    if (!isTenantContextId(authUser.tenantId)) return "denied";
    [learner] = await withTenantContext(db, authUser.tenantId, (tx: any) => learnerLookup(tx));
  } else {
    [learner] = await learnerLookup(db);
  }

  if (!learner) return "denied";

  // Admin child-level access follows the platform drilldown convention
  // (learner-access resolver / iep-svc parity): an explicit audited
  // x-support-reason is required, and a DISTRICT_ADMIN stays inside their
  // own tenant. A bare role claim is never authority over a child.
  if (authUser.role === "PLATFORM_ADMIN" || authUser.role === "DISTRICT_ADMIN") {
    // X30: the same fence the parent list route applies — a district admin
    // reads only the district's own UNRELEASED learners (a learner released
    // from the district, left or graduated, keeps its tenant but is no
    // longer the district's).
    if (
      authUser.role === "DISTRICT_ADMIN" &&
      (!authUser.tenantId || learner.tenantId !== authUser.tenantId || learner.districtReleasedAt != null)
    ) {
      return "denied";
    }
    const reason = supportReasonFrom(request);
    if (!reason) return "denied";
    // Durable, hash-chained drilldown row — the SAME control lib/scope.ts
    // loadAuthorizedLearner emits. A process log line is ephemeral and
    // outside the tamper-evident audit chain regulators and parent
    // dashboards trace; the grant is only auditable if it lands in
    // audit_events. Attribution only (route, reason, role) — never
    // learner content. X30: fail closed, as the parent list route does —
    // a drilldown whose row cannot be written is not served.
    try {
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_SUPPORT_ACCESS_READ",
        tenantId: learner.tenantId ?? null,
        learnerId,
        sessionId: null,
        resourceType: "learner_scope",
        details: { route: request.url, supportReason: reason, role: authUser.role },
        strict: true,
      });
    } catch {
      return "audit_unavailable";
    }
    return "allowed";
  }

  return learner.parentId === authUser.sub || learner.userId === authUser.sub ? "allowed" : "denied";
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
type HomeworkReadDecision =
  | { allow: true }
  | { allow: false; reason: string | null; auditUnavailable?: true };

async function authorizeHomeworkLearnerRead(
  db: any,
  learnerId: string,
  authUser: JWTPayload,
  request: FastifyRequest,
  assignmentId: string | null,
): Promise<HomeworkReadDecision> {
  const role = String(authUser.role ?? "");
  if (role === "PLATFORM_ADMIN" || role === "DISTRICT_ADMIN") {
    // The audited support drilldown, exactly as before — no policy fallback.
    const ownership = await verifyLearnerOwnership(db, learnerId, authUser, request);
    if (ownership === "allowed") return { allow: true };
    return ownership === "audit_unavailable"
      ? { allow: false, reason: null, auditUnavailable: true }
      : { allow: false, reason: null };
  }
  if (role.toUpperCase() === "TEACHER") {
    try {
      const link = await resolveTeacherLink(db, { sub: authUser.sub, tenantId: String(authUser.tenantId ?? "") }, learnerId);
      if (!link.allow) return { allow: false, reason: link.reason };
      // The list filters in SQL. A direct read must independently check the
      // selected assignment, including artifact, session-state and ink reads.
      if (assignmentId === null) return { allow: true };
      const [shared] = await db.select({ id: homeworkAssignments.id }).from(homeworkAssignments).where(and(
        eq(homeworkAssignments.id, assignmentId), eq(homeworkAssignments.learnerId, learnerId), isNotNull(homeworkAssignments.teacherReviewSharedAt),
      )).limit(1);
      return shared ? { allow: true } : { allow: false, reason: "homework_family_access_required" };
    } catch {
      return { allow: false, reason: "authorization_unavailable" };
    }
  }
  if ((await verifyLearnerOwnership(db, learnerId, authUser, request)) === "allowed") return { allow: true };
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
 * CR-F: the solution reveals made on each of a learner's assignments, for the
 * adult-facing reads (the parent list, the learner list, one assignment).
 * Ids, times and codes only: which question (its id and revision when the
 * solution was shown), when, by whom and how far the solution was checked.
 * The caller has already decided access to the learner.
 */
async function homeworkSolutionRevealSummaries(
  db: any,
  learnerId: string,
  assignmentIds: string[],
): Promise<Record<string, Array<Omit<ReturnType<typeof solutionRevealSummary>[number], "currentQuestion">>>> {
  const out: Record<string, Array<Omit<ReturnType<typeof solutionRevealSummary>[number], "currentQuestion">>> = {};
  if (assignmentIds.length === 0) return out;
  const rows: Array<{ id: string; homeworkAssignmentId: string; runtimeState: unknown }> = await db
    .select({ id: homeworkSessions.id, homeworkAssignmentId: homeworkSessions.homeworkAssignmentId, runtimeState: homeworkSessions.runtimeState })
    .from(homeworkSessions)
    .where(and(eq(homeworkSessions.learnerId, learnerId), inArray(homeworkSessions.homeworkAssignmentId, assignmentIds)));
  for (const row of Array.isArray(rows) ? rows : []) {
    const entries = solutionRevealSummary([{ id: row.id, messages: [], runtimeState: row.runtimeState }], null);
    if (entries.length === 0) continue;
    (out[row.homeworkAssignmentId] ??= []).push(...entries.map(({ currentQuestion: _unknownHere, ...entry }) => entry));
  }
  return out;
}

/**
 * The one denial body every homework READ sends: the existing error string
 * (clients show it), the stable `learner_access_denied` code, and the policy
 * reason when the canonical policy decided.
 */
function sendHomeworkReadDenied(reply: FastifyReply, access: HomeworkReadDecision, error: string) {
  // X30: an admitted admin read that could not be audited is not a denial
  // of authority; it is the audited read being unavailable.
  if (!access.allow && access.auditUnavailable) return sendAuditUnavailable(reply);
  if (!access.allow && access.reason === "authorization_unavailable") {
    return reply.code(503).send({ error: "Homework access could not be checked", code: "authorization_unavailable", retryable: true });
  }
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
// evidence only, recorded on the session row and in the audit event. (C1:
// problemsAttempted/Completed and completionQuality are now counted from the
// service's own work/review records; the client's counts are kept only as a
// self-report inside completion_evidence. Rows completed before C1 still
// hold the client's numbers.) Skill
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

type HomeworkIdempotencyReservation =
  | { kind: "reserved" }
  | { kind: "replay"; status: number; body: unknown }
  | { kind: "conflict" }
  | { kind: "in_progress" };

/**
 * BH04: atomically reserve `(tenant, route, key)` BEFORE running OCR, AI
 * adaptation, or session insertion so simultaneous retries cannot create
 * duplicate assignments or double-charge weekly quota.
 */
async function homeworkIdempotencyReserve(
  db: any,
  args: { tenantId: string | null; route: string; key: string; requestHash: string },
): Promise<HomeworkIdempotencyReservation> {
  const tenant = args.tenantId ?? "";
  try {
    const insertBuilder = db
      .insert(idempotencyKeys)
      .values({
        tenantId: tenant,
        route: args.route,
        idempotencyKey: args.key,
        responseBody: { requestHash: args.requestHash, pending: true },
        responseStatus: 102,
        expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
      })
      .onConflictDoNothing();
    const inserted =
      typeof insertBuilder?.returning === "function"
        ? await insertBuilder.returning({ idempotencyKey: idempotencyKeys.idempotencyKey })
        : await insertBuilder;
    if (Array.isArray(inserted) && inserted.length > 0) {
      return { kind: "reserved" };
    }
  } catch {
    /* Fall through to select check on minimal test doubles. */
  }

  const [saved] = await db
    .select()
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, tenant),
        eq(idempotencyKeys.route, args.route),
        eq(idempotencyKeys.idempotencyKey, args.key),
      ),
    )
    .limit(1)
    .catch(() => [] as any[]);
  if (!saved) return { kind: "reserved" };
  const body = saved.responseBody as { requestHash?: string; pending?: boolean; result?: unknown } | null;
  if (body?.requestHash && body.requestHash !== args.requestHash) {
    return { kind: "conflict" };
  }
  if (saved.responseStatus === 102 || body?.pending === true) {
    return { kind: "in_progress" };
  }
  return { kind: "replay", status: saved.responseStatus ?? 200, body: body?.result ?? null };
}

async function homeworkIdempotencyComplete(
  db: any,
  args: { tenantId: string | null; route: string; key: string; requestHash: string; status: number; result: unknown },
): Promise<void> {
  const tenant = args.tenantId ?? "";
  const payload = { requestHash: args.requestHash, result: args.result };
  try {
    if (typeof db.update === "function") {
      await db
        .update(idempotencyKeys)
        .set({ responseBody: payload, responseStatus: args.status })
        .where(
          and(
            eq(idempotencyKeys.tenantId, tenant),
            eq(idempotencyKeys.route, args.route),
            eq(idempotencyKeys.idempotencyKey, args.key),
          ),
        );
      return;
    }
  } catch {
    /* Fallback to insert if update not supported on stub */
  }
  await db
    .insert(idempotencyKeys)
    .values({
      tenantId: tenant,
      route: args.route,
      idempotencyKey: args.key,
      responseBody: payload,
      responseStatus: args.status,
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
    })
    .onConflictDoNothing()
    .catch(() => undefined);
}

async function homeworkIdempotencyRelease(
  db: any,
  args: { tenantId: string | null; route: string; key: string },
): Promise<void> {
  if (typeof db.delete !== "function") return;
  await db
    .delete(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, args.tenantId ?? ""),
        eq(idempotencyKeys.route, args.route),
        eq(idempotencyKeys.idempotencyKey, args.key),
        eq(idempotencyKeys.responseStatus, 102),
      ),
    )
    .catch(() => undefined);
}

function homeworkRequestHash(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload ?? null)).digest("hex");
}

function sanitizeClientRuntimeState(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return {};
  const src = raw as Record<string, unknown>;
  // C18: the raw work ledger stays server-side; a client reads the projected
  // `work` beside `runtimeState` (lib/homework-work.ts homeworkWorkView).
  const { problemSessionId: _internalPsId, work: _workLedger, ...rest } = src;
  // CR-F: the reveal ledger stays server-side too; a client reads `solutionReveal`.
  return withoutSolutionRevealLedger(rest);
}

/**
 * BH04: serialize concurrent chat turns on the same `homeworkSessions` row so
 * simultaneous messages append in order rather than clobbering each other.
 */
async function appendSessionTurnsAtomically(
  db: any,
  sessionId: string,
  newTurns: Array<Record<string, unknown>>,
  clientEventId: string | null,
  runtimePatch?: Record<string, unknown>,
): Promise<any[]> {
  const apply = (currentMessagesRaw: unknown, currentRuntimeRaw: unknown) => {
    const current = Array.isArray(currentMessagesRaw) ? [...currentMessagesRaw] : [];
    if (clientEventId) {
      const already = current.some(
        (m) => m && typeof m === "object" && (m as any).role === "user" && (m as any).clientEventId === clientEventId,
      );
      if (already) {
        return { messages: current, skipWrite: true, runtimeState: currentRuntimeRaw };
      }
    }
    const merged = [...current, ...newTurns];
    const rt =
      runtimePatch && typeof runtimePatch === "object"
        ? {
            ...(currentRuntimeRaw && typeof currentRuntimeRaw === "object"
              ? (currentRuntimeRaw as Record<string, unknown>)
              : {}),
            ...runtimePatch,
          }
        : undefined;
    return { messages: merged, skipWrite: false, runtimeState: rt };
  };

  if (typeof db.transaction === "function") {
    return db.transaction(async (tx: any) => {
      const [locked] = await tx
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId))
        .for("update");
      const out = apply(locked?.messages, (locked as { runtimeState?: unknown } | undefined)?.runtimeState);
      if (!out.skipWrite) {
        await tx
          .update(homeworkSessions)
          .set({
            messages: out.messages,
            ...(out.runtimeState ? { runtimeState: out.runtimeState } : {}),
          })
          .where(eq(homeworkSessions.id, sessionId));
      }
      return out.messages;
    });
  }

  const [latest] = await db
    .select()
    .from(homeworkSessions)
    .where(eq(homeworkSessions.id, sessionId));
  const out = apply(latest?.messages, (latest as { runtimeState?: unknown } | undefined)?.runtimeState);
  if (!out.skipWrite) {
    await db
      .update(homeworkSessions)
      .set({
        messages: out.messages,
        ...(out.runtimeState ? { runtimeState: out.runtimeState } : {}),
      })
      .where(eq(homeworkSessions.id, sessionId));
  }
  return out.messages;
}

/**
 * BH02: apply per-question text/choice/visual edits to BOTH `extractedProblems`
 * and `adaptedProblems`, stripping any stale `expected_answer` on edited items
 * and re-running `withServerAnswerKeys` + `withholdAnswerInGuides` so scoring
 * and answer-withholding immediately reflect the corrected problem!
 */
export function applyQuestionCorrectionsToProblems(input: {
  extractedProblems: any[];
  adaptedProblems: any[];
  extractedText: string;
  edits: Array<{
    questionIndex: number;
    text?: string;
    choices?: string[];
    visualSupports?: string[];
  }>;
}): {
  extractedProblems: any[];
  adaptedProblems: any[];
  extractedText: string;
  invalidQuestionIndex: number | null;
} {
  const extracted = input.extractedProblems.map((p) =>
    p && typeof p === "object" ? { ...p } : { problem_text: String(p ?? "") },
  );
  const adaptedBase =
    input.adaptedProblems.length > 0
      ? input.adaptedProblems.map((p) =>
          p && typeof p === "object" ? { ...p } : { original: String(p ?? ""), adapted: String(p ?? "") },
        )
      : extracted.map((p, idx) => ({
          problem_number: p.number ?? idx + 1,
          original: String(p.problem_text ?? p.text ?? ""),
          adapted: String(p.problem_text ?? p.text ?? ""),
          choices: Array.isArray(p.extracted_choices ?? p.choices) ? [...(p.extracted_choices ?? p.choices)] : [],
          visual_supports: Array.isArray(p.visual_supports) ? [...p.visual_supports] : [],
        }));

  if (input.edits.length === 0) {
    return {
      extractedProblems: extracted,
      adaptedProblems: input.adaptedProblems,
      extractedText: input.extractedText,
      invalidQuestionIndex: null,
    };
  }

  for (const edit of input.edits) {
    const idx = edit.questionIndex;
    if (idx < 0 || (extracted.length > 0 && idx >= extracted.length && idx > 0)) {
      return {
        extractedProblems: extracted,
        adaptedProblems: input.adaptedProblems,
        extractedText: input.extractedText,
        invalidQuestionIndex: idx,
      };
    }
    if (extracted.length === 0 && idx === 0) {
      const seedText = String(edit.text ?? "").trim();
      extracted.push({
        number: 1,
        problem_text: seedText,
        ...(edit.choices ? { extracted_choices: [...edit.choices], choices: [...edit.choices] } : {}),
        ...(edit.visualSupports ? { visual_supports: [...edit.visualSupports] } : {}),
        needs_confirmation: false,
        corrected: true,
      });
      adaptedBase.push({
        problem_number: 1,
        original: seedText,
        adapted: seedText,
        ...(edit.choices ? { choices: [...edit.choices] } : {}),
        ...(edit.visualSupports ? { visual_supports: [...edit.visualSupports] } : {}),
      });
      continue;
    }

    const extRow = extracted[idx] ?? { number: idx + 1 };
    if (edit.text !== undefined) {
      const cleanText = String(edit.text).trim();
      extRow.problem_text = cleanText;
      extRow.text = cleanText;
      delete extRow.expected_answer;
      delete extRow.expectedAnswer;
    }
    if (edit.choices !== undefined) {
      const cleanedChoices = edit.choices.map((c) => String(c).trim()).filter(Boolean);
      extRow.extracted_choices = cleanedChoices;
      extRow.choices = cleanedChoices;
      delete extRow.expected_answer;
      delete extRow.expectedAnswer;
    }
    if (edit.visualSupports !== undefined) {
      extRow.visual_supports = edit.visualSupports.map((v) => String(v).trim()).filter(Boolean);
    }
    extRow.needs_confirmation = false;
    extRow.corrected = true;
    extracted[idx] = extRow;

    const adpRow = adaptedBase[idx] ?? { problem_number: extRow.number ?? idx + 1 };
    if (edit.text !== undefined) {
      const cleanText = String(edit.text).trim();
      adpRow.original = cleanText;
      adpRow.adapted = cleanText;
      // Invalidate any stale answer key or leaking scaffold from the misread text.
      delete adpRow.expected_answer;
      delete adpRow.expectedAnswer;
      adpRow.scaffolding = "";
    }
    if (edit.choices !== undefined) {
      adpRow.choices = edit.choices.map((c) => String(c).trim()).filter(Boolean);
      delete adpRow.expected_answer;
      delete adpRow.expectedAnswer;
    }
    if (edit.visualSupports !== undefined) {
      adpRow.visual_supports = edit.visualSupports.map((v) => String(v).trim()).filter(Boolean);
    }
    if (adpRow.expected_answer == null) {
      const derivedKey = deriveExpectedAnswer(String(adpRow.original || adpRow.adapted || ""));
      if (derivedKey) adpRow.expected_answer = derivedKey;
    }
    adaptedBase[idx] = adpRow;
  }

  const rekeyedAdapted = withholdAnswerInGuides(withServerAnswerKeys(adaptedBase), { record: false });
  const rebuiltText = extracted
    .map((p, i) => `${p.number ?? i + 1}. ${String(p.problem_text ?? p.text ?? "").trim()}`)
    .join("\n");

  return {
    extractedProblems: extracted,
    adaptedProblems: rekeyedAdapted,
    extractedText: rebuiltText || input.extractedText,
    invalidQuestionIndex: null,
  };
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
    subject: normalizeSubjectKey(assignment.detectedSubject ?? assignment.subject ?? "") || null,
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

/** One stored item with its server-held key and where the key came from (the reveal and the turn-in judge read it). */
function resolveSolutionItem(assignment: any, itemNumber: unknown) {
  const item = homeworkReleaseItems(assignment).resolveItem(itemNumber == null ? null : String(itemNumber));
  if (!item) return null;
  // Where the stored key came from, when the row says (nothing writes it
  // today; see AUTHORITATIVE_KEY_SOURCES in lib/homework-solution-reveal.ts).
  const rows = servedProblemRows(assignment);
  const row = rows.find((candidate, i) => normalizeHomeworkProblem(candidate, i + 1).itemNumber === item.itemNumber);
  const source = row && typeof row === "object" ? (row as Record<string, unknown>).expected_answer_source : null;
  return { ...item, expectedAnswerSource: typeof source === "string" ? source : null };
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

      const ownership = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }

      const [uploadTenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      const uploadTenantId: string | null = uploadTenantRow?.tenantId ?? null;
      // Discovery release: no recognition, adaptation, upload row or replay
      // for a learner whose discovery is not complete.
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, learnerId, uploadTenantId)) return;

      const uploadLookup = uploadTenantId ? await lookupGoverningProfile(db, { tenantId: uploadTenantId, learnerId }) : null;
      const uploadRefusal = uploadLookup ? refusalForLookup(uploadLookup) : null;
      if (uploadRefusal) return reply.code(uploadRefusal.status).send(uploadRefusal.body);

      // Homework Helper gate, BEFORE any recognition is spent: a learner whose
      // plan has no Homework Helper, or whose month is used, is told so here
      // instead of after the upload has been read. Nothing is charged for an
      // upload or for recognition time.
      if (authUser.role !== "service") {
        const uploadGate = await checkHomeworkHelper({ db, learnerId, tenantId: uploadTenantId });
        if (uploadGate.kind === "refused") {
          return reply.code(uploadGate.refusal.status).send(uploadGate.refusal.body);
        }
      }

      const uploadIdemKey = homeworkIdempotencyKey(request);
      const uploadIdemRoute = `homework-upload:${learnerId}`;
      // C18: a client that speaks the confirmation contract asks for it here;
      // coaching then waits for a confirmation of each photographed question.
      const uploadUnderContract = requestsConfirmationContract(request.body);
      const uploadRequestHash = homeworkRequestHash({
        learnerId,
        imageBase64: imageBase64 ?? null,
        textInput: textInput ?? null,
        mimeType: mimeType ?? null,
        ...(uploadUnderContract ? { confirmationContract: HOMEWORK_CONFIRMATION_CONTRACT } : {}),
      });
      if (uploadIdemKey) {
        const reserved = await homeworkIdempotencyReserve(db, {
          tenantId: uploadTenantId,
          route: uploadIdemRoute,
          key: uploadIdemKey,
          requestHash: uploadRequestHash,
        });
        if (reserved.kind === "conflict") {
          return reply.code(409).send({ error: "Idempotency-Key reused with a different request", code: "idempotency_key_conflict" });
        }
        if (reserved.kind === "in_progress") {
          return reply.code(409).send({ error: "Homework upload already in progress", code: "idempotency_in_progress", retryable: true });
        }
        if (reserved.kind === "replay") return reply.code(reserved.status as 200).send(reserved.body);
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
          if (uploadIdemKey) {
            await homeworkIdempotencyRelease(db, { tenantId: uploadTenantId, route: uploadIdemRoute, key: uploadIdemKey });
          }
          const failure = homeworkOcrFailure(ocrRes.status, await ocrRes.text());
          return reply.code(failure.status).send(failure.body);
        }

        const ocrData: any = await ocrRes.json();
        const detectedSubject = normalizeSubjectKey(ocrData.detected_subject?.subject || "OTHER") || "OTHER";
        const requiredSku = SUBJECT_TO_SKU[detectedSubject];
        const requiredSubjectId = SUBJECT_TO_SUBJECT_ID[detectedSubject] ?? null;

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
            subjectId: requiredSubjectId,
          });
          if (gate && !gate.access.allowed) {
            if (uploadIdemKey) {
              await homeworkIdempotencyRelease(db, { tenantId: uploadTenantId, route: uploadIdemRoute, key: uploadIdemKey });
            }
            const quota = gate.access.denialReason === "quota_exhausted";
            return reply.code(quota ? 402 : 403).send({
              ...sessionDenialPayload(gate.access),
              code: quota ? "quota_exhausted" : "not_entitled",
              locked: true,
              requiredSku,
              detectedSubject,
            });
          }
        }

        const brainFetch = await fetchBrainContextDetailed(learnerId);
        const functioningLevel = homeworkFunctioningLevel(brainFetch);
        const profileState = homeworkProfileStateOf(brainFetch.state);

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

        const learnerContext = buildHomeworkLearnerContext({
          learnerId,
          tenantId: uploadTenantId,
          fetched: brainFetch,
          subject: detectedSubject.toLowerCase(),
          instructionalContext,
          instructionLanguage: await loadInstructionLanguage(db, learnerId),
        });

        let adaptedProblems: any[] = [];
        // HW-02: why the stored problems are not adapted, when they are not.
        let adaptationReason: HomeworkAdaptationReason | null = null;
        if (!ocrData.problems || ocrData.problems.length === 0) adaptationReason = "no_problems";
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
              if (adaptedProblems.length === 0) adaptationReason = "adapter_empty";
            } else {
              adaptationReason = adaptRes.status === 503 ? "adapter_unavailable" : "adapter_error";
            }
          } catch (err) {
            adaptationReason = "adapter_unavailable";
            logger.error("Adaptation failed; the recognized problems are stored unadapted", { err: String(err) });
          }
        }

        const rawProblems = ocrData.problems || [];
        const finalStatus = rawProblems.length > 0 ? "READY" : "FAILED";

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

        // HW-02: recognized text is never stored as "adapted". A failed
        // adaptation stores no adapted rows; readers serve the recognized rows
        // (servedProblemRows) and say they are unadapted.
        const storedAdapted =
          adaptedProblems.length > 0 ? withholdAnswerInGuides(withServerAnswerKeys(adaptedProblems), { record: true }) : [];
        const adaptation: HomeworkAdaptationState =
          adaptedProblems.length > 0 ? { state: "adapted", reason: null } : { state: "unadapted", reason: adaptationReason ?? "adapter_empty" };
        if (adaptation.state === "unadapted" && rawProblems.length > 0) {
          logger.warn("homework problems stored unadapted", { reason: adaptation.reason, problemCount: rawProblems.length });
        }

        const [assignment] = await db
          .insert(homeworkAssignments)
          .values({
            learnerId,
            currentVersion: 1,
            artifactId,
            subject: detectedSubject.toLowerCase(),
            originalFileType: mimeType || "text/plain",
            extractedText: ocrData.raw_text || textInput || "",
            extractedProblems: rawProblems,
            adaptedProblems: storedAdapted,
            homeworkMode: functioningLevel,
            status: finalStatus,
            detectedSubject,
            subjectConfidence: String(ocrData.detected_subject?.confidence || 0),
            profileRevisionId: instructionalContext?.governedProfileRevisionId ?? null,
            instructionalContext: instructionalContext ?? null,
            instructionalContextFingerprint: instructionalContext?.fingerprint ?? null,
          })
          .returning();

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
              // C18: what the source is (a typed source has no recognition
              // to confirm) and who captured it.
              source: imageBase64 ? "photo" : "typed",
              capturedByRole: homeworkActor(authUser, learnerId),
            },
            recognition: {
              engine: "ai-svc:/api/ai/homework/ocr",
              engineVersion: ocrData.engine_version ?? null,
              model: ocrData.model ?? null,
              deploymentId: ocrData.deployment_id ?? null,
              modelVersion: ocrData.model_version ?? null,
              confirmThreshold: ocrData.confirm_threshold ?? null,
              confidence: ocrData.detected_subject?.confidence ?? null,
            },
            // HW-02: whether the problems were adapted to the learner's level, and why not.
            adaptation,
            ...(uploadUnderContract ? { confirmation: { contract: HOMEWORK_CONFIRMATION_CONTRACT } } : {}),
          },
          createdBy: authUser.sub,
        });
        const uploadRecognition = await loadHomeworkRecognition(db, assignment).catch(() => null);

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
            adaptation,
            createdAt: assignment.createdAt,
            version: 1,
            artifactId,
            needsConfirmationCount: Number(ocrData.needs_confirmation_count ?? 0),
            confirmThreshold: ocrData.confirm_threshold ?? null,
            profileState,
            // C18: each question's identity, revision and confirmation state.
            ...(uploadRecognition ? { confirmation: clientRecognition(uploadRecognition) } : {}),
          },
          learnerContext: homeworkLearnerContextView(learnerContext),
        };
        if (uploadIdemKey) {
          await homeworkIdempotencyComplete(db, {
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
        if (uploadIdemKey) {
          await homeworkIdempotencyRelease(db, { tenantId: uploadTenantId, route: uploadIdemRoute, key: uploadIdemKey });
        }
        return reply.code(500).send({ error: "Upload failed", detail: err.message });
      }
    },
  );

  // ---- B03 + BH01: capabilities — all 16 canonical homework domains --------
  app.get(
    "/api/tutors/homework/capabilities",
    { schema: getTutorsHomeworkCapabilitiesSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { learnerId } = request.query as { learnerId?: string };
      if (!learnerId) return reply.code(400).send({ error: "learnerId is required" });
      const ownership = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      // LJ-D4: photos only while the owned reading model serves this tenant;
      // LJ-D3: the learner's reveal policy (off unless an adult turned it on).
      const [capTenant] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
      const capTenantId: string | null = capTenant?.tenantId ?? null;
      // E2E-02: and whether typed helper chat can be served for this learner now.
      const [ocr, revealPolicy] = await Promise.all([
        fetchHomeworkHelperAvailability(capTenantId, learnerId),
        loadHomeworkRevealPolicy(db, { learnerId, tenantId: capTenantId }),
      ]);
      const forLearner = authUser.sub === learnerId || authUser.learnerId === learnerId || String(authUser.role ?? "").toUpperCase() === "LEARNER";
      const capabilities: HomeworkCapabilities = {
        contract: HOMEWORK_CAPABILITIES_CONTRACT,
        ocr: ocr.ocr,
        ocrReason: ocr.ocrReason,
        typedEntry: true,
        helperChat: ocr.helperChat,
        revealPolicy: homeworkRevealPolicyView(revealPolicy, solutionRevealRequirement(), { forLearner }),
        uploadSubjects: [...CANONICAL_UPLOAD_SUBJECTS],
        typedSubjects: [...CANONICAL_UPLOAD_SUBJECTS, "OTHER"],
        multiPage: false,
        maxPages: 1,
        pdf: { textLayer: true, scanned: false, maxPages: 10 },
      };
      return capabilities;
    },
  );

  // ---- B03 + BH02: correction — mutates canonical items, re-derives keys, resets stale intakes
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
        choices?: string[];
        questionEdits?: Array<{
          questionIndex: number;
          text?: string;
          choices?: string[];
          visualSupports?: string[];
        }>;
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
      if (assignment.learnerId !== body.learnerId) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      const ownership = await verifyLearnerOwnership(db, assignment.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      const [tenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, assignment.learnerId));
      const tenantId: string | null = tenantRow?.tenantId ?? null;
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, assignment.learnerId, tenantId)) return;

      const correctedSubject = body.subject ? normalizeSubjectKey(body.subject) : null;
      if (correctedSubject && !SUBJECT_TO_SKU[correctedSubject]) {
        return reply.code(422).send({
          error: `"${correctedSubject}" is not a supported upload subject`,
          code: "subject_not_supported_for_upload",
          supportedSubjects: [...CANONICAL_UPLOAD_SUBJECTS],
        });
      }

      const idemKey = homeworkIdempotencyKey(request);
      const idemRoute = `homework-correction:${assignmentId}`;
      const requestHash = homeworkRequestHash({
        learnerId: body.learnerId,
        expectedVersion: body.expectedVersion,
        subject: correctedSubject,
        questionIndex: body.questionIndex ?? null,
        typedCorrection: body.typedCorrection ?? null,
        choices: body.choices ?? null,
        questionEdits: body.questionEdits ?? null,
        supportChoice: body.supportChoice ?? null,
        ...(requestsConfirmationContract(body) ? { confirmationContract: HOMEWORK_CONFIRMATION_CONTRACT } : {}),
      });
      if (idemKey) {
        const reserved = await homeworkIdempotencyReserve(db, { tenantId, route: idemRoute, key: idemKey, requestHash });
        if (reserved.kind === "conflict") {
          return reply.code(409).send({ error: "Idempotency-Key reused with a different request", code: "idempotency_key_conflict" });
        }
        if (reserved.kind === "in_progress") {
          return reply.code(409).send({ error: "Correction already in progress", code: "idempotency_in_progress", retryable: true });
        }
        if (reserved.kind === "replay") return reply.code(reserved.status as 200).send(reserved.body);
      }

      try {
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
          const subject = normalizeSubjectKey(
            correctedSubject ?? prior?.subject ?? String(locked.detectedSubject ?? locked.subject ?? ""),
          );
          const tutorSku = SUBJECT_TO_SKU[subject] ?? null;
          const tutorSlug = tutorSku && isTutorSku(tutorSku) ? getTutorKeyForTutorSku(tutorSku) : null;

          // Collect per-question edits from both single-item and batch fields.
          const edits: Array<{
            questionIndex: number;
            text?: string;
            choices?: string[];
            visualSupports?: string[];
          }> = [];
          const rawEditArrays = [
            ...(Array.isArray(body.questionEdits) ? body.questionEdits : []),
            ...(Array.isArray((body as { questionCorrections?: unknown[] }).questionCorrections)
              ? ((body as { questionCorrections: Array<Record<string, unknown>> }).questionCorrections)
              : []),
          ];
          for (const edit of rawEditArrays) {
            if (!edit || typeof edit !== "object") continue;
            const rawIdx =
              typeof edit.questionIndex === "number"
                ? edit.questionIndex
                : typeof (edit as { index?: unknown }).index === "number"
                  ? ((edit as { index: number }).index)
                  : -1;
            if (rawIdx >= 0) {
              const editText =
                typeof edit.text === "string"
                  ? edit.text
                  : typeof (edit as { promptText?: unknown }).promptText === "string"
                    ? ((edit as { promptText: string }).promptText)
                    : undefined;
              edits.push({
                questionIndex: rawIdx,
                ...(editText !== undefined ? { text: editText } : {}),
                ...(Array.isArray(edit.choices) ? { choices: edit.choices.map((c: unknown) => String(c)) } : {}),
                ...(Array.isArray(edit.visualSupports)
                  ? { visualSupports: edit.visualSupports.map((v: unknown) => String(v)) }
                  : {}),
              });
            }
          }
          if (body.typedCorrection !== undefined || body.choices !== undefined) {
            const targetIdx =
              typeof body.questionIndex === "number"
                ? body.questionIndex
                : typeof (prior?.selectedProblem as { questionIndex?: number } | null)?.questionIndex === "number"
                  ? ((prior?.selectedProblem as { questionIndex?: number }).questionIndex ?? 0)
                  : 0;
            edits.push({
              questionIndex: targetIdx,
              ...(body.typedCorrection !== undefined ? { text: String(body.typedCorrection).slice(0, 8000) } : {}),
              ...(Array.isArray(body.choices) ? { choices: body.choices.map((c) => String(c).slice(0, 1000)) } : {}),
            });
          }

          const mutated = applyQuestionCorrectionsToProblems({
            extractedProblems: Array.isArray(locked.extractedProblems) ? (locked.extractedProblems as any[]) : [],
            adaptedProblems: Array.isArray(locked.adaptedProblems) ? (locked.adaptedProblems as any[]) : [],
            extractedText: locked.extractedText ?? "",
            edits,
          });
          if (mutated.invalidQuestionIndex !== null) {
            return {
              status: 422 as const,
              body: {
                error: `Question index ${mutated.invalidQuestionIndex} is out of bounds`,
                code: "invalid_question_index",
              },
            };
          }

          const hasSelection =
            body.questionIndex !== undefined ||
            body.typedCorrection !== undefined ||
            body.supportChoice !== undefined ||
            edits.length > 0;
          const resolvedQuestionIndex =
            body.questionIndex ??
            (edits[0]?.questionIndex !== undefined
              ? edits[0].questionIndex
              : (prior?.selectedProblem as { questionIndex?: number } | null)?.questionIndex ?? null);
          const selectedProblem = hasSelection
            ? {
                ...(typeof resolvedQuestionIndex === "number" ? { questionIndex: resolvedQuestionIndex } : {}),
                ...(body.typedCorrection !== undefined
                  ? { typedCorrection: String(body.typedCorrection).slice(0, 4000) }
                  : {}),
                ...(body.supportChoice !== undefined ? { supportChoice: String(body.supportChoice).slice(0, 200) } : {}),
              }
            : prior?.selectedProblem ?? null;

          // C18: every question whose SOURCE this correction changes takes
          // the new version as its forward-only revision. A confirmation
          // names the source it confirmed, so a changed question is
          // unconfirmed again from here; an unchanged one keeps its
          // revision and its confirmation.
          const correctedAssignment =
            edits.length > 0
              ? { ...locked, extractedProblems: mutated.extractedProblems, adaptedProblems: mutated.adaptedProblems }
              : locked;
          const sourceChange = nextConfirmationLedger({
            prior: confirmationLedgerOf(prior?.provenance),
            before: homeworkSourceQuestions(locked),
            after: homeworkSourceQuestions(correctedAssignment),
            newVersion,
            at: new Date().toISOString(),
            optIn: requestsConfirmationContract(body),
          });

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
                ...(edits.length > 0 ? { editedQuestions: edits.map((e) => e.questionIndex) } : {}),
                ...(body.supportChoice !== undefined ? { supportChoice: body.supportChoice } : {}),
              },
            ],
            ...(sourceChange.ledger ? { confirmation: sourceChange.ledger } : {}),
          };

          const recognition =
            edits.length > 0
              ? homeworkRecognitionOf({
                  problems: stripAnswerKeys(mutated.extractedProblems) as unknown[],
                  rawText: mutated.extractedText || null,
                  status: locked.status === "CANCELLED" || locked.status === "FAILED" ? "READY" : locked.status,
                })
              : prior?.recognition ??
                homeworkRecognitionOf({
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

          const recoveredStatus =
            locked.status === "CANCELLED" || (locked.status === "FAILED" && mutated.extractedProblems.length > 0)
              ? "READY"
              : undefined;

          await tx
            .update(homeworkAssignments)
            .set({
              currentVersion: newVersion,
              subject: subject.toLowerCase(),
              detectedSubject: subject,
              ...(edits.length > 0
                ? {
                    extractedProblems: mutated.extractedProblems,
                    adaptedProblems: mutated.adaptedProblems,
                    extractedText: mutated.extractedText,
                  }
                : {}),
              ...(recoveredStatus ? { status: recoveredStatus, cancelledAt: null } : {}),
            })
            .where(eq(homeworkAssignments.id, assignmentId));

          const activeIdx = typeof resolvedQuestionIndex === "number" ? resolvedQuestionIndex : 0;
          const activeProblemRow = mutated.adaptedProblems[activeIdx] ?? mutated.extractedProblems[activeIdx];
          const updatedTaskText = activeProblemRow
            ? normalizeHomeworkProblem(activeProblemRow, activeIdx + 1).text
            : "";
          const materialChange = edits.length > 0 || Boolean(correctedSubject);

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
                ...(updatedTaskText ? { taskText: updatedTaskText } : {}),
                ...(materialChange ? { confirmedObjective: null, status: "pending" } : {}),
                objectiveGuess: {
                  ...guess,
                  subject,
                  tutorSlug,
                  ...(typeof resolvedQuestionIndex === "number" ? { selectedQuestionIndex: resolvedQuestionIndex } : {}),
                },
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
                ...(updatedTaskText ? { taskText: updatedTaskText } : {}),
                objectiveGuess: {
                  subject,
                  tutorSlug,
                  ...(typeof resolvedQuestionIndex === "number" ? { selectedQuestionIndex: resolvedQuestionIndex } : {}),
                },
                status: "pending",
                assignmentId,
                assignmentVersion: newVersion,
              })
              .returning({ id: homeworkIntakes.id });
            intakeId = created.id;
          }
          return {
            status: 200 as const,
            body: {
              assignmentId,
              version: newVersion,
              subject,
              tutorSlug,
              recognition,
              selectedProblem,
              adaptedProblems: stripAnswerKeys(servedProblemRows(mutated)),
              intakeId,
              provenance,
              // C18: the questions this correction changed, and every
              // question's identity, revision and confirmation state now.
              questionsChanged: sourceChange.changedItems,
              confirmation: clientRecognition(
                homeworkRecognitionState({ assignment: { ...correctedAssignment, currentVersion: newVersion }, provenance }),
              ),
            },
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
            await homeworkIdempotencyComplete(db, {
              tenantId,
              route: idemRoute,
              key: idemKey,
              requestHash,
              status: 200,
              result: outcome.body,
            });
          }
          return outcome.body;
        }
        if (idemKey) {
          await homeworkIdempotencyRelease(db, { tenantId, route: idemRoute, key: idemKey });
        }
        return reply.code(outcome.status).send(outcome.body);
      } catch (err) {
        if (idemKey) {
          await homeworkIdempotencyRelease(db, { tenantId, route: idemRoute, key: idemKey });
        }
        throw err;
      }
    },
  );

  // ---- B03 + HWI-03: read recognition — per-question review, zero OCR/quota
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
      const access = await authorizeHomeworkLearnerRead(db, assignment.learnerId, authUser, request, assignment.id);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this learner");
      const wanted = typeof version === "number" ? version : (assignment.currentVersion ?? 1);
      const row = await loadAssignmentVersion(db, assignment, wanted);
      if (!row) return reply.code(404).send({ error: "Unknown version", code: "unknown_version", currentVersion: assignment.currentVersion ?? 1 });
      const strippedQuestions = (stripAnswerKeys(row.recognition.questions as never) ?? row.recognition.questions) as unknown[];
      const tutorSku = row.tutorSku ?? resolveHomeworkTutorSku(row.subject, assignment.subject);
      const tutorSlug = tutorSku && isTutorSku(tutorSku) ? getTutorKeyForTutorSku(tutorSku) : null;
      const artifactId = row.artifactId ?? assignment.artifactId ?? null;
      const normalizedQuestions = Array.isArray(strippedQuestions)
        ? strippedQuestions.map((q, idx) => {
            const norm = normalizeHomeworkProblem(q, idx + 1);
            const qObj = q && typeof q === "object" ? (q as Record<string, unknown>) : {};
            const choices = cleanChoices(qObj.extracted_choices ?? qObj.choices) ?? [];
            const visualSupports = Array.isArray(qObj.visual_supports)
              ? qObj.visual_supports.map((v) => String(v))
              : qObj.diagram_description
                ? [`Diagram: ${String(qObj.diagram_description)}`]
                : [];
            return {
              index: idx,
              number: norm.itemNumber,
              text: norm.text,
              choices,
              visualSupports,
              confidence: typeof qObj.confidence === "number" ? qObj.confidence : null,
              needsConfirmation: Boolean(qObj.needs_confirmation ?? qObj.needsConfirmation),
              corrected: Boolean(qObj.corrected),
            };
          })
        : [];
      // C18: on the current version each question carries its identity, its
      // forward-only revision and its confirmation state. `uncertainSpans`
      // is always empty with `uncertainSpansAvailable: false`: the
      // recognizer keeps one confidence per question, never per span.
      const recognitionState =
        row.version === (assignment.currentVersion ?? 1) ? await loadHomeworkRecognition(db, assignment) : null;
      const identifiedQuestions = normalizedQuestions.map((q) => {
        const item = recognitionState?.items[q.index];
        if (!item) return { ...q, uncertainSpans: [], uncertainSpansAvailable: false };
        const view = clientRecognitionItem(item);
        return {
          ...q,
          questionId: view.questionId,
          questionRevision: view.questionRevision,
          confirmation: {
            status: view.status,
            basis: view.basis,
            reason: view.reason,
            confirmedBy: view.confirmedBy,
            confirmedAt: view.confirmedAt,
            coachingBlocked: view.coachingBlocked,
          },
          uncertainSpans: view.uncertainSpans,
          uncertainSpansAvailable: view.uncertainSpansAvailable,
        };
      });
      return {
        assignmentId,
        version: row.version,
        currentVersion: assignment.currentVersion ?? 1,
        status: assignment.status,
        pages: row.recognition.pages,
        questions: strippedQuestions,
        normalizedQuestions: identifiedQuestions,
        confirmation: recognitionState ? clientRecognition(recognitionState) : null,
        selectedProblem: row.selectedProblem ?? null,
        subject: row.subject,
        tutorSlug,
        artifactId,
        hasArtifactPreview: Boolean(artifactId),
        provenance: row.provenance,
      };
    },
  );

  // ---- Read original uploaded homework artifact (authorized preview) -------
  app.get(
    "/api/tutors/homework/:assignmentId/artifact",
    { schema: getTutorsHomeworkArtifactSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { assignmentId } = request.params as { assignmentId: string };
      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      const access = await authorizeHomeworkLearnerRead(db, assignment.learnerId, authUser, request, assignment.id);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this assignment");
      if (!assignment.artifactId) return reply.code(404).send({ error: "No uploaded artifact for this assignment" });
      const [artifact] = await db
        .select()
        .from(homeworkArtifacts)
        .where(eq(homeworkArtifacts.id, assignment.artifactId));
      if (!artifact) return reply.code(404).send({ error: "Artifact not found" });
      return {
        assignmentId,
        artifactId: artifact.id,
        mimeType: artifact.mimeType ?? "image/jpeg",
        byteSize: artifact.byteSize ?? null,
        contentBase64: artifact.contentBase64 ?? null,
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
      const ownership = await verifyLearnerOwnership(db, assignment.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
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

      const access = await authorizeHomeworkLearnerRead(db, learnerId, authUser, request, null);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this learner");

      const assignments = await db
        .select()
        .from(homeworkAssignments)
        .where(and(eq(homeworkAssignments.learnerId, learnerId),
          String(authUser.role).toUpperCase() === "TEACHER" ? isNotNull(homeworkAssignments.teacherReviewSharedAt) : undefined))
        .orderBy(desc(homeworkAssignments.createdAt))
        .limit(20);
      const reveals = await homeworkSolutionRevealSummaries(db, learnerId, assignments.map((a: any) => a.id));

      return {
        assignments: assignments.map((a: any) => ({
          id: a.id,
          subject: a.subject,
          status: a.status,
          homeworkMode: a.homeworkMode,
          detectedSubject: a.detectedSubject,
          version: a.currentVersion ?? 1,
          artifactId: a.artifactId ?? null,
          problemCount: (a.extractedProblems as any[])?.length || 0,
          adaptedCount: (a.adaptedProblems as any[])?.length || 0,
          createdAt: a.createdAt,
          // CR-F: the solution reveals made on this assignment.
          solutionReveals: reveals[a.id] ?? [],
        })),
      };
    },
  );

  app.patch("/api/tutors/homework/:assignmentId/teacher-sharing", { schema: patchTutorsHomeworkSharingSchema }, async (request, reply) => {
    const user = await extractAuth(request);
    if (!user) return reply.code(401).send({ error: "Authentication required" });
    if (!["PARENT", "GUARDIAN"].includes(String(user.role).toUpperCase())) return reply.code(403).send({ error: "Parent access is required" });
    const { assignmentId } = request.params as { assignmentId: string };
    const { shared } = request.body as { shared: boolean };
    return db.transaction(async (tx: any) => {
      const [record] = await tx.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, assignmentId)).for("update");
      if (!record) return reply.code(404).send({ error: "Assignment not found" });
      const owner = await authorizeLearnerRead(tx, { sub: user.sub, tenantId: user.tenantId, role: "PARENT" }, record.learnerId, { actions: [], allowTeacher: false });
      if (!owner.allow || owner.via !== "owner") {
        return sendHomeworkReadDenied(reply, { allow: false, reason: owner.allow ? null : owner.reason }, "Parent access is required");
      }
      if (Boolean(record.teacherReviewSharedAt) !== shared) {
        await tx.update(homeworkAssignments).set({ teacherReviewSharedAt: shared ? new Date() : null }).where(eq(homeworkAssignments.id, assignmentId));
        await emitTutorAudit({ db: tx, request, eventType: "TUTOR_HOMEWORK_SHARING_CHANGED", learnerId: record.learnerId,
          tenantId: isTenantContextId(user.tenantId) ? user.tenantId : null, resourceType: "homework_assignment",
          sessionId: assignmentId, details: { shared, actorId: user.sub }, strict: true });
      }
      return { assignmentId, sharedWithTeachers: shared };
    });
  });

  app.get("/api/tutors/homework/:assignmentId/oversight", { schema: getTutorsHomeworkOversightSchema }, async (request, reply) => {
    const user = await extractAuth(request);
    if (!user) return reply.code(401).send({ error: "Authentication required" });
    const role = String(user.role).toUpperCase();
    if (role !== "PARENT" && role !== "GUARDIAN" && role !== "TEACHER") {
      return reply.code(403).send({ error: "A parent or teacher account is required" });
    }
    const { assignmentId } = request.params as { assignmentId: string };
    const [assignment] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, assignmentId));
    if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
    const { learnerId } = assignment;
    if (role === "TEACHER") {
      const access = await authorizeHomeworkLearnerRead(db, learnerId, user, request, assignmentId);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "The family has not shared this homework");
    } else {
      const owner = await authorizeLearnerRead(db, {
        sub: user.sub, role: "PARENT", tenantId: String(user.tenantId ?? ""),
      }, learnerId, { actions: [], allowTeacher: false });
      if (!owner.allow || owner.via !== "owner") {
        return sendHomeworkReadDenied(reply, { allow: false, reason: owner.allow ? null : owner.reason }, "Parent access is required");
      }
    }
    const rows = await db.select().from(homeworkSessions)
      .where(and(eq(homeworkSessions.homeworkAssignmentId, assignmentId), eq(homeworkSessions.learnerId, learnerId)))
      .orderBy(desc(homeworkSessions.startedAt));
    const locale = await loadInstructionLanguage(db, learnerId);
    const { resolveItem } = homeworkReleaseItems(assignment);
    const sessions = rows.map((row: typeof homeworkSessions.$inferSelect) => {
      const { messages } = releaseTranscriptView(row.messages, { assignmentId, sessionId: row.id, resolveItem, locale });
      const hints = messages.flatMap((candidate) => {
        if (!candidate || typeof candidate !== "object") return [];
        const turn = candidate as Record<string, unknown>;
        return turn.role === "assistant" && turn.safetyRoute !== true && typeof turn.content === "string"
          ? [{ text: turn.content, item: turn.problemNumber == null ? null : String(turn.problemNumber) }]
          : [];
      });
      return { id: row.id, startedAt: row.startedAt, hints, solutionReveals: solutionRevealSummary([row], null).length };
    });
    const rawProblems: unknown[] = Array.isArray(assignment.extractedProblems) && assignment.extractedProblems.length
      ? assignment.extractedProblems : Array.isArray(assignment.adaptedProblems) ? assignment.adaptedProblems : [];
    const problems = rawProblems.map((problem, index) => normalizeHomeworkProblem(problem, index + 1).text).filter(Boolean);
    if (!problems.length && assignment.extractedText) problems.push(assignment.extractedText);
    // The family's plan and monthly use are private. A teacher sees only the worksheet and help.
    let balance = null;
    if (role !== "TEACHER") {
      const [learner] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
      if (!learner) return reply.code(404).send({ error: "Learner not found" });
      try {
        const usage = await readHomeworkHelperBalance(db, { learnerId, tenantId: learner.tenantId });
        balance = { state: usage.state, remainingSeconds: usage.remainingSeconds };
      } catch {
        logger.error("Homework review could not read its monthly balance");
        return reply.code(503).send({ error: "Homework balance could not be loaded", code: "homework_balance_unavailable", retryable: true });
      }
    }
    reply.header("Cache-Control", "private, no-store");
    return { assignmentId, sharedWithTeachers: Boolean(assignment.teacherReviewSharedAt), createdAt: assignment.createdAt, hasPhoto: Boolean(assignment.artifactId), problems, sessions, balance };
  });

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

      const access = await authorizeHomeworkLearnerRead(db, assignment.learnerId, authUser, request, assignment.id);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this assignment");

      return {
        ...assignment,
        extractedProblems: stripAnswerKeys(assignment.extractedProblems),
        // HW-02: an unadapted assignment is shown its recognized rows, flagged.
        adaptedProblems: stripAnswerKeys(servedProblemRows(assignment)),
        adaptation: homeworkAdaptationOf(assignment),
        // CR-F: every solution reveal on this assignment (question, time, how far it was checked).
        solutionReveals: (await homeworkSolutionRevealSummaries(db, assignment.learnerId, [assignment.id]))[assignment.id] ?? [],
      };
    },
  );

  app.post(
    "/api/tutors/homework/session/start",
    { schema: tutorsHomeworkSessionStartSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { assignmentId, learnerId, expectedVersion, questionIndex, forceNew } = (request.body ?? {}) as any;
      if (!assignmentId || !learnerId) {
        return reply.code(400).send({ error: "assignmentId and learnerId required" });
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(assignmentId))) {
        return reply.code(404).send({ error: "Assignment not found" });
      }

      const ownership = await verifyLearnerOwnership(db, learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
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

      if (assignment.status === "CANCELLED") {
        return reply.code(409).send({
          error: "Homework assignment was cancelled",
          code: "assignment_cancelled",
        });
      }
      if (assignment.status === "FAILED") {
        return reply.code(409).send({
          error: "Homework recognition failed; correct or type the question before starting",
          code: "assignment_failed",
        });
      }
      const currentAssignmentVersion: number = assignment.currentVersion ?? 1;
      if (typeof expectedVersion === "number" && expectedVersion !== currentAssignmentVersion) {
        return reply.code(409).send({
          error: "expectedVersion is no longer current",
          code: "stale_version",
          currentVersion: currentAssignmentVersion,
        });
      }

      // R08 + BH01: resolve canonical tutor SKU + SubjectId across all 16 domains.
      const tutorSku = resolveHomeworkTutorSku(assignment.detectedSubject, assignment.subject);
      const subjectId = resolveHomeworkSubjectId(assignment.detectedSubject, assignment.subject);

      const [learnerTenantRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      const startTenantId: string | null = learnerTenantRow?.tenantId ?? null;
      // Discovery release, before a resume, a new session, the meter or an idempotent replay.
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, learnerId, startTenantId)) return;
      if (startTenantId) {
        const startRefusal = refusalForLookup(await lookupGoverningProfile(db, { tenantId: startTenantId, learnerId }));
        if (startRefusal) return reply.code(startRefusal.status).send(startRefusal.body);
      }

      const startIdemKey = homeworkIdempotencyKey(request);
      const startIdemRoute = `homework-session-start:${learnerId}`;
      const startRequestHash = homeworkRequestHash({
        assignmentId,
        learnerId,
        expectedVersion: expectedVersion ?? null,
        questionIndex: questionIndex ?? null,
        forceNew: Boolean(forceNew),
      });
      if (startIdemKey) {
        const reserved = await homeworkIdempotencyReserve(db, {
          tenantId: startTenantId,
          route: startIdemRoute,
          key: startIdemKey,
          requestHash: startRequestHash,
        });
        if (reserved.kind === "conflict") {
          return reply.code(409).send({ error: "Idempotency-Key reused with a different request", code: "idempotency_key_conflict" });
        }
        if (reserved.kind === "in_progress") {
          return reply.code(409).send({ error: "Homework session start is already in progress", code: "idempotency_in_progress", retryable: true });
        }
        if (reserved.kind === "replay") {
          // A cached resume may contain a transcript projected by an older release.
          const cached = reserved.body as { sessionId?: unknown; messages?: unknown } | null;
          if (typeof cached?.sessionId === "string" && Array.isArray(cached.messages) && cached.messages.length > 0) {
            const { messages } = releaseTranscriptView(cached.messages, {
              sessionId: cached.sessionId,
              assignmentId,
              resolveItem: homeworkReleaseItems(assignment).resolveItem,
              locale: await loadInstructionLanguage(db, learnerId),
            });
            return reply.code(reserved.status as 200).send({ ...cached, messages });
          }
          return reply.code(reserved.status as 200).send(reserved.body);
        }
      }

      try {
        const startRecognition = await loadHomeworkRecognition(db, assignment);
        // BH04: resume any open session for this (learnerId, assignmentId)
        // rather than creating duplicate metered sessions.
        if (!forceNew) {
          const existingRows = await db
            .select()
            .from(homeworkSessions)
            .where(
              and(
                eq(homeworkSessions.homeworkAssignmentId, assignmentId),
                eq(homeworkSessions.learnerId, learnerId),
              ),
            )
            .orderBy(desc(homeworkSessions.startedAt))
            .limit(5)
            .catch(() => [] as any[]);
          // C18: an open session is the learner's attempt and holds their
          // work, so it is resumed across a correction too. Before, a
          // session on an older version was orphaned with its drafts and a
          // second metered session was started. One on the current version
          // is still preferred.
          const openRows: any[] = Array.isArray(existingRows) ? existingRows.filter((s: any) => s && !s.endedAt) : [];
          const openMatch =
            openRows.find((s: any) => {
              const rt = (s.runtimeState ?? {}) as Record<string, unknown>;
              return rt.assignmentVersion == null || rt.assignmentVersion === currentAssignmentVersion;
            }) ??
            openRows[0] ??
            null;
          if (openMatch) {
            // Resuming is tutoring too: reopen the meter (which re-checks the
            // plan and the allowance) before handing the session back. An
            // open session used to be returned ahead of every gate.
            let resumedHelperUsage: HomeworkHelperUsageView | null = null;
            if (authUser.role !== "service") {
              const resumeGate = await openHomeworkHelperMeter({
                db,
                learnerId,
                tenantId: startTenantId,
                homeworkSessionId: openMatch.id,
                sourcePlatform: "homework_tutor",
              });
              if (resumeGate.kind === "refused") {
                if (startIdemKey) {
                  await homeworkIdempotencyRelease(db, { tenantId: startTenantId, route: startIdemRoute, key: startIdemKey });
                }
                return reply.code(resumeGate.refusal.status).send({
                  ...resumeGate.refusal.body,
                  sessionId: openMatch.id,
                });
              }
              resumedHelperUsage = resumeGate.usage;
            }
            // C3: a resumed transcript is a replay — every stored helper
            // turn is shown again only as released (reconnect, second device).
            const resumedRelease = await homeworkSessionReleaseView(db, {
              assignment,
              sessionId: openMatch.id,
              learnerId,
              messages: openMatch.messages,
              recognition: startRecognition,
              runtimeState: openMatch.runtimeState,
            });
            const resumedRuntime = { ...((openMatch.runtimeState ?? {}) as Record<string, unknown>) };
            if (resumedRuntime.assignmentVersion != null && resumedRuntime.assignmentVersion !== currentAssignmentVersion) {
              // The attempt now follows the corrected assignment. Work bound
              // to a corrected question stays as it was until it is rebound.
              await db
                .update(homeworkSessions)
                .set({
                  runtimeState: sql`jsonb_set(${homeworkSessions.runtimeState}, '{assignmentVersion}', to_jsonb(${currentAssignmentVersion}::int))`,
                })
                .where(eq(homeworkSessions.id, openMatch.id))
                .catch(() => undefined);
              resumedRuntime.assignmentVersion = currentAssignmentVersion;
            }
            const resumedPayload = {
              sessionId: openMatch.id,
              assignmentId,
              assignmentVersion: currentAssignmentVersion,
              artifactId: assignment.artifactId ?? null,
              resumed: true,
              tutorSku: openMatch.tutorSku ?? tutorSku,
              subject: assignment.subject,
              detectedSubject: assignment.detectedSubject ?? null,
              extractedProblems: stripAnswerKeys(assignment.extractedProblems),
              adaptedProblems: stripAnswerKeys(servedProblemRows(assignment)),
              adaptation: homeworkAdaptationOf(assignment),
              messages: resumedRelease.messages,
              // C3: which client example cards are cleared for each item.
              exampleCards: resumedRelease.exampleCards,
              // CR-F: per item, whether the solution reveal is available, and a reveal already made.
              solutionReveal: resumedRelease.solutionReveal,
          // HW-05: the step plan of each question (homework-step-plan/1).
          stepPlans: resumedRelease.stepPlans,
              runtimeState: sanitizeClientRuntimeState(resumedRuntime),
              recognition: clientRecognition(startRecognition),
              work: homeworkWorkView({
                sessionId: openMatch.id,
                assignmentId,
                runtimeState: resumedRuntime,
                recognition: startRecognition,
              }),
              ...(resumedHelperUsage ? { homeworkHelper: resumedHelperUsage } : {}),
            };
            if (startIdemKey) {
              await homeworkIdempotencyComplete(db, {
                tenantId: startTenantId,
                route: startIdemRoute,
                key: startIdemKey,
                requestHash: startRequestHash,
                status: 200,
                result: resumedPayload,
              });
            }
            return resumedPayload;
          }
        }

        // C18: no NEW session (and no helper time) on a question whose
        // recognition is not confirmed. An open session is resumed above
        // either way: it holds the learner's work.
        const unconfirmedStart = homeworkStartGate(startRecognition, questionIndex);
        if (unconfirmedStart) {
          if (startIdemKey) {
            await homeworkIdempotencyRelease(db, { tenantId: startTenantId, route: startIdemRoute, key: startIdemKey });
          }
          return reply.code(409).send(unconfirmedStart.body);
        }

        // Homework Helper gate (read-only) before a session row exists, so a
        // learner without Homework Helper never gets a session to resume.
        if (authUser.role !== "service") {
          const preGate = await checkHomeworkHelper({ db, learnerId, tenantId: startTenantId });
          if (preGate.kind === "refused") {
            if (startIdemKey) {
              await homeworkIdempotencyRelease(db, { tenantId: startTenantId, route: startIdemRoute, key: startIdemKey });
            }
            return reply.code(preGate.refusal.status).send(preGate.refusal.body);
          }
        }

        let gate: Awaited<ReturnType<typeof checkLearnerSessionAccess>> = null;
        if (authUser.role !== "service" && tutorSku !== null && isTutorSku(tutorSku)) {
          gate = await checkLearnerSessionAccess({
            db,
            learnerId,
            tenantId: startTenantId,
            tutorKey: getTutorKeyForTutorSku(tutorSku),
            subjectId,
          });
          if (gate && !gate.access.allowed) {
            if (startIdemKey) {
              await homeworkIdempotencyRelease(db, { tenantId: startTenantId, route: startIdemRoute, key: startIdemKey });
            }
            const quota = gate.access.denialReason === "quota_exhausted";
            return reply.code(quota ? 402 : 403).send({
              ...sessionDenialPayload(gate.access),
              code: quota ? "quota_exhausted" : "not_entitled",
            });
          }
        }

        const startBrainFetch = await fetchBrainContextDetailed(learnerId);
        const brainIdentity = brainIdentityFrom(startBrainFetch.context);
        const startFocusSubject =
          HOMEWORK_SUBJECT_TO_FOCUS[normalizeSubjectKey(assignment.detectedSubject || "OTHER")] ||
          (assignment.subject || "other").toLowerCase();
        const curriculumContext = await fetchCurriculumContext(learnerId, startFocusSubject);
        const provenanceColumns = curriculumProvenanceColumns(curriculumContext);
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

        const initialRuntimeState: Record<string, unknown> = {
          assignmentVersion: currentAssignmentVersion,
          selectedQuestionIndex: typeof questionIndex === "number" ? questionIndex : 0,
          drafts: {},
          studioPhases: {},
          lastSavedRevision: 0,
        };

        const [session] = await db
          .insert(homeworkSessions)
          .values({
            homeworkAssignmentId: assignmentId,
            learnerId,
            tutorSku,
            ...brainIdentity,
            ...provenanceColumns,
            instructionalContextFingerprint:
              (assignment as { instructionalContextFingerprint?: string | null }).instructionalContextFingerprint ?? null,
            messages: [],
            runtimeState: initialRuntimeState,
          })
          .returning();

        // Open the Homework Helper meter for the new session. If it cannot be
        // opened the learner is NOT tutored unmetered: the session row stays
        // (nothing is lost; a retry resumes it and opens the meter then) and
        // the route answers a retryable 503.
        let helperUsage: HomeworkHelperUsageView | null = null;
        if (authUser.role !== "service") {
          const meter = await openHomeworkHelperMeter({
            db,
            learnerId,
            tenantId: startTenantId,
            homeworkSessionId: session.id,
            sourcePlatform: "homework_tutor",
          });
          if (meter.kind === "refused") {
            if (startIdemKey) {
              await homeworkIdempotencyRelease(db, { tenantId: startTenantId, route: startIdemRoute, key: startIdemKey });
            }
            return reply.code(meter.refusal.status).send({ ...meter.refusal.body, sessionId: session.id });
          }
          helperUsage = meter.usage;
        }

        let usage: Awaited<ReturnType<typeof meterTutorSessionStart>> = null;
        if (gate?.access.allowed && gate.access.usageLimited && tutorSku !== null && isTutorSku(tutorSku)) {
          try {
            usage = await meterTutorSessionStart({
              db,
              learnerId,
              tenantId: startTenantId,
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

        // BH06: persist the created problemSessionId on runtimeState so
        // completion never depends on scanning recent=50 sessions.
        if (problemSessionLedgerEnabled() && startTenantId) {
          const createdPs = await recordHomeworkProblemSession({
            tenantId: startTenantId,
            learnerId,
            sessionId: session.id,
            subject: assignment.subject,
            tutorSku: tutorSku ?? undefined,
          }).catch(() => undefined);
          if (createdPs?.id) {
            initialRuntimeState.problemSessionId = createdPs.id;
            await db
              .update(homeworkSessions)
              .set({ runtimeState: initialRuntimeState })
              .where(eq(homeworkSessions.id, session.id))
              .catch(() => undefined);
          }
        }

        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_HOMEWORK_SESSION_STARTED",
          tenantId: startTenantId,
          learnerId,
          sessionId: session.id,
          details: { assignmentId, assignmentVersion: currentAssignmentVersion, tutorSku, subject: assignment.subject },
        });

        const startRelease = await homeworkSessionReleaseView(db, {
          assignment,
          sessionId: session.id,
          learnerId,
          messages: [],
          recognition: startRecognition,
          runtimeState: initialRuntimeState,
        });
        const startResult = {
          sessionId: session.id,
          assignmentId,
          assignmentVersion: currentAssignmentVersion,
          artifactId: assignment.artifactId ?? null,
          resumed: false,
          tutorSku,
          subject: assignment.subject,
          detectedSubject: assignment.detectedSubject ?? null,
          extractedProblems: stripAnswerKeys(assignment.extractedProblems),
          adaptedProblems: stripAnswerKeys(servedProblemRows(assignment)),
          adaptation: homeworkAdaptationOf(assignment),
          messages: [],
          // C3: which client example cards (worked example, guided prompts,
          // suggested replies) are cleared for each item. A card that is
          // not listed for an item is not shown, spoken or labelled for it.
          exampleCards: startRelease.exampleCards,
          // CR-F: a reveal made in an earlier session on this assignment is
          // still a reveal here; otherwise every item reads "keep_going".
          solutionReveal: startRelease.solutionReveal,
          // HW-05: the step plan of each question (homework-step-plan/1).
          stepPlans: startRelease.stepPlans,
          runtimeState: sanitizeClientRuntimeState(initialRuntimeState),
          recognition: clientRecognition(startRecognition),
          work: homeworkWorkView({
            sessionId: session.id,
            assignmentId,
            runtimeState: initialRuntimeState,
            recognition: startRecognition,
          }),
          ...(usage ? { usage } : {}),
        };
        if (startIdemKey) {
          await homeworkIdempotencyComplete(db, {
            tenantId: startTenantId,
            route: startIdemRoute,
            key: startIdemKey,
            requestHash: startRequestHash,
            status: 200,
            result: startResult,
          });
        }
        return startResult;
      } catch (err: any) {
        if (startIdemKey) {
          await homeworkIdempotencyRelease(db, { tenantId: startTenantId, route: startIdemRoute, key: startIdemKey });
        }
        throw err;
      }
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
      const access = await authorizeHomeworkLearnerRead(db, session.learnerId, authUser, request, session.homeworkAssignmentId);
      if (!access.allow) return sendHomeworkReadDenied(reply, access, "You do not have access to this session");
      // The session state replays helper turns, examples and solutions: learning content.
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId)) return;

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
      const stateRecognition = assignment ? await loadHomeworkRecognition(db, assignment) : null;

      // C3: reading the state is a replay (reconnect, a second device, a
      // reviewer): stored helper turns are shown only as released, and the
      // example cards cleared for each item ride along. Learner turns and
      // the assignment's own text are returned as stored.
      const stateRelease = await homeworkSessionReleaseView(db, {
        assignment,
        sessionId: session.id,
        learnerId: session.learnerId,
        messages: session.messages,
        recognition: stateRecognition,
        runtimeState: (session as { runtimeState?: unknown }).runtimeState,
      });

      return {
        sessionId: session.id,
        assignmentId: session.homeworkAssignmentId,
        assignmentVersion: assignment?.currentVersion ?? 1,
        artifactId: assignment?.artifactId ?? null,
        learnerId: session.learnerId,
        tutorSku: session.tutorSku,
        subject: assignment?.subject || "",
        detectedSubject: assignment?.detectedSubject || null,
        extractedProblems: stripAnswerKeys(assignment?.extractedProblems),
        adaptedProblems: stripAnswerKeys(servedProblemRows(assignment)),
        adaptation: homeworkAdaptationOf(assignment),
        messages: stateRelease.messages,
        exampleCards: stateRelease.exampleCards,
        // CR-F: whether a solution reveal is available per item, and every
        // reveal already made (question, time, how far it was checked, the
        // solution). The same readers as the rest of this state: the learner
        // and the adults who may read the session.
        solutionReveal: stateRelease.solutionReveal,
          // HW-05: the step plan of each question (homework-step-plan/1).
          stepPlans: stateRelease.stepPlans,
        runtimeState: sanitizeClientRuntimeState((session as { runtimeState?: unknown }).runtimeState),
        // C18: the confirmed question each item is on, and the attempt's saved work.
        recognition: stateRecognition ? clientRecognition(stateRecognition) : null,
        work: homeworkWorkView({
          sessionId: session.id,
          assignmentId: session.homeworkAssignmentId,
          runtimeState: (session as { runtimeState?: unknown }).runtimeState,
          recognition: stateRecognition,
        }),
        startedAt: session.startedAt,
        endedAt: session.endedAt,
      };
    },
  );

  app.patch(
    "/api/tutors/homework/session/:sessionId/state",
    { schema: patchTutorsHomeworkSessionBySessionIdStateSchema },
    async (request, reply) => {
      const authUser = await extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });

      const { sessionId } = request.params as { sessionId: string };
      const body = (request.body ?? {}) as {
        currentProblemNumber?: number | string;
        studioPhase?: "model" | "guided" | "attempt";
        clientRevision?: number;
        clientEventId?: string;
        drafts?: Record<string, unknown>;
        studioPhases?: Record<string, unknown>;
      };

      const [session] = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });

      const ownership = await verifyLearnerOwnership(db, session.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this session", code: "learner_access_denied" });
      }
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId)) return;
      if (session.endedAt) {
        return reply.code(409).send({
          error: "Homework session is already completed",
          code: "session_already_completed",
        });
      }

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
      if (assignment?.status === "CANCELLED") {
        return reply.code(409).send({
          error: "Homework assignment was cancelled",
          code: "assignment_cancelled",
        });
      }

      const problemPool =
        Array.isArray(assignment?.adaptedProblems) && (assignment.adaptedProblems as unknown[]).length > 0
          ? (assignment.adaptedProblems as unknown[])
          : Array.isArray(assignment?.extractedProblems)
            ? (assignment.extractedProblems as unknown[])
            : [];

      if (body.currentProblemNumber !== undefined && body.currentProblemNumber !== null && problemPool.length > 0) {
        const resolved = resolveCurrentHomeworkProblem(problemPool, body.currentProblemNumber);
        if (!resolved) {
          return reply.code(422).send({
            error: "Selected problem number does not exist on this assignment",
            code: "invalid_problem_number",
            validProblemNumbers: problemPool.map((p, i) => normalizeHomeworkProblem(p, i + 1).itemNumber),
          });
        }
      }

      const savedAt = new Date().toISOString();
      const applyMerge = (prevRaw: unknown) => {
        const prev = (prevRaw && typeof prevRaw === "object" ? prevRaw : {}) as Record<string, unknown>;
        const prevRev = typeof prev.lastSavedRevision === "number" ? prev.lastSavedRevision : 0;
        if (typeof body.clientRevision === "number" && body.clientRevision < prevRev) {
          return { next: prev, revision: prevRev, staleIgnored: true };
        }
        const nextRev =
          typeof body.clientRevision === "number" ? Math.max(prevRev, body.clientRevision) : prevRev + 1;
        const prevDrafts =
          prev.drafts && typeof prev.drafts === "object" ? (prev.drafts as Record<string, unknown>) : {};
        const incomingDrafts =
          body.drafts && typeof body.drafts === "object" ? body.drafts : {};
        const mergedDrafts: Record<string, unknown> = { ...prevDrafts };
        let maxDraftRev = prevRev;
        let anyDraftStaleIgnored = false;
        for (const [qKey, incVal] of Object.entries(incomingDrafts)) {
          const prevEntry = prevDrafts[qKey];
          const prevEntryRev =
            prevEntry && typeof prevEntry === "object" && typeof (prevEntry as any).clientRevision === "number"
              ? ((prevEntry as any).clientRevision as number)
              : 0;
          const incEntryRev =
            incVal && typeof incVal === "object" && typeof (incVal as any).clientRevision === "number"
              ? ((incVal as any).clientRevision as number)
              : null;
          if (incEntryRev !== null && incEntryRev < prevEntryRev) {
            anyDraftStaleIgnored = true;
            continue;
          }
          if (incEntryRev !== null && incEntryRev > maxDraftRev) maxDraftRev = incEntryRev;
          mergedDrafts[qKey] = incVal;
        }
        const effectiveNextRev = Math.max(nextRev, maxDraftRev);
        const prevPhases =
          prev.studioPhases && typeof prev.studioPhases === "object"
            ? (prev.studioPhases as Record<string, unknown>)
            : {};
        const incomingPhases =
          body.studioPhases && typeof body.studioPhases === "object" ? body.studioPhases : {};
        const activeKey =
          body.currentProblemNumber != null
            ? String(body.currentProblemNumber)
            : prev.currentProblemNumber != null
              ? String(prev.currentProblemNumber)
              : "1";
        const next: Record<string, unknown> = {
          ...prev,
          ...(body.currentProblemNumber != null ? { currentProblemNumber: String(body.currentProblemNumber) } : {}),
          drafts: mergedDrafts,
          studioPhases: {
            ...prevPhases,
            ...incomingPhases,
            ...(body.studioPhase ? { [activeKey]: body.studioPhase } : {}),
          },
          lastSavedRevision: effectiveNextRev,
          lastSavedAt: savedAt,
          ...(body.clientEventId ? { lastClientEventId: body.clientEventId } : {}),
        };
        return { next, revision: effectiveNextRev, staleIgnored: anyDraftStaleIgnored };
      };

      let mergedResult: { next: Record<string, unknown>; revision: number; staleIgnored: boolean };
      if (typeof db.transaction === "function") {
        mergedResult = await db.transaction(async (tx: any) => {
          const [locked] = await tx
            .select()
            .from(homeworkSessions)
            .where(eq(homeworkSessions.id, sessionId))
            .for("update");
          const target = locked ?? session;
          const m = applyMerge((target as { runtimeState?: unknown }).runtimeState);
          if (!m.staleIgnored) {
            await tx
              .update(homeworkSessions)
              .set({ runtimeState: m.next })
              .where(eq(homeworkSessions.id, sessionId));
          }
          return m;
        });
      } else {
        mergedResult = applyMerge((session as { runtimeState?: unknown }).runtimeState);
        if (!mergedResult.staleIgnored) {
          await db
            .update(homeworkSessions)
            .set({ runtimeState: mergedResult.next })
            .where(eq(homeworkSessions.id, sessionId));
        }
      }

      return {
        ok: true,
        acknowledged: true,
        sessionId,
        assignmentVersion: assignment?.currentVersion ?? 1,
        revision: mergedResult.revision,
        savedAt: (mergedResult.next.lastSavedAt as string) ?? savedAt,
        staleIgnored: mergedResult.staleIgnored,
        runtimeState: sanitizeClientRuntimeState(mergedResult.next),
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
      // HW-03 + BH07: `currentProblemNumber` is validated strictly against the
      // SERVER's stored assignment problems — an out-of-range or unknown item
      // number is a typed 422, NEVER a silent fallback to scanning the user's
      // own message as the problem text.
      const {
        message,
        locale,
        currentProblemNumber: requestedProblemNumber,
        studioPhase,
        clientEventId: bodyEventId,
        // HW-05 (optional): the learner's explicit action ("why", "another_way",
        // "hint", "work") and the plan step they picked.
        intent: requestedIntent,
        stepPhase: requestedStepPhase,
      } = (request.body ?? {}) as any;
      const trimmedMessage = typeof message === "string" ? message.trim() : "";
      if (!trimmedMessage) return reply.code(400).send({ error: "message required" });
      if (trimmedMessage.length > 4000) {
        return reply.code(400).send({ error: "message exceeds 4000 characters", code: "message_too_long" });
      }
      const clientEventId: string | null =
        (typeof bodyEventId === "string" && IDEMPOTENCY_KEY_RE.test(bodyEventId.trim())
          ? bodyEventId.trim()
          : null) ?? homeworkIdempotencyKey(request);
      // K-T3: the lesson's response language, when the request names one.
      const responseLanguage = namedResponseLanguage(request.body);

      const [session] = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId));

      if (!session) return reply.code(404).send({ error: "Session not found" });

      const ownership = await verifyLearnerOwnership(db, session.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this session" });
      }
      // Discovery release, before the idempotent replay of a stored turn and any model call.
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId)) return;

      if (session.endedAt) {
        return reply.code(409).send({
          error: "Homework session is already completed",
          code: "session_already_completed",
        });
      }

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));

      if (assignment?.status === "CANCELLED") {
        return reply.code(409).send({
          error: "Homework assignment was cancelled",
          code: "assignment_cancelled",
        });
      }

      const initialMessages = Array.isArray(session.messages) ? [...(session.messages as any[])] : [];
      if (clientEventId) {
        const priorIdx = initialMessages.findIndex(
          (m) => m && typeof m === "object" && m.role === "user" && m.clientEventId === clientEventId,
        );
        if (priorIdx >= 0 && initialMessages[priorIdx + 1]?.role === "assistant") {
          // C3: an idempotent retry is a replay. The stored turn is served
          // again as released (a turn stored by this build carries its
          // release block; an older one is judged now) and it is not a new
          // hint: the ledger is the stored turns, so nothing is added to it.
          const replayView = releaseTranscriptView(initialMessages, {
            assignmentId: assignment?.id ?? null,
            sessionId,
            resolveItem: homeworkReleaseItems(assignment).resolveItem,
            locale: typeof locale === "string" && locale ? locale : null,
          });
          const priorAssistant = replayView.messages[priorIdx + 1] as any;
          return {
            response: priorAssistant.content,
            replayed: true,
            messageCount: initialMessages.length,
            ...(priorAssistant.safetyRoute ? { safetyRoute: true } : {}),
            ...(priorAssistant.answerWithholding ? { answerWithholding: priorAssistant.answerWithholding } : {}),
            // C2: the replay carries the same checked coaching block the
            // first delivery did (stored only after it passed the check).
            ...(priorAssistant.coaching ? { coaching: priorAssistant.coaching } : {}),
            ...(priorAssistant.release ? { release: priorAssistant.release } : {}),
            ...(priorAssistant.rung ? { rung: priorAssistant.rung } : {}),
            ...(priorAssistant.helper ? { helper: priorAssistant.helper } : {}),
            ...(priorAssistant.integrityGated ? { integrityGated: true } : {}),
            ...(priorAssistant.policyOutcome ? { policyOutcome: priorAssistant.policyOutcome } : {}),
          };
        }
      }

      // C18: no coaching on a question whose recognition is not confirmed,
      // on a question the client no longer has current, or on saved work
      // that has moved on. Decided from stored rows before anything is
      // charged, stored or sent to the model; the refusal carries no cue.
      // A message the safety screen routes is never held back by it.
      const recognition = assignment ? await loadHomeworkRecognition(db, assignment) : null;
      const turnGate = homeworkTurnGate(recognition, {
        sessionId,
        runtimeState: (session as { runtimeState?: unknown }).runtimeState,
        itemNumber: requestedProblemNumber,
        body: request.body,
      });
      if (turnGate.refusal && screenLearnerMessage(trimmedMessage).route !== "safety_route") {
        return reply.code(turnGate.refusal.status as 409).send({ ...turnGate.refusal.body, sessionId });
      }

      // Homework Helper: charge the active interval since the last turn and
      // make sure this turn may be answered. A turn that was already answered
      // returned above without being charged again. If the meter cannot be
      // reached the turn is NOT answered (retryable 503): nothing the learner
      // typed is stored yet, so nothing is lost, and no unmetered tutoring is
      // given. The turn that spends the last second is answered; the next is
      // refused with the reset date.
      let helperTurn: { usage: HomeworkHelperUsageView | null; exhausted: boolean } = {
        usage: null,
        exhausted: false,
      };
      if (authUser.role !== "service") {
        const [helperTenant] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, session.learnerId));
        const turnGate = await chargeHomeworkHelperTurn({
          db,
          learnerId: session.learnerId,
          tenantId: helperTenant?.tenantId ?? null,
          homeworkSessionId: sessionId,
          idempotencyKey: clientEventId ? `hh-turn:${sessionId}:${clientEventId}` : null,
          sourcePlatform: "homework_tutor",
        });
        if (turnGate.kind === "refused") {
          return reply.code(turnGate.refusal.status as 409).send({ ...turnGate.refusal.body, sessionId });
        }
        helperTurn = { usage: turnGate.usage, exhausted: turnGate.exhausted === true };
      }

      const assignmentProblems =
        Array.isArray(assignment?.adaptedProblems) && (assignment.adaptedProblems as any[]).length > 0
          ? (assignment.adaptedProblems as any[])
          : Array.isArray(assignment?.extractedProblems)
            ? (assignment.extractedProblems as any[])
            : [];
      const normalizedProblems = assignmentProblems.map((p: any, i: number) =>
        normalizeHomeworkProblem(p, i + 1),
      );

      // BH07: strict problem-number validation.
      let resolvedProblem =
        requestedProblemNumber !== undefined && requestedProblemNumber !== null
          ? resolveCurrentHomeworkProblem(assignmentProblems, requestedProblemNumber)
          : null;
      if (requestedProblemNumber !== undefined && requestedProblemNumber !== null && !resolvedProblem) {
        return reply.code(422).send({
          error: "Selected problem number does not exist on this assignment",
          code: "invalid_problem_number",
          validProblemNumbers: normalizedProblems.map((p) => p.itemNumber),
        });
      }
      if (!resolvedProblem && assignmentProblems.length > 0) {
        const firstNum = normalizedProblems[0]?.itemNumber ?? "1";
        resolvedProblem = resolveCurrentHomeworkProblem(assignmentProblems, firstNum);
      }

      const userTurn: Record<string, unknown> = {
        role: "user",
        content: trimmedMessage,
        timestamp: new Date().toISOString(),
        ...(clientEventId ? { clientEventId } : {}),
        ...(typeof studioPhase === "string" && studioPhase ? { studioPhase } : {}),
      };
      const existingMessages = [...initialMessages, userTurn];

      // Learner safety route (@aivo/aivo-intelligence-contracts, shared with
      // the in-lesson and tutor chats): screened BEFORE any recognizer or
      // model call, answered with the deterministic safe line, so it stays
      // reachable when ai-svc is down or the profile cannot govern.
      const safety = screenLearnerMessage(trimmedMessage);
      if (safety.route === "safety_route") {
        const safetyAssistantTurn = {
          role: "assistant",
          content: safety.reply,
          timestamp: new Date().toISOString(),
          safetyRoute: true,
        };
        existingMessages.push(safetyAssistantTurn);
        try {
          await appendSessionTurnsAtomically(db, sessionId, [userTurn, safetyAssistantTurn], clientEventId);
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

      const currentItem = resolvedProblem;
      const currentProblemText = currentItem?.text || undefined;
      const currentProblemNumber = currentItem?.itemNumber ?? null;
      userTurn.problemNumber = currentProblemNumber;
      // C18: the question revision (and the saved work, by id) this turn is on.
      Object.assign(userTurn, turnGate.stamp);
      const runtimeState = ((session as { runtimeState?: unknown }).runtimeState ?? {}) as Record<string, unknown>;
      const persistedProblemSessionId =
        typeof runtimeState.problemSessionId === "string" ? runtimeState.problemSessionId : undefined;

      const subjectUpper = (assignment?.detectedSubject || "").toUpperCase();
      if (subjectUpper === "MATH") {
        const summary = await callMathRecognizer({
          learnerId: session.learnerId,
          problemSessionId: persistedProblemSessionId,
          typedWork: trimmedMessage,
          prompt: currentProblemText,
        });
        if (summary) {
          userTurn.analysis = {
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
          problemSessionId: persistedProblemSessionId,
          topic: typeof assignment?.subject === "string" ? assignment.subject : undefined,
          prompt: currentProblemText || firstProblemText || "science problem",
          response: trimmedMessage,
        });
        if (summary) {
          userTurn.analysis = {
            type: "science",
            reasoningType: summary.reasoningType,
            observedStrengths: summary.observedStrengths,
            missingElements: summary.missingElements,
            nextHint: summary.nextHint,
            confidence: summary.confidence,
          };
        }
      }

      // C18: turns on a question from before it was corrected are not its
      // coaching context (hint count, work ids, history sent to the model).
      const coachingTurns = currentCoachingTurns(existingMessages, recognition);
      const hintCount = homeworkHintCount(coachingTurns, currentProblemNumber);
      const submittedAnswer = learnerSubmittedAnswer(trimmedMessage, {
        analysis: (userTurn.analysis as any) ?? null,
        expectedAnswer: currentItem?.expectedAnswer ?? null,
        problemText: currentItem?.text ?? null,
        choices: currentItem?.choices ?? null,
      });
      // C1: record what this turn is — the learner's own work, a request for
      // help, or a request for the answer — so completion counts verified
      // attempts from the service's records, not from the client's counts.
      // The stamp holds no learner text.
      const savedDrafts =
        runtimeState.drafts && typeof runtimeState.drafts === "object"
          ? (runtimeState.drafts as Record<string, unknown>)
          : {};
      userTurn.workCheck = classifyHomeworkTurn(trimmedMessage, {
        analysis: (userTurn.analysis as any) ?? null,
        expectedAnswer: currentItem?.expectedAnswer ?? null,
        problemText: currentItem?.text ?? null,
        choices: currentItem?.choices ?? null,
        draft:
          currentProblemNumber == null
            ? undefined
            : draftWithConfirmedWork(savedDrafts[currentProblemNumber], runtimeState, currentProblemNumber, recognition),
      });
      let rung = deriveRung({ hintCount, learnerSubmittedAnswer: submittedAnswer });
      const withholdingProblemText =
        currentItem?.text || normalizedProblems[0]?.text || trimmedMessage;

      // HW-05: what this turn asks for, and the plan step it is on. Only a
      // hint request consumes a hint; "why?", "another way" and the learner's
      // own work are answered at the current rung and leave the ladder alone.
      const helperIntent: HomeworkHelperIntent = homeworkHelperIntent(trimmedMessage, {
        explicit: requestedIntent,
        attempt: (userTurn.workCheck as { kind?: string } | undefined)?.kind === "attempt",
      });
      const consumesHint = intentConsumesHint(helperIntent);
      userTurn.intent = helperIntent;
      if (isStepPhase(requestedStepPhase)) userTurn.stepPhase = requestedStepPhase;
      const stepsDoneBefore =
        currentProblemNumber == null ? new Set<HomeworkStepPhase>() : homeworkStepProgress(coachingTurns.slice(0, -1), currentProblemNumber);
      const turnStepPhase: HomeworkStepPhase | null =
        currentProblemNumber == null
          ? null
          : isStepPhase(requestedStepPhase)
            ? requestedStepPhase
            : helperIntent === "work" && (userTurn.workCheck as { kind?: string } | undefined)?.kind === "attempt"
              ? "solve"
              : currentStepPhase(stepsDoneBefore);
      const stepItem = currentProblemNumber == null ? null : recognition?.items.find((item) => item.itemNumber === currentProblemNumber) ?? null;
      const stepSubject = assignment?.detectedSubject ?? assignment?.subject ?? null;
      const stepPlanFor = (turns: readonly unknown[]): HomeworkStepPlan | null =>
        currentProblemNumber == null || stepItem?.coachingBlocked
          ? null
          : buildHomeworkStepPlan({
              itemNumber: currentProblemNumber,
              questionId: stepItem?.questionId ?? null,
              questionRevision: stepItem?.revision ?? null,
              subject: stepSubject,
              questionText: stepItem?.question.text ?? currentItem?.text ?? null,
              locale: typeof locale === "string" ? locale : null,
              done: withTurnInProgress(homeworkStepProgress(turns, currentProblemNumber), runtimeState, currentProblemNumber, stepItem?.revision),
            });
      const helperMeta = (cue?: string): HomeworkHelperReplyMeta => ({
        contract: HOMEWORK_HELPER_REPLY_CONTRACT,
        rung,
        consumesHint,
        intent: helperIntent,
        stepPhase: turnStepPhase,
        ...(cue !== undefined ? { cue } : {}),
      });

      const brainFetch = await fetchBrainContextDetailed(session.learnerId);
      const functioningLevel = homeworkFunctioningLevel(brainFetch);
      const profileState = homeworkProfileStateOf(brainFetch.state);
      const interestProfile = await loadInterestProfileWire(db, session.learnerId);
      let curriculumFocus: unknown;

      const focusSubject =
        HOMEWORK_SUBJECT_TO_FOCUS[(assignment?.detectedSubject || "OTHER").toUpperCase()] ||
        (assignment?.subject || "other").toLowerCase();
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
          await appendSessionTurnsAtomically(db, sessionId, [userTurn], clientEventId).catch(() => undefined);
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

      const breakCadence = homeworkBreakCadenceMinutes(learnerContext);
      const breakDue = isHomeworkBreakDue({
        cadenceMinutes: breakCadence,
        startedAt: session.startedAt ?? null,
        lastBreakPromptAt: typeof runtimeState.lastBreakPromptAt === "string" ? runtimeState.lastBreakPromptAt : null,
        now: new Date(),
      });

      const deviceLocale = typeof locale === "string" && locale ? locale : undefined;
      const replyLocale = learnerContext.instruction_language ?? deviceLocale;

      // C2: the trusted turn context of homework-coaching-action/1 — the
      // current item's id (ownership + version), this attempt's work ids,
      // the hint ceiling (the rung above), the response mode and the
      // approved example ids. All of it comes from stored rows.
      const coachingWorkIds = attemptWorkIds(coachingTurns, currentProblemNumber);
      // C18: a turn bound to saved work names it by the saved work's own id.
      if (turnGate.workRef) coachingWorkIds.set(existingMessages.length - 1, turnGate.workRef);
      // CR-D: a `transfer` may be offered on this turn, whatever its hint
      // level, when the learner asks for another problem of their own after
      // demonstrating work on this item earlier in the attempt (the stored
      // turns of the current question; this turn has no reply yet and does
      // not count). Before CR-D it could only be offered on the turn that
      // submitted the answer. What a transfer may say is decided below.
      const transferOnRequest = transferEligible({ message: trimmedMessage, turns: coachingTurns, item: currentItem });
      const coachingContext = buildCoachingTurnContext({
        assignmentId: assignment?.id ?? null,
        sessionId,
        item: currentItem,
        rung,
        responseMode: (learnerContext.access_plan?.responseMode as string | undefined) ?? null,
        workIds: coachingWorkIds,
        transferEligible: transferOnRequest,
      });

      // C3: the ledger of homework-release/1 — what the helper already
      // displayed for THIS item and version, in every session this learner
      // has on the assignment (a second device, a restarted session). The
      // candidate of this turn is judged together with it. Null when it
      // could not be read: the turn is then answered with the neutral cue.
      const releaseItem = {
        itemId: coachingContext.item_id,
        problemText: withholdingProblemText,
        expectedAnswer: currentItem?.expectedAnswer ?? null,
        choices: currentItem?.choices ?? null,
      };
      const releaseLocale = typeof locale === "string" && locale ? locale : null;
      const displayedHints = await loadDisplayedHints(db, {
        assignmentId: assignment?.id ?? null,
        learnerId: session.learnerId,
        sessionId,
        messages: existingMessages,
        itemId: coachingContext.item_id,
        itemNumber: currentProblemNumber,
      });

      // CR-F: a solution reveal on record for THIS item's current question
      // (made through the separate reveal action, never through this route)
      // authorizes disclosure for this item only. Rows that cannot be read
      // authorize nothing. A message that asks for the answer changes
      // nothing here: with no reveal on record the turn is coached and
      // guarded exactly as before.
      const revealRows: SolutionRevealSessionRow[] = assignment
        ? await loadSolutionRevealRows(db, assignment.id, session.learnerId).catch(() => [])
        : [];
      const revealNow = new Date();
      const authorizedSolution = authorizedSolutionFor(revealRows, recognition, currentProblemNumber, revealNow);
      const authorizedDisclosure =
        authorizedSolution && authorizedSolution.itemId === coachingContext.item_id ? { itemId: authorizedSolution.itemId } : null;

      const sendUnavailable = (
        error: string,
        failure: { policyOutcome: "unavailable" } | { detail: string },
        reason: HomeworkHelperChatUnavailableReason,
      ) => {
        recordCoachingOutcome("unavailable", "reviewed_cue");
        // E2E-02: typed, logged and counted. `unavailable` tells the client
        // the one thing the learner can do; `retryable` is true only when
        // sending the same question again can succeed.
        const unavailable = homeworkHelpUnavailable(reason);
        homeworkChatUnavailable.increment(1, { reason: unavailable.reason, next_step: unavailable.nextStep });
        logger.warn("homework helper turn not answered", { sessionId, reason: unavailable.reason, nextStep: unavailable.nextStep });
        // C3: the cue beside the "try again" state goes through the same
        // release decision as a served reply (it is a reviewed ladder line;
        // its worked example is dropped when it would not be released).
        const unavailableCue = releaseHomeworkText(
          neutralCoachingCue(rung, { problemText: withholdingProblemText, locale: releaseLocale }),
          { item: releaseItem, displayed: displayedHints, rung, locale: releaseLocale, channel: "hint", record: false },
        );
        return reply.code(503).send({
          error,
          code: "homework_chat_unavailable",
          retryable: unavailable.retryable,
          unavailable,
          ...failure,
          // This reviewed cue can accompany the retry state without creating a hint.
          coaching: clientCoaching(coachingContext, { outcome: "unavailable", source: "reviewed_cue" }),
          cue: unavailableCue.text,
          release: unavailableCue.release,
          // HW-02: the reviewed next step, and that nothing was spent (no turn is stored).
          helper: { ...helperMeta(unavailableCue.text), consumesHint: false },
        });
      };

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
                  // HW-02: an unadapted assignment's recognized rows, said to be unadapted.
                  adapted_problems: stripAnswerKeys(servedProblemRows(assignment)),
                  adaptation_state: homeworkAdaptationOf(assignment).state,
                  adaptation_stale: adaptationStale,
                  ...(currentProblemNumber != null
                    ? { current_problem_number: currentProblemNumber }
                    : {}),
                  ...(typeof studioPhase === "string" && studioPhase ? { studio_phase: studioPhase } : {}),
                  // CR-F: with disclosure authorized for this item there is no key to keep out of the reply.
                  current_expected_answer: authorizedDisclosure ? null : (currentItem?.expectedAnswer ?? null),
                  current_choices: currentItem?.choices ?? null,
                  rung,
                  hint_count: hintCount,
                  // HW-05: the plan step this turn is on and what the learner asked for.
                  ...(turnStepPhase ? { step_phase: turnStepPhase } : {}),
                  helper_intent: helperIntent,
                  break_due: breakDue,
                  ...(userTurn.analysis ? { latest_analysis: userTurn.analysis } : {}),
                }
              : {},
            coaching: {
              ...coachingContext,
              // C3: the hints already displayed for this item and version
              // (the helper's own earlier lines and the learner turn each
              // answered), so ai-svc can spend its one regeneration on a
              // candidate that only leaks together with them.
              ...(displayedHints && displayedHints.length > 0
                ? {
                    displayed_hints: displayedHints.slice(-AI_DISPLAYED_HINTS_MAX).map((hint) => ({
                      text: hint.text.slice(0, AI_DISPLAYED_HINT_CHARS),
                      ...(hint.learnerText ? { learner_text: hint.learnerText.slice(0, AI_DISPLAYED_HINT_CHARS) } : {}),
                    })),
                  }
                : {}),
              // CR-F: the solution the server already showed for THIS item,
              // so the helper can refer to it. Absent for every other item.
              ...(authorizedDisclosure && authorizedSolution
                ? { authorized_solution: { steps: authorizedSolution.steps, final_answer: authorizedSolution.finalAnswer } }
                : {}),
            },
            // A stored solution is never part of the chat history sent to the model.
            messages: coachingTurns.flatMap((m: any, i: number) =>
              m && m.role !== "solution_reveal"
                ? [
                    {
                      role: m.role,
                      content: m.content,
                      ...(coachingWorkIds.has(i) ? { work_id: coachingWorkIds.get(i) } : {}),
                    },
                  ]
                : [],
            ),
            locale: replyLocale,
            ...responseLanguageField(responseLanguage),
          }),
        });

        if (!res.ok) {
          const reason = await readAiSvcHomeworkChatFailure(res);
          logger.error("homework chat model call failed", { err: `ai-svc returned ${res.status}`, sessionId, reason });
          return sendUnavailable("Homework chat failed", { detail: `ai-svc returned ${res.status}` }, reason);
        }

        const data: any = await res.json();
        checkReplyLanguage(logReplyLanguage, "homework_chat", responseLanguage, data?.response);

        let integrityGated = false;
        let policyEnforcedBy: string | undefined;

        // C2: the first check. The reply text is served only as the
        // projection of a model action that passes this layer's own check
        // of the schema and the trusted context, or as one of ai-svc's
        // reviewed lines. Anything else — a missing or malformed coaching
        // block, a forged reference, a text that is not the action's
        // projection — is NOT served: the deterministic ladder step is.
        const upstreamCoaching = readUpstreamCoaching(data?.coaching, data?.response, coachingContext);
        let coaching: ClientCoaching;
        let responseText: string;
        if (upstreamCoaching.kind === "action") {
          responseText = upstreamCoaching.text;
          coaching = clientCoaching(coachingContext, {
            outcome: upstreamCoaching.outcome,
            source: "model",
            action: upstreamCoaching.action,
          });
        } else if (upstreamCoaching.kind === "reviewed") {
          responseText = upstreamCoaching.text;
          coaching = clientCoaching(coachingContext, { outcome: "neutral_cue", source: upstreamCoaching.source });
        } else {
          logger.warn("coaching contract replaced the homework reply with the ladder step", {
            sessionId,
            contract: COACHING_SCHEMA_VERSION,
            code: upstreamCoaching.code,
            rung,
          });
          responseText = neutralCoachingCue(rung, {
            problemText: withholdingProblemText,
            locale: typeof locale === "string" && locale ? locale : null,
          });
          coaching = clientCoaching(coachingContext, { outcome: "neutral_cue", source: "reviewed_cue" });
          integrityGated = true;
          policyEnforcedBy = COACHING_SCHEMA_VERSION;
        }

        const rai = await evaluateResponsibleAiHomework({
          learnerId: session.learnerId,
          inputSummary: trimmedMessage,
          output: responseText,
          // CR-F: on an item whose solution the server already showed, the
          // homework-integrity evaluator (which keeps an answer out of a
          // reply) does not apply; every other policy does.
          ...(authorizedDisclosure
            ? { contextType: "homework_solution" }
            : {
                // HW-04: the service's own disclosure check judges against the real problem.
                integrity: {
                  problemText: withholdingProblemText,
                  expectedAnswer: currentItem?.expectedAnswer ?? null,
                  choices: currentItem?.choices ?? null,
                  rung,
                  learnerText: trimmedMessage,
                },
              }),
        });
        const policyOutcome = rai.outcome;
        if (rai.outcome === "unavailable") {
          return sendUnavailable("Homework Helper is paused. Please try again in a moment.", { policyOutcome: rai.outcome }, "safety_check_unavailable");
        }
        if (rai.outcome === "deny") {
          logger.warn("responsible-AI denied homework chat reply (enforced)", {
            sessionId,
            severity: rai.severity,
          });
          responseText = HOMEWORK_INTEGRITY_FALLBACK;
          integrityGated = true;
          policyEnforcedBy = "responsible-ai-svc";
          coaching = clientCoaching(coachingContext, { outcome: "neutral_cue", source: "safety_line" });
        }

        // The second, independent check: answer-withholding/1 on the text.
        const guard = guardChildReply(responseText, {
          surface: "homework_chat",
          expectedAnswer: currentItem?.expectedAnswer ?? null,
          problemText: withholdingProblemText,
          rung,
          choices: currentItem?.choices ?? null,
          learnerText: trimmedMessage,
          locale: typeof locale === "string" && locale ? locale : null,
          // HW-04: the worksheet as recognized: a reply restating its answer-bearing sentence is a leak.
          sourceText: typeof assignment?.extractedText === "string" ? assignment.extractedText : null,
        });
        // CR-F: a reply that refers to a solution the server already showed
        // for this item is not a leak of it.
        if (guard.outcome === "block" && !authorizedDisclosure) {
          logger.warn("answer-withholding replaced the homework reply with the ladder step", {
            sessionId,
            policy: LOCAL_INTEGRITY_POLICY_VERSION,
            codes: guard.verdict.codes,
            rung,
          });
          responseText = guard.text;
          integrityGated = true;
          policyEnforcedBy = LOCAL_INTEGRITY_POLICY_VERSION;
          coaching = clientCoaching(coachingContext, { outcome: "neutral_cue", source: "reviewed_cue" });
        }

        // C3: THE release decision (homework-release/1), last, on exactly
        // the text about to be stored and served — a model action's
        // projection or a reviewed line alike — together with the ledger.
        // A withheld text is replaced by the reviewed ladder line; nothing
        // of it reaches the transcript, a card, a caption or a voice.
        //
        // A `parallel_example` action's example is judged as an EXAMPLE
        // first (relevant to the item, distinct from it in facts, context
        // and outcome). Only when it clears does the client get the
        // verified `coaching.example` beside the action; when it does not,
        // the turn is the plain ladder line and no example text leaves.
        const servedAction = coaching.source === "model" ? coaching.action : null;
        const pairedExample =
          servedAction?.action === "parallel_example"
            ? (coachingContext.approved_examples.find((e) => e.id === servedAction.example_ref) ?? null)
            : null;
        // CR-D: a `transfer` action's question is the new problem it poses.
        // It is judged as one against the assigned item (not its numbers,
        // situation, wording or options again), at every hint level.
        const released = releaseHomeworkText(responseText, {
          item: releaseItem,
          displayed: displayedHints,
          learnerText: trimmedMessage,
          rung,
          locale: releaseLocale,
          pairedExample,
          transferProblem: servedAction?.action === "transfer" ? servedAction.question : null,
          authorizedDisclosure,
        });
        if (released.served === "candidate" && released.example && servedAction) {
          coaching = clientCoaching(coachingContext, {
            outcome: coaching.outcome,
            source: "model",
            action: servedAction,
            example: released.example,
          });
        }
        if (released.served === "neutral_cue") {
          logger.warn("homework release replaced the reply with the neutral cue", {
            sessionId,
            rung,
            ...releaseLogView(released.decision),
          });
          responseText = released.text;
          integrityGated = true;
          policyEnforcedBy = RELEASE_VERSION;
          coaching = clientCoaching(coachingContext, { outcome: "neutral_cue", source: "reviewed_cue" });
        }
        const answerWithholding: ClientAnswerWithholding = clientAnswerWithholding(
          data.answer_withholding,
          authorizedDisclosure ? { outcome: "pass" } : guard,
        );
        recordCoachingOutcome(coaching.outcome, coaching.source);

        const assistantTurn: Record<string, unknown> = {
          role: "assistant",
          content: responseText,
          timestamp: new Date().toISOString(),
          problemNumber: currentProblemNumber,
          answerWithholding,
          // C2: the checked action this text is the projection of (or null
          // when a reviewed line was served), with the item id and versions.
          coaching,
          // C3: what was cleared — this exact text, for this item and
          // version. The stored block is what a replay is served from, and
          // the stored turn is the ledger entry of this hint.
          release: released.release,
          rung,
          // HW-05: whether this reply counts toward the hint ladder, and the step it was on.
          consumesHint,
          helper: helperMeta(),
          ...(integrityGated ? { integrityGated: true } : {}),
          policyOutcome,
          ...(policyEnforcedBy ? { policyEnforcedBy } : {}),
        };

        const finalMessages = await appendSessionTurnsAtomically(
          db,
          sessionId,
          [userTurn, assistantTurn],
          clientEventId,
          breakDue ? { lastBreakPromptAt: new Date().toISOString() } : undefined,
        );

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
          details: { messageCount: finalMessages.length, model: data.model },
        });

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

        // CR-F: whether the solution reveal is available for this item now,
        // counted over the stored turns including this one. Data only: the
        // reply above is the same Socratic reply either way.
        const revealStatus =
          currentProblemNumber === null
            ? null
            : solutionRevealItemStatus({
                rows: [
                  ...revealRows.filter((row) => row.id !== sessionId),
                  { id: sessionId, messages: finalMessages, runtimeState: revealRows.find((row) => row.id === sessionId)?.runtimeState ?? runtimeState },
                ],
                recognition,
                itemNumber: currentProblemNumber,
                item: currentItem,
                now: revealNow,
                policy: await loadHomeworkRevealPolicy(db, { learnerId: session.learnerId, tenantId: msgTenantId }),
              });

        return {
          response: responseText,
          model: integrityGated ? "deterministic" : data.model,
          messageCount: finalMessages.length,
          ...(integrityGated ? { integrityGated: true } : {}),
          policyOutcome,
          ...(policyEnforcedBy ? { policyEnforcedBy } : {}),
          answerWithholding,
          // C2: `response` is the validated text projection existing clients
          // render; `coaching` carries the structured action behind it.
          coaching,
          // C3: `response` is the cleared text. A spoken form, a caption or
          // an accessible label is this text (`release.textDigest`), on the
          // channels `release.channels` names — nothing else is cleared.
          release: released.release,
          // CR-F: `keep_going`, `available` or `revealed` for this item. Never
          // which condition is missing, and nothing about the answer.
          ...(revealStatus?.client ? { solutionReveal: { contract: SOLUTION_REVEAL_CONTRACT, ...revealStatus.client } } : {}),
          rung,
          // HW-05: what this reply spent and the step plan after it (homework-step-plan/1).
          helper: helperMeta(),
          ...(() => {
            const plan = stepPlanFor(currentCoachingTurns(finalMessages, recognition));
            return plan ? { stepPlan: plan } : {};
          })(),
          profileState,
          learnerContext: homeworkLearnerContextView(learnerContext),
          breakPrompt: { due: breakDue, cadenceMinutes: breakCadence },
          ...(readaptedProblems ? { readapted: true, adaptedProblems: stripAnswerKeys(readaptedProblems) } : {}),
          adaptationStale,
          ...(!integrityGated && data.presentation ? { presentation: data.presentation } : {}),
          ...(usage ? { usage } : {}),
          // The monthly Homework Helper balance after this turn. When
          // `exhausted` is true this was the last turn of the month: the
          // client shows `resetsAt` and keeps the work.
          ...(helperTurn.usage
            ? { homeworkHelper: { ...helperTurn.usage, exhausted: helperTurn.exhausted } }
            : {}),
        };
      } catch (err: any) {
        logger.error("homework chat model call failed", { err: String(err?.message ?? err), sessionId });
        return sendUnavailable("Homework chat failed", { detail: "homework chat failed" }, "unknown");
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
      // C1: these two numbers are the client's own counts ("tried", "marked
      // done"). They are stored as a self-report and decide nothing: the
      // persisted summary, completionQuality and XP are all counted from the
      // work and review events this service recorded
      // (../lib/homework-completion-evidence.ts).
      const { problemsAttempted, problemsCompleted } = (request.body ?? {}) as any;

      const [session] = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.id, sessionId));

      if (!session) return reply.code(404).send({ error: "Session not found" });

      const ownership = await verifyLearnerOwnership(db, session.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this session" });
      }

      const [hwCompleteTenant] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, session.learnerId));
      // Discovery release, before the completion replay, the evidence count and XP.
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId, hwCompleteTenant?.tenantId ?? null)) return;
      const sessionRuntimeState = ((session as { runtimeState?: unknown }).runtimeState ?? {}) as Record<string, unknown>;
      const persistedProblemSessionId =
        typeof sessionRuntimeState.problemSessionId === "string" ? sessionRuntimeState.problemSessionId : null;

      const [assignment] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));

      const problemPool: unknown[] =
        Array.isArray(assignment?.adaptedProblems) && (assignment.adaptedProblems as unknown[]).length > 0
          ? (assignment.adaptedProblems as unknown[])
          : Array.isArray(assignment?.extractedProblems)
            ? (assignment.extractedProblems as unknown[])
            : [];
      const evidenceItems: HomeworkEvidenceItem[] = problemPool
        .map((p, i) => resolveCurrentHomeworkProblem(problemPool, normalizeHomeworkProblem(p, i + 1).itemNumber))
        .filter((item): item is NonNullable<typeof item> => item !== null);

      // C18: confirmed work saved through the durable work contract is read
      // as saved work too (only work bound to a question's current revision).
      const completionRecognition = assignment ? await loadHomeworkRecognition(db, assignment).catch(() => null) : null;

      // Replay-safe completion: an already-ended session is answered from
      // what its completion recorded. Nothing is re-stamped, no counter is
      // rewritten and the posted counts are not read, so a replay returns
      // the XP the completion earned whatever it posts. A session completed
      // before C1 has no recorded evidence: its counters are the client's
      // numbers, reported as a legacy self-report with the XP it was given
      // then (no retroactive change in either direction).
      const replayOf = async (ended: Record<string, unknown>) => {
        if (hwCompleteTenant?.tenantId) {
          await completeHomeworkProblemSession({
            tenantId: hwCompleteTenant.tenantId,
            learnerId: session.learnerId,
            homeworkSessionId: session.id,
            problemSessionId: persistedProblemSessionId,
          });
        }
        const evidence =
          storedHomeworkCompletionEvidence(ended.completionEvidence) ??
          legacyHomeworkCompletionEvidence({
            problemsAttempted: ended.problemsAttempted,
            problemsCompleted: ended.problemsCompleted,
            totalItems: problemPool.length,
          });
        return {
          status: "completed",
          sessionId,
          durationSeconds: Number(ended.durationSeconds ?? 0),
          xpEarned: evidence.xpEarned,
          evidence,
          replayed: true,
        };
      };
      if (session.endedAt) return replayOf(session);

      const tutorSlug =
        tutorSlugForTutorSku(session.tutorSku) ??
        tutorSlugForTutorSku(resolveHomeworkTutorSku(assignment?.detectedSubject, assignment?.subject));

      type CompletionOutcome =
        | { kind: "replay"; row: Record<string, unknown> }
        | {
            kind: "completed";
            lmsEvent: Awaited<ReturnType<typeof emitHomeworkCompletedLmsEvent>>;
            evidence: HomeworkCompletionEvidence;
            durationSeconds: number;
            completionQuality: string;
            problemsAttempted: number;
            problemsCompleted: number;
          };
      let outcome: CompletionOutcome;
      try {
        outcome = await db.transaction(async (tx: any): Promise<CompletionOutcome> => {
          // Concurrent finish: take the row lock, then look again. The first
          // request to hold it completes the session; any other is answered
          // as a replay of that completion, so the completion time, the
          // counters and the XP are written exactly once. The same lock
          // orders this against a chat turn being appended, so the evidence
          // is counted over a transcript that can no longer change.
          const [locked] = await tx
            .select()
            .from(homeworkSessions)
            .where(eq(homeworkSessions.id, sessionId))
            .for("update");
          const current = (locked ?? session) as Record<string, unknown>;
          if (current.endedAt) return { kind: "replay", row: current };

          const messages = Array.isArray(current.messages) ? (current.messages as any[]) : [];
          const currentRuntime = (current.runtimeState ?? {}) as Record<string, unknown>;
          const completedAt = new Date();
          const durationSeconds = Math.max(
            0,
            Math.floor((completedAt.getTime() - new Date(session.startedAt).getTime()) / 1000),
          );
          // CR-F: items whose worked solution was revealed for the question
          // as it reads now, in any session this learner has on the
          // assignment. Read from stored rows inside this transaction.
          const revealRows: SolutionRevealSessionRow[] = assignment
            ? await loadSolutionRevealRows(tx, session.homeworkAssignmentId, session.learnerId)
            : [];
          const folded = foldHomeworkCompletionEvidence({
            messages,
            items: evidenceItems,
            drafts: draftsWithConfirmedWork(currentRuntime, completionRecognition),
            selfReported: { done: problemsCompleted, attempted: problemsAttempted },
            revealedItems: revealedItemNumbers(revealRows, completionRecognition),
          });
          const evidence = folded.evidence;
          // The persisted summary is the evidence, not the posted counts:
          // attempted = items with a verified attempt, completed = items the
          // service verified as demonstrated (supported or independent).
          const attempted = evidence.verifiedAttempts ?? 0;
          const completed = (evidence.supportedDemonstrations ?? 0) + (evidence.independentDemonstrations ?? 0);
          const completionQuality = String(folded.completionQuality);

          await tx
            .update(homeworkSessions)
            .set({
              problemsAttempted: attempted,
              problemsCompleted: completed,
              hintsUsed: messages.filter((m: any) => m?.role === "assistant").length,
              durationSeconds,
              completionQuality,
              completionEvidence: evidence,
              endedAt: completedAt,
            })
            .where(eq(homeworkSessions.id, sessionId));
          await tx
            .update(homeworkAssignments)
            .set({ status: "COMPLETED" })
            .where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
          const lmsEvent = await emitHomeworkCompletedLmsEvent(tx, {
            sessionId: session.id,
            tenantId: hwCompleteTenant?.tenantId ?? null,
            learnerId: session.learnerId,
            homeworkAssignmentId: session.homeworkAssignmentId,
            tutorSlug,
            occurredAt: completedAt,
          });
          return {
            kind: "completed",
            lmsEvent,
            evidence,
            durationSeconds,
            completionQuality,
            problemsAttempted: attempted,
            problemsCompleted: completed,
          };
        });
      } catch (err) {
        logger.error("homework session completion failed; nothing committed", { err: String(err), sessionId });
        return reply.code(503).send({
          error: "Homework completion failed",
          code: "homework_completion_unavailable",
          retryable: true,
        });
      }
      if (outcome.kind === "replay") return replayOf(outcome.row);
      const { lmsEvent, evidence, durationSeconds, completionQuality } = outcome;
      if (!lmsEvent.payload) {
        logger.warn("homework LMS activity event not enqueued: session not attributable", { sessionId });
      }

      // Close the Homework Helper meter (charges the tail). Completion is
      // never blocked by the meter: the learner's work is being saved.
      const helperAtCompletion =
        authUser.role !== "service"
          ? await closeHomeworkHelperMeter({
              db,
              learnerId: session.learnerId,
              tenantId: hwCompleteTenant?.tenantId ?? null,
              homeworkSessionId: session.id,
            })
          : null;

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

      if (hwCompleteTenant?.tenantId) {
        const ledger = await completeHomeworkProblemSession({
          tenantId: hwCompleteTenant.tenantId,
          learnerId: session.learnerId,
          homeworkSessionId: session.id,
          problemSessionId: persistedProblemSessionId,
        });
        if (ledger === "failed" || ledger === "not_found") {
          logger.warn("homework problem session not completed", { sessionId, outcome: ledger });
        }
      }

      // HW-04: no mastery writeback — homework session completion is
      // participation evidence only, never canonical mastery. C1: the audit
      // row carries the evidence counts (numbers only, no learner text).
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
          problemsAttempted: outcome.problemsAttempted,
          problemsCompleted: outcome.problemsCompleted,
          completionQuality,
          evidence,
        },
      });

      // `xpEarned` keeps its name and place for existing clients; it is the
      // evidence XP (ten per item with a verified attempt, capped at fifty).
      return {
        status: "completed",
        sessionId,
        durationSeconds,
        xpEarned: evidence.xpEarned,
        evidence,
        ...(helperAtCompletion ? { homeworkHelper: helperAtCompletion } : {}),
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

      // An admin reading ANOTHER parent's children is a child-level
      // drilldown, so it follows the same policy verifyLearnerOwnership
      // enforces for a single learner — a bare role claim is never authority
      // over a family's children:
      //   - an explicit x-support-reason is required;
      //   - a DISTRICT_ADMIN stays inside their own tenant: the parent must
      //     be a user of that tenant, and only the district's own
      //     (unreleased) learners are read;
      //   - every child read lands a durable TUTOR_SUPPORT_ACCESS_READ row,
      //     and the list is served only once those rows are written.
      // Every refusal is the same 403 and serves nothing. The parent's own
      // read (sub === parentId) is unchanged.
      let supportReason: string | undefined;
      let districtTenantId: string | null = null;
      if (!isSelf) {
        supportReason = supportReasonFrom(request);
        if (!supportReason) return reply.code(403).send({ error: "Access denied" });
        if (typeof parentId !== "string" || !PARENT_ID_RE.test(parentId)) {
          return reply.code(403).send({ error: "Access denied" });
        }
        if (authUser.role === "DISTRICT_ADMIN") {
          // X29: a tenant claim that is not a tenant id matches nobody; the
          // parent lookup runs inside the admin's tenant context (users has
          // row-level security, 0106).
          if (!isTenantContextId(authUser.tenantId)) {
            return reply.code(403).send({ error: "Access denied" });
          }
          const adminTenantId = authUser.tenantId;
          const [parent]: Array<{ tenantId: string | null }> = await withTenantContext(db, adminTenantId, (tx: any) =>
            tx.select({ tenantId: users.tenantId }).from(users).where(eq(users.id, parentId)).limit(1),
          );
          if (!parent || parent.tenantId !== adminTenantId) {
            return reply.code(403).send({ error: "Access denied" });
          }
          districtTenantId = adminTenantId;
        }
      }

      const childQuery = (q: any) =>
        q
          .select({
            id: learners.id,
            displayName: learners.name,
            tenantId: learners.tenantId,
            districtReleasedAt: learners.districtReleasedAt,
          })
          .from(learners)
          .where(
            districtTenantId
              ? and(eq(learners.parentId, parentId), districtLearnerFilter(districtTenantId))
              : eq(learners.parentId, parentId),
          );
      // X29: a district admin's child read runs in the district's tenant
      // context, like the parent lookup above.
      const scopedTenantId = districtTenantId;
      const childLearners: Array<{
        id: string;
        displayName: string | null;
        tenantId: string | null;
        districtReleasedAt: Date | string | null;
      }> = scopedTenantId
        ? await withTenantContext(db, scopedTenantId, (tx: any) => childQuery(tx))
        : await childQuery(db);

      if (!isSelf) {
        // Defence in depth behind the scoped query above: a district admin
        // is never served a child of another tenant or one the district has
        // released, whatever the query returned.
        if (
          districtTenantId &&
          childLearners.some(
            (child) => child.tenantId !== districtTenantId || child.districtReleasedAt != null,
          )
        ) {
          return reply.code(403).send({ error: "Access denied" });
        }
        try {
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
              // The drilldown is only allowed as an AUDITED read: if the row
              // cannot be written, nothing is served.
              strict: true,
            });
          }
          if (childLearners.length === 0) {
            // X30: an admitted admin read that serves no child is still an
            // admin looking into a family — one row for the parent scope,
            // under the district's tenant (a platform admin's has none), and
            // the same fail-closed rule.
            await emitTutorAudit({
              db,
              request,
              eventType: "TUTOR_SUPPORT_ACCESS_READ",
              tenantId: districtTenantId,
              learnerId: null,
              sessionId: null,
              resourceType: "parent_scope",
              details: { route: request.url, supportReason, role: authUser.role, parentId, childrenServed: 0 },
              strict: true,
            });
          }
        } catch {
          // Listed in the route's response map (503, schemas.ts) and so in
          // the generated tutor-svc OpenAPI document (T4).
          return (reply as FastifyReply).code(503).send({ error: "Audit trail unavailable" });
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
        // CR-F: a solution reveal is a recorded action a parent can see: for
        // which question, when, and how far the solution was checked.
        const reveals = await homeworkSolutionRevealSummaries(db, child.id, assignments.map((a: any) => a.id));
        // E2E-02: tell the parent what the helper cannot do for this child
        // right now and why (photo reading, typed chat), so "unavailable" is
        // never something only the child sees.
        const availability = await fetchHomeworkHelperAvailability(child.tenantId ?? null, child.id);

        results.push({
          learnerId: child.id,
          learnerName: child.displayName,
          helper: {
            contract: HOMEWORK_HELP_AVAILABILITY_CONTRACT,
            typedEntry: true,
            photoReading: availability.ocr,
            photoReadingReason: availability.ocrReason,
            helperChat: availability.helperChat,
          },
          assignments: assignments.map((a: any) => ({
            id: a.id,
            subject: a.subject,
            status: a.status,
            homeworkMode: a.homeworkMode,
            detectedSubject: a.detectedSubject,
            version: a.currentVersion ?? 1,
            artifactId: a.artifactId ?? null,
            problemCount: (a.extractedProblems as any[])?.length || 0,
            adaptedCount: (a.adaptedProblems as any[])?.length || 0,
            createdAt: a.createdAt,
            solutionReveals: reveals[a.id] ?? [],
          })),
        });
      }

      return { children: results };
    },
  );

  // ---- CR-F: the authorized solution reveal (./homework-solution.ts) ----------
  registerHomeworkSolutionRoutes(app, db, {
    extractAuth,
    verifyLearnerOwnership,
    sendAuditUnavailable,
    aiSvcUrl: AI_SVC_URL,
    internalAiToken: INTERNAL_AI_TOKEN,
    generalPersonaSku: HOMEWORK_GENERAL_PERSONA_SKU,
    resolveItem: resolveSolutionItem,
    validItemNumbers: (assignment) => homeworkReleaseItems(assignment).items.map((item) => item.itemNumber),
    focusSubject: (assignment) =>
      HOMEWORK_SUBJECT_TO_FOCUS[normalizeSubjectKey(assignment?.detectedSubject || "OTHER")] ||
      String(assignment?.subject || "other").toLowerCase(),
    loadInstructionLanguage,
    evaluateResponsibleAi: evaluateResponsibleAiHomework,
    verifyMathAnswer: async (input) => {
      const summary = await callMathRecognizer(input);
      // Only the deterministic verifier's own verdict counts; anything else is "cannot tell".
      return summary?.correctnessBasis === "deterministic-equivalence" && typeof summary.correctness === "boolean"
        ? summary.correctness
        : undefined;
    },
    safetyLine: HOMEWORK_INTEGRITY_FALLBACK,
  });

  // ---- C18: the confirmed question and the learner's work (./homework-work.ts)
  // LJ-D3: the adult reveal setting.
  registerHomeworkRevealPolicyRoutes(app, db, { extractAuth });

  registerHomeworkWorkRoutes(app, db, {
    resolveItem: resolveSolutionItem,
    extractAuth,
    verifyLearnerOwnership,
    authorizeHomeworkLearnerRead,
    sendHomeworkReadDenied,
    sendAuditUnavailable,
    materializeVersion: async (tx, assignment) => {
      const legacy = await loadAssignmentVersion(tx, assignment, assignment.currentVersion ?? 1);
      if (!legacy) return null;
      return {
        assignmentId: assignment.id,
        version: legacy.version,
        subject: legacy.subject,
        tutorSku: legacy.tutorSku,
        artifactId: legacy.artifactId,
        pageIndex: legacy.pageIndex,
        recognition: legacy.recognition,
        selectedProblem: legacy.selectedProblem,
        provenance: legacy.provenance,
      };
    },
  });
}
