import { sql, type SQL } from "drizzle-orm";
import type { Database } from "./index.js";
import type { TenantTransaction } from "./tenant-context.js";

interface RequestedSubject {
  dsarId: string | null;
  tenantId: string | null;
  subjectId: string;
  subjectType: string;
}

interface FamilyErasureScope {
  dsarId: string;
  tenantId: string;
  subjectId: string;
  parentId: string;
  learnerAliases: string[];
}

/** Validate the live family request again at the data owner, within its delete transaction. */
export async function withFamilyErasureScope<T>(
  db: Database | undefined,
  subject: RequestedSubject,
  erase: (tx: TenantTransaction, scope: FamilyErasureScope) => Promise<T>,
): Promise<T> {
  const { dsarId, tenantId, subjectId, subjectType } = subject;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (
    !db ||
    !dsarId ||
    !tenantId ||
    ![dsarId, tenantId, subjectId].every((id) => uuid.test(id)) ||
    !["learner", "user"].includes(subjectType)
  )
    throw new Error("family_erasure_scope_required");

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tenantId},true)`);
    const [bound] = await tx.execute<{ parent_id: string; tenant_type: string; district_id: string | null }>(sql`
      SELECT q.user_id AS parent_id, t.type AS tenant_type, s.district_id
      FROM family_deletion_subjects s JOIN account_deletion_requests q ON q.id=s.request_id
      JOIN dsar_requests d ON d.id=s.dsar_id JOIN tenants t ON t.id=q.tenant_id
      WHERE d.id=${dsarId}::uuid AND d.tenant_id=q.tenant_id AND d.subject_id=s.subject_id AND d.subject_type=s.subject_type
        AND d.type='erasure' AND d.status IN ('approved','fulfilling') AND d.identity_verified AND s.disposition='erase'
        AND s.subject_id=${subjectId}::uuid AND s.subject_type=${subjectType} AND q.tenant_id=${tenantId}::uuid
        AND q.status='processing' AND q.billing_receipt IS NOT NULL
        AND (q.scope='account' OR (q.scope='learner' AND q.learner_id=s.subject_id AND s.subject_type='learner'))
      FOR SHARE OF d,s,q`);
    if (!bound) throw new Error("family_erasure_scope_required");
    const aliases = new Set<string>();
    let district = bound.district_id;
    if (subjectType === "learner") {
      const [learner] = await tx.execute<{ id: string; user_id: string; district_id: string | null }>(sql`
        SELECT id,user_id,district_id FROM learners WHERE id=${subjectId}::uuid
          AND tenant_id=${tenantId}::uuid AND parent_id=${bound.parent_id}::uuid FOR SHARE`);
      if (!learner || bound.tenant_type !== "B2C_FAMILY") throw new Error("family_erasure_ownership_changed");
      aliases.add(learner.id);
      if (learner.user_id) aliases.add(learner.user_id);
      const ids = sql.join(
        [...aliases].map((id) => sql`${id}::uuid`),
        sql`, `,
      );
      if (
        (
          await tx.execute(
            sql`SELECT 1 FROM learners WHERE id<>${subjectId}::uuid AND (id IN (${ids}) OR user_id IN (${ids})) LIMIT 1`,
          )
        ).length
      )
        throw new Error("family_erasure_alias_conflict");
      district = learner.district_id;
    } else if (subjectId !== bound.parent_id) throw new Error("family_erasure_ownership_changed");

    // The dispatcher holds the tenant legal-hold advisory lock throughout its fanout.
    const hold =
      await tx.execute(sql`SELECT 1 FROM legal_holds WHERE tenant_id=${tenantId}::uuid AND released_at IS NULL
      AND (expires_at IS NULL OR expires_at>now()) AND ((scope_type='tenant' AND scope_id=${tenantId})
        OR (scope_type='learner' AND scope_id=${subjectId}) OR (scope_type='district' AND
          (scope_id=${district} OR scope_id=${bound.district_id}))) LIMIT 1`);
    if (hold.length) throw new Error("family_erasure_legal_hold");
    return erase(tx, { dsarId, tenantId, subjectId, parentId: bound.parent_id, learnerAliases: [...aliases] });
  });
}

/** Serialize delayed private writes against the same tenant/alias as this verified erasure. */
export async function fenceFamilyPrivateWrites(tx: TenantTransaction, scope: FamilyErasureScope) {
  const isLearner = scope.learnerAliases.length > 0;
  const aliases = isLearner ? scope.learnerAliases : [scope.subjectId];
  const values = sql.join(
    aliases.map((alias) => sql`(${alias}::text)`),
    sql`, `,
  );
  await tx.execute(sql`INSERT INTO family_private_write_guards(digest, dsar_id, erased_at)
    SELECT family_private_digest(${isLearner ? "learner" : "actor"}, ${scope.tenantId}, alias), ${scope.dsarId}::uuid, now()
    FROM (VALUES ${values}) AS subjects(alias) ORDER BY 1
    ON CONFLICT(digest) DO UPDATE SET dsar_id=excluded.dsar_id, erased_at=coalesce(family_private_write_guards.erased_at, excluded.erased_at)`);
}

/** Only source-controlled table names are passed by a service's inventory. */
export async function deleteFamilyErasureRows(tx: TenantTransaction, table: string, where: SQL): Promise<number> {
  const [result] = await tx.execute<{ n: number }>(sql`WITH removed AS (
    DELETE FROM ${sql.identifier(table)} WHERE ${where} RETURNING 1) SELECT count(*)::int AS n FROM removed`);
  return result!.n;
}
