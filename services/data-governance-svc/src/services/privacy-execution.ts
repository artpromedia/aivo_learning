import { createHash, randomUUID } from "node:crypto";
import * as schema from "@aivo/db";
import {
  appendAudit,
  auditEvents,
  LEARNER_LIFECYCLE_INVENTORY,
} from "@aivo/db";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { and, inArray, eq, or, sql, is } from "drizzle-orm";
import { putArtifact } from "../lib/export-storage.js";
import {
  governanceSubscribers,
  httpGovernanceFetch,
  GOVERNANCE_OWNERS,
} from "../orchestrator/subscribers.js";
import { purgeSubjectExportArtifacts } from "../lib/export-artifact-purge.js";
import { deleteArtifact } from "../lib/export-storage.js";
import { exportArtifactStore } from "./export-artifact-store.js";

type Disposition = "purge" | "anonymize" | "retain" | "detach";
export interface PrivacyClassPolicy {
  table: string;
  owner: string;
  disposition: Disposition;
  basis: string;
  exportFields: string[];
  retentionDays: number | null;
  anonymize?: Record<string, null | "[redacted]">;
}
export interface PrivacyManifest {
  version: string;
  classes: PrivacyClassPolicy[];
  externalOwners: string[];
}
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
function canonical(v: any): string {
  return Array.isArray(v)
    ? `[${v.map(canonical).join(",")}]`
    : v && typeof v === "object"
      ? `{${Object.keys(v)
          .sort()
          .filter((k) => v[k] !== undefined)
          .map((k) => JSON.stringify(k) + ":" + canonical(v[k]))
          .join(",")}}`
      : (JSON.stringify(v) ?? "null");
}
export const privacyManifestDigest = (v: unknown) =>
  createHash("sha256").update(canonical(v)).digest("hex");
const digest = privacyManifestDigest;
const SECRET =
  /password|secret|token|credential|private_key|public_key|pin_hash|response_json|operation_hash|api_key|signing_key|encryption_key|access_key|bearer|jwt|passcode|recovery_code|verification_code|code_hash/i;
const CREDENTIAL_TABLES = new Set([
  "sessions",
  "admin_sessions",
  "mfa_codes",
  "mfa_recovery_codes",
  "password_history",
  "password_reset_tokens",
  "webauthn_credentials",
  "webauthn_challenges",
]);
const CREDENTIAL_METADATA = new Set([
  "id",
  "user_id",
  "tenant_id",
  "created_at",
  "expires_at",
  "provider",
  "amr",
  "acr",
  "authenticated_at",
  "mfa_at",
  "label",
  "device_type",
  "transports",
  "backed_up",
  "last_used_at",
  "consumed_at",
]);
function exportFieldAllowed(table: string, field: string) {
  return (
    !SECRET.test(field) &&
    (!CREDENTIAL_TABLES.has(table) || CREDENTIAL_METADATA.has(field))
  );
}
export class PrivacyExecutionError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
  ) {
    super(code);
  }
}

