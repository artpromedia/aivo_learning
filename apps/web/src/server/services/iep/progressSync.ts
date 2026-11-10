/**
 * Bidirectional progress sync (the loop the target left open). Probe → IEP-proposal already exists
 * (iep/engine.ts). This closes the other direction: AI-tutor session evidence (MASTERY_UPDATED) is
 * written back onto the matching IEP goal as a unified-timeline entry, and the goal's `pct` is
 * recomputed as an exponential-decay weighted blend of ALL sources (manual + probe + AI) so recent
 * evidence dominates and nothing is last-write-wins. Ported from the legacy progress_sync. Audited.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { subscribe } from "../../events/bus";
import { EVENTS, type AivoEvent, type MasteryUpdatedPayload } from "../../events/types";

const DECAY_PER_DAY = 0.95; // recent evidence weighted ~5%/day more than older
const DAY_MS = 86_400_000;

/** Pure exponential-decay weighted blend of timeline values (0..100). Recent observations dominate. */
export function recomputeProgress(entries: Array<{ value: number; weight: number; observedAt: Date }>, now: Date = new Date()): number {
  if (!entries.length) return 0;
  let num = 0;
  let den = 0;
  for (const e of entries) {
    const daysAgo = Math.max(0, (now.getTime() - e.observedAt.getTime()) / DAY_MS);
    const w = (e.weight || 1) * DECAY_PER_DAY ** daysAgo;
    num += w * e.value;
    den += w;
  }
  return den ? Math.round(num / den) : 0;
}

/** Derive the goal's status band from its blended pct (matches the seed's vocabulary). */
export function statusFromPct(pct: number): { statusKind: string; statusLabel: string } {
  if (pct >= 80) return { statusKind: "on_track", statusLabel: "On track" };
  if (pct >= 50) return { statusKind: "monitor", statusLabel: "Monitor" };
  return { statusKind: "off_track", statusLabel: "Off track" };
}

/** Append one progress observation to a goal and recompute its blended pct + status. */
export async function recordGoalProgress(
  db: Db,
  input: { tenantId: string; learnerId: string; goalId: string; source: "manual" | "ai" | "probe"; value: number; note?: string; weight?: number; actorId?: string; actorRole?: string },
): Promise<s.IepGoalRow | null> {
  const [goal] = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, input.tenantId), eq(s.iepGoals.id, input.goalId)));
  if (!goal) return null;

  await db.insert(s.iepGoalProgress).values({
    tenantId: input.tenantId, learnerId: input.learnerId, goalId: input.goalId,
    source: input.source, value: Math.max(0, Math.min(100, Math.round(input.value))),
    weight: input.weight ?? 1, note: input.note ?? "",
  });

  const entries = await db.select().from(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, input.tenantId), eq(s.iepGoalProgress.goalId, input.goalId)));
  const pct = recomputeProgress(entries.map((e) => ({ value: e.value, weight: e.weight, observedAt: e.observedAt })));
  const status = statusFromPct(pct);
  const [updated] = await db.update(s.iepGoals).set({ pct, statusKind: status.statusKind, statusLabel: status.statusLabel, updatedAt: new Date() }).where(eq(s.iepGoals.id, input.goalId)).returning();

  await appendAudit(db, {
    tenantId: input.tenantId, actorId: input.actorId ?? "iep-sync", actorRole: input.actorRole ?? "system",
    action: "goal_progress_recorded", resource: `iep/goal/${input.goalId}`, subjectId: input.learnerId,
    details: { source: input.source, value: input.value, blendedPct: pct },
  });
  return updated;
}

/** Map a brain subject to the learner's matching IEP goal (case-insensitive domain match). */
async function findGoalForSubject(db: Db, tenantId: string, learnerId: string, subject: string): Promise<s.IepGoalRow | null> {
  const goals = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, tenantId), eq(s.iepGoals.learnerId, learnerId)));
  const subj = subject.toLowerCase();
  return (
    goals.find((g) => {
      const d = g.domain.toLowerCase();
      return d === subj || d.includes(subj) || subj.includes(d);
    }) ?? null
  );
}

/** Subscriber: AI tutor mastery → matching IEP goal as timeline evidence. */
async function onMasteryUpdated(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as MasteryUpdatedPayload;
  const goal = await findGoalForSubject(db, event.tenantId, p.learnerId, p.subject);
  if (!goal) return;
  const value = Math.round((p.after ?? 0) * 100);
  const note = `AI tutor: ${p.subject} mastery ${value}% after a session (skill ${p.skill}).`;
  await recordGoalProgress(db, { tenantId: event.tenantId, learnerId: p.learnerId, goalId: goal.id, source: "ai", value, note });
}

export interface GoalTimelineEntry {
  source: string;
  value: number;
  note: string;
  observedAt: Date;
}

/** The unified manual + probe + AI progress timeline for a goal (most recent first). */
export async function getGoalTimeline(db: Db, actor: Actor, learnerId: string, goalId: string): Promise<GoalTimelineEntry[] | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const rows = await db
    .select()
    .from(s.iepGoalProgress)
    .where(and(eq(s.iepGoalProgress.tenantId, actor.tenantId), eq(s.iepGoalProgress.goalId, goalId)))
    .orderBy(desc(s.iepGoalProgress.observedAt));
  return rows.map((r) => ({ source: r.source, value: r.value, note: r.note, observedAt: r.observedAt }));
}

let registered = false;
/** Wire the AI-session → IEP-goal sync. Idempotent; called from bootstrap. */
export function registerProgressSync(): void {
  if (registered) return;
  registered = true;
  subscribe(EVENTS.MASTERY_UPDATED, onMasteryUpdated);
}

/** Test-only: allow re-registration after _resetSubscribers() in isolated test suites. */
export function _resetProgressSyncForTests(): void {
  registered = false;
}
