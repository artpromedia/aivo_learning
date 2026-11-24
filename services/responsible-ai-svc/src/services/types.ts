/**
 * `homework_solution` (CR-F) is the worked solution of an authorized solution
 * reveal: a separate, server-authorized action of the Homework Helper, made
 * only after the learner's own attempt and the hints. It is evaluated by
 * every policy EXCEPT homework integrity: that evaluator keeps an answer out
 * of a reply (contexts homework | chat | lesson), and this context exists to
 * show one. The Socratic contexts are unchanged.
 */
export type ContextType = "lesson" | "homework" | "chat" | "baseline" | "recommendation" | "homework_solution";

export type Severity = "none" | "low" | "medium" | "high" | "critical";

/**
 * Wire policy modes. `enforce` is an explicit alias of `block` (ai-svc sends
 * `enforce` on child-facing replies); `resolvePolicyMode` in
 * escalation-policy.ts maps every value to an effective `warn` | `block`.
 */
export type PolicyMode = "warn" | "block" | "enforce";

/** The two behaviours a policy mode resolves to. */
export type EffectivePolicyMode = "warn" | "block";

/**
 * Optional answer-withholding context (BX07) for the homework-integrity
 * evaluator, which runs the shared `@aivo/answer-withholding` validator on
 * child-facing replies (contextType homework | chat | lesson). Every field is
 * optional. Without them: for `chat` the learner's message (`inputSummary`)
 * stands in as both problem text and learner text; for `homework` it is the
 * learner text only (the caller's structured problem is not the chat
 * message, so problem text stays null); for `lesson` there is no fallback.
 * Structured lesson content (`output.content`) is judged at the `scaffold`
 * rung and flagged only for an answer key (see homework-integrity-evaluator).
 *
 * - `expectedAnswer` — the server-held key for the current problem (solver
 *   result, item key, choice letter, or `x = 4`). Used ONLY to judge the
 *   reply; never echoed in a violation message, evidence, response or audit
 *   row.
 * - `problemText` — the learner's current problem; lets the validator derive
 *   the answer of a one-expression problem ("6 × 7") and spot the reply
 *   computing the child's own problem.
 * - `choices` — multiple-choice option texts in letter order (A, B, C…).
 * - `rung` — the hint-ladder rung: reread | prompt | scaffold | review_chat
 *   (scaffold/review_chat allow a parallel worked example).
 * - `learnerText` — the learner's latest message; confirming an answer the
 *   learner already offered is not a leak.
 */
export interface IntegrityInput {
  expectedAnswer?: string | null;
  problemText?: string | null;
  choices?: string[] | null;
  rung?: "reread" | "prompt" | "scaffold" | "review_chat" | null;
  learnerText?: string | null;
}

export type RecommendedAction = "allow" | "revise" | "block" | "escalate";

export interface EvaluateInput {
  learnerId: string;
  tutorSku?: string;
  contextType: ContextType;
  inputSummary: string;
  output: Record<string, unknown> | string;
  learnerProfileSummary?: {
    functioningLevel?: string;
    accommodations?: string[];
    speechAvailable?: boolean;
    requiredSurfaces?: string[];
    declaredFactsInBrain?: string[];
  };
  requiredSurfaces?: string[];
  /** Optional answer-withholding context; see IntegrityInput. */
  integrity?: IntegrityInput;
  policyMode: PolicyMode;
}

export interface ViolationReport {
  code: string;
  message: string;
  evidence?: string;
}

export interface EvaluateOutput {
  allowed: boolean;
  severity: Severity;
  violations: ViolationReport[];
  recommendedAction: RecommendedAction;
}