function catalog() {
  const tables = schema as Record<string, any>;
  const declared = new Map<string, readonly string[]>(
    LEARNER_LIFECYCLE_INVENTORY.map(([key, , fields]) => [key, fields]),
  );
  for (const key of declared.keys())
    if (!is(tables[key], PgTable))
      throw Error("privacy_schema_inventory_drift");
  const result = [];
  const seen = new Set<string>();
  for (const [key, table] of Object.entries(tables)) {
    if (!is(table, PgTable)) continue;
    const config = getTableConfig(table);
    if (config.schema && config.schema !== "public") continue;
    const name = config.name;
    if (seen.has(name)) continue;
    const fields = new Set<string>(declared.get(key) ?? []);
    for (const column of config.columns)
      if (
        [
          "learner_id",
          "user_id",
          "child_id",
          "subject_id",
          "learner_ids",
        ].includes(column.name)
      )
        fields.add(column.name);
    if (["users", "learners"].includes(name)) fields.add("id");
    if (!fields.size) continue;
    seen.add(name);
    result.push({
      key,
      name,
      fields: [...fields],
      table,
      config,
      columns: new Map(config.columns.map((c) => [c.name, c])),
    });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
export function privacyExecutionCatalog() {
  return catalog().map((t) => ({
    table: t.name,
    subjectFields: t.fields,
    exportableFields: [...t.columns.keys()].filter((k) =>
      exportFieldAllowed(t.name, k),
    ),
    ownerReviewRequired: true,
  }));
}
export function validatePrivacyManifest(value: any): value is PrivacyManifest {
  if (
    !value ||
    typeof value.version !== "string" ||
    !/^[A-Za-z0-9_.-]{3,80}$/.test(value.version) ||
    !Array.isArray(value.classes) ||
    !value.classes.length ||
    !Array.isArray(value.externalOwners) ||
    value.externalOwners.some(
      (v: any) =>
        typeof v !== "string" || !GOVERNANCE_OWNERS.some((o) => o.name === v),
    ) ||
    new Set(value.externalOwners).size !== value.externalOwners.length
  )
    return false;
  const known = new Map(catalog().map((t) => [t.name, t]));
  const seen = new Set();
  for (const p of value.classes) {
    const t = known.get(p.table);
    if (
      !t ||
      seen.has(p.table) ||
      !["purge", "anonymize", "retain", "detach"].includes(p.disposition) ||
      typeof p.owner !== "string" ||
      !p.owner ||
      typeof p.basis !== "string" ||
      p.basis.trim().length < 10 ||
      !Array.isArray(p.exportFields) ||
      p.exportFields.some(
        (f: any) => !t.columns.has(f) || !exportFieldAllowed(t.name, f),
      ) ||
      !(
        p.retentionDays === null ||
        (Number.isSafeInteger(p.retentionDays) && p.retentionDays > 0)
      )
    )
      return false;
    if (p.disposition === "anonymize") {
      if (!p.anonymize || !Object.keys(p.anonymize).length) return false;
      for (const [name, value] of Object.entries(p.anonymize)) {
        const column = t.columns.get(name);
        if (
          !column ||
          column.primary ||
          t.fields.includes(name as never) ||
          !(value === null || value === "[redacted]") ||
          (value === null && column.notNull)
        )
          return false;
      }
    }
    if (
      t.fields.includes("learner_ids" as never) &&
      !["detach", "retain"].includes(p.disposition)
    )
      return false;
    if (
      ["audit_events", "admin_audit_log"].includes(p.table) &&
      p.disposition !== "retain"
    )
      return false;
    seen.add(p.table);
  }
  return true;
}
function subjectPredicate(
  t: ReturnType<typeof catalog>[number],
  aliases: string[],
  tenantId: string,
) {
  const predicates = t.fields.map((name) =>
    name === "learner_ids"
      ? sql`to_jsonb(${t.columns.get(name)}) ?| ARRAY[${sql.join(
          aliases.map((a) => sql`${a}`),
          sql`, `,
        )}]::text[]`
      : inArray(t.columns.get(name)!, aliases),
  );
  return and(
    or(...predicates),
    t.columns.has("tenant_id")
      ? eq(t.columns.get("tenant_id")!, tenantId)
      : undefined,
  )!;
}
async function subject(db: any, tenantId: string, subjectId: string) {
  const data = rows(
    await db.execute(
      sql`SELECT id,user_id,district_id FROM learners WHERE tenant_id=${tenantId}::uuid AND (id=${subjectId}::uuid OR user_id=${subjectId}::uuid)`,
    ),
  );
  if (data.length !== 1)
    throw new PrivacyExecutionError(404, "privacy_subject_not_found");
  return {
    learnerId: data[0].id,
    aliases: [data[0].id, data[0].user_id],
    districtId: data[0].district_id,
  };
}
async function hold(
  db: any,
  tenantId: string,
  aliases: string[],
  districtId: string | null,
) {
  const found = rows(
    await db.execute(
      sql`SELECT id FROM legal_holds WHERE tenant_id=${tenantId}::uuid AND released_at IS NULL AND (expires_at IS NULL OR expires_at>now()) AND ((scope_type='tenant' AND scope_id=${tenantId}) OR (scope_type='district' AND scope_id=${districtId}) OR (scope_type='learner' AND scope_id=ANY(ARRAY[${sql.join(
        aliases.map((a) => sql`${a}`),
        sql`, `,
      )}]::text[]))) LIMIT 1`,
    ),
  );
  return found.length > 0;
}

/** Bounded, indexed probes replace a single timeout-prone UNION over all classes. */
export async function planPrivacyExecution(
  db: any,
  input: {
    tenantId: string;
    subjectId: string;
    operation: "export" | "erase" | "retention";
    policyId: string;
    actorId: string;
    operationKey: string;
  },
) {
  if (!/^[A-Za-z0-9_.:-]{16,128}$/.test(input.operationKey))
    throw new PrivacyExecutionError(428, "idempotency_key_required");
  return db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT set_config('app.tenant_id',${input.tenantId},true)`,
    );
    const actor = rows(
      await tx.execute(
        sql`SELECT 1 FROM users WHERE id=${input.actorId}::uuid AND role='PLATFORM_ADMIN' AND deactivated_at IS NULL FOR SHARE`,
      ),
    );
    if (!actor.length)
      throw new PrivacyExecutionError(403, "privacy_operator_required");
    const policy = rows(
      await tx.execute(
        sql`SELECT * FROM privacy_execution_policies WHERE id=${input.policyId}::uuid AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND revoked_at IS NULL FOR SHARE`,
      ),
    )[0];
    if (
      !policy ||
      !validatePrivacyManifest(policy.manifest_json) ||
      digest(policy.manifest_json) !== policy.manifest_hash
    )
      throw new PrivacyExecutionError(
        409,
        "approved_privacy_manifest_required",
      );
    const operationHash = digest(input.operationKey),
      requestHash = digest({ ...input, operationKey: undefined });
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.tenantId + input.actorId + operationHash},0))`,
    );
    const prior = rows(
      await tx.execute(
        sql`SELECT * FROM privacy_execution_jobs WHERE tenant_id=${input.tenantId}::uuid AND requested_by=${input.actorId}::uuid AND operation_hash=${operationHash}`,
      ),
    )[0];
    if (prior) {
      if (prior.request_hash !== requestHash)
        throw new PrivacyExecutionError(409, "idempotency_conflict");
      return prior;
    }
    const target = await subject(tx, input.tenantId, input.subjectId);
    const manifest = policy.manifest_json as PrivacyManifest;
    if (input.operation === "retention" && manifest.externalOwners.length)
      throw new PrivacyExecutionError(
        409,
        "retention_external_owner_policy_required",
      );
    const classes = new Map(manifest.classes.map((p) => [p.table, p]));
    const populated: any[] = [];
    const unclassified: string[] = [];
    await tx.execute(sql`SET LOCAL statement_timeout='5s'`);
    for (const t of catalog()) {
      const exists = rows(
        await tx
          .select({ present: sql`1` })
          .from(t.table)
          .where(subjectPredicate(t, target.aliases, input.tenantId))
          .limit(1),
      );
      if (!exists.length) continue;
      const p = classes.get(t.name);
      if (!p) {
        if (input.operation !== "retention") unclassified.push(t.name);
        continue;
      }
      populated.push({
        table: t.name,
        disposition: p.disposition,
        owner: p.owner,
      });
    }
    // Parent deletes must never cascade into a class retained or absent from
    // the reviewed manifest. Order child classes first, before deleting parents.
    const foreignKeys = rows(
      await tx.execute(
        sql`SELECT p.relname AS parent,c.relname AS child,k.confdeltype AS action FROM pg_constraint k JOIN pg_class p ON p.oid=k.confrelid JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=p.relnamespace WHERE k.contype='f' AND n.nspname='public'`,
      ),
    );
    const purged = new Set(
      manifest.classes
        .filter((p) => p.disposition === "purge")
        .map((p) => p.table),
    );
    const cascadeUnreviewed = foreignKeys
      .filter(
        (fk: any) =>
          fk.action === "c" && purged.has(fk.parent) && !purged.has(fk.child),
      )
      .map((fk: any) => fk.parent + "->" + fk.child);
    if (input.operation !== "export" && cascadeUnreviewed.length)
      throw new PrivacyExecutionError(
        409,
        "privacy_cascade_policy_review_required",
      );
    const pending = [...populated];
    populated.length = 0;
    while (pending.length && input.operation !== "export") {
      const index = pending.findIndex(
        (p) =>
          !foreignKeys.some(
            (fk: any) =>
              fk.parent === p.table &&
              fk.child !== p.table &&
              pending.some((c) => c.table === fk.child),
          ),
      );
      if (index < 0)
        throw new PrivacyExecutionError(
          409,
          "privacy_dependency_cycle_review_required",
        );
      populated.push(pending.splice(index, 1)[0]);
    }
    if (input.operation === "export") populated.push(...pending);
    const blocked =
      unclassified.length > 0 ||
      (input.operation !== "export" &&
        (await hold(tx, input.tenantId, target.aliases, target.districtId)));
    const plan = {
      version: "privacy-plan/v1",
      aliases: target.aliases,
      districtId: target.districtId,
      classes: populated,
      unclassified,
      externalOwners: manifest.externalOwners,
      manifestHash: policy.manifest_hash,
      asOf: new Date().toISOString(),
      scope: "declared_classes",
      coverage: "direct_subject_fields",
    };
    return rows(
      await tx.execute(
        sql`INSERT INTO privacy_execution_jobs(tenant_id,subject_id,operation,policy_id,requested_by,operation_hash,request_hash,status,plan_json) VALUES(${input.tenantId}::uuid,${target.learnerId}::uuid,${input.operation},${policy.id}::uuid,${input.actorId}::uuid,${operationHash},${requestHash},${blocked ? "blocked" : "planned"},${JSON.stringify(plan)}::jsonb) RETURNING *`,
      ),
    )[0];
  });
}

