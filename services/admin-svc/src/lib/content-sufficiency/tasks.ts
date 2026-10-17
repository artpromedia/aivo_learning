/**
 * F3 — replenishment tasks (content_replenishment_tasks).
 *
 *   - one OPEN task per (scope, skill, kind, language, responseMode): the
 *     dedup key is `<scopeId>:<skillId>:<kind>:<language>:<responseMode>` and
 *     the partial unique index `uq_crt_open_dedup` enforces it while the
 *     task is queued | in_review | approved;
 *   - a forecast run CONFIRMS an open task (shortfall, window, last
 *     forecast) instead of opening a twin; a closed task (rejected |
 *     fulfilled | routed_alternative | unavailable) is reopened — as a new
 *     row — only when the shortage persists in the new forecast;
 *   - an APPROVED task's `approvedSupply` feeds the NEXT forecast as a
 *     declared assumption (`approved_replenishment_pending`), never as
 *     current inventory;
 *   - review transitions are server-owned; tasks are never auto-filled.
 *
 * Aggregates only — no learner identifiers anywhere.
 */
import { and, eq, inArray } from "drizzle-orm";
import { contentReplenishmentTasks, REPLENISHMENT_TASK_STATES } from "@aivo/db";
import {
  replenishmentDedupKey,
  shortCells,
  type ContentKind,
  type ForecastCell,
  type PendingReplenishment,
} from "./engine.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TasksDb = any;

export type ReplenishmentTaskState = (typeof REPLENISHMENT_TASK_STATES)[number];
export type ReplenishmentTaskRow = typeof contentReplenishmentTasks.$inferSelect;

export const OPEN_TASK_STATES: readonly ReplenishmentTaskState[] = ["queued", "in_review", "approved"];

/** Review states a POST /tasks/:id/review may request. */
export const REVIEWABLE_STATES: readonly ReplenishmentTaskState[] = [
  "in_review",
  "approved",
  "rejected",
  "fulfilled",
  "routed_alternative",
  "unavailable",
];

/** Server-owned state machine: from → allowed to. Terminal states allow nothing. */
export const TASK_TRANSITIONS: Record<ReplenishmentTaskState, readonly ReplenishmentTaskState[]> = {
  queued: ["in_review", "approved", "rejected", "routed_alternative", "unavailable"],
  in_review: ["approved", "rejected", "routed_alternative", "unavailable"],
  approved: ["fulfilled", "rejected", "routed_alternative", "unavailable"],
  rejected: [],
  fulfilled: [],
  routed_alternative: [],
  unavailable: [],
};

export class TaskReviewConflict extends Error {
  constructor(
    public readonly code: "STALE_VERSION" | "ILLEGAL_TRANSITION" | "TASK_NOT_FOUND",
    message: string,
    public readonly httpStatus = 409,
  ) {
    super(message);
  }
}

export interface ReconcileInput {
  scopeId: string;
  forecastId: string;
  cells: readonly ForecastCell[];
}

export interface ReconcileResult {
  opened: number;
  confirmed: number;
  /** Ids of tasks opened or confirmed by this run (aggregate bookkeeping). */
  taskIds: string[];
}

/**
 * Open or confirm a task for every short cell of a forecast. Runs inside the
 * forecast's transaction so a task can never exist without its forecast.
 */
