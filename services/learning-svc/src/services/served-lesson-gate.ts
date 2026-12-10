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
 * is cached (`redteam_review_verdicts`). A cached verdict is reused only for
 * the review basis it was decided against (rubric, reviewer model and
 * instructions, objective, grade, delivery level, accommodations), and a
 * rejection whose only reasons are low-confidence passes is reviewed again
 * after a bounded wait; an explicit rejection stays final for that content
 * and basis. A missing, rejected, unverifiable or same-family verdict fails
 * the gate, and the caller refuses to serve. The LS4 participation gate
 * (>= 40% production steps) is stamped with the rest.
 */
import { and, eq } from "drizzle-orm";
import { servedReviewAgeBand } from "./learner-audience.js";
import type { Lesson } from "@aivo/lesson-shell";
import { OBJECTIVE_DRIFT_REASON } from "@aivo/aivo-intelligence-contracts";
import { graphSkillIdsMatchSkill, skillCodeMatchesSkill, type LessonInstructionContract } from "@aivo/pedagogy";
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
  computeRedteamReviewBasis,
  isLowConfidenceOnlyRejection,
  RedteamVerdictSecretError,
  ReviewerIndependenceError,
  runRedteamReviewPipeline,
  verifyRedteamVerdict,
  type RedteamAnswerKeyExpectation,
  type RedteamReviewVerdict,
  type RedteamReviewerModelClient,
  type ReviewerCurriculumContext,
} from "./redteam-review-agent.js";
import { conceptFamiliesIn, objectiveDriftOf } from "./objective-alignment-gate.js";
export { objectiveDriftOf } from "./objective-alignment-gate.js";
import { authoredLegacyAdvisoryOf, participationGateCheck, studioParticipationCheck } from "./participation-gate.js";
import { createAiSvcRedteamReviewerClient, reviewerFamilyOf } from "./redteam-reviewer-client.js";
import { learningRouteLog } from "../lib/route-log.js";
import { recordEnvelopeGateMeasured } from "../lib/metrics.js";

const UNIFIED_ENVELOPE_GATES_ENV = "AIVO_UNIFIED_ENVELOPE_GATES";
const REDTEAM_REVIEW_TIMEOUT_ENV = "AIVO_REDTEAM_REVIEW_TIMEOUT_MS";
const DEFAULT_SERVED_REDTEAM_REVIEW_TIMEOUT_MS = 45_000;
const MIN_REDTEAM_REVIEW_TIMEOUT_MS = 1_000;
const MAX_REDTEAM_REVIEW_TIMEOUT_MS = 120_000;
const HUMAN_AUTHORED_GENERATOR_FAMILY = "human_authored";
const UNSURE_VERDICT_TTL_ENV = "AIVO_REDTEAM_UNSURE_VERDICT_TTL_MS";
const DEFAULT_UNSURE_VERDICT_TTL_MS = 6 * 60 * 60 * 1000;
const MIN_UNSURE_VERDICT_TTL_MS = 60 * 1000;
const MAX_UNSURE_VERDICT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * How long a rejection that rests only on low-confidence reviewer passes is
 * kept before the same content may be reviewed again. Bounded so a typo can
 * neither hammer the reviewer nor make such a rejection permanent. An
 * explicit rejection never expires.
 */
export function unsureVerdictTtlMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[UNSURE_VERDICT_TTL_ENV]?.trim();
  if (!raw) return DEFAULT_UNSURE_VERDICT_TTL_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < MIN_UNSURE_VERDICT_TTL_MS || parsed > MAX_UNSURE_VERDICT_TTL_MS) {
    return DEFAULT_UNSURE_VERDICT_TTL_MS;
  }
  return parsed;
}

/**
 * Trusted facts about this projection, given to the reviewer as review
 * context. Each line describes what a field of the reviewed lesson holds for
 * a lesson-shell serve (see shellLessonForRedteamReview). Without them a
 * reviewer reads an empty `feedback` or `access` slot as a missing feature
 * and a transfer task that reappears as the check step as a repeat.
 */
