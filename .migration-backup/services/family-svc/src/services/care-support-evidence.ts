/**
 * Care support context, deliberately isolated from all learning/profile
 * evidence domains. A successful receipt and its audit append commit together.
 */
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { appendAudit, auditEvents, careSupportEvidence, learners, withTenantContext } from "@aivo/db";
import { runScoped, type AuthUser } from "../auth.js";
import { authorizeLearnerRead, OBSERVATION_CONTRIBUTE } from "../lib/learner-read-access.js";
import { normalizeClientRequestId } from "../lib/session-notes.js";

export interface CareSupportContribution {
  setting: "home" | "school" | "clinic" | "community";
  observed: string;
  supportUsed: string;
  outcome: "worked-well" | "mixed" | "did-not-help" | "not-sure";
  confidence: "high" | "medium" | "low";
}
export interface CareSupportReceipt {
  id: string;
  kind: "care_evidence_recorded";
  actor: string;
  at: string;
}

export function parseCareSupportContribution(body: unknown): CareSupportContribution | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((key) => !["setting", "observed", "supportUsed", "outcome", "confidence", "clientRequestId"].includes(key))) return null;
  if (typeof b.setting !== "string" || !["home", "school", "clinic", "community"].includes(b.setting)) return null;
  if (typeof b.outcome !== "string" || !["worked-well", "mixed", "did-not-help", "not-sure"].includes(b.outcome)) return null;
  if (typeof b.confidence !== "string" || !["high", "medium", "low"].includes(b.confidence)) return null;
  for (const field of ["observed", "supportUsed"]) {
    const value = b[field];
    if (typeof value !== "string" || value.length > 2000 || value.includes("\u0000")) return null;
  }
  if (!(b.observed as string).trim()) return null;
  return {
    setting: b.setting as CareSupportContribution["setting"],
    observed: b.observed as string,
    supportUsed: b.supportUsed as string,
    outcome: b.outcome as CareSupportContribution["outcome"],
    confidence: b.confidence as CareSupportContribution["confidence"],
  };
}

export function careSupportRequestKey(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 512 || !raw.trim() || raw.includes("\u0000")) return null;
  return normalizeClientRequestId(raw);
}

const receipt = (row: typeof careSupportEvidence.$inferSelect): CareSupportReceipt => ({
  id: row.id,
  kind: "care_evidence_recorded",
  actor: row.actorUserId,
  at: new Date(row.createdAt).toISOString(),
});

export async function recordCareSupportEvidence(db: any, input: {
  claims: AuthUser;
  learnerId: string;
  contribution: CareSupportContribution;
  clientRequestId: string;
}): Promise<
  | { ok: true; receipt: CareSupportReceipt; deduped: boolean }
  | { ok: false; code: "FORBIDDEN" | "IDEMPOTENCY_KEY_CONFLICT" }
> {
  const { claims, learnerId, contribution, clientRequestId } = input;
  const role = claims.role.toUpperCase();
  if (role !== "CAREGIVER" && role !== "THERAPIST") return { ok: false, code: "FORBIDDEN" };
  const digest = createHash("sha256").update(JSON.stringify({ learnerId, actorRole: role, ...contribution })).digest("hex");
  return db.transaction(async (tx: any) => {
    let decision = await authorizeLearnerRead(tx, claims, learnerId, OBSERVATION_CONTRIBUTE);
    if (!decision.allow) return { ok: false as const, code: "FORBIDDEN" as const };
    const [learner] = await runScoped(tx, claims, (scoped: any) => scoped
      .select({ tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1)) as Array<{ tenantId: string }>;
    if (!learner) return { ok: false as const, code: "FORBIDDEN" as const };
    return withTenantContext(tx, learner.tenantId, async (scoped: any) => {
      // A retry for the same actor/key serializes even when the two requests
      // arrive on different replicas. The unique index is the storage backstop.
      const lockKey = ["care-support-evidence", learner.tenantId, claims.sub, clientRequestId].join(":");
      await scoped.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
      // Revalidate AFTER waiting for the lock, including on replay.
      decision = await authorizeLearnerRead(scoped, claims, learnerId, OBSERVATION_CONTRIBUTE);
      if (!decision.allow) return { ok: false as const, code: "FORBIDDEN" as const };
      // Canonical authorization uses nested principal-scoped transactions.
      // SET LOCAL survives SAVEPOINT release, so restore the LEARNER tenant
      // before touching this RLS table (a collaborator may belong elsewhere).
      await scoped.execute(sql`SELECT set_config('app.tenant_id', ${learner.tenantId}, true)`);
      const [existing] = await scoped.select().from(careSupportEvidence).where(and(
        eq(careSupportEvidence.tenantId, learner.tenantId),
        eq(careSupportEvidence.actorUserId, claims.sub),
        eq(careSupportEvidence.clientRequestId, clientRequestId),
      )).limit(1);
      if (existing) {
        if (existing.requestDigest !== digest) return { ok: false as const, code: "IDEMPOTENCY_KEY_CONFLICT" as const };
        return { ok: true as const, receipt: receipt(existing), deduped: true };
      }
      const [row] = await scoped.insert(careSupportEvidence).values({
        tenantId: learner.tenantId,
        learnerId,
        actorUserId: claims.sub,
        actorRole: role,
        ...contribution,
        clientRequestId,
        requestDigest: digest,
      }).returning();
      // Use the chain helper directly: its failure must roll back the support
      // record. Free text is never copied to audit details or a domain event.
      await appendAudit(scoped, "audit_events", auditEvents, {
        tenantId: learner.tenantId,
        userId: claims.sub,
        onBehalfOfId: null,
        eventType: "CARE_SUPPORT_EVIDENCE_RECORDED",
        resourceType: "care_support_evidence",
        resourceId: row.id,
        details: { learnerId, callerRole: role, setting: contribution.setting, outcome: contribution.outcome, confidence: contribution.confidence },
      });
      return { ok: true as const, receipt: receipt(row), deduped: false };
    }, { userId: claims.sub });
  });
}