export async function reconcileReplenishmentTasks(tx: TasksDb, input: ReconcileInput): Promise<ReconcileResult> {
  const result: ReconcileResult = { opened: 0, confirmed: 0, taskIds: [] };
  const now = new Date();
  for (const cell of shortCells(input.cells)) {
    const dedupKey = replenishmentDedupKey(input.scopeId, cell);
    const open: ReplenishmentTaskRow[] = await tx
      .select()
      .from(contentReplenishmentTasks)
      .where(
        and(
          eq(contentReplenishmentTasks.dedupKey, dedupKey),
          inArray(contentReplenishmentTasks.reviewState, [...OPEN_TASK_STATES]),
        ),
      )
      .limit(1);
    if (open.length > 0) {
      await tx
        .update(contentReplenishmentTasks)
        .set({
          shortfall: cell.shortfall,
          planningWindowDays: planningWindow(cell),
          lastConfirmedForecastId: input.forecastId,
          updatedAt: now,
        })
        .where(eq(contentReplenishmentTasks.id, open[0].id));
      result.confirmed += 1;
      result.taskIds.push(open[0].id);
      continue;
    }
    const [created]: ReplenishmentTaskRow[] = await tx
      .insert(contentReplenishmentTasks)
      .values({
        scopeId: input.scopeId,
        dedupKey,
        skillId: cell.skillId,
        kind: cell.kind,
        language: cell.language,
        responseMode: cell.responseMode,
        shortfall: cell.shortfall,
        planningWindowDays: planningWindow(cell),
        openedByForecastId: input.forecastId,
        lastConfirmedForecastId: input.forecastId,
        reviewState: "queued",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    result.opened += 1;
    result.taskIds.push(created.id);
  }
  return result;
}

function planningWindow(cell: ForecastCell): number {
  const day = cell.firstInsufficientDay ?? 90;
  return day <= 30 ? 30 : day <= 60 ? 60 : 90;
}

/** Approved, not-yet-fulfilled tasks whose supply the next forecast may assume. */
export async function pendingReplenishments(db: TasksDb, scopeId: string): Promise<PendingReplenishment[]> {
  const rows: ReplenishmentTaskRow[] = await db
    .select()
    .from(contentReplenishmentTasks)
    .where(
      and(eq(contentReplenishmentTasks.scopeId, scopeId), eq(contentReplenishmentTasks.reviewState, "approved")),
    );
  return rows
    .filter((r) => typeof r.approvedSupply === "number" && r.approvedSupply > 0)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((r) => ({
      taskId: r.id,
      skillId: r.skillId,
      kind: r.kind as ContentKind,
      language: r.language,
      responseMode: r.responseMode,
      approvedSupply: r.approvedSupply as number,
      confidence: r.expectedConfidence ?? null,
    }));
}

export interface ReviewTaskInput {
  id: string;
  reviewState: ReplenishmentTaskState;
  reviewer: { id: string; role: string };
  ownerId?: string | null;
  approvedSupply?: number | null;
  expectedConfidence?: number | null;
  alternative?: Record<string, unknown> | null;
  note: string;
}

/** Apply a review decision; refuses out-of-order moves with ILLEGAL_TRANSITION. */
export async function reviewTask(tx: TasksDb, input: ReviewTaskInput): Promise<ReplenishmentTaskRow> {
  const [current]: ReplenishmentTaskRow[] = await tx
    .select()
    .from(contentReplenishmentTasks)
    .where(eq(contentReplenishmentTasks.id, input.id))
    .limit(1);
  if (!current) throw new TaskReviewConflict("TASK_NOT_FOUND", "task not found", 404);
  const from = current.reviewState as ReplenishmentTaskState;
  const allowed = TASK_TRANSITIONS[from] ?? [];
  if (!allowed.includes(input.reviewState)) {
    throw new TaskReviewConflict("ILLEGAL_TRANSITION", `${from} → ${input.reviewState} is not allowed`);
  }
  const now = new Date();
  const [updated]: ReplenishmentTaskRow[] = await tx
    .update(contentReplenishmentTasks)
    .set({
      reviewState: input.reviewState,
      ownerId: input.ownerId === undefined ? current.ownerId : input.ownerId,
      ownerRole: input.ownerId === undefined ? current.ownerRole : input.ownerId ? input.reviewer.role : null,
      approvedSupply:
        input.reviewState === "approved"
          ? (input.approvedSupply ?? current.approvedSupply ?? null)
          : current.approvedSupply,
      expectedConfidence:
        input.reviewState === "approved"
          ? (input.expectedConfidence ?? current.expectedConfidence ?? null)
          : current.expectedConfidence,
      alternative: input.alternative === undefined ? current.alternative : input.alternative,
      reviewedBy: input.reviewer.id,
      reviewedAt: now,
      reviewNote: input.note,
      updatedAt: now,
    })
    // Optimistic guard on the state we read: a concurrent reviewer loses.
    .where(and(eq(contentReplenishmentTasks.id, input.id), eq(contentReplenishmentTasks.reviewState, from)))
    .returning();
  if (!updated) throw new TaskReviewConflict("STALE_VERSION", "task changed concurrently");
  return updated;
}

/** Aggregate-only view of a task row (no learner data exists on it by design). */
export function taskView(row: ReplenishmentTaskRow) {
  return {
    id: row.id,
    scopeId: row.scopeId,
    dedupKey: row.dedupKey,
    skillId: row.skillId,
    kind: row.kind,
    language: row.language,
    responseMode: row.responseMode,
    shortfall: row.shortfall,
    planningWindowDays: row.planningWindowDays,
    openedByForecastId: row.openedByForecastId,
    lastConfirmedForecastId: row.lastConfirmedForecastId,
    ownerId: row.ownerId,
    ownerRole: row.ownerRole,
    reviewState: row.reviewState,
    alternative: row.alternative ?? null,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toISOString() : null,
    reviewNote: row.reviewNote,
    approvedSupply: row.approvedSupply,
    expectedConfidence: row.expectedConfidence,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}
