/**
 * Consent ledger routes (Sprint 5 → durable, ADR 0014 Decision 7). View is
 * allowed for any admin scoped to their own tenant; platform admins see
 * everything. Recording/revoking consent captures the verifying actor
 * (COPPA) and now writes the canonical Postgres `consents` table — the same
 * table brain-svc's clone-job worker enforces its COPPA gate against.
 *
 * The internal upsert route (`POST /api/data-governance/internal/consents`)
 * is the service-to-service write path the web BFF calls when a parent
 * grants/revokes consent during onboarding: x-service-token only, fail
 * closed (503) when INTERNAL_SERVICE_TOKEN is unconfigured.
 */
import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
import {
  actorOf,
  isPlatformAdmin,
  isDistrictAdmin,
  isSchoolAdmin,
  tenantScopeFor,
} from "../context.js";
import { WHOLE_LEARNER_CONSENT_TYPE_PREFIX } from "@aivo/db";
import { authorizeConsentWrite } from "./authorize.js";
import {
  isUuid,
  recordConsent,
  revokeConsent,
  searchConsents,
  type ConsentRecord,
  type RecordConsentInput,
} from "../../services/consent-store.js";
import { matchesLegacyInternalSecret } from "@aivo/security";

interface InternalConsentUpsertBody {
  subjectId?: string;
  consentTypes?: string[];
  granted?: boolean;
  policyVersion?: string;
  source?: string;
  actorId?: string;
  actorRole?: string;
  tenantId?: string;
}

/**
 * SEC-4: per-topic whole-learner (health & SEL) consent is owned by
 * family-svc, which binds each decision to the district policy version the
 * guardian was shown (PUT /api/family/learners/:id/whole-learner/consents).
 * A grant or decision recorded here would carry no such binding, so this
 * ledger's write routes refuse the namespace. Revocation stays open: it
 * only ever stops sensitive content.
 */
export const FAMILY_OWNED_CONSENT_CODE = "consent_type_owned_by_family_svc";

export function isFamilyOwnedConsentType(consentType: unknown): boolean {
  return typeof consentType === "string" && consentType.trim().toLowerCase().startsWith(WHOLE_LEARNER_CONSENT_TYPE_PREFIX);
}