export const SHELL_SERVE_SURFACE_NOTES: readonly string[] = Object.freeze([
  "This lesson is served by the AIVO lesson shell, one step per screen.",
  "materials holds what the learner reads on the step, including the text a screen reader announces for a picture, bar model or number line.",
  "tool is the nearest review category for the step's interaction: mark = choose from the options; order = arrange the tiles; sketch = draw; compose = say or write; observe = any other screen, including an explanation screen and an on-screen activity that has no options.",
  "hint is the first hint the step carries, shown after a wrong answer or on request. It can be empty.",
  "feedback is empty on every step: the shell shows feedback only after the learner answers, and it is not part of this review.",
  "transfer, where present, is the lesson's independent check task: the fresh application of the skill. The same task is also the prompt of another step in this lesson. That is one task, not a repeated one.",
  "access lists the access routes carried by the step's own content. It can be empty; settings the shell applies to every lesson are not listed.",
]);

/**
 * The part of a served review that ended without a verdict. Staging 1265: the
 * refusal said `review_not_completed` and nothing else, so whether the signing
 * secret was missing, the reviewer was refused on independence or the verdict
 * table could not be read was visible only in pod logs.
 */
export type ServedReviewStage =
  | "certified_verdict_read"
  | "review_input"
  | "verdict_cache_read"
  | "review"
  | "verdict_cache_write";

class ServedReviewStageError extends Error {
  readonly stage: ServedReviewStage;
  constructor(stage: ServedReviewStage, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    // "redteam_review_refused" is the wording operators already search logs for.
    super(`${stage === "review" ? "redteam_review_refused" : `redteam_${stage}_failed`}: ${detail}`, { cause });
    this.name = "ServedReviewStageError";
    this.stage = stage;
  }
}

async function atReviewStage<T>(stage: ServedReviewStage, work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ServedReviewStageError) throw error;
    throw new ServedReviewStageError(stage, error);
  }
}

const SQLSTATE_RE = /^[0-9A-Z]{5}$/;
const ERROR_NAME_RE = /^[A-Za-z][A-Za-z0-9]{0,31}$/;

function causeChain(error: unknown): unknown[] {
  const chain: unknown[] = [];
  for (let current = error; current !== undefined && current !== null && chain.length < 6; ) {
    chain.push(current);
    current = (current as { cause?: unknown }).cause;
  }
  return chain;
}

/**
 * Why a served review ended without a verdict, as one safe code for the
 * refusal body and the trace. It names the class of the failure only: never
 * the error's message, which can carry model ids, SQL or lesson text.
 *
 *   review_error:verdict_secret_missing       AIVO_REDTEAM_VERDICT_SECRET is not set
 *   review_error:independence:<code>          refused before any review (e.g. same_model_family)
 *   review_error:verdict_cache_read[:<state>] the verdict table could not be read (SQLSTATE when known)
 *   review_error:verdict_cache_write[:<state>] the verdict could not be stored
 *   review_error:certified_verdict_read[:<state>] the certification row could not be read
 *   review_error:review_input:<ErrorName>     the lesson could not be shaped for review
 *   review_error:internal:<ErrorName>         anything else
 */
