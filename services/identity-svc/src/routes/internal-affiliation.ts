/**
 * F2 — service-internal affiliation write (abc-design §F2).
 *
 *   POST /api/curriculum/internal/learners/:learnerId/affiliation
 *     { transitionId, schoolId?: string|null, externalSchool|null }
 *
 * family-svc commits a guardian-authorised `family_to_school_link` (and the
 * affiliation leg of a `school_change`) continuity transition and calls this
 * route as its external effect — the human authorisation, two-sided decision
 * and receipts live in family-svc; the learners.school_id write stays here.
 *
 * Verified the same way billing-svc verifies family-svc for
 * `provider-transition`: the shared internal service token with audience
 * `identity-svc`, the caller allowlist { family-svc }, and x-tenant-id
 * declaring the tenant the caller is acting for — a service never moves a
 * learner outside the tenant it declares.
 *
 * Rules:
 *   - the school must belong to the learner's tenant (else 422);
 *   - idempotent per transitionId — a replay returns the prior result with
 *     no new history/audit rows (transitionId is recorded in the history
 *     evidence). A different command under the same ID receives 409;
 *   - every write is audited (LEARNER_AFFILIATION_UPDATED with the
 *     transition id as the source).
 */
import { isDeepStrictEqual } from "node:util";
import type { FastifyInstance } from "fastify";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  learnerAffiliationHistory,
  learners,
} from "@aivo/db";
import { resolveServiceIdentity } from "@aivo/security";
import {
  affiliationSnapshot,
  normalizeExternalSchool,
  resolveTenantSchoolId,
} from "./affiliation.js";

const AFFILIATION_SERVICE_CALLERS = new Set(["family-svc"]);
const TRANSITION_SOURCE = "family_to_school_link";

