/**
 * Data Processing Agreement (DPA) sign-off per district/tenant (PRD gap H — enterprise compliance).
 *
 * A district's DPA acceptance moves pending → signed (by a named admin, timestamped) → revoked.
 * Every agreement is tenant-scoped via the actor's tenantId — input never carries a tenantId, so a
 * tenant can neither see nor sign another tenant's DPA. Each transition is appended to the immutable
 * audit chain (SOC 2 evidence). `currentDpaStatus` reports the latest agreement's status for the
 * enterprise compliance dashboard.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { dpaAgreements, type DpaAgreementRow } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";

export type DpaStatus = "pending" | "signed" | "revoked";

/** Record a new DPA for the district as `pending`. Audited. */
export async function recordDpa(
  db: Db,
  actor: Actor,
  input: { districtName: string; version: string; evidenceRef?: string },
): Promise<DpaAgreementRow> {
  const [row] = await db
    .insert(dpaAgreements)
    .values({
      tenantId: actor.tenantId,
      districtName: input.districtName,
      version: input.version,
      status: "pending",
      evidenceRef: input.evidenceRef ?? "",
    })
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "dpa_recorded",
    resource: `dpa/${row.id}`,
    details: { districtName: input.districtName, version: input.version },
  });
  return row;
}

/** Sign a pending DPA — captures the signer (actor) + timestamp. Tenant-scoped. Audited. */
export async function signDpa(
  db: Db,
  actor: Actor,
  input: { dpaId: string; signedByName: string; evidenceRef?: string },
): Promise<DpaAgreementRow | null> {
  const [existing] = await db
    .select()
    .from(dpaAgreements)
    .where(and(eq(dpaAgreements.tenantId, actor.tenantId), eq(dpaAgreements.id, input.dpaId)))
    .limit(1);
  if (!existing) return null;
  // Only a pending DPA may be signed. Re-signing a signed agreement would overwrite the original
  // signer/timestamp; "signing" a revoked one would leave revokedAt set (a contradictory record) —
  // both corrupt the SOC2/FERPA evidence trail. Reject the illegal transition.
  if (existing.status !== "pending") return null;
  const signedAt = new Date();
  const [row] = await db
    .update(dpaAgreements)
    .set({
      status: "signed",
      signedAt,
      signedByUserId: actor.id,
      signedByName: input.signedByName,
      ...(input.evidenceRef !== undefined ? { evidenceRef: input.evidenceRef } : {}),
      updatedAt: signedAt,
    })
    .where(and(eq(dpaAgreements.tenantId, actor.tenantId), eq(dpaAgreements.id, input.dpaId)))
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "dpa_signed",
    resource: `dpa/${input.dpaId}`,
    details: { signedByName: input.signedByName, version: existing.version },
  });
  return row;
}

/** Revoke a DPA — timestamps the revocation. Tenant-scoped. Audited. */
export async function revokeDpa(
  db: Db,
  actor: Actor,
  input: { dpaId: string },
): Promise<DpaAgreementRow | null> {
  const [existing] = await db
    .select()
    .from(dpaAgreements)
    .where(and(eq(dpaAgreements.tenantId, actor.tenantId), eq(dpaAgreements.id, input.dpaId)))
    .limit(1);
  if (!existing) return null;
  // Idempotent: an already-revoked DPA stays revoked (no second revocation timestamp/audit).
  if (existing.status === "revoked") return existing;
  const revokedAt = new Date();
  const [row] = await db
    .update(dpaAgreements)
    .set({ status: "revoked", revokedAt, updatedAt: revokedAt })
    .where(and(eq(dpaAgreements.tenantId, actor.tenantId), eq(dpaAgreements.id, input.dpaId)))
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "dpa_revoked",
    resource: `dpa/${input.dpaId}`,
    details: { effect: "revoked", version: existing.version },
  });
  return row;
}

/** List this tenant's DPA agreements, newest first. Tenant-scoped. */
export async function listDpa(db: Db, actor: Actor): Promise<DpaAgreementRow[]> {
  return db
    .select()
    .from(dpaAgreements)
    .where(eq(dpaAgreements.tenantId, actor.tenantId))
    .orderBy(desc(dpaAgreements.createdAt));
}

/** Status of the latest DPA agreement for this tenant, or `'none'` if there is no agreement on file. */
export async function currentDpaStatus(db: Db, actor: Actor): Promise<DpaStatus | "none"> {
  const [row] = await db
    .select({ status: dpaAgreements.status })
    .from(dpaAgreements)
    .where(eq(dpaAgreements.tenantId, actor.tenantId))
    .orderBy(desc(dpaAgreements.createdAt))
    .limit(1);
  return (row?.status as DpaStatus | undefined) ?? "none";
}
