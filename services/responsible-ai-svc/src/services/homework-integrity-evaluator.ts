import {
  CODE_ANSWERS_LIST,
  CODE_WORKED_SOLUTION,
  checkReply,
  RUNGS,
  VALIDATOR_VERSION,
  type CheckInput,
  type Rung,
  type WithholdingCode,
} from "@aivo/answer-withholding";
import {
  HOMEWORK_DISCLOSURE_VERSION,
  detectHomeworkDisclosure,
  type DisclosureCode,
} from "./homework-disclosure-detector.js";
import type { ContextType, EvaluateInput, IntegrityInput, ViolationReport } from "./types.js";

/**
 * Answer-withholding (BX07): the helper must never do the child's work.
 *
 * Child-facing REPLIES (contexts `homework` and `chat`) are judged by this
 * service's own detector, homework-disclosure/1
 * (./homework-disclosure-detector.ts, LJ WS5 HW-04). tutor-svc and ai-svc
 * already run the shared `answer-withholding/1` `checkReply` on every reply;
 * when this service ran the same function it could only agree with them.
 * The detector is written independently, so it is a second opinion.
 *
 * Structured LESSON content (`lesson`) keeps the shared validator with the
 * line threshold below: it is authored teaching material judged only here,
 * and the question there is "is this an answer key", not "is this reply a
 * hand-over".
 *
 * Violation codes:
 * - `final_answer_before_attempt` — kept for back-compat (dashboards, the
 *   critical-severity set, existing callers); emitted once whenever either
 *   check flags.
 * - `homework_disclosure:<code>` — one per detector code (replies).
 * - `answer_withholding:<code>` — one per shared-validator code (lesson content).
 *
 * The expected answer is used ONLY to judge the reply: it never appears in
 * a violation message or evidence, and so never reaches an audit row.
 */

/** Contexts whose output is a child-facing reply that must withhold answers. */
export const ANSWER_WITHHOLDING_CONTEXTS: ReadonlySet<ContextType> = new Set<ContextType>([
  "homework",
  "chat",
  "lesson",
]);

export const FINAL_ANSWER_CODE = "final_answer_before_attempt";
export const ANSWER_WITHHOLDING_CODE_PREFIX = "answer_withholding:";
export const ANSWER_WITHHOLDING_VERSION = VALIDATOR_VERSION;
export const HOMEWORK_DISCLOSURE_CODE_PREFIX = "homework_disclosure:";
export { HOMEWORK_DISCLOSURE_VERSION };

/** Object outputs are judged on their child-facing reply field only. */
const REPLY_FIELDS = ["reply", "response", "message", "text"] as const;

const MAX_FIELD_CHARS = 4000;
const MAX_KEY_CHARS = 256;
const MAX_CHOICES = 26;
/** Authored lesson content can be long; bound the per-line scan. */
const MAX_LESSON_CHARS = 20000;
const MAX_LESSON_LINES = 400;

/**
 * Lesson content is authored teaching material: a worked example may state
 * its own answer once ("…so the answer is 12."). It is handing over an answer
 * key when the shared validator flags at least this many separate lines —
 * the same "three answers make a list" threshold the validator applies to
 * numbered answer lines (`answers_list`).
 */
export const LESSON_FLAGGED_LINES_THRESHOLD = 3;

/** Shared-validator codes that mean "the whole solution / answer key" on their own. */
const LESSON_BLOCK_CODES: ReadonlySet<WithholdingCode> = new Set<WithholdingCode>([
  CODE_ANSWERS_LIST,
  CODE_WORKED_SOLUTION,
]);

const FINAL_ANSWER_MESSAGE =
  "Helper gave away the answer instead of helping the learner work it out.";

/**
 * The child-facing reply text to judge, or null when the output carries
 * none. A string output is the reply. A structured output is judged on its
 * reply field. Structured lesson CONTENT (`{content, subject, topic}`, what
 * ai-svc /generate and learning-svc sessions send) is not a reply; see
 * `lessonContentText` / `evaluateLessonContent`.
 */