export function registerInternalAffiliationRoutes(app: FastifyInstance): void {
  const db = (app as any).db;

  app.post("/api/curriculum/internal/learners/:learnerId/affiliation", async (req, reply) => {
    const serviceResult = resolveServiceIdentity(req.headers as Record<string, unknown>, {
      audience: "identity-svc",
    });
    if (serviceResult.kind === "none") {
      return reply.status(401).send({ error: "service identity required", code: "SERVICE_TOKEN_REQUIRED" });
    }
    if (serviceResult.kind === "invalid") {
      return reply.status(401).send({ error: "Invalid service token", code: "SERVICE_TOKEN_INVALID" });
    }
    const service = serviceResult.identity;
    if (!AFFILIATION_SERVICE_CALLERS.has(service.serviceName)) {
      return reply.status(403).send({
        error: "This service may not update learner affiliations",
        code: "SERVICE_NOT_ALLOWED",
      });
    }
    if (!service.tenantId) {
      return reply.status(400).send({ error: "x-tenant-id is required for service callers", code: "TENANT_REQUIRED" });
    }

    const { learnerId } = req.params as { learnerId: string };
    const body = (req.body ?? {}) as Record<string, unknown>;
    const transitionId = typeof body.transitionId === "string" ? body.transitionId.trim() : "";
    if (!transitionId) {
      return reply.status(400).send({ error: "transitionId is required" });
    }

    type Outcome =
      | { kind: "not_found" }
      | { kind: "tenant_mismatch" }
      | { kind: "invalid_school" }
      | { kind: "conflict" }
      | { kind: "replayed"; affiliation: Record<string, unknown> }
      | { kind: "written"; updated: Record<string, any> };

    const outcome = await db.transaction(async (tx: any): Promise<Outcome> => {
      const [learner] = await tx.select().from(learners).where(eq(learners.id, learnerId)).for("update");
      if (!learner) return { kind: "not_found" };
      // The service caller is held to the tenant it declared — never moves a
      // learner outside it.
      if (learner.tenantId !== service.tenantId) return { kind: "tenant_mismatch" };

      // Look up the original receipt while holding the learner lock. A delivery
      // can arrive after any number of later changes, including a school move.
      const externalSchool = normalizeExternalSchool(body.externalSchool);
      const schoolIdProvided = body.schoolId !== undefined;
      const [prior] = await tx
        .select({ next: learnerAffiliationHistory.next, evidence: learnerAffiliationHistory.evidence })
        .from(learnerAffiliationHistory)
        .where(and(
          eq(learnerAffiliationHistory.learnerId, learnerId),
          sql`${learnerAffiliationHistory.evidence} @> ${JSON.stringify({ transitionId, caller: service.serviceName, source: TRANSITION_SOURCE })}::jsonb`,
          // Human PATCH histories can include caller-supplied evidence but always
          // carry their own server-written material request fingerprint.
          sql`not (${learnerAffiliationHistory.evidence} ? 'requestFingerprint')`,
        ))
        .orderBy(asc(learnerAffiliationHistory.createdAt), asc(learnerAffiliationHistory.id))
        .limit(1);
      if (prior) {
        // History written before schoolIdProvided existed can still bind any
        // explicit school and the external description to the saved result.
        const requestedSchoolId = body.schoolId === "" || body.schoolId == null
          ? null : String(body.schoolId).toLowerCase();
        const originalSchoolIdProvided = prior.evidence.schoolIdProvided;
        if (
          (typeof originalSchoolIdProvided === "boolean" && originalSchoolIdProvided !== schoolIdProvided) ||
          (schoolIdProvided && requestedSchoolId !== prior.next.schoolId) ||
          !isDeepStrictEqual(externalSchool, prior.next.externalSchool)
        ) {
          return { kind: "conflict" };
        }
        return { kind: "replayed", affiliation: prior.next };
      }

      const resolved = await resolveTenantSchoolId(tx, learner.tenantId, body.schoolId);
      if (resolved === "invalid_school") return { kind: "invalid_school" };
      // An external programme can update the external description without
      // replacing the learner's existing home-tenant school binding.
      const schoolId = resolved === undefined ? learner.schoolId : resolved;

      const previous = affiliationSnapshot(learner);
      const now = new Date();
      const update: Record<string, unknown> = {
        schoolId,
        externalSchool,
        updatedAt: now,
      };
      await tx.update(learners).set(update).where(eq(learners.id, learnerId));
      const [updated] = await tx.select().from(learners).where(eq(learners.id, learnerId));

      await tx.insert(learnerAffiliationHistory).values({
        learnerId,
        // The guardian who authorized the transition (family-svc holds its
        // decision); the service caller is recorded in evidence + audit.
        changedBy: learner.parentId,
        changeType: previous.schoolId !== schoolId ? "school_changed" : "confirmed",
        previous,
        next: affiliationSnapshot(updated),
        evidence: {
          transitionId,
          source: TRANSITION_SOURCE,
          schoolIdProvided,
          caller: service.serviceName,
        },
      });
      await appendAudit(tx, "audit_events", auditEvents, {
        tenantId: learner.tenantId || null,
        userId: null,
        eventType: "LEARNER_AFFILIATION_UPDATED",
        resourceType: "learner",
        resourceId: learnerId,
        details: {
          changeType: "school_link_transition",
          transitionId,
          caller: service.serviceName,
          schoolId: updated.schoolId ?? null,
        },
        ipAddress:
          (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { kind: "written", updated };
    });

    switch (outcome.kind) {
      case "not_found":
        return reply.status(404).send({ error: "Learner not found" });
      case "tenant_mismatch":
        return reply.status(403).send({ error: "Service tenant does not match the learner tenant", code: "TENANT_MISMATCH" });
      case "invalid_school":
        return reply.status(422).send({ error: "school_not_in_learner_tenant" });
      case "conflict":
        return reply.status(409).send({ error: "idempotency_conflict" });
      case "replayed":
        return { learnerId, affiliation: outcome.affiliation, replayed: true };
      case "written":
        return { learnerId, affiliation: affiliationSnapshot(outcome.updated), replayed: false };
    }
  });
}
