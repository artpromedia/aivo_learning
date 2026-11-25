import { randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { sql } from "drizzle-orm";
import { appendStaffAuditEvent, type StaffAuditExecutor } from "@aivo/db";
import {
  decideStaffAccess, fetchWorkforceContext, staffRoleScope, STAFF_POLICY_VERSION, type WorkforceContext,
} from "@aivo/security";

export async function retiredStaffAlias(_request: FastifyRequest, reply: FastifyReply) {
  return reply.code(403).send({ error: "forbidden", code: "governed_workflow_required" });
}

interface InventoryRule {
  action: "settings.view" | "featureFlags.view";
  resourceType: "settings" | "featureFlags";
  resourceId: string;
  purpose: string;
  allowedFields: readonly string[];
  deploymentScoped: boolean;
}

const flagInventoryRule: InventoryRule = {
  action: "featureFlags.view", resourceType: "featureFlags", resourceId: "admin-svc/feature-flags",
  purpose: "inspect-feature-inventory", deploymentScoped: true,
  allowedFields: ["key", "envVar", "label", "description", "surface", "riskBand", "defaultValue", "active"],
};
const configInventoryRule: InventoryRule = {
  action: "settings.view", resourceType: "settings", resourceId: "platform/config-registry",
  purpose: "inspect-global-configuration", deploymentScoped: false,
  allowedFields: ["key", "label", "version", "values", "history", "maskedFields"],
};
const configValidationRule: InventoryRule = {
  ...configInventoryRule, purpose: "validate-global-configuration", allowedFields: ["ok", "errors"],
};

function inventoryScope(ctx: WorkforceContext, rule: InventoryRule): string | null {
  const { action, resourceId, purpose, allowedFields } = rule;
  const scope = staffRoleScope(ctx.assignment.role, action);
  const environment = process.env.AIVO_DEPLOYMENT_ENV;
  const scopeKey = scope === "G" ? "platform" :
    rule.deploymentScoped && scope === "O" && environment && /^[a-z0-9][a-z0-9-]{0,62}$/.test(environment)
      ? `environment:${environment}/service:admin-svc` : null;
  if (!scope || !scopeKey || !ctx.scopeKeys.includes(scopeKey)) return null;
  const now = Date.now();
  const decision = decideStaffAccess({
    principal: ctx.principal, assignment: ctx.assignment, nowMs: now, action,
    resource: {
      id: resourceId, scopeKey, purpose, subjectId: null,
      evidence: { scope, scopeKey, assignmentId: ctx.assignment.id, staffId: ctx.principal.staffId,
        epoch: ctx.assignment.currentEpoch, action, resourceId, purpose, subjectId: null, checkedAtMs: now,
        expiresAtMs: Math.min(ctx.principal.expiresAtMs, now + 1000), allowedFields },
    },
  });
  return decision.allowed ? scopeKey : null;
}

interface InventoryStore<Tx> {
  transaction<T>(run: (tx: Tx) => Promise<T>): Promise<T>;
}

/** Only a committed transaction can release the projected body. workforce_context holds
 * share locks on the authenticated session, identity and current assignment during the read. */
async function auditInventory<Tx extends StaffAuditExecutor,T>(
  rule: InventoryRule, db: InventoryStore<Tx>, request: FastifyRequest, reply: FastifyReply, project: (tx: Tx) => Promise<T>,
) {
  const { resourceId, purpose, action } = rule;
  const bearer = request.headers.authorization;
  const identity = process.env.IDENTITY_SVC_URL;
  let status = 403;
  let verified: WorkforceContext | null = null;
  if (!bearer?.startsWith("Bearer ")) status = 401;
  else if (!identity) status = 503;
  else {
    try { verified = await fetchWorkforceContext(bearer, identity); }
    catch { status = 503; }
  }
  try {
    const result = await db.transaction(async tx => {
      let current: WorkforceContext | null = null;
      if (verified) {
        const raw = await tx.execute(sql`select public.workforce_context(${verified.principal.staffId}::uuid,
          ${verified.principal.sessionId}::uuid) as ctx`);
        const rows = Array.isArray(raw) ? raw : (raw as {rows?: unknown[]})?.rows;
        const row = rows?.[0] as {ctx?: WorkforceContext | null} | undefined;
        current = row?.ctx ?? null;
      }
      const scopeKey = current && verified && current.principal.staffId === verified.principal.staffId &&
        current.principal.sessionId === verified.principal.sessionId && current.assignment.id === verified.assignment.id &&
        current.principal.epoch === verified.principal.epoch ? inventoryScope(current, rule) : null;
      const audit = async (outcome: "allowed" | "denied" | "failed", reasonCode: string) =>
        appendStaffAuditEvent(tx, { producerId: "admin-svc", eventId: randomUUID(), requestId: randomUUID(),
          occurredAt: new Date().toISOString(), actorRef: verified?.principal.staffId ?? "unresolved",
          activeRole: current?.assignment.role ?? "unresolved", resourceType: rule.resourceType, resourceRef: resourceId,
          scopeRef: scopeKey ?? "unresolved", action, outcome, reasonCode, sourceContext: "workforce",
          purposeCode: purpose, policyVersion: STAFF_POLICY_VERSION, retentionClass: "workforce_control",
          assignmentRef: current?.assignment.id, epoch: current?.principal.epoch });
      if (!scopeKey) {
        await audit(status === 503 ? "failed" : "denied", status === 503 ? "identity_unavailable" : "access_refused");
        return { allowed: false } as const;
      }
      const body = await project(tx);
      await audit("allowed", "authorized");
      return { allowed: true, body } as const;
    });
    if (result.allowed) return result.body;
    return reply.code(status).send({ error: status === 503 ? "workforce_identity_unavailable" : "forbidden" });
  } catch {
    return reply.code(503).send({ error: "workforce_inventory_unavailable" });
  }
}

export function withAuditedFlagInventory<Tx extends StaffAuditExecutor,T>(
  db: InventoryStore<Tx>, request: FastifyRequest, reply: FastifyReply, project: (tx: Tx) => Promise<T>,
) {
  return auditInventory(flagInventoryRule, db, request, reply, project);
}

export function withAuditedConfigInventory<Tx extends StaffAuditExecutor,T>(
  db: InventoryStore<Tx>, request: FastifyRequest, reply: FastifyReply, validation: boolean, project: (tx: Tx) => Promise<T>,
) {
  return auditInventory(validation ? configValidationRule : configInventoryRule, db, request, reply, project);
}