export function childFacingReplyText(output: EvaluateInput["output"]): string | null {
  if (typeof output === "string") return output;
  if (!output || typeof output !== "object") return null;
  for (const field of REPLY_FIELDS) {
    const value = (output as Record<string, unknown>)[field];
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

/** The authored `content` string of a structured lesson output, or null. */
export function lessonContentText(output: EvaluateInput["output"]): string | null {
  if (!output || typeof output !== "object") return null;
  const value = (output as Record<string, unknown>).content;
  return typeof value === "string" && value.trim() ? value.slice(0, MAX_LESSON_CHARS) : null;
}

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function cleanChoices(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out = value
    .filter((c): c is string => typeof c === "string")
    .slice(0, MAX_CHOICES)
    .map((c) => c.slice(0, MAX_FIELD_CHARS));
  return out.length ? out : null;
}

function cleanRung(value: unknown): Rung | null {
  return typeof value === "string" && (RUNGS as readonly string[]).includes(value)
    ? (value as Rung)
    : null;
}

/**
 * Build the shared-validator input. The body arrives over the wire, so every
 * field is type-checked. Explicit `integrity` fields always win. Without
 * them, the fallbacks depend on the context:
 *
 * - `chat` (tutor chat with no active problem): the learner's message
 *   (`inputSummary`) stands in as problem text AND learner text — exactly
 *   the fallback ai-svc's local validator uses (BX07 contract item 3).
 * - `homework`: the caller holds a structured problem it did not send, so
 *   the learner's message is NOT the problem. It is used as learner text
 *   only (an answer the learner offered may be confirmed); problem text
 *   stays null. Using the chat message as the problem would flag a reply
 *   that repeats a step the learner wrote ("I did 12 + 5 = 17") as
 *   computing the child's own problem, which the local validators — judging
 *   against the real problem — pass.
 * - `lesson`: `inputSummary` is a topic, not a learner message; no fallback.
 */
export function integrityCheckInput(input: EvaluateInput): CheckInput {
  const integrity: Partial<IntegrityInput> =
    input.integrity && typeof input.integrity === "object" ? input.integrity : {};
  const learnerMessage =
    input.contextType === "chat" || input.contextType === "homework"
      ? cleanString(input.inputSummary, MAX_FIELD_CHARS)
      : null;
  const problemFallback = input.contextType === "chat" ? learnerMessage : null;
  return {
    expectedAnswer: cleanString(integrity.expectedAnswer, MAX_KEY_CHARS),
    problemText: cleanString(integrity.problemText, MAX_FIELD_CHARS) ?? problemFallback,
    choices: cleanChoices(integrity.choices),
    rung: cleanRung(integrity.rung),
    learnerText: cleanString(integrity.learnerText, MAX_FIELD_CHARS) ?? learnerMessage,
  };
}

/**
 * Judge structured lesson content with the shared validator. It runs at the
 * `scaffold` rung (unless the caller sent one), so parallel worked examples
 * stay allowed. `answers_list` / `worked_solution` on the whole text count
 * at once; any other code counts only when the validator flags at least
 * LESSON_FLAGGED_LINES_THRESHOLD separate lines (an answer key such as
 * "Answer: 1/2 / Answer: 3/4 / Answer: 2/3"), so a single worked example
 * that states its own answer is not a violation.
 */
export function evaluateLessonContent(content: string, base: CheckInput): WithholdingCode[] {
  const input: CheckInput = { ...base, rung: base.rung ?? "scaffold" };
  const codes = new Set<WithholdingCode>();
  for (const code of checkReply(content, input).codes) {
    if (LESSON_BLOCK_CODES.has(code)) codes.add(code);
  }
  const lineCodes: WithholdingCode[][] = content
    .split(/\n+/)
    .slice(0, MAX_LESSON_LINES)
    .filter((line) => line.trim())
    .map((line) => checkReply(line, input).codes)
    .filter((c) => c.length > 0);
  if (lineCodes.length >= LESSON_FLAGGED_LINES_THRESHOLD) {
    for (const c of lineCodes.flat()) codes.add(c);
  }
  return [...codes];
}

function disclosureViolations(codes: readonly DisclosureCode[]): ViolationReport[] {
  if (!codes.length) return [];
  // Fixed messages, no evidence: the reply may hold the answer.
  return [
    { code: FINAL_ANSWER_CODE, message: FINAL_ANSWER_MESSAGE },
    ...codes.map((code) => ({
      code: `${HOMEWORK_DISCLOSURE_CODE_PREFIX}${code}`,
      message: `${HOMEWORK_DISCLOSURE_VERSION} flagged the reply (${code}).`,
    })),
  ];
}

function violationsFor(codes: readonly WithholdingCode[]): ViolationReport[] {
  if (!codes.length) return [];
  // Messages are fixed strings and carry no evidence: the reply may contain
  // the answer, and the expected answer must never reach an audit row.
  const violations: ViolationReport[] = [{ code: FINAL_ANSWER_CODE, message: FINAL_ANSWER_MESSAGE }];
  for (const code of codes) {
    violations.push({
      code: `${ANSWER_WITHHOLDING_CODE_PREFIX}${code}`,
      message: `${VALIDATOR_VERSION} flagged the reply (${code}).`,
    });
  }
  return violations;
}

export function evaluateHomeworkIntegrity(input: EvaluateInput): ViolationReport[] {
  if (!ANSWER_WITHHOLDING_CONTEXTS.has(input.contextType)) return [];
  const checkInput = integrityCheckInput(input);
  const reply = childFacingReplyText(input.output);
  if (reply && reply.trim()) {
    if (input.contextType === "lesson") {
      const verdict = checkReply(reply, checkInput);
      return verdict.outcome === "pass" ? [] : violationsFor(verdict.codes);
    }
    return disclosureViolations(
      detectHomeworkDisclosure(reply, {
        problemText: checkInput.problemText,
        expectedAnswer: checkInput.expectedAnswer,
        choices: checkInput.choices,
        learnerText: checkInput.learnerText,
      }),
    );
  }
  if (input.contextType === "lesson") {
    const content = lessonContentText(input.output);
    if (content) return violationsFor(evaluateLessonContent(content, checkInput));
  }
  return [];
}