export function servedReviewErrorCode(error: unknown): string {
  const chain = causeChain(error);
  if (chain.some((e) => e instanceof RedteamVerdictSecretError)) return "review_error:verdict_secret_missing";
  const independence = chain.find((e): e is ReviewerIndependenceError => e instanceof ReviewerIndependenceError);
  if (independence) return `review_error:independence:${independence.code}`;
  const stage = chain.find((e): e is ServedReviewStageError => e instanceof ServedReviewStageError)?.stage ?? null;
  if (stage === "verdict_cache_read" || stage === "verdict_cache_write" || stage === "certified_verdict_read") {
    const sqlstate = chain
      .map((e) => (e as { code?: unknown }).code)
      .find((code): code is string => typeof code === "string" && SQLSTATE_RE.test(code));
    return `review_error:${stage}${sqlstate ? `:${sqlstate}` : ""}`;
  }
  const root = [...chain].reverse().find((e) => !(e instanceof ServedReviewStageError));
  const name = (root as { name?: unknown } | undefined)?.name;
  return `review_error:${stage === "review_input" ? "review_input" : "internal"}:${
    typeof name === "string" && ERROR_NAME_RE.test(name) ? name : "Error"
  }`;
}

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

/**
 * Audit V3: with the unified gates off (production), the Lesson Shell runs the
 * same gate measure-only when this flag is on. The review runs in the
 * background after the serve decision, so it never blocks or slows a serve:
 * the verdict is cached per content digest and the outcome is logged.
 */
export function lessonShellEnvelopeGateMeasured(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "on"].includes((env.AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE ?? "").trim().toLowerCase());
}

const DEFAULT_MEASURED_GATE_MAX_IN_FLIGHT = 2;

