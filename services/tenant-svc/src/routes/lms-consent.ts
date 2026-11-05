/**
 * IX04 §C4 — the district's recorded basis for processing student data that
 * arrives from its LMS / SIS (tenant_student_data_consent).
 *
 *   GET  /api/lms/student-data-consent         DISTRICT_ADMIN | SCHOOL_ADMIN | PLATFORM_ADMIN
 *   PUT  /api/lms/student-data-consent         DISTRICT_ADMIN only
 *   POST /api/lms/student-data-consent/revoke  DISTRICT_ADMIN only
 *
 * User-authenticated (behind tenant-svc's enterprise auth hook; FX11 screens
 * call it through the BFF). The tenant is the verified JWT's tenant ONLY —
 * there is no tenantId parameter to point at another district. A platform
 * admin can read a district's basis but never assert it: the legal basis is
 * the district's own statement.
 *
 * Without a live basis (row present AND revoked_at IS NULL), identity-svc
 * refuses learner link-user (403 consent_basis_missing), SIS student upserts
 * are skipped, and integration-svc refuses LMS learner launches. Revocation
 * stops FUTURE provisioning; existing data and links are not deleted.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  dpaAcceptances,
  STUDENT_DATA_CONSENT_BASES,
  tenantStudentDataConsent,
  tenantVerificationRefusal,
  tenantVerificationStatus,
  users,
} from "@aivo/db";
import { UUID_RE } from "../lib/internal-service-auth.js";

export const LMS_CONSENT_PATH = "/api/lms/student-data-consent";
export const LMS_CONSENT_REVOKE_PATH = "/api/lms/student-data-consent/revoke";

const READ_ROLES = new Set(["district_admin", "school_admin", "platform_admin"]);
const WRITE_ROLES = new Set(["district_admin"]);

interface Caller {
  actorId: string | undefined;
  tenantId: string;
}

function resolveCaller(req: FastifyRequest, reply: FastifyReply, roles: Set<string>): Caller | null {
  const ctx = (req as { enterpriseContext?: any }).enterpriseContext;
  if (!ctx) {
    reply.status(401).send({ error: "authentication_required" });
    return null;
  }
  const role = String(ctx.actorRole ?? ctx.tenant?.role ?? "").toLowerCase();
  const tenantId = ctx.tenant?.tenantId;
  if (!roles.has(role) || typeof tenantId !== "string" || !UUID_RE.test(tenantId)) {
    reply.status(403).send({ error: "forbidden" });
    return null;
  }
  return { actorId: typeof ctx.actorId === "string" ? ctx.actorId : undefined, tenantId };
}

function view(row: any | undefined) {
  return {
    basis: row?.basis ?? null,
    recordedAt: row?.recordedAt ? new Date(row.recordedAt).toISOString() : null,
    evidenceRef: row?.evidenceRef ?? null,
    dpaAcceptanceId: row?.dpaAcceptanceId ?? null,
    revokedAt: row?.revokedAt ? new Date(row.revokedAt).toISOString() : null,
    live: !!row && !row.revokedAt,
  };
}

async function readRow(db: any, tenantId: string) {
  const [row] = await db
    .select()
    .from(tenantStudentDataConsent)
    .where(eq(tenantStudentDataConsent.tenantId, tenantId))
    .limit(1);
  return row as any | undefined;
}

/** The acting admin as a same-tenant users row (FK target), else null. */
async function actingUserId(db: any, caller: Caller): Promise<string | null> {
  if (!caller.actorId || !UUID_RE.test(caller.actorId)) return null;
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, caller.actorId), eq(users.tenantId, caller.tenantId)))
    .limit(1);
  return row?.id ?? null;
}

function requestIp(req: FastifyRequest): string | null {
  const fwd = req.headers["x-forwarded-for"];
  return (typeof fwd === "string" ? fwd.split(",")[0]?.trim() : "") || req.ip || null;
}

