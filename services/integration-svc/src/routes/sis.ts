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
    if (!request.body?.vendor || !request.body?.export) {
      return reply.code(400).send({ error: "vendor and export are required" });
    }
    // Tenant scope: a SIS import always targets exactly one tenant.
    // The enterprise auth hook (registerEnterpriseAuthHook) places
    // tenantId on request.auth; refuse the import if it's missing so
    // we never normalize a roster into the wrong tenant boundary.
    const ctx = (request as any).enterpriseContext ?? (request as any).auth;
    const tenantId = ctx?.tenant?.tenantId ?? ctx?.tenantId ?? null;
    if (!tenantId) {
      return reply.code(400).send({ error: "tenantId is required (auth context)" });
    }

    // Idempotency (same mechanics as the AGS score dedupe): a duplicate POST
    // of the identical (tenant, vendor, export digest) within the window
    // returns the ORIGINAL enqueue response — same jobId, no second job row.
    // Keys are recorded only AFTER a successful enqueue (below), so a failed
    // enqueue stays retryable. Best-effort read: an idempotency-store hiccup
    // must not block a legitimate import.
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
        request.log?.warn({ err: err?.message }, "SIS import idempotency read failed — importing anyway");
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
    // Honor a client-supplied Idempotency-Key; otherwise the enqueue derives a
    // stable content hash so a retried request resolves to the same job.
    const idempotencyKey =
      (request.headers["idempotency-key"] as string | undefined)?.trim() || undefined;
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

    // Record the idempotency key ONLY now — after the job row exists — so a
    // failed enqueue never pins a dead jobId. Best-effort: a write failure
    // costs dedupe, never the import. onConflictDoNothing keeps the FIRST
    // jobId authoritative if two identical POSTs race.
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
      request.log?.warn({ err: err?.message }, "SIS import idempotency write failed");
    }

    return reply.code(handle.deduplicated ? 200 : 202).send(responseBody);
    },
  );
}