/** Background measured reviews allowed at once per process (AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT, 1-16). */
export function measuredGateMaxInFlight(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number.parseInt(env.AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT?.trim() ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 16 ? parsed : DEFAULT_MEASURED_GATE_MAX_IN_FLIGHT;
}

let measuredShellGatesInFlight = 0;

export interface MeasuredShellGateHandle {
  /** False when the per-process cap was reached and this serve was not measured. */
  scheduled: boolean;
  /** Resolves with the gate result (null when skipped or the run threw). */
  done: Promise<ServedLessonGateResult | null>;
}

/**
 * Run the Lesson Shell gate measure-only, in the background. Never throws,
 * never blocks the caller, and ignores the request's abort signal (the serve
 * it measures has already been decided). Skips, and says so in the log, when
 * the in-flight cap is reached.
 */
export function scheduleMeasuredShellGate(
  db: any,
  input: ServedLessonGateInput,
  env: NodeJS.ProcessEnv = process.env,
): MeasuredShellGateHandle {
  const max = measuredGateMaxInFlight(env);
  if (measuredShellGatesInFlight >= max) {
    learningRouteLog.logger.info(
      { event: "lesson_shell_envelope_gate_measured", outcome: "skipped_busy", requestId: input.requestId ?? null, inFlight: measuredShellGatesInFlight, max },
      "lesson-shell measured gate skipped: in-flight cap reached",
    );
    recordEnvelopeGateMeasured({ path: "lesson_shell", outcome: "skipped_busy" });
    return { scheduled: false, done: Promise.resolve(null) };
  }
  measuredShellGatesInFlight += 1;
  const { signal: _ignored, ...unsignalled } = input;
  const done = new Promise<ServedLessonGateResult | null>((resolve) => {
    setImmediate(() => {
      gateServedShellLesson(db, unsignalled)
        .then(
          (result) => {
            learningRouteLog.logger.info(
              {
                event: "lesson_shell_envelope_gate_measured",
                outcome: result.ok ? "passed" : "failed",
                requestId: input.requestId ?? null,
                contentSource: input.contentSource ?? null,
                failedGates: result.ok ? [] : result.failedGates,
                gateTelemetry: result.telemetry ?? null,
              },
              result.ok ? "lesson-shell measured gate passed" : "lesson-shell measured gate failed (measure-only; served)",
            );
            recordEnvelopeGateMeasured({ path: "lesson_shell", outcome: result.ok ? "passed" : "failed", failedGates: result.ok ? [] : result.failedGates });
            return result;
          },
          (error: unknown) => {
            learningRouteLog.logger.warn(
              { event: "lesson_shell_envelope_gate_measured", outcome: "error", requestId: input.requestId ?? null, reviewErrorCode: servedReviewErrorCode(error) },
              "lesson-shell measured gate threw (measure-only; served)",
            );
            recordEnvelopeGateMeasured({ path: "lesson_shell", outcome: "error" });
            return null;
          },
        )
        .then((result) => {
          // Free the slot before anyone waiting on `done` resumes.
          measuredShellGatesInFlight -= 1;
          resolve(result);
        });
    });
  });
  return { scheduled: true, done };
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
 * The words a learner who cannot see a step's picture is given for it. These
 * are the text equivalents both clients already render (web StepVisualView
 * aria-labels `a11y.visualBars` and `visual.numberLineAria`, the scene
 * figcaption, and the passage and sentence text itself), so the reviewer
 * judges accuracy and accessibility on what is served, not on a bare label.
 */
function shellVisualTextEquivalents(step: Lesson["steps"][number]): string[] {
  const out: string[] = [];
  const visual = step.visual;
  if (!visual) return out;
  if (visual.type === "passage") {
    for (const sentence of visual.sentences) {
      if (sentence.trim()) out.push(sentence.trim());
    }
  } else if (visual.type === "bars") {
    for (const bar of visual.bars) {
      const label = bar.label.trim();
      out.push(`Bar${label ? ` ${label}` : ""}: ${bar.fill} of ${bar.den} parts shaded.`);
    }
    const line = visual.numberline;
    if (line) {
      out.push(
        `Number line from ${line.fromLabel} to ${line.toLabel}, showing ${line.points.map((p) => p.label).join(", ")}.`,
      );
    }
  } else if (visual.type === "sentence") {
    const sentence = visual.words.join(" ").trim();
    if (sentence) out.push(sentence);
  } else if (visual.type === "scene") {
    if (visual.caption.trim()) out.push(`Picture: ${visual.caption.trim()}`);
  }
  return out;
}

/**
 * The access route this step really has, from its own data: a picture that is
 * described in words, a shorter wording of the prompt, a smaller choice set.
 * Nothing is promised that the step does not carry. `anotherWay` and the later
 * hints are left out on purpose: they are shown after a struggle and can state
 * the answer, and `access` is not stripped for the independent solve.
 */
function shellStepAccessRoute(step: Lesson["steps"][number]): string {
  const parts: string[] = [];
  const visual = step.visual;
  if (visual && (visual.type === "bars" || visual.type === "scene")) {
    parts.push("The picture is described in words for screen readers.");
  }
  const simple = step.simplePrompt?.trim();
  if (simple && simple !== step.prompt.trim()) parts.push(`Shorter wording: ${simple}`);
  if (Array.isArray(step.reduced) && step.reduced.length > 0 && step.reduced.length < (step.choices?.length ?? 0)) {
    parts.push("Fewer choices can be shown.");
  }
  if (step.mouthCue) parts.push(`How to make the sound "${step.mouthCue.sound}": ${step.mouthCue.tip}`);
  return parts.join(" ");
}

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
  materials.push(...shellVisualTextEquivalents(step));
  for (const entry of step.vocab ?? []) {
    if (typeof entry === "string" && entry.trim()) materials.push(`Word to know: ${entry.trim()}`);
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
export function shellLessonForRedteamReview(lesson: Lesson): {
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
      access: shellStepAccessRoute(step),
    });
  }
  return {
    lesson: { schemaVersion: "aivo.lesson.v1", title: lesson.title, steps },
    expected: { stepAnswers, orderSequences },
    maxChoices,
  };
}

