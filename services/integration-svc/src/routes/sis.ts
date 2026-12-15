import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { createCleverAdapterFromExport } from "../services/clever-adapter.js";
import { createClassLinkAdapterFromExport } from "../services/classlink-adapter.js";
import type { NormalizedRosterExport } from "../services/sis-provider-interface.js";
import { enqueueSisImportJob as enqueue } from "../services/sis-import-job.js";
import { audited } from "@aivo/audit-client";
import { requireFeature } from "../lib/feature-gate.js";
import { idempotencyKeys, type Database } from "@aivo/db";
import { integrationRouteLog } from "../lib/route-log.js";

export interface SisRoutesOptions {
  db?: Database | null;
}

/** idempotency_keys.route discriminator for the SIS import POST. */
const SIS_IMPORT_IDEMPOTENCY_ROUTE = "sis.import-export";
/** A duplicate of the same export within this window replays the original job. */
const SIS_IMPORT_IDEMPOTENCY_WINDOW_MS = 24 * 3_600_000;

/**
 * Deterministic digest of (vendor, normalized export payload). The same
 * export re-POSTed by a retrying admin console / connector produces the same
 * digest, so within the idempotency window it replays the original jobId
 * instead of enqueueing a second import of identical rows. Tenant scoping
 * comes from the idempotency_keys (tenant_id, route, key) unique index —
 * same mechanics as the AGS score dedupe in routes/lti.ts.
 */
export function sisImportIdempotencyKey(
  vendor: string,
  exportPayload: NormalizedRosterExport,
): string {
  return createHash("sha256")
    .update(vendor)
    .update("\n")
    .update(JSON.stringify(exportPayload))
    .digest("hex");
}

/** Roles permitted to trigger a tenant SIS roster import (D20 N2, IN-9). */
const SIS_IMPORT_ADMIN_ROLES = new Set(["DISTRICT_ADMIN", "PLATFORM_ADMIN"]);

