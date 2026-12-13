import { familyDeletionObjects, familyDeletionSubjects } from "@aivo/db";
import { ensureOwnerTask, dispatchInternalOwner, checkProcessorTasks } from "./family-owner-dispatch.js";
import { sql, type SQL } from "drizzle-orm";
import { httpGovernanceFetch, type GovernanceFetch } from "../orchestrator/subscribers.js";
import { SERVICE_OWNERS, ownerProofs, UUID } from "./family-owner-proof.js";

export const ADDITIONAL_FAMILY_OWNERS = [
  "tutor-svc",
  "homework-svc",
  "problem-session-svc",
  ...SERVICE_OWNERS,
  "external-model-processors",
];
type Scope = { tenantId: string; subjectId: string; subjectType: "learner" | "user"; dsarId: string };
const rows = (result: any): any[] => (Array.isArray(result) ? result : result.rows);

async function remove(tx: any, counts: Record<string, number>, table: string, predicate: SQL) {
  // table is exclusively from the source-controlled inventories below.
  const [result] = rows(
    await tx.execute(sql`WITH removed AS (DELETE FROM ${sql.identifier(table)} WHERE ${predicate} RETURNING 1)
    SELECT count(*) AS n FROM removed`),
  );
  counts[table] = Number(result.n);
}

async function scratchArtifacts(tx: any, scope: Scope, aliases: string[], counts: Record<string, number>) {
  const ids = sql`SELECT id FROM scratch_pad_sessions WHERE tenant_id=${scope.tenantId} AND learner_id IN
    (${sql.join(
      aliases.map((id) => sql`${id}`),
      sql`, `,
    )})`;
  const children = sql`tenant_id=${scope.tenantId} AND session_id IN (${ids})`;
  const objects = rows(
    await tx.execute(sql`SELECT storage_key FROM scratch_pad_artifacts WHERE ${children}
    UNION SELECT preview_storage_key FROM scratch_pad_artifacts WHERE ${children}
    UNION SELECT storage_key FROM scratch_pad_exports WHERE ${children}`),
  );
  const pointRefs = rows(
    await tx.execute(sql`SELECT ref FROM (
      SELECT strokes_json AS ref FROM scratch_pad_pages WHERE ${children}
      UNION ALL SELECT objects_json AS ref FROM scratch_pad_pages WHERE ${children}
      UNION ALL SELECT payload_json AS ref FROM scratch_pad_strokes WHERE ${children}
    ) point_rows
    WHERE jsonb_typeof(ref)='object' AND ref->>'$ref' LIKE 'scratch-pad-object/%'`),
  );
  for (const { ref } of pointRefs) {
    if (
      !ref ||
      typeof ref !== "object" ||
      Array.isArray(ref) ||
      ref.$ref !== "scratch-pad-object/1" ||
      typeof ref.key !== "string"
    ) {
      throw Error("scratch_object_scope_unverified");
    }
    objects.push({ storage_key: ref.key });
  }
  const prefixes = aliases.map((id) => "scratch-pad/" + scope.tenantId + "/" + id + "/");
  for (const { storage_key: key } of objects) {
    if (key === "") continue; // An absent optional preview/export has no backing object.
    if (
      typeof key !== "string" ||
      !prefixes.some((p) => key.startsWith(p)) ||
      key.includes("..") ||
      !/^scratch-pad\/[\w-]+\/[\w-]+\/[\w-]+\/[\w.-]+$/.test(key)
    )
      throw Error("scratch_object_scope_unverified");
    await tx.execute(sql`INSERT INTO tutor_k_photo_object_deletions(tenant_id,storage_key,reason)
      VALUES(${scope.tenantId}::uuid,${key},'erasure') ON CONFLICT(storage_key) DO NOTHING`);
  }
  // Include work left by a previous guardian deletion, retention sweep, or
  // superseded ink revision. A deleted source row alone cannot prove erasure.
  await tx.execute(sql`INSERT INTO ${familyDeletionObjects}(dsar_id,queue,task_id)
    SELECT ${scope.dsarId}::uuid,'scratch',id FROM tutor_k_photo_object_deletions WHERE tenant_id=${scope.tenantId}::uuid
      AND (${sql.join(
        prefixes.map((p) => sql`starts_with(storage_key,${p})`),
        sql` OR `,
      )})
    ON CONFLICT DO NOTHING`);
  for (const table of [
    "scratch_pad_recognition_results",
    "scratch_pad_activity_links",
    "scratch_pad_review_events",
    "scratch_pad_feedback",
    "scratch_pad_exports",
    "scratch_pad_artifacts",
    "scratch_pad_strokes",
    "scratch_pad_pages",
  ])
    await remove(tx, counts, table, children);
  await remove(tx, counts, "scratch_pad_sessions", sql`id IN (${ids})`);
}

