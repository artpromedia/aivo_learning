import type { FastifyInstance } from "fastify";
import { createCleverAdapterFromExport } from "../services/clever-adapter.js";
import { createClassLinkAdapterFromExport } from "../services/classlink-adapter.js";
import type { NormalizedRosterExport } from "../services/sis-provider-interface.js";
import { enqueueSisImportJob as enqueue } from "../services/sis-import-job.js";
import { audited } from "@aivo/audit-client";
import type { Database } from "@aivo/db";

export interface SisRoutesOptions {
  db?: Database | null;
}

export function registerSisRoutes(app: FastifyInstance, options: SisRoutesOptions = {}): void {
  app.post<{
    Body: { vendor: "clever" | "classlink"; export: NormalizedRosterExport };
  }>(
    "/api/sis/import-export",
    {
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
    const db = options.db;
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

    // A deduplicated replay returns 200 (already accepted) rather than a fresh
    // 202, so a retrying client can tell the request was not double-processed.
    return reply.code(handle.deduplicated ? 200 : 202).send({
      vendor: provider.name,
      tenantId,
      jobId: handle.jobId,
      status: handle.status,
      enqueuedAt: handle.enqueuedAt,
      deduplicated: handle.deduplicated,
      summary,
    });
    },
  );
}
