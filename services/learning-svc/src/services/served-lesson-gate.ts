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
import {
  projectLessonShellToEnvelope,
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
import { participationGateCheck } from "./participation-gate.js";
import { createAiSvcRedteamReviewerClient, reviewerFamilyOf } from "./redteam-reviewer-client.js";

const UNIFIED_ENVELOPE_GATES_ENV = "AIVO_UNIFIED_ENVELOPE_GATES";
const HUMAN_AUTHORED_GENERATOR_FAMILY = "human_authored";

export function unifiedEnvelopeGatesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "on"].includes((env[UNIFIED_ENVELOPE_GATES_ENV] ?? "").trim().toLowerCase());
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

/**
 * The served lesson in the reviewer's lesson shape, plus its answer key for
 * the independent solve. Welcome steps (composed from the lesson header,
 * which every step's goal carries) are not review items. Choice options are
 * sorted so a per-serve choice shuffle reviews — and caches — as one content
 * version; order tiles keep their served order (sorted tiles could read solved).
 */
function shellLessonForRedteamReview(lesson: Lesson): {
  lesson: GeneratedLesson;
  expected: RedteamAnswerKeyExpectation;
  maxChoices: number;
} {
  const stepAnswers: Record<number, string | readonly string[]> = {};
  const orderSequences: Record<number, readonly string[]> = {};
  let maxChoices = 0;
  const steps: GeneratedStep[] = [];
  for (const step of lesson.steps) {
    if (step.kind === "welcome") continue;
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
      orderSequences[index] = step.answer.map((i) => items[i]?.t ?? "").filter(Boolean);
    }
    steps.push({
      title: step.title ?? lesson.title,
      goal: `Goal: ${lesson.objective}`,
      materials: [...(step.chunks ?? [])],
      tool,
      prompt: step.prompt || step.title || lesson.objective,
      options,
      hint: step.hints?.[0] ?? "",
      feedback: "",
      transfer: lesson.nextUp,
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
  lesson: Lesson;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  requiredAccommodations: readonly string[];
  generatorModelId: string;
  generatorModelFamily: string;
  reviewerClient?: RedteamReviewerModelClient;
}

/** The signed WS9 verdict for this served content: the cached one, else a fresh review (cached unless the reviewer was unavailable). */
async function resolveServedLessonVerdict(db: any, input: ServedLessonReviewInput): Promise<RedteamReviewVerdict> {
  const review = shellLessonForRedteamReview(input.lesson);
  const lessonDigest = computeLessonDigest(review.lesson);
  const [cached] = await db
    .select()
    .from(redteamReviewVerdicts)
    .where(and(eq(redteamReviewVerdicts.tenantId, input.tenantId), eq(redteamReviewVerdicts.lessonDigest, lessonDigest)))
    .limit(1);
  const cachedVerdict = cached?.verdict as RedteamReviewVerdict | undefined;
  // A bridge-override verdict is reusable only while the override still holds here.
  if (cachedVerdict && verifyRedteamVerdict(cachedVerdict) && (!cachedVerdict.bridgeSameFamilyOverride || bridgeSameFamilyOverrideAllowed())) {
    return cachedVerdict;
  }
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
  const reviewerClient = input.reviewerClient ?? createAiSvcRedteamReviewerClient({ tenantId: input.tenantId });
  let verdict: RedteamReviewVerdict;
  try {
    verdict = await runRedteamReviewPipeline({
      studioInput,
      targetObjective: input.lesson.objective,
      gradeTarget: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      ageBand: ageBandFor(input.targetGrade),
      accommodationTokens: input.requiredAccommodations,
      locale: input.locale,
      generatorModelId: input.generatorModelId,
      generatorModelFamily: input.generatorModelFamily,
      reviewerClient,
      expectedAnswerKey: review.expected,
      allowBridgeSameFamily: true,
    });
  } catch (error) {
    // Independence violations throw before any review: no verdict exists.
    throw new Error(`redteam_review_refused: ${error instanceof Error ? error.message : String(error)}`);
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
  return verdict;
}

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
  | { ok: true; envelope: LessonEnvelope }
  | { ok: false; envelope: LessonEnvelope | null; failedGates: string[] };

export async function gateServedShellLesson(db: any, input: ServedLessonGateInput): Promise<ServedLessonGateResult> {
  const generatorModelFamily = input.contentModel
    ? (reviewerFamilyOf(input.contentModel, null) ?? "unknown")
    : HUMAN_AUTHORED_GENERATOR_FAMILY;
  const reviewEnvelope: EnvelopeReviewAgent = async () => {
    if (input.certificationId) {
      const recorded = await certifiedVariantVerdict(db, input.certificationId);
      if (recorded) return recorded;
    }
    const verdict = await resolveServedLessonVerdict(db, {
      tenantId: input.tenantId,
      lesson: input.lesson,
      targetGrade: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      locale: input.locale,
      requiredAccommodations: input.requiredAccommodations,
      generatorModelId: input.contentModel ?? HUMAN_AUTHORED_GENERATOR_FAMILY,
      generatorModelFamily,
      reviewerClient: input.reviewerClient,
    });
    return {
      verdictId: verdict.verdictId,
      reviewerModelId: verdict.reviewerModelId,
      reviewerModelFamily: verdict.reviewerModelFamily,
      generatorModelFamily: verdict.generatorModelFamily,
      passed: verdict.outcome === "passed",
      ...(verdict.bridgeSameFamilyOverride ? { bridgeSameFamilyOverride: true } : {}),
    };
  };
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
      extraChecks: [participationGateCheck(input.lesson, {
          reducedChoices: input.renderProfile?.reducedChoices === true,
          aacFirst: aacFirstLearner(input),
        })],
    });
    return result.ok
      ? { ok: true, envelope: result.envelope }
      : { ok: false, envelope: result.envelope, failedGates: result.failedGates };
  } catch {
    return { ok: false, envelope: null, failedGates: ["envelope_projection"] };
  }
}
