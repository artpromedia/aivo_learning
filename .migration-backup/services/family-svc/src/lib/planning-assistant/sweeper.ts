/**
 * Planning Assistant — session TTL sweeper (WS17).
 *
 * Sessions carry an expiry (SESSION_TTL_HOURS at creation) and every
 * route already refuses expired sessions (409 session_expired) — the
 * boundary is fail-closed without this sweeper. What the sweeper adds is
 * ACTIVE hygiene: open sessions past their expiry transition to the
 * terminal EXPIRED status (closedAt stamped, counted in metrics), so the
 * open-session set stays an honest picture of live work instead of
 * accumulating tombstones that are only discovered on touch.
 *
 * Idempotent and cheap: one bounded UPDATE … RETURNING; a no-op when
 * nothing expired. Safe to run on every replica (the WHERE clause makes
 * concurrent sweeps converge on the same rows exactly once).
 */
import { and, inArray, lt } from "drizzle-orm";
import { planningAssistantSessions } from "@aivo/db";
import { recordAssistantSessionEvent } from "./metrics.js";

/** Statuses a session can still be driven from — the sweep's input set. */
export const SWEEPABLE_STATUSES = [
  "CREATED",
  "COLLECTING_CONTEXT",
  "PROCESSING_SOURCE",
  "NEEDS_INPUT",
  "TOOL_RUNNING",
  "PROPOSAL_READY",
  "VALIDATING",
  "READY_FOR_REVIEW",
  "READY_FOR_APPROVAL",
] as const;

export interface SweepResult {
  expired: number;
  byWorkflow: Record<string, number>;
}

/**
 * Transition every open, past-expiry session to EXPIRED. Returns what it
 * closed so callers (boot sweep, tests) can log/assert real outcomes.
 */
export async function expireStaleAssistantSessions(
  db: any,
  now: Date = new Date(),
): Promise<SweepResult> {
  const rows: Array<{ id: string; workflow: string }> = await db
    .update(planningAssistantSessions)
    .set({ status: "EXPIRED", closedAt: now, updatedAt: now })
    .where(
      and(
        inArray(planningAssistantSessions.status, [...SWEEPABLE_STATUSES]),
        lt(planningAssistantSessions.expiresAt, now),
      ),
    )
    .returning({
      id: planningAssistantSessions.id,
      workflow: planningAssistantSessions.workflow,
    });
  const byWorkflow: Record<string, number> = {};
  for (const row of rows) {
    byWorkflow[row.workflow] = (byWorkflow[row.workflow] ?? 0) + 1;
    recordAssistantSessionEvent(row.workflow, "expired");
  }
  return { expired: rows.length, byWorkflow };
}