/** Each claim commits one bounded batch and a checkpoint. DB/worker failure
 * leaves it resumable; no full erasure claim is made without external receipts.
 */
export async function executePrivacyBatch(
  db: any,
  jobId: string,
  tenantId: string,
) {
  const lease = randomUUID();
  const job = await db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tenantId},true)`);
    return rows(
      await tx.execute(
        sql`UPDATE privacy_execution_jobs SET status='running',lease_token=${lease}::uuid,lease_until=now()+interval '60 seconds',updated_at=now() WHERE id=${jobId}::uuid AND tenant_id=${tenantId}::uuid AND status IN ('planned','partial','running','blocked') AND jsonb_array_length(plan_json->'unclassified')=0 AND (lease_until IS NULL OR lease_until<now()) RETURNING *`,
      ),
    )[0];
  });
  if (!job) throw new PrivacyExecutionError(409, "privacy_job_not_claimable");
  try {
    return await db.transaction(async (tx: any) => {
      await tx.execute(
        sql`SELECT set_config('app.tenant_id',${job.tenant_id},true),set_config('app.privacy_lease_token',${lease},true)`,
      );
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${"privacy-hold:" + job.tenant_id},0))`,
      );
      await tx.execute(
        sql`SELECT id FROM privacy_execution_jobs WHERE id=${job.id}::uuid AND lease_token=${lease}::uuid FOR UPDATE`,
      );
      const policy = rows(
        await tx.execute(
          sql`SELECT * FROM privacy_execution_policies WHERE id=${job.policy_id}::uuid AND revoked_at IS NULL AND approved_by IS NOT NULL FOR SHARE`,
        ),
      )[0];
      if (
        !policy ||
        policy.manifest_hash !== job.plan_json.manifestHash ||
        digest(policy.manifest_json) !== policy.manifest_hash
      )
        throw new PrivacyExecutionError(409, "privacy_policy_changed");
      const actor = rows(
        await tx.execute(
          sql`SELECT 1 FROM users WHERE id=${job.requested_by}::uuid AND role='PLATFORM_ADMIN' AND deactivated_at IS NULL FOR SHARE`,
        ),
      );
      if (!actor.length)
        throw new PrivacyExecutionError(403, "privacy_operator_revoked");
      const checkpoint = { ...(job.checkpoint_json ?? {}) };
      if (
        job.operation !== "export" &&
        (await hold(
          tx,
          job.tenant_id,
          job.plan_json.aliases,
          job.plan_json.districtId,
        ))
      ) {
        await tx.execute(
          sql`UPDATE privacy_execution_jobs SET status='blocked',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=${job.id}::uuid`,
        );
        return { id: job.id, status: "blocked", reason: "legal_hold" };
      }
      if (job.operation === "erase" && !checkpoint.__exportsPurged) {
        for (const alias of job.plan_json.aliases) {
          const purge = await purgeSubjectExportArtifacts(alias);
          if (!purge.complete)
            throw new PrivacyExecutionError(
              503,
              "privacy_export_purge_pending",
            );
        }
        checkpoint.__exportsPurged = true;
      }
      if (job.operation === "erase")
        for (const alias of job.plan_json.aliases)
          await tx.execute(
            sql`INSERT INTO privacy_erasure_fences(tenant_id,subject_id,job_id) VALUES(${job.tenant_id}::uuid,${alias}::uuid,${job.id}::uuid) ON CONFLICT(tenant_id,subject_id) DO NOTHING`,
          );
      const policies = new Map(
        (policy.manifest_json as PrivacyManifest).classes.map((p) => [
          p.table,
          p,
        ]),
      );
      const next = job.plan_json.classes.find(
        (c: any) => !checkpoint[c.table]?.complete,
      );
      if (next) {
        const t = catalog().find((t) => t.name === next.table)!;
        const p = policies.get(t.name)!;
        let predicate = subjectPredicate(
          t,
          job.plan_json.aliases,
          job.tenant_id,
        );
        const pkColumns = t.config.columns.filter((c) => c.primary);
        const keys = pkColumns.length
          ? pkColumns
          : (t.config.primaryKeys[0]?.columns ?? []);
        if (!keys.length)
          throw new PrivacyExecutionError(
            409,
            "privacy_composite_key_review_required",
          );
        if (job.operation === "retention") {
          if (p.retentionDays === null) {
            checkpoint[t.name] = {
              complete: true,
              retained: true,
              basis: p.basis,
            };
          } else {
            const created = t.columns.get("created_at");
            if (!created)
              throw new PrivacyExecutionError(
                409,
                "retention_clock_review_required",
              );
            const cutoff = new Date(
              new Date(job.plan_json.asOf).getTime() -
                p.retentionDays * 86400000,
            ).toISOString();
            predicate = and(predicate, sql`${created}<${cutoff}::timestamptz`)!;
          }
        }
        if (!checkpoint[t.name]?.complete) {
          if (p.disposition === "retain" && job.operation !== "export")
            checkpoint[t.name] = {
              complete: true,
              retained: true,
              basis: p.basis,
            };
          else {
            const previous = checkpoint[t.name] ?? { count: 0, cursor: null };
            const pagePredicate = previous.cursor
              ? and(
                  predicate,
                  sql`(${sql.join(keys, sql`, `)})>(${sql.join(
                    previous.cursor.map((v: unknown) => sql`${v}`),
                    sql`, `,
                  )})`,
                )
              : predicate;
            const projection: any = {};
            keys.forEach((key, i) => {
              projection[`__key${i}`] = key;
            });
            for (const f of p.exportFields) projection[f] = t.columns.get(f);
            const batch = await tx
              .select(projection)
              .from(t.table)
              .where(pagePredicate)
              .orderBy(...keys)
              .limit(200)
              .for("update");
            const batchKeys = or(
              ...batch.map((r: any) =>
                and(...keys.map((key, i) => eq(key, r[`__key${i}`]))),
              ),
            );
            if (job.operation === "export" && batch.length) {
              const data = batch.map((r: any) =>
                Object.fromEntries(
                  Object.entries(r).filter(([k]) => !k.startsWith("__key")),
                ),
              );
              const artifact = await exportArtifactStore.create({
                tenantId: job.tenant_id,
                subjectId: job.subject_id,
                scope: {
                  privacyJobId: job.id,
                  dataClass: t.name,
                  complete: false,
                },
              });
              const bytes = Buffer.from(JSON.stringify(data));
              const stored = await putArtifact(
                `privacy/${job.id}/${artifact.id}.json`,
                bytes,
              );
              const published = await exportArtifactStore.updateIf(
                artifact.id,
                ["queued", "building"],
                {
                  status: "partial",
                  storageRef: stored.storageRef,
                  sizeBytes: stored.sizeBytes,
                  checksum: createHash("sha256").update(bytes).digest("hex"),
                  completedAt: new Date(),
                },
                { requireNoActiveFence: true },
              );
              if (!published) {
                await deleteArtifact(stored.storageRef);
                throw new PrivacyExecutionError(409, "privacy_export_fenced");
              }
              previous.artifacts = [...(previous.artifacts ?? []), artifact.id];
            } else if (batch.length && p.disposition === "purge") {
              // Even reviewed child policies cannot authorize a cascade over
              // retained/unexpired/new child rows. Check the current FK graph,
              // including constraints added after planning, before deleting.
              await tx.execute(
                sql`LOCK TABLE ${t.table} IN SHARE ROW EXCLUSIVE MODE`,
              );
              const cascading = rows(
                await tx.execute(
                  sql`SELECT c.relname AS child,ARRAY(SELECT a.attname FROM unnest(k.conkey) WITH ORDINALITY x(attnum,ord) JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=x.attnum ORDER BY x.ord) AS child_columns,ARRAY(SELECT a.attname FROM unnest(k.confkey) WITH ORDINALITY x(attnum,ord) JOIN pg_attribute a ON a.attrelid=k.confrelid AND a.attnum=x.attnum ORDER BY x.ord) AS parent_columns FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid WHERE k.contype='f' AND k.confdeltype='c' AND k.confrelid=to_regclass(${"public." + t.name})`,
                ),
              );
              for (const fk of cascading) {
                const join = fk.child_columns.map(
                  (name: string, i: number) =>
                    sql`${sql.identifier("privacy_child")}.${sql.identifier(name)}=${t.columns.get(fk.parent_columns[i])!}`,
                );
                const remaining = rows(
                  await tx.execute(
                    sql`SELECT 1 FROM ${sql.identifier(fk.child)} AS privacy_child JOIN ${t.table} ON ${sql.join(join, sql` AND `)} WHERE ${batchKeys!} LIMIT 1`,
                  ),
                );
                if (remaining.length)
                  throw new PrivacyExecutionError(
                    409,
                    "privacy_cascade_rows_remain",
                  );
              }
              await tx.delete(t.table).where(batchKeys!);
            } else if (batch.length && p.disposition === "anonymize") {
              const assignments = Object.entries(p.anonymize!).map(
                ([field, value]) => sql`${sql.identifier(field)}=${value}`,
              );
              await tx.execute(
                sql`UPDATE ${t.table} SET ${sql.join(assignments, sql`, `)} WHERE ${batchKeys!}`,
              );
            } else if (batch.length && p.disposition === "detach") {
              const column = t.columns.get("learner_ids")!;
              const aliases = sql`ARRAY[${sql.join(
                job.plan_json.aliases.map((a: string) => sql`${a}`),
                sql`, `,
              )}]::text[]`;
              if (column.getSQLType() === "jsonb")
                await tx.execute(
                  sql`UPDATE ${t.table} SET learner_ids=COALESCE((SELECT jsonb_agg(value) FROM jsonb_array_elements(learner_ids) WHERE NOT(value#>>'{}'=ANY(${aliases}))),'[]'::jsonb) WHERE ${batchKeys!}`,
                );
              else
                await tx.execute(
                  sql`UPDATE ${t.table} SET learner_ids=ARRAY(SELECT value FROM unnest(learner_ids) value WHERE NOT(value::text=ANY(${aliases}))) WHERE ${batchKeys!}`,
                );
            }
            checkpoint[t.name] = {
              ...previous,
              count: previous.count + batch.length,
              cursor: batch.length
                ? keys.map((_, i) => {
                    const v = batch.at(-1)[`__key${i}`];
                    return v instanceof Date
                      ? v.toISOString()
                      : typeof v === "bigint"
                        ? v.toString()
                        : v;
                  })
                : previous.cursor,
              complete: batch.length < 200,
            };
          }
        }
      }
      const classesDone = job.plan_json.classes.every(
        (c: any) => checkpoint[c.table]?.complete,
      );
      // Dispatch one declared owner per batch. Only the authenticated
      // dispatcher can add a validated, subject/tenant/job-bound receipt.
      const ownerReceipts = { ...(checkpoint.__owners ?? {}) };
      if (classesDone && job.operation !== "retention") {
        const ownerName = job.plan_json.externalOwners.find(
          (name: string) => !ownerReceipts[name]?.ok,
        );
        if (ownerName) {
          const owner = governanceSubscribers().find(
            (o) => o.name === ownerName,
          );
          if (!owner)
            throw new PrivacyExecutionError(503, "privacy_owner_unconfigured");
          const response = await httpGovernanceFetch(
            owner,
            job.operation === "erase"
              ? "/__governance/erase"
              : "/__governance/export",
            {
              subjectId: job.subject_id,
              subjectType: "learner",
              tenantId: job.tenant_id,
              dsarId: job.id,
            },
          );
          if (response.ok && job.operation === "export") {
            const artifact = await exportArtifactStore.create({
              tenantId: job.tenant_id,
              subjectId: job.subject_id,
              scope: {
                privacyJobId: job.id,
                owner: ownerName,
                complete: false,
              },
            });
            const stored = await putArtifact(
              `privacy/${job.id}/${artifact.id}.json`,
              Buffer.from(JSON.stringify(response.bundle)),
            );
            const published = await exportArtifactStore.updateIf(
              artifact.id,
              ["queued", "building"],
              {
                status: "partial",
                storageRef: stored.storageRef,
                sizeBytes: stored.sizeBytes,
                completedAt: new Date(),
              },
              { requireNoActiveFence: true },
            );
            if (!published) {
              await deleteArtifact(stored.storageRef);
              throw new PrivacyExecutionError(409, "privacy_export_fenced");
            }
            ownerReceipts[ownerName] = {
              ok: true,
              counts: response.counts,
              artifactId: artifact.id,
            };
          } else
            ownerReceipts[ownerName] = {
              ok: response.ok,
              counts: response.counts,
              error: response.ok ? undefined : "owner_confirmation_pending",
            };
          checkpoint.__owners = ownerReceipts;
        }
      }
      const pendingOwners = job.plan_json.externalOwners.filter(
        (name: string) => !ownerReceipts[name]?.ok,
      );
      const complete = classesDone && pendingOwners.length === 0;
      const status = complete ? "complete" : "partial";
      // Completion certifies this policy's declared classes only. It cannot
      // fulfill a full DSAR or certify JSON/object ownership outside the catalog.
      const receipt = {
        version: "privacy-execution/v1",
        tenantId: job.tenant_id,
        subjectId: job.subject_id,
        operation: job.operation,
        policyHash: policy.manifest_hash,
        scope: job.plan_json.scope,
        coverage: job.plan_json.coverage,
        asOf: job.plan_json.asOf,
        classesDone,
        externalOwnersPending: pendingOwners,
        fullDsarConfirmed: false,
        checkpointDigest: digest(checkpoint),
      };
      await tx.execute(
        sql`UPDATE privacy_execution_jobs SET checkpoint_json=${JSON.stringify(checkpoint)}::jsonb,receipt_json=${JSON.stringify(receipt)}::jsonb,status=${status},lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=${job.id}::uuid AND lease_token=${lease}::uuid`,
      );
      await appendAudit(tx, "audit_events", auditEvents, {
        tenantId: job.tenant_id,
        userId: job.requested_by,
        eventType: "privacy.execution.batch",
        resourceType: "privacy_job",
        resourceId: job.id,
        details: {
          operation: job.operation,
          status,
          policyHash: policy.manifest_hash,
        },
      });
      return { id: job.id, status, receipt };
    });
  } catch (error) {
    await db.transaction(async (tx: any) => {
      await tx.execute(
        sql`SELECT set_config('app.tenant_id',${tenantId},true)`,
      );
      await tx.execute(
        sql`UPDATE privacy_execution_jobs SET status='partial',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=${job.id}::uuid AND lease_token=${lease}::uuid`,
      );
    });
    throw error;
  }
}
