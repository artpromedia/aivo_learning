/**
 * K3 glue shared by the web review queue and the mobile teacher home: a
 * `k_summative` queue row → the `KRubricReviewItem` the K review screens
 * render, and the K decision → the `KResult` envelope they expect (a 409
 * `review_already_decided` becomes `{ ok: false, status: 409, decidedBy }`
 * so the screen can say who checked it first instead of failing).
 */
import type { Result } from "../contracts/types";
import type { KResult, KRubricReviewItem } from "@/components/learner/kindergarten/kModel";
import { decideDomainReview, type DomainReviewKOutcome, type DomainReviewQueueItem } from "./index";

export type KReviewDecision = "confirm" | "needs_another_look";

/** HTTP status of a transport error (`ref: "AIVO-SVC-<status>"`), when it carries one. */
export function resultStatus(r: Result<unknown>): number | undefined {
  const m = /^AIVO-SVC-(\d{3})$/.exec(r.error?.ref ?? "");
  return m ? Number(m[1]) : undefined;
}

/** `Result<T>` → the K screens' `KResult<T>`. */
export function toKResult<T>(r: Result<T>): KResult<T> {
  if (r.status === "success" && r.data !== undefined) return { ok: true, data: r.data };
  const details = (r.error?.details ?? {}) as Record<string, unknown>;
  return {
    ok: false,
    status: resultStatus(r),
    error: r.error?.code,
    ...(typeof details.decidedBy === "string" ? { decidedBy: details.decidedBy } : {}),
  };
}

/** True for a queue row the K rubric screen can render (K row with a usable rubric). */
export function isKSummativeRow(row: DomainReviewQueueItem): boolean {
  return row.kind === "k_summative" && Array.isArray(row.rubric?.criteria) && row.rubric!.criteria.length > 0;
}

export function toKRubricReviewItem(row: DomainReviewQueueItem): KRubricReviewItem | null {
  if (!isKSummativeRow(row)) return null;
  return {
    responseId: row.responseId,
    learnerName: row.learnerName ?? row.learnerId,
    title: row.title ?? row.prompt ?? row.rubricVersion ?? row.stepId,
    answer: row.answer ?? "",
    ...(typeof row.touches === "number" ? { touches: row.touches } : {}),
    ...(typeof row.objects === "number" ? { objects: row.objects } : {}),
    criteria: row.rubric!.criteria.map((c) => ({
      id: c.id,
      description: c.description,
      levels: c.levels.map((l) => ({ score: l.score, label: l.label, descriptor: l.descriptor })),
    })),
  };
}

/** Post the K decision body for one row; the screen's `onDecide`. */
export async function decideKReview(
  responseId: string,
  scores: Record<string, number>,
  decision: KReviewDecision,
): Promise<KResult<DomainReviewKOutcome>> {
  const r = await decideDomainReview(responseId, {
    decision,
    criteria: Object.entries(scores).map(([id, score]) => ({ id, score })),
  });
  return toKResult(r);
}