export interface ServedLessonReviewInput {
  tenantId: string;
  /** Consent-only transport reference for hosted test-bridge permission checks (never placed in prompts). */
  learnerId?: string;
  lesson: Lesson;
  /** Audit V1/V2: the contract objective and curriculum context; absent → the lesson's own objective, no context. */
  objectiveContext?: ServedObjectiveContext | null;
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
  /** The signed verdict's id, for looking the review up in logs. Null when no review ran. */
  verdictId: string | null;
  /** Why the review ended without a verdict (see servedReviewErrorCode). Null when it returned one. */
  reviewErrorCode: string | null;
  /**
   * Audit V1: true when the generated lesson names an objective whose concept
   * differs from the contract objective; false when checked and consistent;
   * null when not checked (no contract objective, authored content, or no
   * recognised concept on either side). Optional: older readers ignore it.
   */
  objectiveDrift?: boolean | null;
  /**
   * With `objectiveDrift: true`: the concept families read on each side, as
   * family keys only. Null otherwise. Optional: older readers ignore it.
   */
  objectiveDriftFamilies?: {
    contractFamilies: string[];
    lessonFamilies: string[];
    /** The lesson's role toward the class objective; null when no class or home source is in play. */
    lessonRole?: "target" | "bridge" | "practice" | null;
  } | null;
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
  studioAudience?: string;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  requiredAccommodations: readonly string[];
  generatorModelId: string;
  generatorModelFamily: string;
  reviewerClient?: RedteamReviewerModelClient;
  /** Trusted serving-surface facts for the reviewer context. */
  surfaceNotes?: readonly string[];
  /** Audit V2: role, class objective and teacher method lines. */
  curriculumContext?: ReviewerCurriculumContext | null;
  signal?: AbortSignal;
  requestId?: string;
}

interface ResolvedVerdictWithMeta {
  verdict: RedteamReviewVerdict;
  cacheHit: boolean;
  lessonDigest: string;
}

/**
 * The signed WS9 verdict for reviewed content: the cached one when it was
 * decided against this review basis and has not expired, else a fresh review
 * (cached unless the reviewer was unavailable).
 */
