/**
 * THE governing Brain Clone selection — one helper shared by the lesson-shell
 * teach gate (lesson-shell/store.ts `latestBrainState`) and every care-team
 * reader of the clone (the brain-summary route), so a page can never show a
 * clone the gate would refuse to teach from, nor the reverse (four-area
 * Discovery contract §7, critic N-A).
 *
 *   • `newestBrainState` — the learner's NEWEST clone row: version, then
 *     updatedAt, then id (a deterministic answer however many rows exist).
 *     This is the row the teach gate decides on.
 *   • `isTeachReadyBrain` — only an approved | amended clone may teach, and so
 *     only such a row governs. When the newest row is back in review
 *     (pending_parent_review) NOTHING governs — an older approved row is
 *     never served in its place, because the gate would not teach from it.
 *
 * Tenant-scoped. Self-contained on purpose (db + schema only) so the lesson
 * shell and the brain services can share it without importing each other.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { TEACH_READY_STATUSES } from "../../../lib/brain-clone/types";

/** The learner's newest Brain Clone row (the one the teach gate decides on), or null. */
export async function newestBrainState(db: Db, tenantId: string, learnerId: string): Promise<s.BrainState | null> {
  const [row] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)))
    .orderBy(desc(s.brainStates.version), desc(s.brainStates.updatedAt), desc(s.brainStates.id))
    .limit(1);
  return row ?? null;
}

/** True when the clone may teach — and so govern: approved | amended. */
export function isTeachReadyBrain(row: { approvalStatus: string }): boolean {
  return (TEACH_READY_STATUSES as readonly string[]).includes(row.approvalStatus);
}
