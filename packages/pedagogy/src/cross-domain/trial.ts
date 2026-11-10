/**
 * transfer-hypothesis/v1 — a learner-scoped, evidence-linked HYPOTHESIS that
 * a source-domain strategy/support helps a specific target skill.
 *
 * Lifecycle: proposed → tried → supported_provisional | inconclusive |
 * rejected → expired | superseded. Never "proven": one correct answer,
 * speed or engagement cannot establish that the strategy caused learning,
 * and the copy/status vocabulary says so.
 *
 * Only TARGET evidence moves a hypothesis: an independent target success
 * after the bridge supports it (provisionally); an independent failure is
 * counterevidence and is kept; a supported-only or exposed answer is
 * recorded as "not informative". Source evidence never updates it, and the
 * hypothesis never updates target mastery (that is the mastery owner's job
 * from the same target observation, once).
 *
 * Stored by the existing learner-scoped Main Brain finding owner
 * (`main_brain_findings`, finding_type `transfer_hypothesis`), not a new
 * store: evidence ids → `evidence_ids`, counterevidence → `conflicts`.
 */

export const TRANSFER_HYPOTHESIS_SCHEMA = "transfer-hypothesis/v1" as const;

export const TRANSFER_HYPOTHESIS_STATUSES = [
  "proposed",
  "tried",
  "supported_provisional",
  "inconclusive",
  "rejected",
  "expired",
  "superseded",
] as const;
export type TransferHypothesisStatus = (typeof TRANSFER_HYPOTHESIS_STATUSES)[number];

export type TrialTargetOutcome = "independent_success" | "independent_failure" | "supported_only" | "not_observed";

export interface TransferTrial {
  /** Deterministic: `<sessionId>:<relationId>` — one trial per served plan action. */
  trialId: string;
  sessionId: string;
  at: string;
  outcome: TrialTargetOutcome;
  /** Target observations the outcome came from (ids only). */
  targetEvidenceIds: string[];
  /** Conditions the trial ran under — applicability is bounded to these. */
  context: { targetSkillId: string; supports: string[]; responseMethod: string | null; instructionLanguage: string };
}

export interface TransferHypothesis {
  schema: typeof TRANSFER_HYPOTHESIS_SCHEMA;
  learnerScope: { tenantId: string; learnerId: string };
  relationId: string;
  relationVersion: number;
  sourceSkillId: string;
  targetSkillId: string;
  status: TransferHypothesisStatus;
  sourceEvidenceIds: string[];
  trials: TransferTrial[];
  /** Trial ids whose independent target failure counts against the hypothesis. */
  counterevidence: string[];
  supportingTrials: number;
  failedTrials: number;
  /** Plain-language limitation an adult view must show with the status. */
  limitation: string;
  updatedAt: string;
}

export interface TrialPolicy {
  /** Independent failures (that also outnumber successes) before `rejected`. */
  rejectAfterFailures: number;
  /** A hypothesis with no trial in this many days expires (history kept). */
  expireAfterDays: number;
}

export const DEFAULT_TRIAL_POLICY: TrialPolicy = { rejectAfterFailures: 2, expireAfterDays: 120 };

const LIMITATION =
  "Early, context-bound evidence from this learner's own target work. It does not show the strategy caused learning, and it applies only to similar tasks and supports.";

/** Stable dedup key for the Main Brain finding row. */
export function transferHypothesisKey(relationId: string, targetSkillId: string): string {
  return `transfer:${relationId}:${targetSkillId}`;
}

export function proposeHypothesis(input: {
  learnerScope: { tenantId: string; learnerId: string };
  relationId: string;
  relationVersion: number;
  sourceSkillId: string;
  targetSkillId: string;
  sourceEvidenceIds: string[];
  now: Date;
}): TransferHypothesis {
  return {
    schema: TRANSFER_HYPOTHESIS_SCHEMA,
    learnerScope: { ...input.learnerScope },
    relationId: input.relationId,
    relationVersion: input.relationVersion,
    sourceSkillId: input.sourceSkillId,
    targetSkillId: input.targetSkillId,
    status: "proposed",
    sourceEvidenceIds: [...input.sourceEvidenceIds].sort(),
    trials: [],
    counterevidence: [],
    supportingTrials: 0,
    failedTrials: 0,
    limitation: LIMITATION,
    updatedAt: input.now.toISOString(),
  };
}

function statusFrom(h: Pick<TransferHypothesis, "supportingTrials" | "failedTrials" | "trials">, policy: TrialPolicy): TransferHypothesisStatus {
  const { supportingTrials: ok, failedTrials: bad } = h;
  if (bad >= policy.rejectAfterFailures && bad > ok) return "rejected";
  if (ok > 0 && bad === 0) return "supported_provisional";
  if (ok > 0 || bad > 0) return "inconclusive";
  return h.trials.length > 0 ? "tried" : "proposed";
}

/**
 * Fold one target trial into the hypothesis. Idempotent on `trialId`: a
 * redelivered or replayed trial returns the hypothesis unchanged. Terminal
 * superseded/expired hypotheses are not revived by a late trial.
 */
export function recordTransferTrial(
  h: TransferHypothesis,
  trial: TransferTrial,
  now: Date,
  policy: TrialPolicy = DEFAULT_TRIAL_POLICY,
): { hypothesis: TransferHypothesis; applied: boolean } {
  if (h.trials.some((t) => t.trialId === trial.trialId)) return { hypothesis: h, applied: false };
  if (h.status === "superseded" || h.status === "expired") return { hypothesis: h, applied: false };
  if (trial.context.targetSkillId !== h.targetSkillId) throw new Error("trial target does not match the hypothesis target");
  const next: TransferHypothesis = {
    ...h,
    trials: [...h.trials, { ...trial, targetEvidenceIds: [...trial.targetEvidenceIds] }],
    counterevidence: trial.outcome === "independent_failure" ? [...h.counterevidence, trial.trialId] : [...h.counterevidence],
    supportingTrials: h.supportingTrials + (trial.outcome === "independent_success" ? 1 : 0),
    failedTrials: h.failedTrials + (trial.outcome === "independent_failure" ? 1 : 0),
    updatedAt: now.toISOString(),
  };
  next.status = statusFrom(next, policy);
  return { hypothesis: next, applied: true };
}

/** Expire a hypothesis with no recent trial (history retained). */
export function expireHypothesis(h: TransferHypothesis, now: Date, policy: TrialPolicy = DEFAULT_TRIAL_POLICY): TransferHypothesis {
  if (h.status === "superseded" || h.status === "expired") return h;
  const last = h.trials.at(-1)?.at ?? h.updatedAt;
  if (now.getTime() - new Date(last).getTime() < policy.expireAfterDays * 86_400_000) return h;
  return { ...h, status: "expired", updatedAt: now.toISOString() };
}

/**
 * Classify a target step outcome as trial evidence. Only an INDEPENDENT,
 * scored, unexposed answer on the target skill is informative.
 */
export function trialOutcomeFor(outcome: {
  result: string;
  practice?: string | null;
  attempts: number;
  hintsUsed: number;
}): TrialTargetOutcome {
  if (outcome.result === "accepted" || outcome.result === "recorded") return "not_observed";
  if (outcome.practice === "guided" || outcome.hintsUsed > 0) return "supported_only";
  if (outcome.result === "correct" && outcome.attempts <= 1) return "independent_success";
  if (outcome.result === "incorrect" || outcome.result === "support" || outcome.result === "correct") return "independent_failure";
  return "not_observed";
}
