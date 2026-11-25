import { createHash, randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { appendStaffAuditEvent, type StaffAuditExecutor } from "@aivo/db";
import {
  verifiedWorkforceBearer,
  staffRoleScope,
  type WorkforceContext,
  type StaffPermission,
} from "@aivo/security";

type Db = {
  transaction<T>(fn: (tx: StaffAuditExecutor) => Promise<T>): Promise<T>;
} & StaffAuditExecutor;
type Kind = "modelOversight" | "integrations";
type Row = Record<string, any>;
class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}
async function rows(tx: StaffAuditExecutor, statement: SQL): Promise<Row[]> {
  const r = await tx.execute(statement);
  return Array.isArray(r) ? r : (r as { rows: Row[] }).rows;
}
const base = "/api/staff/v1/operations/";
const mounted = {
  [base + "ai"]: "modelOversight",
  [base + "ai/holds"]: "modelOversight",
  [base + "connectors"]: "integrations",
  [base + "connectors/changes"]: "integrations",
} as const;
const tools = new WeakMap<
  FastifyInstance,
  { db: Db; verify: typeof verifiedWorkforceBearer }
>();
function references(kind: Kind) {
  return kind === "modelOversight"
    ? sql`SELECT DISTINCT model_id AS target FROM model_deployment_bindings WHERE active=true`
    : sql`SELECT canonical_id AS target FROM integration_providers`;
}
export async function workforceRuntimePolicy(
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const env = process.env.AIVO_DEPLOYMENT_ENV;
  const deps = tools.get(req.server);
  reply.header("cache-control", "private, no-store");
  const kind = mounted[req.routeOptions.url as keyof typeof mounted];
  if (!deps || !kind || !env || !/^[a-z0-9-]{1,63}$/.test(env))
    return reply.code(503).send({ error: "policy_owner_unavailable" });
  const read = req.method === "GET" || req.method === "HEAD";
  const ability: StaffPermission = `${kind}.${read ? "view" : "edit"}`;
  const scope =
    kind === "integrations"
      ? "platform"
      : `environment:${env}/service:model-serving-svc`;
  const who = await deps.verify(req.headers.authorization);
  const requestId = randomUUID();
  const audit = (
    tx: StaffAuditExecutor,
    outcome: "allowed" | "denied" | "failed",
    reason: string,
    target: string,
    ctx?: WorkforceContext,
    operation?: string,
  ) =>
    appendStaffAuditEvent(tx, {
      producerId: "admin-svc",
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      requestId,
      actorRef: who?.staffId ?? "unverified",
      activeRole: ctx?.assignment.role ?? "unverified",
      resourceType: kind,
      resourceRef: target,
      action: ability,
      scopeRef: scope,
      outcome,
      reasonCode: reason,
      sourceContext: "admin-svc",
      retentionClass: "workforce",
      policyVersion: "workforce.v1",
      assignmentRef: ctx?.assignment.id,
      epoch: ctx?.principal.epoch,
      operationId: operation,
    });
  try {
    if (!who) throw new Refusal(401, "workforce_session_required");
    const result = await deps.db.transaction(async (tx) => {
      const [row] = await rows(
        tx,
        sql`SELECT workforce_context(${who.staffId},${who.sessionId}) AS context`,
      );
      const c = row.context as WorkforceContext | null;
      if (
        !c ||
        c.assignment.role !== (kind === "integrations" ? "sys" : "ops") ||
        c.assignment.kind === "emergency" ||
        !staffRoleScope(c.assignment.role, ability) ||
        !c.assignment.permissions.includes(ability) ||
        !c.scopeKeys.includes(scope)
      )
        throw new Refusal(403, "outside_assignment");
      if (read) {
        const list = await rows(
          tx,
          sql`WITH ids AS (${references(kind)} UNION SELECT target FROM workforce_runtime_policy WHERE environment=${env} AND kind=${kind})
          SELECT ids.target,coalesce(p.held,false) AS held,coalesce(p.revision,0) AS revision FROM ids
          LEFT JOIN workforce_runtime_policy p ON p.target=ids.target AND p.kind=${kind} AND p.environment=${env} ORDER BY ids.target LIMIT 501`,
        );
        if (list.length > 500)
          throw new Refusal(503, "inventory_exceeds_bound");
        await audit(tx, "allowed", "inspect-runtime-controls", kind, c);
        return { environment: env, scope, items: list };
      }
      const b = req.body as Row;
      if (
        !b ||
        typeof b.target !== "string" ||
        !/^[A-Za-z0-9_./-]{1,120}$/.test(b.target) ||
        typeof b.held !== "boolean" ||
        !Number.isSafeInteger(b.revision) ||
        b.revision < 0 ||
        typeof b.reason !== "string" ||
        !/^[a-z][a-z0-9-]{1,63}$/.test(b.reason)
      )
        throw new Refusal(422, "invalid_policy_change");
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([env, kind, b.target])},446))`,
      );
      const [prior] = await rows(
        tx,
        sql`SELECT revision,held FROM workforce_runtime_policy WHERE environment=${env} AND kind=${kind} AND target=${b.target} FOR UPDATE`,
      );
      const hash = createHash("sha256")
        .update(
          JSON.stringify([
            "runtime-policy/v1",
            env,
            kind,
            b.target,
            b.revision,
            b.held,
            b.reason,
          ]),
        )
        .digest("hex");
      if (b.approvalId) {
        if (
          typeof b.approvalId !== "string" ||
          !/^[a-f0-9-]{36}$/i.test(b.approvalId)
        )
          throw new Refusal(422, "invalid_approval");
        const [existing] = await rows(
          tx,
          sql`SELECT consumed_at,payload_hash FROM workforce_actions WHERE id=${b.approvalId}
          AND maker_id=${who.staffId} AND maker_assignment=${c.assignment.id} AND maker_epoch=${c.principal.epoch} FOR UPDATE`,
        );
        if (existing?.payload_hash !== hash)
          throw new Refusal(409, "policy_intent_changed");
        if (existing.consumed_at)
          return { state: "already_applied", approvalId: b.approvalId };
      }
      if (
        (prior?.revision ?? 0) !== b.revision ||
        (prior?.held ?? false) === b.held
      )
        throw new Refusal(409, "policy_changed");
      const [known] = await rows(
        tx,
        sql`SELECT target FROM (${references(kind)}) t WHERE target=${b.target}`,
      );
      if (!prior && !known) throw new Refusal(404, "target_unavailable");
      if (!b.approvalId) {
        const [previous] = await rows(
          tx,
          sql`SELECT id FROM workforce_actions WHERE maker_id=${who.staffId}
          AND maker_assignment=${c.assignment.id} AND maker_epoch=${c.principal.epoch} AND payload_hash=${hash}
          AND consumed_at IS NULL AND decision IS DISTINCT FROM 'deny' AND expires_at>clock_timestamp() ORDER BY expires_at DESC LIMIT 1`,
        );
        if (previous)
          return { state: "pending_review", approvalId: previous.id };
        const [action] = await rows(
          tx,
          sql`SELECT wf_make_approval(${who.staffId},${who.sessionId},NULL,${kind},${scope},${hash},clock_timestamp()+interval '15 minutes') AS id`,
        );
        await tx.execute(sql`INSERT INTO workforce_policy_changes(action_id,environment,kind,target,expected_revision,held,reason)
          VALUES(${action.id},${env},${kind},${b.target},${b.revision},${b.held},${b.reason})`);
        await audit(tx, "allowed", "proposed-policy", b.target, c, action.id);
        return { state: "pending_review", approvalId: action.id };
      }
      const handle = req.headers["x-step-up-handle"];
      if (typeof handle !== "string" || !/^[a-f0-9-]{36}$/i.test(handle))
        throw new Refusal(403, "action_verification_required");
      await tx.execute(
        sql`SELECT wf_consume_stepup(${who.staffId},${who.sessionId},${handle},${hash})`,
      );
      await tx.execute(
        sql`SELECT wf_consume_approval(${b.approvalId},${who.staffId},${who.sessionId},${kind},${scope},${hash})`,
      );
      await tx.execute(sql`INSERT INTO workforce_runtime_policy(environment,kind,target,revision,held)
        VALUES(${env},${kind},${b.target},1,${b.held}) ON CONFLICT(environment,kind,target)
        DO UPDATE SET held=EXCLUDED.held,revision=workforce_runtime_policy.revision+1`);
      await audit(tx, "allowed", "applied-policy", b.target, c, b.approvalId);
      return {
        state: "applied",
        approvalId: b.approvalId,
        revision: b.revision + 1,
      };
    });
    return reply.send(result);
  } catch (e: any) {
    const f =
      e instanceof Refusal
        ? e
        : (e?.cause?.code ?? e?.code) === "42501"
          ? new Refusal(403, "policy_authority_refused")
          : new Refusal(503, "policy_owner_unavailable");
    try {
      await audit(deps.db, f.status >= 500 ? "failed" : "denied", f.code, kind);
    } catch {
      return reply.code(503).send({ error: "audit_unavailable" });
    }
    return reply.code(f.status).send({ error: f.code });
  }
}

export function registerWorkforceRuntime(
  app: FastifyInstance,
  db: Db,
  verify = verifiedWorkforceBearer,
) {
  tools.set(app, { db, verify });
  for (const url of Object.keys(mounted))
    app.route({
      method:
        url.endsWith("/holds") || url.endsWith("/changes") ? "POST" : "GET",
      url,
      handler: workforceRuntimePolicy,
    });
}
