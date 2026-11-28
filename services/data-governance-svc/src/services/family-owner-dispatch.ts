import { familyErasureOwnerTasks } from "@aivo/db";
import { sql } from "drizzle-orm";
import { httpGovernanceFetch, type SubscriberResult } from "../orchestrator/subscribers.js";
import { ownerProofs, validProof } from "./family-owner-proof.js";

type Scope = { tenantId: string; subjectId: string; subjectType: string; dsarId: string };
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
const inTenant = async <T>(db: any, tenantId: string, fn: (tx: any) => Promise<T>): Promise<T> =>
  db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${tenantId},true)`);
    return fn(tx);
  });

export function ensureOwnerTask(tx: any, scope: Scope, owner: string) {
  return tx.execute(sql`INSERT INTO ${familyErasureOwnerTasks}(dsar_id,tenant_id,owner)
    VALUES(${scope.dsarId}::uuid,${scope.tenantId}::uuid,${owner}) ON CONFLICT(dsar_id,owner) DO NOTHING`);
}
export async function dispatchInternalOwner(
  db: any,
  owner: string,
  scope: Scope,
  body: Record<string, unknown>,
  reconcile: boolean,
): Promise<SubscriberResult> {
  const where = sql`tenant_id=${scope.tenantId}::uuid AND dsar_id=${scope.dsarId}::uuid AND owner=${owner}`;
  const task = await inTenant(db, scope.tenantId, async (tx) => {
    if (owner === "brain-svc" && scope.subjectType === "user")
      await ownerProofs(tx, ["brain-adult-footprint"], scope);
    const [prior] = rows(
      await tx.execute(
        sql`SELECT confirmed_result FROM ${familyErasureOwnerTasks} WHERE ${where} AND status='confirmed'`,
      ),
    );
    if (prior && !reconcile) return { cached: prior.confirmed_result };
    return rows(
      await tx.execute(sql`UPDATE ${familyErasureOwnerTasks} SET status='dispatching',attempts=attempts+1,
      next_attempt_at=now()+interval '20 seconds' WHERE ${where} AND ((status IN ('queued','dispatching') AND next_attempt_at<=now()) OR (status='confirmed' AND ${reconcile})) RETURNING id,attempts,confirmed_result`),
    )[0];
  });
  if (task?.cached) return task.cached;
  const pending = { service: owner, ok: false, counts: {}, retryable: true, error: "owner_dispatch_pending" };
  if (!task) return pending;
  const endpoint = process.env[owner.replaceAll("-", "_").toUpperCase() + "_URL"];
  const result: SubscriberResult = endpoint
    ? await httpGovernanceFetch({ name: owner, baseUrl: endpoint }, "/__governance/erase", body)
    : { ...pending, error: "owner_endpoint_unconfigured" };
  const cumulative = { ...result };
  if (result.ok && task.confirmed_result) {
    for (const field of ["counts", "anonymizedCounts"] as const) {
      const previous = task.confirmed_result[field] as Record<string, number> | undefined;
      if (!previous) continue;
      const totals = { ...previous };
      for (const [key, delta] of Object.entries(result[field] ?? {}))
        totals[key] = (totals[key] ?? 0) + delta;
      cumulative[field] = totals;
    }
  }
  await inTenant(db, scope.tenantId, async (tx) => {
    await tx.execute(sql`UPDATE ${familyErasureOwnerTasks} SET status=${result.ok ? "confirmed" : "queued"},
      confirmed_result=coalesce(${result.ok ? JSON.stringify(cumulative) : null}::jsonb,confirmed_result),
      next_attempt_at=now()+interval '30 seconds' WHERE ${where} AND status='dispatching' AND attempts=${task.attempts}`);
  });
  return result;
}
export async function checkProcessorTasks(db: any, scope: Scope) {
  await inTenant(db, scope.tenantId, async (tx) => {
    await ownerProofs(tx, ["model-inventory"], scope);
    const [record] = rows(
      await tx.execute(sql`SELECT proof FROM family_erasure_owner_proofs WHERE
      dsar_id=${scope.dsarId}::uuid AND tenant_id=${scope.tenantId}::uuid AND owner='model-inventory'`),
    );
    if (!validProof(record?.proof) || record.proof.disposition !== "inventory")
      throw Error("model_inventory_unverified");
    const names = record.proof.processors!.map((p: { owner: string }) => p.owner);
    if (names.length) await ownerProofs(tx, names, scope);
  });
}

// Operators review the subject's historical usage ledger, including transfers
// before a provider was disabled. Only the signed inventory creates processor
// tasks. No learner ID, tenant ID, content or DSAR is sent outside governance.
async function deliverProcessorTask(tx: any, task: any, send: typeof fetch = fetch) {
  if (task.status === "confirmed" || task.status === "dispatched") return task.status;
  const adapters = JSON.parse(process.env.FAMILY_ERASURE_PROCESSOR_ADAPTERS ?? "{}");
  const adapter = Object.hasOwn(adapters, task.owner) ? adapters[task.owner] : undefined;
  // No deletion API or no approved adapter: the operator queue owns delivery.
  if (!adapter) return "manual_required";
  const url = new URL(adapter.url);
  const token = process.env["FAMILY_ERASURE_TOKEN_" + String(task.owner).replace(/-/g, "_").toUpperCase()];
  if (url.protocol !== "https:" || url.username || url.password || !token)
    throw Error("processor_adapter_unconfigured");
  const result = await send(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + token,
      "idempotency-key": task.id,
    },
    body: JSON.stringify({ operation: "erase", requestId: task.id, recordReferences: task.provider_refs }),
  });
  if (!result.ok) throw Error("processor_request_failed");
  // A 2xx acknowledges delivery only. Fulfilment still requires the owner's
  // independently signed final confirmation for this subject and DSAR.
  await tx.execute(
    sql`UPDATE ${familyErasureOwnerTasks} SET status='dispatched',dispatched_at=clock_timestamp() WHERE id=${task.id}::uuid`,
  );
  return "dispatched";
}

export async function guardedProcessorTask(
  db: any,
  tenantId: string,
  dsarId: string,
  owner: string,
  action: (tx: any, task: any) => Promise<unknown>,
) {
  return inTenant(db, tenantId, async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"privacy-hold:" + tenantId},0))`);
    const [task] = rows(
      await tx.execute(sql`SELECT w.* FROM ${familyErasureOwnerTasks} w
      JOIN family_deletion_subjects s ON s.dsar_id=w.dsar_id JOIN dsar_requests d ON d.id=s.dsar_id
      JOIN account_deletion_requests q ON q.id=s.request_id JOIN tenants t ON t.id=q.tenant_id
      LEFT JOIN learners l ON l.id=s.subject_id AND s.subject_type='learner'
      WHERE w.tenant_id=${tenantId}::uuid AND d.tenant_id=w.tenant_id AND q.tenant_id=w.tenant_id AND w.dsar_id=${dsarId}::uuid AND w.owner=${owner}
       AND s.disposition='erase' AND q.status='processing' AND q.billing_receipt IS NOT NULL
       AND d.status IN ('approved','fulfilling') AND d.type='erasure' AND d.identity_verified
       AND ((s.subject_type='user' AND s.subject_id=q.user_id) OR (t.type='B2C_FAMILY' AND l.tenant_id=q.tenant_id AND l.parent_id=q.user_id))
       AND NOT EXISTS(SELECT 1 FROM legal_holds WHERE tenant_id=w.tenant_id AND released_at IS NULL AND (expires_at IS NULL OR expires_at>now()) AND
         ((scope_type='tenant' AND scope_id=w.tenant_id::text) OR (scope_type='learner' AND scope_id=s.subject_id::text)
          OR (scope_type='district' AND scope_id IN (l.district_id,s.district_id)))) FOR UPDATE OF w`),
    );
    if (!task) throw Error("processor_task_on_hold");
    return action(tx, task);
  });
}

export async function attemptProcessorDelivery(
  db: any,
  tenant: string,
  dsar: string,
  owner: string,
  send: typeof fetch = fetch,
) {
  return guardedProcessorTask(db, tenant, dsar, owner, async (tx, task) => {
    if (!owner.startsWith("processor-")) throw Error("not_a_processor");
    if (task.status === "confirmed" || task.status === "dispatched") return task.status;
    if (new Date(task.next_attempt_at).getTime() > Date.now()) return "retry_scheduled";
    await tx.execute(
      sql`UPDATE ${familyErasureOwnerTasks} SET attempts=attempts+1,next_attempt_at=now()+interval '5 minutes' WHERE id=${task.id}::uuid`,
    );
    try {
      return await deliverProcessorTask(tx, task, send);
    } catch {
      return "retry_scheduled";
    }
  });
}
