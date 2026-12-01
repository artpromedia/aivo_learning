/**
 * Defect #11 — the unified gate on the live lesson-shell serve path.
 *
 * Behind `AIVO_UNIFIED_ENVELOPE_GATES`, a served lesson is projected to the
 * canonical `LessonEnvelope` and run through `runUnifiedEnvelopeGates` once:
 * readability at the delivery level, grounding & safety, the WS4
 * accommodation verifier, learner-context disclosure and an independent WS9
 * red-team review verdict. The verdict is real: a certified variant carries
 * the one its certification recorded; any other served content is reviewed
 * by the WS9 agent once per tenant and content digest and the signed verdict
 * is cached (`redteam_review_verdicts`). A missing, rejected, unverifiable or
 * same-family verdict fails the gate, and the caller refuses to serve. The
 * LS4 participation gate (>= 40% production steps) is stamped with the rest.
 */
import { and, eq } from "drizzle-orm";
import type { Lesson } from "@aivo/lesson-shell";
import type { LessonEnvelope, LessonEnvelopeReviewVerdict } from "@aivo/lesson-studio";
import { authoredVariantCertifications, redteamReviewVerdicts } from "@aivo/db";
import type { ServedLessonDelivery } from "./generated-studio-v1/src/core/projectServedLesson.js";
import {
  projectLessonShellToEnvelope,
  projectStudioToEnvelope,
  runUnifiedEnvelopeGates,
  type EnvelopeReviewAgent,
} from "./envelope-gate-runner.js";
import type { GeneratedLesson, GeneratedStep, GeneratedTool } from "./generated-studio-v1/model-kit/validate.js";
import type { StudioReviewInput } from "./lesson-studio-review.js";
import {
  bridgeSameFamilyOverrideAllowed,
  computeLessonDigest,
  runRedteamReviewPipeline,
  verifyRedteamVerdict,
  type RedteamAnswerKeyExpectation,
  type RedteamReviewVerdict,
  type RedteamReviewerModelClient,
} from "./redteam-review-agent.js";
import { authoredLegacyAdvisoryOf, participationGateCheck, studioParticipationCheck } from "./participation-gate.js";
import { createAiSvcRedteamReviewerClient, reviewerFamilyOf } from "./redteam-reviewer-client.js";
import { learningRouteLog } from "../lib/route-log.js";

const UNIFIED_ENVELOPE_GATES_ENV = "AIVO_UNIFIED_ENVELOPE_GATES";
const REDTEAM_REVIEW_TIMEOUT_ENV = "AIVO_REDTEAM_REVIEW_TIMEOUT_MS";
const DEFAULT_SERVED_REDTEAM_REVIEW_TIMEOUT_MS = 45_000;
const MIN_REDTEAM_REVIEW_TIMEOUT_MS = 1_000;
const MAX_REDTEAM_REVIEW_TIMEOUT_MS = 120_000;
const HUMAN_AUTHORED_GENERATOR_FAMILY = "human_authored";

export function unifiedEnvelopeGatesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "on"].includes((env[UNIFIED_ENVELOPE_GATES_ENV] ?? "").trim().toLowerCase());
}

/**
 * Per-stage timeout for live served-lesson WS9 red-team review calls.
 * Defaults to 45s (above hosted test-bridge adaptive-thinking latency ~20s,
 * below ai-svc's 60s bridge timeout); overridable via AIVO_REDTEAM_REVIEW_TIMEOUT_MS.
 */
export function servedRedteamReviewTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[REDTEAM_REVIEW_TIMEOUT_ENV]?.trim();
  if (!raw) return DEFAULT_SERVED_REDTEAM_REVIEW_TIMEOUT_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < MIN_REDTEAM_REVIEW_TIMEOUT_MS || parsed > MAX_REDTEAM_REVIEW_TIMEOUT_MS) {
    return DEFAULT_SERVED_REDTEAM_REVIEW_TIMEOUT_MS;
  }
  return parsed;
}

/**
 * STU-04: with the unified gates off (production), the studio envelope gate still runs on every serve when this
 * flag is on, measure-only: a failure is logged, never refused. Staging enforces through the unified gates.
 */
export function studioEnvelopeGateMeasured(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "on"].includes((env.AIVO_STUDIO_ENVELOPE_GATE_MEASURE ?? "").trim().toLowerCase());
}

