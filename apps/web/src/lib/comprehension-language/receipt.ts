/**
 * Reads the server's task-support@v1 evidence receipt (`taskEvidence` on the
 * answer response). The client never derives correctness: it classifies what
 * the server sent — or that nothing landed — into a truthful UI state.
 */
import { taskEvidenceReceiptSchema, type TaskEvidenceReceipt } from "@aivo/lesson-shell/client";
import { isAnswerNotSent } from "../lesson-shell/answerOutcome";
import type { TaskRef } from "./contract";

export type { TaskEvidenceReceipt };

export type TaskOutcome =
  | { kind: "not_sent" }
  /** Sent (or queued) but no verdict yet — offline / awaiting the server. Not a result. */
  | { kind: "pending_sync" }
  /** The server refused an old binding; the shell re-read the session. */
  | { kind: "stale_binding" }
  | { kind: "error" }
  /** The server stored the work but returned no receipt (e.g. a runtime with no task-support scorer). */
  | { kind: "recorded" }
  | { kind: "receipt"; receipt: TaskEvidenceReceipt; feedback: string | null };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function classifyTaskOutcome(result: unknown, ref?: TaskRef): TaskOutcome {
  if (result === undefined) return { kind: "not_sent" };
  if (isAnswerNotSent(result)) return result.reason === "stale_task_binding" ? { kind: "stale_binding" } : { kind: "not_sent" };
  if (result === null) return { kind: "pending_sync" };
  if (!isObj(result)) return { kind: "error" };
  const parsed = taskEvidenceReceiptSchema.safeParse(result.taskEvidence);
  if (!parsed.success) return { kind: "recorded" };
  const receipt = parsed.data;
  if (ref && (receipt.itemKey !== ref.itemKey || receipt.itemVersion !== ref.itemVersion)) return { kind: "stale_binding" };
  const feedback = typeof result.feedback === "string" && result.feedback.trim() ? result.feedback : null;
  return { kind: "receipt", receipt, feedback };
}

/** Rows a learner sees: assessed dimensions only (not_assessed is noise to a learner). */
export function learnerDimensions(receipt: TaskEvidenceReceipt): TaskEvidenceReceipt["dimensions"] {
  return receipt.dimensions.filter((d) => d.status !== "not_assessed");
}