async function eraseLearnerRows(
  tx: any,
  service: string,
  scope: Scope,
  aliases: string[],
  counts: Record<string, number>,
) {
  const ids = sql.join(
    aliases.map((id) => sql`${id}`),
    sql`, `,
  );
  const subject = sql`learner_id IN (${ids})`;
  const tenant = sql`tenant_id=${scope.tenantId}::uuid`;
  if (service === "tutor-svc") {
    const keys = aliases.flatMap((id) => ["homework-upload:" + id, "homework-session-start:" + id]);
    await remove(
      tx,
      counts,
      "idempotency_keys",
      sql`(tenant_id=${scope.tenantId} OR tenant_id='') AND
      (route IN (${sql.join(
        keys.map((key) => sql`${key}`),
        sql`, `,
      )}) OR
       route IN (SELECT 'homework-correction:' || id::text FROM homework_assignments WHERE ${subject}))`,
    );
    await remove(tx, counts, "tutor_surface_operations", sql`${tenant} AND ${subject}`);
    await scratchArtifacts(tx, scope, aliases, counts);
    return;
  }
  if (service === "homework-svc") {
    // Worksheet text, transcripts and inline photo bytes are purged by the
    // independently required learning-svc owner. These meter rows are additional.
    await remove(tx, counts, "homework_helper_usage_events", subject);
    for (const table of ["homework_helper_usage_sessions", "homework_helper_usage_periods"])
      await remove(tx, counts, table, sql`(${tenant} OR tenant_id IS NULL) AND ${subject}`);
    return;
  }
  if (service === "problem-session-svc") {
    const sessions = sql`problem_session_id IN (SELECT id FROM problem_sessions WHERE ${tenant} AND ${subject})`;
    const linked = rows(
      await tx.execute(sql`SELECT 1 FROM problem_session_surface_snapshots WHERE ${sessions}
      AND nullif(storage_url,'') IS NOT NULL LIMIT 1`),
    );
    // Locators originate with callers. Never fetch/delete an arbitrary URL.
    if (linked.length) await ownerProofs(tx, ["problem-object-store"], scope);
    await remove(tx, counts, "problem_session_surface_snapshots", sessions);
    await remove(tx, counts, "problem_session_attempts", sessions);
    await remove(tx, counts, "problem_session_events", sql`${tenant} AND ${subject}`);
    await remove(tx, counts, "problem_sessions", sql`${tenant} AND ${subject}`);
  }
}