export function registerSisRoutes(app: FastifyInstance, options: SisRoutesOptions = {}): void {
  // Sync-triggering SIS routes are gated on the sisSync enterprise flag
  // (AIVO_FEATURE_SIS_SYNC): while it is off they answer
  // 409 {error:"feature_disabled"} before any import work is enqueued.
  app.post<{
    Body: { vendor: "clever" | "classlink"; export: NormalizedRosterExport };
  }>(
    "/api/sis/import-export",
    {
      preHandler: requireFeature("sisSync"),
      ...audited("sis.import.enqueued", {
        entityType: "sis_import",
        entityId: (r) => (r.body as { vendor?: string })?.vendor ?? "",
        detailsAllowlist: ["vendor"],
      }),
    },
    async (request, reply) => {
    const ctx = (request as any).enterpriseContext ?? (request as any).auth;
    const rawRole =
      ctx?.tenant?.role ??
      (typeof ctx?.role === "string" ? ctx.role : null) ??
      (request as any).user?.role ??
      null;
    const normalizedRole = typeof rawRole === "string" ? rawRole.trim().toUpperCase() : "";
    if (!SIS_IMPORT_ADMIN_ROLES.has(normalizedRole)) {
      return reply.code(403).send({
        error: "forbidden",
        message: "District admin or platform admin role is required to run SIS roster imports.",
      });
    }

    if (!request.body?.vendor || !request.body?.export) {
      return reply.code(400).send({ error: "vendor and export are required" });
    }
    // Tenant scope: a SIS import always targets exactly one tenant.
    // The enterprise auth hook (registerEnterpriseAuthHook) places
    // tenantId on request.auth; refuse the import if it's missing so
    // we never normalize a roster into the wrong tenant boundary.
    const tenantId = ctx?.tenant?.tenantId ?? ctx?.tenantId ?? null;
    if (!tenantId) {
      return reply.code(400).send({ error: "tenantId is required (auth context)" });
    }

    // Fast-path idempotency replay. The AUTHORITATIVE dedup is the atomic
    // enqueue below: a unique (district_id, idempotency_key) INSERT … ON
    // CONFLICT DO NOTHING that returns the EXISTING jobId on a collision (see
    // enqueueSisImportJob). This pre-check is purely an optimization that
    // avoids re-parsing the roster on a known-duplicate POST. Because the route
    // passes the SAME content-hash key to the enqueue, a failure of this read
    // can only skip the fast path — it can NEVER enqueue duplicate work.
    const db = options.db;
    const idemKey = sisImportIdempotencyKey(request.body.vendor, request.body.export);
    if (db) {
      try {
        const dup = await db
          .select({
            responseBody: idempotencyKeys.responseBody,
            responseStatus: idempotencyKeys.responseStatus,
            expiresAt: idempotencyKeys.expiresAt,
          })
          .from(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.tenantId, tenantId),
              eq(idempotencyKeys.route, SIS_IMPORT_IDEMPOTENCY_ROUTE),
              eq(idempotencyKeys.idempotencyKey, idemKey),
            ),
          )
          .limit(1);
        if (dup[0] && dup[0].expiresAt > new Date()) {
          return reply
            .code(dup[0].responseStatus ?? 202)
            .send({ ...(dup[0].responseBody as object), deduplicated: true });
        }
      } catch (err: any) {
        integrationRouteLog.logger.warn(
          { err },
          "SIS import idempotency fast-path read failed; the atomic enqueue still dedups (no duplicate work)",
        );
      }
    }

    const provider =
      request.body.vendor === "clever"
        ? createCleverAdapterFromExport(request.body.export)
        : createClassLinkAdapterFromExport(request.body.export);
    const [schools, teachers, students, classes, enrollments] = await Promise.all([
      provider.listSchools(),
      provider.listTeachers(),
      provider.listStudents(),
      provider.listClasses(),
      provider.listEnrollments(),
    ]);

    const summary = {
      schools: schools.length,
      teachers: teachers.length,
      students: students.length,
      classes: classes.length,
      enrollments: enrollments.length,
    };

    // Persistence (rostering-4 fix): enqueue a durable job row that pushes
    // each normalized record into identity-svc / tenant-svc and emits an
    // audit event per upsert. The HTTP response returns the jobId so the
    // caller can poll `enterprise_sis_import_jobs.status`. Without a `db`
    // handle we keep the legacy summary-only response so unit/dev callers
    // that omit DATABASE_URL still get a meaningful 200.
    if (!db) {
      return {
        vendor: provider.name,
        tenantId,
        summary,
      };
    }

    const actorId =
      ctx?.actorId ?? (typeof ctx?.sub === "string" ? ctx.sub : "") ?? "";
    const actorRole =
      ctx?.tenant?.role ?? (typeof ctx?.role === "string" ? ctx.role : "") ?? "service";
    // Idempotency identity for the DURABLE, atomic job dedup. Prefer a
    // client-supplied Idempotency-Key; otherwise use the SAME content-hash key
    // this route computed above (idemKey), so the unique (district_id,
    // idempotency_key) job constraint dedups on the EXACT identity the fast-path
    // cache uses. Passing this (never undefined) is what makes a fast-path
    // read/write failure harmless: the atomic enqueue is the single source of
    // truth for "no duplicate job".
    const idempotencyKey =
      (request.headers["idempotency-key"] as string | undefined)?.trim() || idemKey;
    const handle = await enqueue(
      {
        tenantId,
        vendor: provider.name,
        schools,
        teachers,
        students,
        classes,
        enrollments,
        actor: { id: actorId, role: actorRole },
        idempotencyKey,
      },
      { db },
    );

    const responseBody = {
      vendor: provider.name,
      tenantId,
      jobId: handle.jobId,
      status: handle.status,
      enqueuedAt: handle.enqueuedAt,
      deduplicated: handle.deduplicated,
      summary,
    };

    // Populate the fast-path replay cache AFTER the job row exists so a failed
    // enqueue never pins a dead jobId. This is a CACHE only — the atomic
    // (district_id, idempotency_key) job constraint (not this row) is what
    // prevents duplicate work, so a write failure costs a fast-path lookup,
    // never correctness. onConflictDoNothing keeps the FIRST row authoritative
    // if two identical POSTs race.
    try {
      await db
        .insert(idempotencyKeys)
        .values({
          tenantId,
          route: SIS_IMPORT_IDEMPOTENCY_ROUTE,
          idempotencyKey: idemKey,
          responseBody,
          responseStatus: handle.deduplicated ? 200 : 202,
          expiresAt: new Date(Date.now() + SIS_IMPORT_IDEMPOTENCY_WINDOW_MS),
        })
        .onConflictDoNothing();
    } catch (err: any) {
      integrationRouteLog.logger.warn({ err }, "SIS import idempotency write failed");
    }

    return reply.code(handle.deduplicated ? 200 : 202).send(responseBody);
    },
  );
}
