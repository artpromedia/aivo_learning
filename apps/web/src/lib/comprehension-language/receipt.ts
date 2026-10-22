/**
 * Reads the server's answer receipt for comprehension/language tasks. The
 * client never derives correctness: it only classifies what the server sent
 * (or that nothing landed yet) into a truthful UI state.
 */
import { isAnswerNotSent } from "../lesson-shell/answerOutcome";
import type { StageStatus, TaskIdentity, WpStageId } from "./contract";

export type DimensionStatus = "demonstrated" | "not_yet" | "uncertain" | "unscored" | "needs_review";
export type EvidenceKind = "recognition" | "reconstruction" | "combining" | "cued" | "independent" | "transfer" | "unscored";

export interface ComponentDimension {
  /** e.g. comprehension · relationship · representation · calculation ·
   *  interpretation · meaning · word_order · agreement · tense_meaning. */
  dimension: string;
  status: DimensionStatus;
  evidence: EvidenceKind;
  /** Learner-safe, server-authored message for this component. */
  message: string | null;
  /** Why it is unscored/uncertain (scorer_unavailable, ambiguous_input…). */
  reason: string | null;
}

export interface ComponentReceipt {
  task: TaskIdentity | null;
  dimensions: ComponentDimension[];
  /** One specific, learner-applied improvement (never an auto-rewrite). */
  revisionFocus: { note: string; suggestion: string | null } | null;
  stages: Array<{ id: WpStageId; status: StageStatus }> | null;
}

export type ClOutcome =
  | { kind: "not_sent" }
  | { kind: "pending_sync" }
  | { kind: "stale_plan" }
  | { kind: "error"; retriable: boolean }
  | { kind: "recorded"; reason: string | null }
  | { kind: "confirmed"; receipt: ComponentReceipt };

const STATUSES: readonly DimensionStatus[] = ["demonstrated", "not_yet", "uncertain", "unscored", "needs_review"];
const EVIDENCE: readonly EvidenceKind[] = ["recognition", "reconstruction", "combining", "cued", "independent", "transfer", "unscored"];
const STALE_CODES = new Set(["plan_version_conflict", "stale_plan", "stale_step", "step_superseded"]);
const STAGE_IDS: readonly string[] = ["understand", "show", "solve", "check"];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const optStr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export function parseComponentReceipt(v: unknown): ComponentReceipt | null {
  if (!isObj(v) || !Array.isArray(v.dimensions)) return null;
  const dimensions: ComponentDimension[] = [];
  for (const d of v.dimensions) {
    if (!isObj(d) || !optStr(d.dimension) || !STATUSES.includes(d.status as DimensionStatus)) continue;
    dimensions.push({
      dimension: d.dimension as string,
      status: d.status as DimensionStatus,
      evidence: EVIDENCE.includes(d.evidence as EvidenceKind) ? (d.evidence as EvidenceKind) : "unscored",
      message: optStr(d.message),
      reason: optStr(d.reason),
    });
  }
  const t = isObj(v.task) ? v.task : null;
  const task =
    t && optStr(t.taskId) && typeof t.itemVersion === "number" && typeof t.planRevision === "number"
      ? { taskId: t.taskId as string, itemVersion: t.itemVersion, planRevision: t.planRevision }
      : null;
  const rf = isObj(v.revisionFocus) && optStr(v.revisionFocus.note) ? { note: v.revisionFocus.note as string, suggestion: optStr(v.revisionFocus.suggestion) } : null;
  const stages = Array.isArray(v.stages)
    ? v.stages.filter((s): s is { id: WpStageId; status: StageStatus } => isObj(s) && STAGE_IDS.includes(s.id as string) && ["upcoming", "current", "done", "skipped"].includes(s.status as string))
    : null;
  return { task, dimensions, revisionFocus: rf, stages };
}

/**
 * Classify the promise result of `onRespond` (the shared answer hook):
 * AnswerNotSent → not sent; null → sent, no verdict landed (offline/pending);
 * an AnswerResponse → recorded or confirmed per its `componentResults`.
 */
export function classifyOutcome(result: unknown, expected?: TaskIdentity): ClOutcome {
  if (result === undefined || isAnswerNotSent(result)) return { kind: "not_sent" };
  if (result === null) return { kind: "pending_sync" };
  if (!isObj(result)) return { kind: "error", retriable: true };
  if (typeof result.reasonCode === "string" && STALE_CODES.has(result.reasonCode)) return { kind: "stale_plan" };
  const receipt = parseComponentReceipt(result.componentResults);
  if (receipt) {
    if (expected && receipt.task && (receipt.task.taskId !== expected.taskId || receipt.task.planRevision !== expected.planRevision)) {
      return { kind: "stale_plan" };
    }
    return { kind: "confirmed", receipt };
  }
  return { kind: "recorded", reason: optStr(result.reasonCode) };
}

export function classifyError(err: unknown): ClOutcome {
  const status = isObj(err) && typeof err.status === "number" ? err.status : null;
  if (status === 409) return { kind: "stale_plan" };
  return { kind: "error", retriable: status == null || status >= 500 || status === 408 || status === 429 };
}