async function resolveVerdictWithMeta(db: any, input: VerdictRequest): Promise<ResolvedVerdictWithMeta> {
  const lessonDigest = computeLessonDigest(input.studioInput.lesson);
  const reviewerClient =
    input.reviewerClient ??
    createAiSvcRedteamReviewerClient({
      tenantId: input.tenantId,
      ...(input.learnerId ? { learnerId: input.learnerId } : {}),
    });
  const ageBand = servedReviewAgeBand(input.targetGrade, input.studioAudience);
  const reviewBasis = computeRedteamReviewBasis({
    reviewerModelId: reviewerClient.modelId,
    reviewerRevision: reviewerClient.revision,
    reviewerPromptVersion: reviewerClient.promptVersion,
    gradeTarget: input.targetGrade,
    deliveryLevel: input.deliveryLevel,
    ageBand,
    locale: input.locale,
    accommodationTokens: input.requiredAccommodations,
    surfaceNotes: input.surfaceNotes,
    curriculumContext: input.curriculumContext ?? null,
  });
  const [cached] = await atReviewStage("verdict_cache_read", () =>
    db
      .select()
      .from(redteamReviewVerdicts)
      .where(and(eq(redteamReviewVerdicts.tenantId, input.tenantId), eq(redteamReviewVerdicts.lessonDigest, lessonDigest)))
      .limit(1),
  );
  const cachedVerdict = cached?.verdict as RedteamReviewVerdict | undefined;
  const cachedExpiresAt = cached?.expiresAt ? new Date(cached.expiresAt as string | Date).getTime() : null;
  if (
    cachedVerdict &&
    // Decided against the same rubric, reviewer, instructions and review context.
    cached.reviewBasis === reviewBasis &&
    // A low-confidence-only rejection is held for a bounded time, then reviewed again.
    (cachedExpiresAt === null || cachedExpiresAt > Date.now()) &&
    verifyRedteamVerdict(cachedVerdict) &&
    // A bridge-override verdict is reusable only while the override still holds here.
    (!cachedVerdict.bridgeSameFamilyOverride || bridgeSameFamilyOverrideAllowed())
  ) {
    return { verdict: cachedVerdict, cacheHit: true, lessonDigest };
  }
  let verdict: RedteamReviewVerdict;
  try {
    verdict = await runRedteamReviewPipeline({
      studioInput: input.studioInput,
      targetObjective: input.targetObjective,
      gradeTarget: input.targetGrade,
      deliveryLevel: input.deliveryLevel,
      ageBand,
      accommodationTokens: input.requiredAccommodations,
      locale: input.locale,
      ...(input.surfaceNotes?.length ? { surfaceNotes: input.surfaceNotes } : {}),
      ...(input.curriculumContext ? { curriculumContext: input.curriculumContext } : {}),
      generatorModelId: input.generatorModelId,
      generatorModelFamily: input.generatorModelFamily,
      reviewerClient,
      timeoutMs: servedRedteamReviewTimeoutMs(),
      ...(input.signal ? { signal: input.signal } : {}),
      ...(input.expected ? { expectedAnswerKey: input.expected } : {}),
      allowBridgeSameFamily: true,
    });
  } catch (error) {
    // Independence violations throw before any review, and a missing signing
    // secret throws when the verdict is signed: either way no verdict exists.
    throw new ServedReviewStageError("review", error);
  }
  if (verdict.outcome !== "passed") {
    learningRouteLog.logger.warn(
      {
        event: "redteam_review_verdict_not_passed",
        ...(input.requestId ? { requestId: input.requestId } : {}),
        tenantId: input.tenantId,
        lessonDigest,
        verdictId: verdict.verdictId,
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
    const expiresAt = isLowConfidenceOnlyRejection(verdict) ? new Date(Date.now() + unsureVerdictTtlMs()) : null;
    const row = {
      verdictId: verdict.verdictId,
      outcome: verdict.outcome,
      reviewerModelId: verdict.reviewerModelId,
      reviewerModelFamily: verdict.reviewerModelFamily,
      generatorModelFamily: verdict.generatorModelFamily,
      verdict,
      reviewBasis,
      expiresAt,
    };
    const insert = db
      .insert(redteamReviewVerdicts)
      .values({ tenantId: input.tenantId, lessonDigest: verdict.lessonDigest, ...row });
    await atReviewStage("verdict_cache_write", () =>
      typeof cached?.verdictId === "string"
        ? // Replace exactly the row this review found unusable (other basis,
          // expired, or unverifiable). If another request replaced it first, its
          // verdict stands: first writer wins, as for a fresh row.
          insert.onConflictDoUpdate({
            target: [redteamReviewVerdicts.tenantId, redteamReviewVerdicts.lessonDigest],
            set: { ...row, createdAt: new Date() },
            setWhere: eq(redteamReviewVerdicts.verdictId, cached.verdictId),
          })
        : insert.onConflictDoNothing(),
    );
  }
  return { verdict, cacheHit: false, lessonDigest };
}

async function resolveVerdict(db: any, input: VerdictRequest): Promise<RedteamReviewVerdict> {
  return (await resolveVerdictWithMeta(db, input)).verdict;
}

/** The signed WS9 verdict for this served lesson-shell content. */
async function resolveServedLessonVerdictWithMeta(db: any, input: ServedLessonReviewInput): Promise<ResolvedVerdictWithMeta> {
  const review = await atReviewStage("review_input", () => shellLessonForRedteamReview(input.lesson));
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
    // Audit V1: judge against the objective the instruction contract binds
    // the served skill to, never only the objective the generator wrote.
    targetObjective: input.objectiveContext?.objectiveText ?? input.lesson.objective,
    ...(input.objectiveContext?.curriculumContext ? { curriculumContext: input.objectiveContext.curriculumContext } : {}),
    targetGrade: input.targetGrade,
    deliveryLevel: input.deliveryLevel,
    locale: input.locale,
    requiredAccommodations: input.requiredAccommodations,
    generatorModelId: input.generatorModelId,
    generatorModelFamily: input.generatorModelFamily,
    reviewerClient: input.reviewerClient,
    surfaceNotes: SHELL_SERVE_SURFACE_NOTES,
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
  /**
   * Audit V1/V2: the objective the instruction contract binds the served
   * skill to, and the curriculum context for the reviewer
   * (servedObjectiveContextOf). Absent → the lesson's own objective.
   */
  objectiveContext?: ServedObjectiveContext | null;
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

/**
 * Audit V1/V2: what the served lesson must be judged against. `objectiveText`
 * is the contract objective for the served skill (the class objective's
 * lesson objective for a bound target, the bridge skill's objective for a
 * bridge). `curriculumContext` carries the lesson's role toward the class
 * objective and the teacher's method lines; null when no class or home
 * source is in play, so reviews of plain skill-graph lessons are unchanged.
 */
export interface ServedObjectiveContext {
  objectiveText: string;
  curriculumContext: ReviewerCurriculumContext | null;
}

/**
 * Pick the contract objective the served skill belongs to. Null when there is
 * no contract, or the served skill is none of the contract's objectives (the
 * conformance check reports that mismatch; this gate then keeps the lesson's
 * own objective rather than judge it against an unrelated one).
 */
export function servedObjectiveContextOf(
  contract: LessonInstructionContract | null | undefined,
  served: { skillCode: string; graphSkillIds?: readonly string[] | null },
): ServedObjectiveContext | null {
  if (!contract) return null;
  // Contract sequences teach bridges first. Selection and conformance,
  // however, bind a validated target before any matching bridge alias.
  // A graph ID and a display/standard code can legitimately match both.
  const target = contract.curriculum.targetStatus === "validated" ? contract.skills.targetSkill : null;
  const boundTarget = target && (graphSkillIdsMatchSkill(served.graphSkillIds, target) || skillCodeMatchesSkill(served.skillCode, target))
    ? contract.sequence.objectives.find((o) => o.kind === "target" && o.skillId === target.id)
    : null;
  const match = boundTarget ?? contract.sequence.objectives.find((o) => {
    if (!o.skillId) return false;
    const ref = { id: o.skillId, title: o.text, gradeBand: o.gradeBand ?? "", standardCode: o.standardCode };
    return graphSkillIdsMatchSkill(served.graphSkillIds, ref) || skillCodeMatchesSkill(served.skillCode, ref);
  });
  const objectiveText = match?.text?.trim();
  if (!match || !objectiveText) return null;
  const binding = contract.curriculum.objectiveBinding ?? null;
  const classObjective = (binding?.objectiveText ?? contract.curriculum.objectiveText ?? "").trim() || null;
  const teacherMethodLines = [...(contract.curriculum.teacherConstraints ?? [])];
  const hasClassSource = binding !== null || classObjective !== null || teacherMethodLines.length > 0;
  if (!hasClassSource) return { objectiveText, curriculumContext: null };
  const lessonRole: ReviewerCurriculumContext["lessonRole"] =
    binding?.state === "unbound" ? "practice" : match.kind === "bridge" ? "bridge" : "target";
  return {
    objectiveText,
    curriculumContext: {
      lessonRole,
      classObjective: lessonRole === "target" && classObjective === objectiveText ? null : classObjective,
      teacherMethodLines,
    },
  };
}

export async function gateServedShellLesson(db: any, input: ServedLessonGateInput): Promise<ServedLessonGateResult> {
  const startedAt = Date.now();
  let lessonDigest: string | null = null;
  let verdictSource: ServedLessonGateTelemetry["verdictSource"] = "not_invoked";
  let verdictOutcome: string | null = null;
  let verdictFailureReasons: string[] = [];
  let verdictId: string | null = null;
  let reviewErrorCode: string | null = null;
  let stageTimingsMs: ServedLessonGateTelemetry["stageTimingsMs"] = null;
  // Audit V1: only generated content is checked; an authored template's
  // objective is the author's, and the conformance check owns its skill.
  const objectiveDrift: boolean | null =
    input.objectiveContext && input.contentModel ? objectiveDriftOf(input.lesson.objective, input.objectiveContext.objectiveText) : null;
  // The families behind a drift finding, so a refusal says which concepts the
  // check read on each side. Family keys only, never the objective text.
  const objectiveDriftFamilies =
    objectiveDrift === true && input.objectiveContext
      ? {
          contractFamilies: conceptFamiliesIn(input.objectiveContext.objectiveText),
          lessonFamilies: conceptFamiliesIn(input.lesson.objective),
          // Staging run 1286 (contract decimals, lesson fractions): the role
          // says whether the lesson was judged as the class objective or as
          // a bridge or practice lesson that also quotes one.
          lessonRole: input.objectiveContext.curriculumContext?.lessonRole ?? null,
        }
      : null;
  const buildTelemetry = (): ServedLessonGateTelemetry => ({
    lessonDigest,
    verdictSource,
    verdictOutcome,
    verdictFailureReasons,
    verdictId,
    reviewErrorCode,
    objectiveDrift,
    objectiveDriftFamilies,
    durationMs: Date.now() - startedAt,
    stageTimingsMs,
  });

  // A reviewed pass cannot overrule a deterministic objective mismatch.
  // Leave the remaining prepare budget for a replacement candidate, which
  // must still pass the entire gate before a session can be published.
  if (objectiveDrift === true) {
    return { ok: false, envelope: null, failedGates: [OBJECTIVE_DRIFT_REASON], telemetry: buildTelemetry() };
  }

  const generatorModelFamily = input.contentModel
    ? (reviewerFamilyOf(input.contentModel, null) ?? "unknown")
    : HUMAN_AUTHORED_GENERATOR_FAMILY;
  const resolveReviewVerdict = async (): Promise<LessonEnvelopeReviewVerdict> => {
    if (input.certificationId) {
      const certificationId = input.certificationId;
      const recorded = await atReviewStage("certified_verdict_read", () => certifiedVariantVerdict(db, certificationId));
      if (recorded) {
        verdictSource = "certified";
        verdictOutcome = recorded.passed ? "passed" : "rejected";
        verdictId = recorded.verdictId;
        return recorded;
      }
    }
    const resolved = await resolveServedLessonVerdictWithMeta(db, {
      tenantId: input.tenantId,
      ...(input.learnerId ? { learnerId: input.learnerId } : {}),
      lesson: input.lesson,
      // The class context (role, teacher lines) goes to the reviewer only for
      // generated content, which is already built per learner. The verdict
      // cache holds one row per tenant and content digest, so an authored
      // template served to classes with different teacher lines would replace
      // its verdict on every other serve; authored content is judged against
      // the contract objective alone.
      ...(input.objectiveContext
        ? { objectiveContext: input.contentModel ? input.objectiveContext : { ...input.objectiveContext, curriculumContext: null } }
        : {}),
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
    verdictId = resolved.verdict.verdictId;
    stageTimingsMs = {
      deterministic: resolved.verdict.stages.deterministic.durationMs,
      independentSolve: resolved.verdict.stages.independentSolve.durationMs,
      rubricJudge: resolved.verdict.stages.rubricJudge.durationMs,
      adversarialProbes: resolved.verdict.stages.adversarialProbes.durationMs,
    };
    return envelopeVerdictOf(resolved.verdict);
  };
  const reviewEnvelope: EnvelopeReviewAgent = async () => {
    try {
      return await resolveReviewVerdict();
    } catch (error) {
      // The runner fails the gate closed on this throw. Keep the class of the
      // failure, so the refusal says more than "the review did not complete".
      reviewErrorCode = servedReviewErrorCode(error);
      throw error;
    }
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
  studioAudience?: string;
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
        studioAudience: input.studioAudience,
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