export function createFamilyOwnerFetch(db: any, options: { reconcile?: boolean } = {}): GovernanceFetch {
  return async (owner, path, body) => {
    if (!ADDITIONAL_FAMILY_OWNERS.includes(owner.name)) return httpGovernanceFetch(owner, path, body);
    const scope = body as unknown as Scope;
    const counts: Record<string, number> = {};
    if (
      path !== "/__governance/erase" ||
      ![scope.dsarId, scope.tenantId, scope.subjectId].every((v) => typeof v === "string" && UUID.test(v)) ||
      !["learner", "user"].includes(scope.subjectType)
    )
      return { service: owner.name, ok: false, counts, error: "family_scope_required" };
    try {
      await db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT set_config('app.tenant_id',${scope.tenantId},true)`);
        const [bound] = rows(
          await tx.execute(sql`SELECT s.subject_id FROM ${familyDeletionSubjects} s
          JOIN account_deletion_requests q ON q.id=s.request_id JOIN dsar_requests d ON d.id=s.dsar_id
          JOIN tenants t ON t.id=q.tenant_id LEFT JOIN learners l ON l.id=s.subject_id AND s.subject_type='learner'
          WHERE d.id=${scope.dsarId}::uuid AND d.subject_id=s.subject_id AND d.subject_type=s.subject_type
            AND d.tenant_id=q.tenant_id AND d.type='erasure' AND d.status IN ('approved','fulfilling')
            AND s.subject_id=${scope.subjectId}::uuid AND s.subject_type=${scope.subjectType}
            AND q.tenant_id=${scope.tenantId}::uuid AND q.status='processing' AND q.billing_receipt IS NOT NULL AND s.disposition='erase'
            AND d.identity_verified AND ((s.subject_type='learner' AND t.type='B2C_FAMILY' AND l.tenant_id=q.tenant_id AND l.parent_id=q.user_id)
              OR (s.subject_type='user' AND s.subject_id=q.user_id))`),
        );
        if (!bound) throw Error("family_scope_required");
        if (owner.name === "external-model-processors") {
          await ensureOwnerTask(tx, scope, "model-inventory");
        } else if ((SERVICE_OWNERS as readonly string[]).includes(owner.name)) {
          await ensureOwnerTask(tx, scope, owner.name);
          if (owner.name === "brain-svc" && scope.subjectType === "user")
            await ensureOwnerTask(tx, scope, "brain-adult-footprint");
        } else if (scope.subjectType === "learner") {
          const [learner] = rows(
            await tx.execute(sql`SELECT id,user_id FROM learners WHERE id=${scope.subjectId}::uuid
            AND tenant_id=${scope.tenantId}::uuid`),
          );
          if (!learner) throw Error("learner_scope_required");
          const aliases = [...new Set<string>([learner.id, learner.user_id].filter(Boolean))];
          const collisions = rows(
            await tx.execute(sql`SELECT 1 FROM learners WHERE id<>${learner.id}::uuid AND
            (id IN (${sql.join(
              aliases.map((id) => sql`${id}::uuid`),
              sql`, `,
            )}) OR user_id IN (${sql.join(
              aliases.map((id) => sql`${id}::uuid`),
              sql`, `,
            )})) LIMIT 1`),
          );
          if (collisions.length) throw Error("learner_alias_ambiguous");
          await eraseLearnerRows(tx, owner.name, scope, aliases, counts);
        } else {
          // These three inventories are keyed to learners. Adult authorship
          // of feedback is the exception and is scoped separately.
          if (owner.name === "tutor-svc")
            await remove(
              tx,
              counts,
              "scratch_pad_feedback",
              sql`tenant_id=${scope.tenantId} AND actor_id=${scope.subjectId}`,
            );
        }
      });
      if ((SERVICE_OWNERS as readonly string[]).includes(owner.name)) {
        return dispatchInternalOwner(db, owner.name, scope, body, options.reconcile ?? false);
      }
      if (owner.name === "external-model-processors") await checkProcessorTasks(db, scope);
      return { service: owner.name, ok: true, counts };
    } catch (error) {
      if (error instanceof Error && error.message === "owner_confirmation_pending:problem-object-store") {
        await db.transaction(async (tx: any) => {
          await tx.execute(sql`SELECT set_config('app.tenant_id',${scope.tenantId},true)`);
          await ensureOwnerTask(tx, scope, "problem-object-store");
        });
      }
      const reason =
        error instanceof Error &&
        /^(owner_confirmation_pending|model_processor_inventory_unconfigured|family_scope_required|learner_scope_required|learner_alias_ambiguous|scratch_object_scope_unverified)\b/.test(
          error.message,
        )
          ? error.message
          : "owner_erasure_incomplete";
      return { service: owner.name, ok: false, counts: {}, error: reason, retryable: true };
    }
  };
}
