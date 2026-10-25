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
import { authorizeConsentWrite } from "./authorize.js";
import { timingSafeEqual } from "node:crypto";
import {
  currentConsents,
  isUuid,
  recordConsent,
  revokeConsent,
  searchConsents,
  type ConsentRecord,
  type RecordConsentInput,
} from "../../services/consent-store.js";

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

function tokensEqual(presented: string, expected: string): boolean {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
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

  // ── internal service-to-service consent read (B08) ───────────────────────
  // ai-svc checks `ai_personalization` before every learner-bound model call.
  // Answers the CURRENT effective state (latest record per type, expiry
  // applied) — never a historical row. x-service-token only, fail closed.
  app.get<{ Querystring: { subjectId?: string; consentType?: string } }>(
    "/api/data-governance/internal/consents/status",
    async (request, reply) => {
      const expected = process.env.INTERNAL_SERVICE_TOKEN;
      if (!expected) {
        return reply.code(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
      }
      const presented = request.headers["x-service-token"];
      if (typeof presented !== "string" || !tokensEqual(presented, expected)) {
        return reply.code(401).send({ error: "service token required" });
      }
      const { subjectId, consentType } = request.query ?? {};
      if (!subjectId || !isUuid(subjectId)) {
        return reply.code(400).send({ error: "subjectId (UUID) is required" });
      }
      if (!consentType || typeof consentType !== "string") {
        return reply.code(400).send({ error: "consentType is required" });
      }
      const current = await currentConsents(subjectId);
      return reply.code(200).send({
        subjectId,
        consentType,
        granted: current[consentType] === true,
      });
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
      if (typeof presented !== "string" || presented !== expected) {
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
