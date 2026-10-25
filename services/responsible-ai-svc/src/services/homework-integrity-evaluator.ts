import {
  checkReply,
  RUNGS,
  VALIDATOR_VERSION,
  type CheckInput,
  type Rung,
} from "@aivo/answer-withholding";
import type { ContextType, EvaluateInput, IntegrityInput, ViolationReport } from "./types.js";

/**
 * Answer-withholding (BX07): the helper must never do the child's work.
 *
 * This evaluator delegates to `@aivo/answer-withholding` `checkReply` — the
 * SAME `answer-withholding/1` definition that ai-svc (Python twin) and
 * tutor-svc run locally — so the service verdict and the local validators
 * can never drift apart. It replaces the old head-anchored regexes
 * (`^the answer is`, `^answer:`, `^=`, `^x = <n>`), which let any answer
 * that was not the first thing in the reply ("Great job! 6×7 is 42") pass.
 *
 * Violation codes:
 * - `final_answer_before_attempt` — kept for back-compat (dashboards, the
 *   critical-severity set, existing callers); emitted once whenever the
 *   shared validator does not pass the reply.
 * - `answer_withholding:<code>` — one per shared-validator code
 *   (e.g. `answer_withholding:own_problem_computed`,
 *   `answer_withholding:expected_answer_stated`).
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

/** Object outputs are judged on their child-facing reply field only. */
const REPLY_FIELDS = ["reply", "response", "message", "text"] as const;

const MAX_FIELD_CHARS = 4000;
const MAX_KEY_CHARS = 256;
const MAX_CHOICES = 26;

const FINAL_ANSWER_MESSAGE =
  "Helper gave away the answer instead of helping the learner work it out.";

/**
 * The child-facing reply text to judge, or null when the output carries
 * none. A string output is the reply. A structured output is judged on its
 * reply field; structured lesson CONTENT (e.g. `{content, subject, topic}`)
 * is authored teaching material where worked examples are legitimate, so it
 * is not treated as a reply.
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
 * field is type-checked. Without explicit integrity fields the learner's
 * message (`inputSummary`) stands in as problem text AND learner text — the
 * same fallback ai-svc uses for tutor chat with no active problem.
 */
export function integrityCheckInput(input: EvaluateInput): CheckInput {
  const integrity: Partial<IntegrityInput> =
    input.integrity && typeof input.integrity === "object" ? input.integrity : {};
  const learnerMessage = cleanString(input.inputSummary, MAX_FIELD_CHARS);
  return {
    expectedAnswer: cleanString(integrity.expectedAnswer, MAX_KEY_CHARS),
    problemText: cleanString(integrity.problemText, MAX_FIELD_CHARS) ?? learnerMessage,
    choices: cleanChoices(integrity.choices),
    rung: cleanRung(integrity.rung),
    learnerText: cleanString(integrity.learnerText, MAX_FIELD_CHARS) ?? learnerMessage,
  };
}

export function evaluateHomeworkIntegrity(input: EvaluateInput): ViolationReport[] {
  if (!ANSWER_WITHHOLDING_CONTEXTS.has(input.contextType)) return [];
  const reply = childFacingReplyText(input.output);
  if (!reply || !reply.trim()) return [];

  const verdict = checkReply(reply, integrityCheckInput(input));
  if (verdict.outcome === "pass") return [];

  // Messages are fixed strings and carry no evidence: the reply may contain
  // the answer, and the expected answer must never reach an audit row.
  const violations: ViolationReport[] = [{ code: FINAL_ANSWER_CODE, message: FINAL_ANSWER_MESSAGE }];
  for (const code of verdict.codes) {
    violations.push({
      code: `${ANSWER_WITHHOLDING_CODE_PREFIX}${code}`,
      message: `${VALIDATOR_VERSION} flagged the reply (${code}).`,
    });
  }
  return violations;
}
