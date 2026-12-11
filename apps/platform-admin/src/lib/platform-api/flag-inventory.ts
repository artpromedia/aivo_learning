import "server-only";
import { z } from "zod";
import { platformFlagParamsSchema, platformFlagStateSchema } from "@aivo/admin-contracts";
import { Permission, STAFF_POLICY_VERSION, fetchWorkforceContext, verifyJWT } from "@aivo/security";
import type { PlatformSession } from "@/lib/auth/claims";
import { controlPlaneEnabled } from "@/lib/control-plane";
import { serviceBaseUrl } from "./service-registry";

// An inventory boolean is not evidence of cohort delivery. Do not infer a
// share, a version, a verified transition or a rollback from this projection.
const rows = z
  .array(z.object({ key: platformFlagParamsSchema.shape.key, active: z.boolean() }))
  .refine((items) => new Set(items.map((item) => item.key)).size === items.length);
const inventory = z.object({ rows });
export function rolloutGap() {
  return platformFlagStateSchema.parse({
    source: "admin-svc.flag-rollout",
    state: "not_configured",
    data: null,
    reasonCode: "runtime_readback_missing",
    missingSources: [],
    sourceAsOf: null,
    readAt: new Date().toISOString(),
  });
}

// The owner repeats the live scope decision while holding the assignment lock.
// A legacy session cannot borrow the workforce credential or its permissions.
async function inventoryAccess(session: PlatformSession) {
  const identity = serviceBaseUrl("identity");
  if (
    !controlPlaneEnabled() ||
    !session.accessToken ||
    !identity ||
    !session.mfa ||
    session.impersonator ||
    session.impSessionId ||
    session.tenantId ||
    session.credentialFamily !== "workforce.v1" ||
    !["PLATFORM_ADMIN", "DEVOPS", "ENGINEERING"].includes(session.role)
  )
    return null;
  const claims = await verifyJWT<Record<string, unknown>>(session.accessToken, {
    acceptWorkforceAccess: true,
  });
  if (
    claims.aud !== "aivo:workforce" ||
    claims.workforceRealm !== "workforce.v1" ||
    claims.token_use !== "access" ||
    claims.sub !== session.userId ||
    claims.role !== session.role ||
    claims.tenantId ||
    claims.imp !== undefined ||
    claims.act !== undefined ||
    claims.impersonatedBy !== undefined ||
    !Array.isArray(claims.permissions) ||
    !claims.permissions.includes(Permission.FeatureFlagsRead)
  )
    return null;
  const authorization = "Bearer " + session.accessToken;
  const context = await fetchWorkforceContext(authorization, identity);
  if (!context) return null;
  const { principal, assignment, scopeKeys } = context;
  if (
    principal.staffId !== session.userId ||
    principal.sessionId !== claims.sid ||
    !principal.phishingResistant ||
    principal.policyVersion !== STAFF_POLICY_VERSION ||
    principal.epoch !== assignment.currentEpoch ||
    !Number.isSafeInteger(principal.epoch) ||
    !Number.isFinite(principal.expiresAtMs) ||
    principal.expiresAtMs <= Date.now() ||
    assignment.kind === "emergency" ||
    !assignment.permissions.includes("featureFlags.view")
  )
    return null;
  const scope =
    assignment.role === "sys"
      ? "platform"
      : assignment.role === "ops"
        ? scopeKeys.find((key) => /^environment:[a-z0-9][a-z0-9-]{0,62}\/service:admin-svc$/.test(key))
        : null;
  if (!scope || !scopeKeys.includes(scope)) return null;
  return {
    authorization,
    staffId: principal.staffId,
    assignment: assignment.id,
    epoch: principal.epoch,
    scope,
  };
}

export async function readFlagInventory(session: PlatformSession) {
  const access = await inventoryAccess(session).catch(() => null);
  if (!access) return null;
  const { authorization, ...scope } = access;
  const base = serviceBaseUrl("admin");
  if (!base) return { ...scope, state: "not_configured" as const, rows: null };
  try {
    const response = await fetch(base + "/api/admin-svc/feature-flags", {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      headers: { authorization },
      signal: AbortSignal.timeout(1500),
    });
    if (response.status === 403 || response.status === 401) return null;
    if (!response.ok) throw new Error("inventory_unavailable");
    const { rows } = inventory.parse(await response.json());
    return { ...scope, state: rows.length ? ("ok" as const) : ("empty" as const), rows };
  } catch {
    return { ...scope, state: "unavailable" as const, rows: null };
  }
}