export function registerConsentRoutes(app: FastifyInstance, db: any = null): void {
  // G-004: authority comes from the verified context and the learner row;
  // body tenantId / actorId / actorRole are ignored.
  app.post<{ Body: Partial<RecordConsentInput> }>("/consent", async (request, reply) => {
    const actor = actorOf(request);
    const body = request.body ?? {};
    if (!body.subjectId || !body.consentType || typeof body.granted !== "boolean") {
      return reply.code(400).send({ error: "subjectId, consentType, granted are required" });
    }
    if (!isUuid(body.subjectId)) {
      return reply.code(400).send({ error: "subjectId must be a UUID" });
    }
    if (isFamilyOwnedConsentType(body.consentType)) {
      return reply.code(403).send({ error: "This consent is recorded through family-svc", code: FAMILY_OWNED_CONSENT_CODE });
    }
    const authz = await authorizeConsentWrite(db, request, actor, body.subjectId, body.consentType);
    if (!authz.allow) {
      return reply.code(authz.status).send({ error: "consent write not permitted", code: authz.code });
    }
    let rec;
    try {
      rec = await recordConsent({
        tenantId: authz.learnerTenantId,
        subjectId: body.subjectId,
        subjectType: "learner",
        consentType: body.consentType,
        granted: body.granted,
        actorId: actor.actorId,
        actorRole: actor.actorRole,
        method: body.method,
        policyVersion: body.policyVersion,
        // GL-A3-1/2: machine-enforced purpose + effective period.
        purpose: body.purpose,
        effectiveFrom: body.effectiveFrom,
        effectiveUntil: body.effectiveUntil,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.startsWith("unknown consent purpose") || message.startsWith("effectiveUntil")) {
        return reply.code(400).send({ error: message });
      }
      throw err;
    }
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "system",
      action: rec.granted ? "consent_granted" : "consent_recorded",
      resourceType: "consent",
      resourceId: rec.id,
      ...(authz.supportReason ? { reason: authz.supportReason } : {}),
      metadata: { consentType: rec.consentType, subjectId: rec.subjectId },
    });
    return reply.code(201).send(rec);
  });

  app.get<{ Querystring: { subjectId?: string; consentType?: string } }>(
    "/consent",
    async (request, reply) => {
      const actor = actorOf(request);
      // View consent ledger: platform / district / school admins (scoped).
      if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor) && !isSchoolAdmin(actor)) {
        return reply.code(403).send({ error: "admin role required" });
      }
      const records = await searchConsents({
        subjectId: request.query.subjectId,
        consentType: request.query.consentType,
        tenantScope: tenantScopeFor(actor),
      });
      return { consents: records };
    },
  );

  app.post<{ Body: { subjectId?: string; consentType?: string } }>(
    "/consent/revoke",
    async (request, reply) => {
      const actor = actorOf(request);
      const { subjectId, consentType } = request.body ?? {};
      if (!subjectId || !consentType) {
        return reply.code(400).send({ error: "subjectId and consentType are required" });
      }
      if (!isUuid(subjectId)) {
        return reply.code(400).send({ error: "subjectId must be a UUID" });
      }
      const authz = await authorizeConsentWrite(db, request, actor, subjectId, consentType);
      if (!authz.allow) {
        return reply.code(authz.status).send({ error: "consent write not permitted", code: authz.code });
      }
      const rec = await revokeConsent({
        tenantId: authz.learnerTenantId,
        subjectId,
        consentType,
        actorId: actor.actorId,
        actorRole: actor.actorRole,
      });
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "consent_revoked",
        resourceType: "consent",
        resourceId: rec?.id ?? subjectId,
        ...(authz.supportReason ? { reason: authz.supportReason } : {}),
        metadata: { consentType, subjectId },
      });
      return reply.code(201).send(rec);
    },
  );

  // ── internal service-to-service upsert (ADR 0014 D7) ──────────────────────
  // The web BFF calls this on parent consent so the durable table brain-svc
  // reads is actually written in the microservice topology. Grant refreshes
  // rows to granted=true / revoked_at=NULL; revoke stamps revoked_at +
  // granted=false on every active row.
  app.post<{ Body: InternalConsentUpsertBody }>(
    "/api/data-governance/internal/consents",
    async (request, reply) => {
      const expected = process.env.INTERNAL_SERVICE_TOKEN;
      if (!expected) {
        // Fail closed: with no configured token there is no way to
        // authenticate a service caller — never fall open.
        return reply.code(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
      }
      const presented = request.headers["x-service-token"];
      if (!matchesLegacyInternalSecret(presented, expected)) {
        return reply.code(401).send({ error: "service token required" });
      }

      const body = request.body ?? {};
      const { subjectId, consentTypes, granted } = body;
      if (!subjectId || !isUuid(subjectId)) {
        return reply.code(400).send({ error: "subjectId (UUID) is required" });
      }
      if (
        !Array.isArray(consentTypes) ||
        consentTypes.length === 0 ||
        consentTypes.some((t) => typeof t !== "string" || t.trim() === "")
      ) {
        return reply.code(400).send({ error: "consentTypes (non-empty string[]) is required" });
      }
      if (typeof granted !== "boolean") {
        return reply.code(400).send({ error: "granted (boolean) is required" });
      }
      if (granted && consentTypes.some(isFamilyOwnedConsentType)) {
        return reply.code(403).send({ error: "This consent is recorded through family-svc", code: FAMILY_OWNED_CONSENT_CODE });
      }

      const source = typeof body.source === "string" && body.source ? body.source : "internal";
      const records: ConsentRecord[] = [];
      for (const consentType of consentTypes) {
        if (granted) {
          records.push(
            await recordConsent({
              tenantId: body.tenantId ?? null,
              subjectId,
              subjectType: "learner",
              consentType,
              granted: true,
              actorId: body.actorId ?? null,
              actorRole: body.actorRole ?? "parent",
              method: source,
              policyVersion: body.policyVersion ?? null,
            }),
          );
        } else {
          const rec = await revokeConsent({
            subjectId,
            consentType,
            actorId: body.actorId ?? null,
            actorRole: body.actorRole ?? "parent",
          });
          if (rec) records.push(rec);
        }
      }

      void emitAuditEvent({
        actorId: body.actorId,
        actorRole: body.actorRole ?? "service",
        action: granted ? "consent_granted" : "consent_revoked",
        resourceType: "consent",
        resourceId: subjectId,
        metadata: { consentTypes, source, via: "internal_upsert" },
      });

      return reply.code(200).send({
        ok: true,
        subjectId,
        granted,
        updated: records.length,
        consents: records,
      });
    },
  );
}