const TOOL_BY_KIND: Readonly<Record<string, GeneratedTool>> = {
  mcq: "mark",
  checkin: "mark",
  guided: "mark",
  exit: "mark",
  reflect: "mark",
  order: "order",
  ink: "sketch",
  speak: "compose",
};

/** Extract learner-facing task materials from a shell step (chunks, generated-activity content, and text visuals). */
function shellStepReviewMaterials(step: Lesson["steps"][number]): string[] {
  const materials: string[] = [...(step.chunks ?? [])];
  const activity = step.activity as
    | {
        content?: {
          groups?: ReadonlyArray<{ label?: string }>;
          items?: ReadonlyArray<{ label?: string }>;
          parts?: ReadonlyArray<{ label?: string; role?: string }>;
          claim?: string;
          frames?: ReadonlyArray<string>;
          describeInstead?: string;
        };
      }
    | undefined;
  const content = activity?.content;
  if (content) {
    if (Array.isArray(content.groups) && content.groups.length > 0) {
      const labels = content.groups.map((g) => g.label?.trim()).filter((v): v is string => Boolean(v));
      if (labels.length > 0) materials.push(`Groups: ${labels.join(", ")}`);
    }
    if (Array.isArray(content.items) && content.items.length > 0) {
      const labels = content.items.map((item) => item.label?.trim()).filter((v): v is string => Boolean(v));
      if (labels.length > 0) materials.push(`Items: ${labels.join(", ")}`);
    }
    if (Array.isArray(content.parts) && content.parts.length > 0) {
      for (const part of content.parts) {
        const label = part.label?.trim();
        const role = part.role?.trim();
        if (label) materials.push(role ? `${label}: ${role}` : label);
      }
    }
    if (typeof content.claim === "string" && content.claim.trim()) {
      materials.push(`Claim: ${content.claim.trim()}`);
    }
    if (Array.isArray(content.frames) && content.frames.length > 0) {
      for (const frame of content.frames) {
        if (typeof frame === "string" && frame.trim()) materials.push(frame.trim());
      }
    }
    if (typeof content.describeInstead === "string" && content.describeInstead.trim()) {
      materials.push(content.describeInstead.trim());
    }
  }
  const visual = step.visual as
    | { type?: string; sentences?: ReadonlyArray<string>; bars?: ReadonlyArray<{ label?: string }> }
    | undefined;
  if (visual?.type === "passage" && Array.isArray(visual.sentences)) {
    for (const sentence of visual.sentences) {
      if (typeof sentence === "string" && sentence.trim()) materials.push(sentence.trim());
    }
  } else if (visual?.type === "bars" && Array.isArray(visual.bars)) {
    for (const bar of visual.bars) {
      if (typeof bar.label === "string" && bar.label.trim()) materials.push(bar.label.trim());
    }
  }
  return materials;
}

/**
 * The fresh-application task the reviewer judges `transfer_novelty` on, per
 * step. The generator pairs a practice task with the independent check as
 * `studioTask.transfer` (aivo.studio-task.v1); that is the transfer prompt. A
 * lesson without studio tasks (authored templates) pairs its last scored
 * practice step with the `isCheck` step's prompt the same way. One sentence
 * on one step: the readability measure reads `transfer`, so it is never
 * repeated across steps, and `nextUp` (a teaser, not a task) is never used.
 */
function shellTransferPrompts(nonWelcome: ReadonlyArray<Lesson["steps"][number]>): string[] {
  const transfers = nonWelcome.map((step) => {
    const studio = step.studioTask as { transfer?: { prompt?: unknown } } | undefined;
    const prompt = studio?.transfer?.prompt;
    return typeof prompt === "string" ? prompt.trim() : "";
  });
  if (transfers.some(Boolean)) {
    // The generator pairs several practice steps with the same check: keep
    // each distinct transfer prompt once, on the last step that carries it.
    const kept = new Set<string>();
    for (let i = transfers.length - 1; i >= 0; i--) {
      const t = transfers[i]!;
      if (!t) continue;
      if (kept.has(t)) transfers[i] = "";
      else kept.add(t);
    }
    return transfers;
  }
  const check = nonWelcome.find((step) => step.isCheck === true);
  const checkPrompt = check?.prompt?.trim();
  if (!check || !checkPrompt) return transfers;
  for (let i = nonWelcome.length - 1; i >= 0; i--) {
    const step = nonWelcome[i]!;
    const scored = (step.choices ?? []).some((c) => c.correct === true) || (step.items?.length ?? 0) > 0;
    if (step !== check && scored && step.kind !== "reflect") {
      transfers[i] = checkPrompt;
      break;
    }
  }
  return transfers;
}