export function registerLmsConsentRoutes(app: FastifyInstance, db: any): void {
  app.get(LMS_CONSENT_PATH, async (req: FastifyRequest, reply: FastifyReply) => {
    const caller = resolveCaller(req, reply, READ_ROLES);
    if (!caller) return reply;
    if (!db) return reply.status(503).send({ error: "database_unavailable" });
    return reply.send(view(await readRow(db, caller.tenantId)));
  });

  app.put(LMS_CONSENT_PATH, async (req: FastifyRequest, reply: FastifyReply) => {
    const caller = resolveCaller(req, reply, WRITE_ROLES);
    if (!caller) return reply;
    if (!db) return reply.status(503).send({ error: "database_unavailable" });
    // SEC-4: a self-registered district awaiting AIVO's verification cannot
    // act as the school consent authority, so it cannot record a basis.
    const verification = await tenantVerificationStatus(db, caller.tenantId);
    if (verification !== "verified") {
      return reply.status(403).send(tenantVerificationRefusal(verification));
    }
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    if (typeof body.basis !== "string" || !(STUDENT_DATA_CONSENT_BASES as readonly string[]).includes(body.basis)) {
      return reply.status(400).send({ error: "invalid_request", field: "basis" });
    }
    let evidenceRef: string | null = null;
    if (body.evidenceRef !== undefined && body.evidenceRef !== null) {
      if (typeof body.evidenceRef !== "string" || body.evidenceRef.trim().length < 1 || body.evidenceRef.length > 500) {
        return reply.status(400).send({ error: "invalid_request", field: "evidenceRef" });
      }
      evidenceRef = body.evidenceRef.trim();
    }
    let dpaAcceptanceId: string | null = null;
    if (body.dpaAcceptanceId !== undefined && body.dpaAcceptanceId !== null) {
      if (typeof body.dpaAcceptanceId !== "string" || !UUID_RE.test(body.dpaAcceptanceId)) {
        return reply.status(400).send({ error: "invalid_request", field: "dpaAcceptanceId" });
      }
      const [dpa] = await db
        .select({ id: dpaAcceptances.id })
        .from(dpaAcceptances)
        .where(and(eq(dpaAcceptances.id, body.dpaAcceptanceId), eq(dpaAcceptances.districtId, caller.tenantId)))
        .limit(1);
      if (!dpa) return reply.status(422).send({ error: "dpa_acceptance_not_in_tenant" });
      dpaAcceptanceId = dpa.id;
    }
    const recordedBy = await actingUserId(db, caller);
    const now = new Date();
    const values = {
      basis: body.basis as (typeof STUDENT_DATA_CONSENT_BASES)[number],
      recordedByUserId: recordedBy,
      recordedAt: now,
      evidenceRef,
      dpaAcceptanceId,
      revokedAt: null,
      revokedByUserId: null,
      updatedAt: now,
    };
    const [row] = await db
      .insert(tenantStudentDataConsent)
      .values({ tenantId: caller.tenantId, ...values })
      .onConflictDoUpdate({ target: tenantStudentDataConsent.tenantId, set: values })
      .returning();
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: caller.tenantId,
      userId: recordedBy,
      eventType: "LMS_STUDENT_DATA_CONSENT_RECORDED",
      resourceType: "tenant_student_data_consent",
      resourceId: caller.tenantId,
      details: { basis: values.basis, dpaAcceptanceId, evidenceRecorded: evidenceRef !== null },
      ipAddress: requestIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    return reply.send(view(row));
  });

  app.post(LMS_CONSENT_REVOKE_PATH, async (req: FastifyRequest, reply: FastifyReply) => {
    const caller = resolveCaller(req, reply, WRITE_ROLES);
    if (!caller) return reply;
    if (!db) return reply.status(503).send({ error: "database_unavailable" });
    const existing = await readRow(db, caller.tenantId);
    if (!existing) return reply.status(404).send({ error: "consent_not_found" });
    // Already revoked: idempotent, the first revocation's time stands.
    if (existing.revokedAt) return reply.send(view(existing));
    const revokedBy = await actingUserId(db, caller);
    const now = new Date();
    const [row] = await db
      .update(tenantStudentDataConsent)
      .set({ revokedAt: now, revokedByUserId: revokedBy, updatedAt: now })
      .where(eq(tenantStudentDataConsent.tenantId, caller.tenantId))
      .returning();
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: caller.tenantId,
      userId: revokedBy,
      eventType: "LMS_STUDENT_DATA_CONSENT_REVOKED",
      resourceType: "tenant_student_data_consent",
      resourceId: caller.tenantId,
      details: { basis: existing.basis },
      ipAddress: requestIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    return reply.send(view(row));
  });
}
