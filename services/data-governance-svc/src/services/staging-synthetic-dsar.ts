/**
 * S15 staging-only synthetic DSAR operator.
 *
 * A family erasure normally waits for a person: identity verification, DSAR
 * assignment, approval and a freshly stepped-up `data:erase` fulfillment. The
 * staging acceptance run (S15) has no person, so for SYNTHETIC persona
 * tenants only, this operator walks the same DSAR state machine itself and
 * then runs the same fulfillment as the operator route
 * (`fulfillErasureDsar`). Nothing else is skipped: the owner fan-out, legal
 * holds, ownership checks, export purge, identity confirmation, offline-copy
 * proofs and the family queue's own receipt checks all still run, so a
 * missing owner receipt still holds the request.
 *
 * Three gates, all required:
 *   1. `NODE_ENV` is `staging` or `test`, and `AIVO_DEPLOY_ENV` is not
 *      `production` (production pods run `NODE_ENV=production`).
 *   2. The tenant is listed in `AIVO_STAGING_SYNTHETIC_TENANTS`.
 *   3. The tenant row is marked `settings.syntheticPersona = true`, which only
 *      the staging persona seeder writes.
 */
import { sql } from "drizzle-orm";
import type { Actor } from "../routes/context.js";
import { approveDsar, assignDsar, getDsar, verifyIdentity, type DsarRequest } from "./dsar-store.js";
import { fulfillErasureDsar, type EraseFn } from "./dsar-erasure-fulfillment.js";
import { dataGovernanceRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_NODE_ENVS = new Set(["staging", "test"]);

/** The fixed identity the synthetic operator acts and is audited as. */
export const STAGING_SYNTHETIC_OPERATOR_ID = "5a7e0000-0000-4000-8000-00000000d5a7";
const OPERATOR: Actor = {
  actorId: STAGING_SYNTHETIC_OPERATOR_ID,
  actorRole: "staging_synthetic_operator",
  tenantId: null,
  authSessionId: null,
};

export function resolveStagingSyntheticOperator(
  env: Record<string, string | undefined> = process.env,
): { tenantIds: string[] } | null {
  const nodeEnv = String(env.NODE_ENV ?? "").trim().toLowerCase();
  const deployEnv = String(env.AIVO_DEPLOY_ENV ?? "").trim().toLowerCase();
  if (!ALLOWED_NODE_ENVS.has(nodeEnv) || deployEnv === "production") return null;
  const tenantIds = [
    ...new Set(
      String(env.AIVO_STAGING_SYNTHETIC_TENANTS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => UUID_RE.test(s)),
    ),
  ];
  return tenantIds.length > 0 ? { tenantIds } : null;
}

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

export type SyntheticDsarStep =
  | { dsarId: string; outcome: "fulfilled" }
  | { dsarId: string; outcome: "held"; status: number; reason: string };

/**
 * Advance every open erasure DSAR of a synthetic tenant's processing family
 * deletion request as far as it will go. Returns one entry per DSAR touched;
 * an empty list when the operator is not enabled.
 */
export async function advanceSyntheticDsars(
  db: any,
  erase: EraseFn,
  env: Record<string, string | undefined> = process.env,
): Promise<SyntheticDsarStep[]> {
  const gate = resolveStagingSyntheticOperator(env);
  if (!gate) return [];
  const candidates = rows(
    await db.execute(sql`SELECT d.id AS dsar_id FROM family_deletion_subjects s
      JOIN account_deletion_requests q ON q.id = s.request_id
      JOIN tenants t ON t.id = q.tenant_id
      JOIN dsar_requests d ON d.id = s.dsar_id AND d.tenant_id = q.tenant_id
      WHERE q.status = 'processing' AND s.disposition = 'erase' AND d.type = 'erasure'
        AND d.status IN ('intake','identity_verification','assigned','approved','fulfilling')
        AND q.tenant_id::text IN (${sql.join(gate.tenantIds.map((t) => sql`${t}`), sql`, `)})
        AND COALESCE(t.settings->>'syntheticPersona', 'false') = 'true'
      ORDER BY d.created_at, d.id LIMIT 20`),
  );
  const steps: SyntheticDsarStep[] = [];
  for (const { dsar_id: dsarId } of candidates) {
    let record: DsarRequest | undefined = await getDsar(dsarId);
    if (record?.status === "intake") record = await verifyIdentity(dsarId, "staging_synthetic_persona", OPERATOR);
    if (record?.status === "identity_verification") record = await assignDsar(dsarId, STAGING_SYNTHETIC_OPERATOR_ID, OPERATOR);
    if (record?.status === "assigned") record = await approveDsar(dsarId, OPERATOR);
    if (!record || (record.status !== "approved" && record.status !== "fulfilling")) continue;
    const done = await fulfillErasureDsar(record, OPERATOR, erase);
    if (done.ok) {
      steps.push({ dsarId, outcome: "fulfilled" });
    } else {
      const reason = typeof done.body.error === "string" ? done.body.error : "held";
      steps.push({ dsarId, outcome: "held", status: done.status, reason });
      dataGovernanceRouteLog.logger.warn(
        { dsarId, status: done.status, reason },
        "staging synthetic DSAR operator could not fulfil an erasure",
      );
    }
  }
  return steps;
}