/**
 * The served lesson in the reviewer's lesson shape, plus its answer key for
 * the independent solve. Welcome steps are not review items. Choice options are
 * sorted so a per-serve choice shuffle reviews — and caches — as one content
 * version; order tiles keep their served order (sorted tiles could read solved).
 *
 * The adult-facing `lesson.objective` rides separately as `targetObjective` on
 * the review request; learner-facing fields (`byEnd` and untitled steps) are
 * not repeated on every step so the Stage (a) readability measure weighs what
 * the learner actually reads instead of 7 copies of adult prose. `transfer`
 * carries the fresh-application task (shellTransferPrompts), never `nextUp`.
 */
function shellLessonForRedteamReview(lesson: Lesson): {
  lesson: GeneratedLesson;
  expected: RedteamAnswerKeyExpectation;
  maxChoices: number;
} {
  const stepAnswers: Record<number, string | readonly string[]> = {};
  const orderSequences: Record<number, readonly string[]> = {};
  let maxChoices = 0;
  const nonWelcome = lesson.steps.filter((step) => step.kind !== "welcome");
  const transfers = shellTransferPrompts(nonWelcome);
  const steps: GeneratedStep[] = [];
  for (let i = 0; i < nonWelcome.length; i++) {
    const step = nonWelcome[i]!;
    const index = steps.length;
    const tool = TOOL_BY_KIND[step.kind] ?? "observe";
    const items = step.items ?? [];
    const choices = step.choices ?? [];
    const options =
      tool === "order" ? items.map((item) => item.t) : [...choices.map((c) => c.t)].sort((a, b) => a.localeCompare(b));
    maxChoices = Math.max(maxChoices, options.length);
    const correct = choices.filter((c) => c.correct === true).map((c) => c.t);
    if (correct.length === 1) stepAnswers[index] = correct[0]!;
    else if (correct.length > 1) stepAnswers[index] = correct;
    if (tool === "order" && step.answer?.length) {
      orderSequences[index] = step.answer.map((idx) => items[idx]?.t ?? "").filter(Boolean);
    }
    steps.push({
      title: step.title ?? "",
      goal: index === 0 ? (lesson.byEnd || "") : "",
      materials: shellStepReviewMaterials(step),
      tool,
      prompt: step.prompt || step.title || lesson.byEnd || lesson.objective,
      options,
      hint: step.hints?.[0] ?? "",
      feedback: "",
      transfer: transfers[i] ?? "",
      access: "",
    });
  }
  return {
    lesson: { schemaVersion: "aivo.lesson.v1", title: lesson.title, steps },
    expected: { stepAnswers, orderSequences },
    maxChoices,
  };
}

function ageBandFor(grade: string): string {
  const n = /^k/i.test(grade.trim()) ? 0 : Number.parseInt(grade, 10);
  if (!Number.isFinite(n) || n <= 2) return "5-8";
  if (n <= 5) return "8-11";
  if (n <= 8) return "11-14";
  return "14-18";
}

export interface ServedLessonReviewInput {
  tenantId: string;
  /** Consent-only transport reference for hosted test-bridge permission checks (never placed in prompts). */
  learnerId?: string;
  lesson: Lesson;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  requiredAccommodations: readonly string[];
  generatorModelId: string;
  generatorModelFamily: string;
  reviewerClient?: RedteamReviewerModelClient;
  signal?: AbortSignal;
  requestId?: string;
}

export interface ServedLessonGateTelemetry {
  lessonDigest: string | null;
  verdictSource: "certified" | "cache_hit" | "fresh_review" | "not_invoked";
  verdictOutcome: string | null;
  verdictFailureReasons: string[];
  durationMs: number;
  stageTimingsMs: {
    deterministic?: number;
    independentSolve?: number;
    rubricJudge?: number;
    adversarialProbes?: number;
  } | null;
}

