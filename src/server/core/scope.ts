/**
 * Learner read-scope guard, shared by every learner-record service (IEP, progress, …).
 * Staff/admin are tenant-scoped; parents/caregivers are scoped to learners they guard
 * (guardianIds) — no cross-guardian leakage. Centralized so the rule is enforced identically
 * everywhere and audited at the call site.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { learners } from "../db/schema";
import { type Actor, isReadScopedRole } from "./rbac";

export async function assertCanReadLearner(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  const [learner] = await db
    .select()
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  if (!learner) return false;
  if (isReadScopedRole(actor.role)) return (learner.guardianIds ?? []).includes(actor.id);
  return true;
}
