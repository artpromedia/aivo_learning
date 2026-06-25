/**
 * Safety policy routes (Sprint 7).
 *   GET /api/responsible-ai/policies                       list
 *   PUT /api/responsible-ai/policies/:id                   upsert (platform only)
 *   GET /api/responsible-ai/policies/effective?tenantId&modelId&feature  computed policy
 */
import type { FastifyInstance } from "fastify";
import { getRegistryRepository } from "../registry/repository.js";
import type { PolicyRecord } from "../registry/types.js";
import { resolveEffectivePolicy } from "../registry/policy-resolution.js";
import { actorOf, canEditPolicies, deny, isPlatform } from "../registry/rbac.js";
import { emitRegistryAudit } from "../lib/registry-audit.js";

export function registerPolicyRegistryRoutes(app: FastifyInstance): void {
  const base = "/api/responsible-ai/policies";

  app.get(base, async () => {
    const repo = getRegistryRepository();
    return { policies: await repo.listPolicies() };
  });

  app.get<{ Querystring: { tenantId?: string; modelId?: string; feature?: string } }>(
    `${base}/effective`,
    async (request, reply) => {
      const { tenantId, modelId, feature } = request.query;
      if (!tenantId || !modelId) {
        return reply.code(400).send({ error: "tenantId and modelId are required" });
      }
      // Cross-tenant policy reads are platform-only — a district/school
      // admin may only query their own tenant. Without this, any
      // authenticated caller could enumerate other tenants' resolved
      // safety policies.
      const actor = actorOf(request);
      if (!isPlatform(actor) && actor.tenantId !== tenantId) {
        return reply.code(403).send({ error: "Tenant scope required" });
      }
      const repo = getRegistryRepository();
      const snapshot = await repo.policyResolutionSnapshot();
      return resolveEffectivePolicy(snapshot, { tenantId, modelId, feature });
    },
  );

  app.put<{ Params: { id: string }; Body: Partial<PolicyRecord> }>(
    `${base}/:id`,
    async (request, reply) => {
      const actor = actorOf(request);
      if (!canEditPolicies(actor)) return deny(reply);
      const repo = getRegistryRepository();
      const existing = await repo.getPolicy(request.params.id);
      const b = request.body ?? {};
      const now = new Date().toISOString();
      const policy: PolicyRecord = {
        id: request.params.id,
        name: b.name ?? existing?.name ?? request.params.id,
        scopeLevel: b.scopeLevel ?? existing?.scopeLevel ?? "platform",
        scopeId: b.scopeId ?? existing?.scopeId ?? null,
        contentSafety: b.contentSafety ??
          existing?.contentSafety ?? {
            blockedCategories: [],
            maxSeverity: "low",
          },
        ageGating: b.ageGating ??
          existing?.ageGating ?? { minAge: null, requireGuardianConsent: false },
        regionRestrictions: b.regionRestrictions ??
          existing?.regionRestrictions ?? { allowedRegions: [], blockedRegions: [] },
        enabled: b.enabled ?? existing?.enabled ?? true,
        updatedAt: now,
        updatedBy: actor.actorId ?? "platform_admin",
      };
      await repo.upsertPolicy(policy);
      await emitRegistryAudit(request, "RAI_POLICY_UPDATED", policy.id, {
        scopeLevel: policy.scopeLevel,
        scopeId: policy.scopeId,
      });
      return { policy };
    },
  );
}