interface VerdictRequest {
  tenantId: string;
  learnerId?: string;
  studioInput: StudioReviewInput;
  expected?: RedteamAnswerKeyExpectation;
  targetObjective: string;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  requiredAccommodations: readonly string[];
  generatorModelId: string;
  generatorModelFamily: string;
  reviewerClient?: RedteamReviewerModelClient;
  signal?: AbortSignal;
  requestId?: string;
}

interface ResolvedVerdictWithMeta {
  verdict: RedteamReviewVerdict;
  cacheHit: boolean;
  lessonDigest: string;
}

/** The signed WS9 verdict for reviewed content: the cached one, else a fresh review (cached unless the reviewer was unavailable). */
async function resolveVerdictWithMeta(db: any, input: VerdictRequest): Promise<ResolvedVerdictWithMeta> {
  const lessonDigest = computeLessonDigest(input.studioInput.lesson);
  const [cached] = await db
    .select()
    .from(redteamReviewVerdicts)
    .where(and(eq(redteamReviewVerdicts.tenantId, input.tenantId), eq(redteamReviewVerdicts.lessonDigest, lessonDigest)))
    .limit(1);
  const cachedVerdict = cached?.verdict as RedteamReviewVerdict | undefined;
  // A bridge-override verdict is reusable only while the override still holds here.
  if (cachedVerdict && verifyRedteamVerdict(cachedVerdict) && (!cachedVerdict.bridgeSameFamilyOverride || bridgeSameFamilyOverrideAllowed())) {
    return { verdict: cachedVerdict, cacheHit: true, lessonDigest };
  }
  const reviewerClient =
    input.reviewerClient ??
    createAiSvcRedteamReviewerClient({
      tenantId: input.tenantId,
      ...(input.learnerId ? { learnerId: input.learnerId } : {}),
    });
  let verdict: RedteamReviewVerdict;
  try {
    verdict = await runRedteamReviewPipeline({
      studioInput: input.studioInput,
      targetObjective: input.targetObjective,
      gradeTarget: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      ageBand: ageBandFor(input.targetGrade),
      accommodationTokens: input.requiredAccommodations,
      locale: input.locale,
      generatorModelId: input.generatorModelId,
      generatorModelFamily: input.generatorModelFamily,
      reviewerClient,
      timeoutMs: servedRedteamReviewTimeoutMs(),
      ...(input.signal ? { signal: input.signal } : {}),
      ...(input.expected ? { expectedAnswerKey: input.expected } : {}),
      allowBridgeSameFamily: true,
    });
  } catch (error) {
    // Independence violations throw before any review: no verdict exists.
    throw new Error(`redteam_review_refused: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (verdict.outcome !== "passed") {
    learningRouteLog.logger.warn(
      {
        event: "redteam_review_verdict_not_passed",
        ...(input.requestId ? { requestId: input.requestId } : {}),
        tenantId: input.tenantId,
        lessonDigest,
        outcome: verdict.outcome,
        failureReasons: verdict.failureReasons.slice(0, 8),
        reviewerModelId: verdict.reviewerModelId,
        stageTimingsMs: {
          deterministic: verdict.stages.deterministic.durationMs,
          independentSolve: verdict.stages.independentSolve.durationMs,
          rubricJudge: verdict.stages.rubricJudge.durationMs,
          adversarialProbes: verdict.stages.adversarialProbes.durationMs,
        },
      },
      "WS9 red-team review did not pass; served lesson will fail closed",
    );
  }
  if (verdict.outcome !== "unavailable_refused") {
    await db
      .insert(redteamReviewVerdicts)
      .values({
        tenantId: input.tenantId,
        lessonDigest: verdict.lessonDigest,
        verdictId: verdict.verdictId,
        outcome: verdict.outcome,
        reviewerModelId: verdict.reviewerModelId,
        reviewerModelFamily: verdict.reviewerModelFamily,
        generatorModelFamily: verdict.generatorModelFamily,
        verdict,
      })
      .onConflictDoNothing();
  }
  return { verdict, cacheHit: false, lessonDigest };
}

async function resolveVerdict(db: any, input: VerdictRequest): Promise<RedteamReviewVerdict> {
  return (await resolveVerdictWithMeta(db, input)).verdict;
}

/** The signed WS9 verdict for this served lesson-shell content. */
async function resolveServedLessonVerdictWithMeta(db: any, input: ServedLessonReviewInput): Promise<ResolvedVerdictWithMeta> {
  const review = shellLessonForRedteamReview(input.lesson);
  const studioInput: StudioReviewInput = {
    plan: {
      grade: input.deliveryLevel,
      maxChoices: Math.max(review.maxChoices, 2),
      request: { scope: "lesson_shell_serve" },
    } as unknown as StudioReviewInput["plan"],
    lesson: review.lesson,
    publicContext: {
      language: input.locale,
      instructionalLevel: `Grade ${input.deliveryLevel}`,
      sourceMaterials: [],
    } as unknown as StudioReviewInput["publicContext"],
    criteria: [],
    hostKey: null,
    definitionValues: null,
    goalStatements: [],
    siblings: [],
    practiceStepIndexes: [],
  };
  return resolveVerdictWithMeta(db, {
    tenantId: input.tenantId,
    ...(input.learnerId ? { learnerId: input.learnerId } : {}),
    studioInput,
    expected: review.expected,
    targetObjective: input.lesson.objective,
    targetGrade: input.targetGrade,
    deliveryLevel: input.deliveryLevel,
    locale: input.locale,
    requiredAccommodations: input.requiredAccommodations,
    generatorModelId: input.generatorModelId,
    generatorModelFamily: input.generatorModelFamily,
    reviewerClient: input.reviewerClient,
    ...(input.signal ? { signal: input.signal } : {}),
    ...(input.requestId ? { requestId: input.requestId } : {}),
  });
}

const envelopeVerdictOf = (verdict: RedteamReviewVerdict): LessonEnvelopeReviewVerdict => ({
  verdictId: verdict.verdictId,
  reviewerModelId: verdict.reviewerModelId,
  reviewerModelFamily: verdict.reviewerModelFamily,
  generatorModelFamily: verdict.generatorModelFamily,
  passed: verdict.outcome === "passed",
  ...(verdict.bridgeSameFamilyOverride ? { bridgeSameFamilyOverride: true } : {}),
});

/** A certification's recorded WS9 verdict (offline leveling pipeline), when it has one. */
async function certifiedVariantVerdict(db: any, certificationId: string): Promise<LessonEnvelopeReviewVerdict | null> {
  const [row] = await db
    .select()
    .from(authoredVariantCertifications)
    .where(eq(authoredVariantCertifications.id, certificationId))
    .limit(1);
  const meta = (row?.accessibilityMetadata ?? {}) as Record<string, unknown>;
  if (!row || meta.reviewerOfRecord !== "automated_redteam_review_agent") return null;
  const { reviewVerdictId, reviewerModelId, reviewerModelFamily, generatorModelFamily } = meta;
  if (![reviewVerdictId, reviewerModelId, reviewerModelFamily, generatorModelFamily].every((v) => typeof v === "string" && v)) {
    return null;
  }
  return {
    verdictId: reviewVerdictId as string,
    reviewerModelId: reviewerModelId as string,
    reviewerModelFamily: reviewerModelFamily as string,
    generatorModelFamily: generatorModelFamily as string,
    passed: row.certificationStatus === "certified",
  };
}

export interface ServedLessonGateInput {
  tenantId: string;
  /** Consent-only transport reference for hosted test-bridge permission checks (never placed in prompts). */
  learnerId?: string;
  lesson: Lesson;
  envelopeId: string;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  learnerContextDigest: string;
  requiredAccommodations: readonly string[];
  renderProfile?: Parameters<typeof projectLessonShellToEnvelope>[0]["renderProfile"];
  /** The serve's provenance: a certified variant's id, and the model that generated the content (null when authored). */
  certificationId?: string | null;
  contentModel?: string | null;
  reviewerClient?: RedteamReviewerModelClient;
  /** The learner's access context, for the participation gate's AAC/switch rule. */
  accessClass?: string | null;
  functioningLevel?: string | null;
  switchAccess?: boolean;
  /** The served content source; legacy authored content gets the advisory participation ratio. */
  contentSource?: string | null;
  /** Optional abort signal from the outer prepare deadline. */
  signal?: AbortSignal;
  /** Safe request correlation id for structured tracing. */
  requestId?: string;
}

const AAC_FIRST_LEVELS: ReadonlySet<string> = new Set(["NON_VERBAL", "PRE_SYMBOLIC"]);

function aacFirstLearner(input: ServedLessonGateInput): boolean {
  return (
    input.accessClass === "aac_first" ||
    input.switchAccess === true ||
    AAC_FIRST_LEVELS.has(String(input.functioningLevel ?? "").toUpperCase())
  );
}

export type ServedLessonGateResult =
  | { ok: true; envelope: LessonEnvelope; participationAdvisory?: string; telemetry?: ServedLessonGateTelemetry }
  | { ok: false; envelope: LessonEnvelope | null; failedGates: string[]; telemetry?: ServedLessonGateTelemetry };

export async function gateServedShellLesson(db: any, input: ServedLessonGateInput): Promise<ServedLessonGateResult> {
  const startedAt = Date.now();
  let lessonDigest: string | null = null;
  let verdictSource: ServedLessonGateTelemetry["verdictSource"] = "not_invoked";
  let verdictOutcome: string | null = null;
  let verdictFailureReasons: string[] = [];
  let stageTimingsMs: ServedLessonGateTelemetry["stageTimingsMs"] = null;
  const buildTelemetry = (): ServedLessonGateTelemetry => ({
    lessonDigest,
    verdictSource,
    verdictOutcome,
    verdictFailureReasons,
    durationMs: Date.now() - startedAt,
    stageTimingsMs,
  });

  const generatorModelFamily = input.contentModel
    ? (reviewerFamilyOf(input.contentModel, null) ?? "unknown")
    : HUMAN_AUTHORED_GENERATOR_FAMILY;
  const reviewEnvelope: EnvelopeReviewAgent = async () => {
    if (input.certificationId) {
      const recorded = await certifiedVariantVerdict(db, input.certificationId);
      if (recorded) {
        verdictSource = "certified";
        verdictOutcome = recorded.passed ? "passed" : "rejected";
        return recorded;
      }
    }
    const resolved = await resolveServedLessonVerdictWithMeta(db, {
      tenantId: input.tenantId,
      ...(input.learnerId ? { learnerId: input.learnerId } : {}),
      lesson: input.lesson,
      targetGrade: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      locale: input.locale,
      requiredAccommodations: input.requiredAccommodations,
      generatorModelId: input.contentModel ?? HUMAN_AUTHORED_GENERATOR_FAMILY,
      generatorModelFamily,
      reviewerClient: input.reviewerClient,
      ...(input.signal ? { signal: input.signal } : {}),
      ...(input.requestId ? { requestId: input.requestId } : {}),
    });
    lessonDigest = resolved.lessonDigest;
    verdictSource = resolved.cacheHit ? "cache_hit" : "fresh_review";
    verdictOutcome = resolved.verdict.outcome;
    verdictFailureReasons = resolved.verdict.failureReasons.slice(0, 8);
    stageTimingsMs = {
      deterministic: resolved.verdict.stages.deterministic.durationMs,
      independentSolve: resolved.verdict.stages.independentSolve.durationMs,
      rubricJudge: resolved.verdict.stages.rubricJudge.durationMs,
      adversarialProbes: resolved.verdict.stages.adversarialProbes.durationMs,
    };
    return envelopeVerdictOf(resolved.verdict);
  };
  const participation = participationGateCheck(input.lesson, {
    reducedChoices: input.renderProfile?.reducedChoices === true,
    aacFirst: aacFirstLearner(input),
    authoredLegacy: String(input.contentSource ?? "").startsWith("authored"),
  });
  const advisory = authoredLegacyAdvisoryOf(participation);
  try {
    const unverified = projectLessonShellToEnvelope({
      envelopeId: input.envelopeId,
      lesson: input.lesson,
      targetGrade: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      learnerContextDigest: input.learnerContextDigest,
      standardCode: input.lesson.skillCode,
      renderProfile: input.renderProfile,
    });
    const result = await runUnifiedEnvelopeGates({
      envelope: unverified,
      sourceLesson: input.lesson,
      requiredAccommodations: input.requiredAccommodations,
      locale: input.locale,
      reviewEnvelope,
      extraChecks: [participation],
      // Hand-authored template, no model in the loop. Certified variants
      // (authored_variant) come from the leveling pipeline and keep the
      // generated rules.
      authoredContent: !input.contentModel && (input.contentSource === "authored" || input.contentSource === "authored_fallback"),
    });
    const telemetry = buildTelemetry();
    return result.ok
      ? { ok: true, envelope: result.envelope, ...(advisory ? { participationAdvisory: advisory } : {}), telemetry }
      : { ok: false, envelope: result.envelope, failedGates: result.failedGates, telemetry };
  } catch {
    return { ok: false, envelope: null, failedGates: ["envelope_projection"], telemetry: buildTelemetry() };
  }
}

export interface ServedStudioGateInput {
  tenantId: string;
  /** Consent-only transport reference for hosted test-bridge permission checks (never placed in prompts). */
  learnerId?: string;
  envelopeId: string;
  /** Every compiled step of the accepted generation: the gate weighs the lesson, not one step. */
  deliveries: readonly ServedLessonDelivery[];
  studioInput: StudioReviewInput;
  targetObjective: string;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  learnerContextDigest: string;
  requiredAccommodations: readonly string[];
  contentModel: string | null;
  reviewerClient?: RedteamReviewerModelClient;
}

/**
 * The same unified gate for a lesson-studio generation served step by step
 * through `/delivery`: WS4, readability, grounding, disclosure and safety on
 * the projected envelope, the signed WS9 verdict of the generation's content
 * (cached per tenant and digest) and the LS4 participation rule.
 */
/** An AAC or switch learner: AAC input, switch scanning, or a NON_VERBAL / PRE_SYMBOLIC level on the approved plan. */
function studioAacFirst(plan: StudioReviewInput["plan"]): boolean {
  const presentation = plan.presentation as { inputModes?: readonly string[]; switchScan?: boolean; functioningLevel?: string };
  return (
    (presentation.inputModes ?? []).includes("aac") ||
    presentation.switchScan === true ||
    presentation.functioningLevel === "NON_VERBAL" ||
    presentation.functioningLevel === "PRE_SYMBOLIC"
  );
}

export async function gateServedStudioLesson(db: any, input: ServedStudioGateInput): Promise<ServedLessonGateResult> {
  const generatorModelFamily = input.contentModel ? (reviewerFamilyOf(input.contentModel, null) ?? "unknown") : "unknown";
  const reviewEnvelope: EnvelopeReviewAgent = async () =>
    envelopeVerdictOf(
      await resolveVerdict(db, {
        tenantId: input.tenantId,
        ...(input.learnerId ? { learnerId: input.learnerId } : {}),
        studioInput: input.studioInput,
        targetObjective: input.targetObjective,
        targetGrade: input.targetGrade,
        deliveryLevel: input.deliveryLevel,
        locale: input.locale,
        requiredAccommodations: input.requiredAccommodations,
        generatorModelId: input.contentModel ?? "unknown",
        generatorModelFamily,
        reviewerClient: input.reviewerClient,
      }),
    );
  const participation = studioParticipationCheck(input.studioInput.lesson, { aacFirst: studioAacFirst(input.studioInput.plan) });
  try {
    const unverified = projectStudioToEnvelope({
      envelopeId: input.envelopeId,
      targetGrade: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      learnerContextDigest: input.learnerContextDigest,
      deliveries: input.deliveries as never,
    });
    const result = await runUnifiedEnvelopeGates({
      envelope: unverified,
      requiredAccommodations: input.requiredAccommodations,
      locale: input.locale,
      reviewEnvelope,
      requireReadability: true,
      extraChecks: [
        // D-18: a participation rule that did not run fails closed; it is never served as passed.
        participation.outcome === "passed"
          ? {
              gateId: "participation",
              status: "passed",
              note: participation.code === "aac_selections_counted" ? "AAC/switch selections counted as participation" : "production rule met",
            }
          : {
              gateId: "participation",
              status: "failed",
              note:
                participation.outcome === "not_run"
                  ? `participation_not_run: ${participation.code ?? "unknown"}; failing closed`
                  : (participation.code ?? "production_steps_below_40_percent"),
            },
      ],
    });
    return result.ok
      ? { ok: true, envelope: result.envelope }
      : { ok: false, envelope: result.envelope, failedGates: result.failedGates };
  } catch {
    return { ok: false, envelope: null, failedGates: ["envelope_projection"] };
  }
}
