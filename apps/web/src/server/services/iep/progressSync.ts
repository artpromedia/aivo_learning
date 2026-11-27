import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { subscribe } from "../../events/bus";
import { isIepCanonicalEnabledForTenant } from "./cutover";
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
  const scope = and(eq(s.iepGoals.tenantId, input.tenantId), eq(s.iepGoals.learnerId, input.learnerId), eq(s.iepGoals.id, input.goalId));
  const [goal] = await db.select().from(s.iepGoals).where(scope);
  if (!goal) return null;

  await db.insert(s.iepGoalProgress).values({
    tenantId: input.tenantId, learnerId: input.learnerId, goalId: input.goalId,
    source: input.source, value: Math.max(0, Math.min(100, Math.round(input.value))),
    weight: input.weight ?? 1, note: input.note ?? "",
  });

  // Mastery is context for a human reviewer. Only direct goal measurements
  // contribute to the goal's measured percentage and progress band.
  let updated = goal;
  if (input.source !== "ai") {
    const entries = await db.select().from(s.iepGoalProgress).where(and(
      eq(s.iepGoalProgress.tenantId, input.tenantId), eq(s.iepGoalProgress.learnerId, input.learnerId), eq(s.iepGoalProgress.goalId, input.goalId),
    ));
    const pct = recomputeProgress(entries.filter((e) => e.source !== "ai"));
    [updated] = await db.update(s.iepGoals).set({ pct, ...statusFromPct(pct), updatedAt: new Date() }).where(scope).returning();
  }
  await appendAudit(db, {
    tenantId: input.tenantId, actorId: input.actorId ?? "iep-sync", actorRole: input.actorRole ?? "system",
    action: "goal_progress_recorded", resource: `iep/goal/${input.goalId}`, subjectId: input.learnerId,
    details: { source: input.source, value: input.value, measuredPct: updated.pct },
  });
  return updated;
}

/** Only an explicit goal link may put mastery evidence on a learner's timeline. */
async function onMasteryUpdated(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as MasteryUpdatedPayload;
  if (!p.goalId || p.learnerId !== event.subjectId || !Number.isFinite(p.after)) return;
  if (await isIepCanonicalEnabledForTenant(event.tenantId)) return;
  const value = Math.round(p.after * 100);
  const note = `AI tutor: ${p.subject} mastery ${value}% after a session (skill ${p.skill}).`;
  await recordGoalProgress(db, { tenantId: event.tenantId, learnerId: p.learnerId, goalId: p.goalId, source: "ai", value, note });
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
    .where(and(eq(s.iepGoalProgress.tenantId, actor.tenantId), eq(s.iepGoalProgress.learnerId, learnerId), eq(s.iepGoalProgress.goalId, goalId)))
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
