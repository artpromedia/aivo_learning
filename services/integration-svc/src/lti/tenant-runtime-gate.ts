/**
 * Tenant-scoped LTI 1.3 runtime gate.
 *
 * Replaces process-env-only `requireFeature("lti13")` checks on LTI protocol
 * legs with:
 *   1. `!isFeatureKilled("lti13")` (fleet break-glass kill wins immediately)
 *   2. Durable per-tenant `lti13` via `createTenantFeatureGate` (backed by
 *      `@aivo/db` `district_settings.feature_overrides` via `drizzle-orm`)
 *   3. Active tenant status (`tenants.status === "active"` and not suspended)
 *   4. Published provider registry policy (`resolvePublishedProviderPolicy(db, "lti_1_3", tenantId)`)
 *      including `ltiScoreWriteAllowedByPolicy` on AGS score write paths.
 */
import type { FastifyReply } from "fastify";
import { ENTERPRISE_FLAG_ENV_VARS } from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { isFeatureKilled } from "../lib/feature-gate.js";
import { createTenantFeatureGate, type TenantFeatureGate } from "../lib/tenant-feature-gate.js";
import {
  LTI_1_3_CANONICAL_ID,
  ltiScoreWriteAllowedByPolicy,
  providerPolicyRejection,
  resolvePublishedProviderPolicy,
  type EffectiveProviderPolicy,
} from "../lib/provider-policy.js";
import { isTenantActive } from "./ags-token.js";
import { verifyLtiAccessToken } from "./keys.js";

export function sendLtiFeatureDisabled(reply: FastifyReply): void {
  reply.code(409).send({
    error: "feature_disabled",
    feature: "lti13",
    detail: `Enable lti13 for this district (district_settings.feature_overrides) or set ${ENTERPRISE_FLAG_ENV_VARS.lti13}=true.`,
  });
}

export function assertLtiNotKilled(reply: FastifyReply): boolean {
  if (isFeatureKilled("lti13")) {
    sendLtiFeatureDisabled(reply);
    return false;
  }
  return true;
}

export async function extractBearerTenantId(headers: Record<string, unknown>): Promise<string | null> {
  const auth = headers["authorization"];
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) return null;
  const bearer = auth.slice(7);
  const ltiClaims = await verifyLtiAccessToken(bearer);
  if (ltiClaims?.tenantId) return ltiClaims.tenantId;
  try {
    const payload = (await verifyJWT(bearer)) as { tenantId?: unknown };
    return typeof payload.tenantId === "string" && payload.tenantId ? payload.tenantId : null;
  } catch {
    return null;
  }
}

export async function assertTenantLtiAllowed(input: {
  db?: any;
  gate?: TenantFeatureGate;
  tenantId: string | null | undefined;
  reply: FastifyReply;
  requireScoreWrite?: boolean;
}): Promise<{ ok: true; policy: EffectiveProviderPolicy | null } | { ok: false }> {
  if (!assertLtiNotKilled(input.reply)) {
    return { ok: false };
  }
  const gate = input.gate ?? createTenantFeatureGate(input.db ?? null);
  const enabled = await gate.enabledFor(input.tenantId ?? null, "lti13");
  if (!enabled) {
    sendLtiFeatureDisabled(input.reply);
    return { ok: false };
  }
  if (input.db && typeof input.db.select === "function") {
    if (input.tenantId && !(await isTenantActive(input.db, input.tenantId))) {
      input.reply.code(403).send({ error: "tenant_inactive" });
      return { ok: false };
    }
    const policy = await resolvePublishedProviderPolicy(
      input.db,
      LTI_1_3_CANONICAL_ID,
      input.tenantId ?? undefined,
    );
    if (policy && !policy.allowed) {
      const rej = providerPolicyRejection(policy);
      input.reply.code(rej.status).send(rej.body);
      return { ok: false };
    }
    if (input.requireScoreWrite && policy && !ltiScoreWriteAllowedByPolicy(policy)) {
      input.reply.code(409).send({
        error: "write_capability_disabled",
        code: "write_capability_disabled",
        providerId: LTI_1_3_CANONICAL_ID,
      });
      return { ok: false };
    }
    return { ok: true, policy };
  }
  return { ok: true, policy: null };
}
