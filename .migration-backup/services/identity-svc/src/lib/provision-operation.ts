import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

export class ProvisionOperationError extends Error {
  constructor(public statusCode: number, public code: string) { super(code); }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

/** One transaction owns the operation, canonical child and response receipt.
 * An uncertain response can be replayed; no placeholder success is returned.
 */
export async function runProvisionOperation(
  db: any,
  input: { actorId: string; tenantId: string; key: string; body: unknown; actorRole?: string },
  perform: (tx: any) => Promise<{ statusCode: number; payload: any }>,
): Promise<{ statusCode: number; payload: any; replayed: boolean }> {
  if (![input.tenantId, input.actorId].every(v => /^[0-9a-f-]{36}$/i.test(v))) throw new ProvisionOperationError(403, "invalid_provision_scope");
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/.test(input.key)) {
    throw new ProvisionOperationError(428, "idempotency_key_required");
  }
  const keyHash = createHash("sha256").update(input.key).digest("hex");
  const bodyHash = createHash("sha256").update(canonical(input.body)).digest("hex");
  return db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${input.tenantId}, true)`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.tenantId + ":" + input.actorId + ":" + keyHash}, 0))`);
    const actors = await tx.execute(sql`SELECT role, tenant_id, deactivated_at FROM users WHERE id = ${input.actorId}::uuid FOR SHARE`);
    const actor = (Array.isArray(actors) ? actors : actors.rows)[0];
    if (!actor || actor.deactivated_at || (input.actorRole && actor.role !== input.actorRole) || (actor.role !== "PLATFORM_ADMIN" && actor.tenant_id !== input.tenantId)) throw new ProvisionOperationError(403, "provision_access_revoked");
    const rows = await tx.execute(sql`SELECT o.body_hash, o.response_json, o.status_code, l.parent_id FROM learner_provision_operations o JOIN learners l ON l.id = o.learner_id AND l.tenant_id = o.tenant_id WHERE o.tenant_id = ${input.tenantId}::uuid AND o.actor_id = ${input.actorId}::uuid AND o.operation_hash = ${keyHash}`);
    const prior = (Array.isArray(rows) ? rows : rows.rows)[0];
    if (prior) {
      if (actor.role === "PARENT" && prior.parent_id !== input.actorId) throw new ProvisionOperationError(403, "provision_access_revoked");
      if (prior.body_hash !== bodyHash) throw new ProvisionOperationError(409, "idempotency_conflict");
      return { statusCode: prior.status_code, payload: prior.response_json, replayed: true };
    }
    // Serialize distinct operations against a seat limit too.
    await tx.execute(sql`SELECT id FROM tenants WHERE id = ${input.tenantId}::uuid FOR UPDATE`);
    const result = await perform(tx);
    if (result.statusCode >= 400) {
      throw Object.assign(new Error("provision_rejected"), { provisionResult: result });
    }
    const learnerId = result.payload?.learner?.id;
    if (!learnerId) throw new Error("provision_missing_canonical_learner");
    await tx.execute(sql`INSERT INTO learner_provision_operations(tenant_id, actor_id, operation_hash, body_hash, learner_id, status_code, response_json) VALUES (${input.tenantId}::uuid, ${input.actorId}::uuid, ${keyHash}, ${bodyHash}, ${learnerId}::uuid, ${result.statusCode}, ${JSON.stringify(result.payload)}::jsonb)`);
    return { ...result, replayed: false };
  });
}
