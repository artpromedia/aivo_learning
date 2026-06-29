/**
 * Enterprise bulk CSV provisioning for SCHOOLS and TEACHERS (§15).
 *
 * Complements the learner CSV import: district/school admins (and platform
 * admins) can stand up an org's schools and staff from a spreadsheet instead of
 * one-by-one. Same preview → validate → run contract:
 *
 *   Schools:
 *     POST /api/admin-svc/schools/import/validate     (dry-run preview)
 *     POST /api/admin-svc/schools/import/run          (idempotent upsert)
 *     GET  /api/admin-svc/schools/import/template
 *   Teachers:
 *     POST /api/admin-svc/teachers/import/validate
 *     POST /api/admin-svc/teachers/import/run
 *     GET  /api/admin-svc/teachers/import/template
 *
 * Writes are tenant-scoped to the caller (PLATFORM_ADMIN may target a tenant via
 * the body) and audited on admin_audit_log. Idempotent: schools key on
 * (tenant, name), teachers on (tenant, email); a re-run updates in place.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import { schools, users, staffAssignments, adminAuditLog, appendAudit } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import {
  validateEntityCsv,
  entityErrorReportCsv,
  entityTemplateCsv,
  type FieldSpec,
} from "../lib/csv-import.js";

const ALLOWED_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN"]);
const MAX_ROWS = 10_000;

interface Caller {
  sub: string;
  role: string;
  email?: string;
  tenantId?: string;
}

async function requireOrgAdmin(req: any, reply: any): Promise<Caller | null> {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7).trim())) as Caller;
    if (!ALLOWED_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "forbidden", required_roles: [...ALLOWED_ROLES] });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

/** The tenant to write into: the caller's own, unless a platform admin targets one. */
function effectiveTenantId(caller: Caller, body: Record<string, unknown>): string | null {
  if (caller.role === "PLATFORM_ADMIN") {
    const t = typeof body.tenantId === "string" ? body.tenantId : caller.tenantId;
    return t ?? null;
  }
  return caller.tenantId ?? null;
}

function bodyCsv(req: any): { csvText: string; mapping?: Record<string, number>; tenantId?: string } {
  const b = (req.body ?? {}) as { csvText?: unknown; mapping?: unknown; tenantId?: unknown };
  return {
    csvText: typeof b.csvText === "string" ? b.csvText : "",
    mapping: (b.mapping as Record<string, number>) ?? undefined,
    tenantId: typeof b.tenantId === "string" ? b.tenantId : undefined,
  };
}

// ── Field specs ──────────────────────────────────────────────────────────────

const SCHOOL_SPECS: FieldSpec[] = [
  { key: "name", required: true, aliases: ["schoolname", "school"], maxLen: 255 },
  { key: "city", aliases: ["town"], maxLen: 100 },
  { key: "state", aliases: ["province", "region"], maxLen: 50 },
  { key: "zip", aliases: ["zipcode", "postalcode", "postcode"], maxLen: 20 },
  { key: "principal_email", email: true, aliases: ["principalemail", "adminemail", "contactemail"], maxLen: 255 },
  { key: "principal_name", aliases: ["principalname", "contactname"], maxLen: 255 },
];

const TEACHER_SPECS: FieldSpec[] = [
  { key: "email", required: true, email: true, aliases: ["teacheremail", "staffemail", "emailaddress"], maxLen: 255 },
  { key: "first_name", required: true, aliases: ["firstname", "first", "givenname"], maxLen: 120 },
  { key: "last_name", required: true, aliases: ["lastname", "last", "surname", "familyname"], maxLen: 120 },
  { key: "role", enum: ["teacher", "sped_lead", "sped lead", "sped"], aliases: ["staffrole", "position"], maxLen: 32 },
  { key: "school_name", aliases: ["school", "schoolname", "site"], maxLen: 255 },
];

function mapTeacherRole(raw: string): "TEACHER" | "SPED_LEAD" {
  const v = raw.trim().toLowerCase();
  return v === "sped_lead" || v === "sped lead" || v === "sped" ? "SPED_LEAD" : "TEACHER";
}

export function registerStaffSchoolImportRoutes(app: FastifyInstance, db: any): void {
  // ── Schools ────────────────────────────────────────────────────────────────
  app.get("/api/admin-svc/schools/import/template", async (req, reply) => {
    if (!(await requireOrgAdmin(req, reply))) return;
    reply.header("content-type", "text/csv");
    return entityTemplateCsv(SCHOOL_SPECS);
  });

  app.post("/api/admin-svc/schools/import/validate", async (req, reply) => {
    if (!(await requireOrgAdmin(req, reply))) return;
    const { csvText, mapping } = bodyCsv(req);
    const result = validateEntityCsv(csvText, SCHOOL_SPECS, mapping);
    return { ...result, errorReportCsv: result.issues.length ? entityErrorReportCsv(csvText, result) : null };
  });

  app.post("/api/admin-svc/schools/import/run", async (req, reply) => {
    const caller = await requireOrgAdmin(req, reply);
    if (!caller) return;
    const { csvText, mapping, tenantId: bodyTenant } = bodyCsv(req);
    const tenantId = effectiveTenantId(caller, { tenantId: bodyTenant });
    if (!tenantId) return reply.code(400).send({ error: "tenant_required" });

    const result = validateEntityCsv(csvText, SCHOOL_SPECS, mapping);
    if (result.missingColumns.length) {
      return reply.code(400).send({ error: "missing_columns", missingColumns: result.missingColumns });
    }
    if (result.valid.length > MAX_ROWS) {
      return reply.code(413).send({ error: "too_many_rows", max: MAX_ROWS });
    }

    let created = 0;
    let updated = 0;
    for (const row of result.valid) {
      const [existing] = await db
        .select({ id: schools.id })
        .from(schools)
        .where(and(eq(schools.tenantId, tenantId), sql`lower(${schools.name}) = lower(${row.name})`))
        .limit(1);
      const values = {
        name: row.name,
        city: row.city || null,
        state: row.state || null,
        zip: row.zip || null,
        principalEmail: row.principal_email || null,
        principalName: row.principal_name || null,
        updatedAt: new Date(),
      };
      if (existing) {
        await db.update(schools).set(values).where(eq(schools.id, existing.id));
        updated += 1;
      } else {
        await db.insert(schools).values({ tenantId, ...values });
        created += 1;
      }
    }

    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "schools_import_completed",
      actorId: caller.sub,
      actorEmail: caller.email ?? "",
      actorRole: caller.role,
      resourceType: "schools_import",
      resourceId: tenantId,
      tenantId,
      details: { created, updated, totalValid: result.valid.length, errorRows: result.summary.errorRows },
    });
    return { ok: true, created, updated, totalValid: result.valid.length, summary: result.summary };
  });

  // ── Teachers ──────────────────────────────────────────────────────────────
  app.get("/api/admin-svc/teachers/import/template", async (req, reply) => {
    if (!(await requireOrgAdmin(req, reply))) return;
    reply.header("content-type", "text/csv");
    return entityTemplateCsv(TEACHER_SPECS);
  });

  app.post("/api/admin-svc/teachers/import/validate", async (req, reply) => {
    if (!(await requireOrgAdmin(req, reply))) return;
    const { csvText, mapping } = bodyCsv(req);
    const result = validateEntityCsv(csvText, TEACHER_SPECS, mapping);
    return { ...result, errorReportCsv: result.issues.length ? entityErrorReportCsv(csvText, result) : null };
  });

  app.post("/api/admin-svc/teachers/import/run", async (req, reply) => {
    const caller = await requireOrgAdmin(req, reply);
    if (!caller) return;
    const { csvText, mapping, tenantId: bodyTenant } = bodyCsv(req);
    const tenantId = effectiveTenantId(caller, { tenantId: bodyTenant });
    if (!tenantId) return reply.code(400).send({ error: "tenant_required" });

    const result = validateEntityCsv(csvText, TEACHER_SPECS, mapping);
    if (result.missingColumns.length) {
      return reply.code(400).send({ error: "missing_columns", missingColumns: result.missingColumns });
    }
    if (result.valid.length > MAX_ROWS) {
      return reply.code(413).send({ error: "too_many_rows", max: MAX_ROWS });
    }

    // Resolve schools referenced by name once (tenant-scoped) for assignment.
    const schoolRows = await db
      .select({ id: schools.id, name: schools.name })
      .from(schools)
      .where(eq(schools.tenantId, tenantId));
    const schoolByName = new Map<string, string>();
    for (const s of schoolRows) schoolByName.set(String(s.name).toLowerCase(), s.id);

    let created = 0;
    let updated = 0;
    let assigned = 0;
    const unresolvedSchools = new Set<string>();

    for (const row of result.valid) {
      const email = row.email.toLowerCase();
      const name = `${row.first_name} ${row.last_name}`.trim();
      const role = mapTeacherRole(row.role || "teacher");
      const schoolId = row.school_name ? schoolByName.get(row.school_name.toLowerCase()) ?? null : null;
      if (row.school_name && !schoolId) unresolvedSchools.add(row.school_name);

      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), sql`lower(${users.email}) = ${email}`))
        .limit(1);

      let userId: string;
      if (existing) {
        await db
          .update(users)
          .set({ name, role, ...(schoolId ? { schoolId } : {}), updatedAt: new Date() })
          .where(eq(users.id, existing.id));
        userId = existing.id;
        updated += 1;
      } else {
        const [ins] = await db
          .insert(users)
          .values({
            tenantId,
            email,
            name,
            role,
            schoolId: schoolId ?? null,
            provisionedBy: "csv_import",
            mustChangePassword: true,
            externalId: row.external_id || null,
          } as any)
          .returning({ id: users.id });
        userId = ins.id;
        created += 1;
      }

      if (schoolId) {
        const ins = await db
          .insert(staffAssignments)
          .values({ userId, schoolId, roleAtSchool: role })
          .onConflictDoNothing({ target: [staffAssignments.userId, staffAssignments.schoolId] })
          .returning({ id: staffAssignments.id });
        if (ins.length) assigned += 1;
      }
    }

    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "teachers_import_completed",
      actorId: caller.sub,
      actorEmail: caller.email ?? "",
      actorRole: caller.role,
      resourceType: "teachers_import",
      resourceId: tenantId,
      tenantId,
      details: {
        created,
        updated,
        assigned,
        totalValid: result.valid.length,
        unresolvedSchools: [...unresolvedSchools],
      },
    });
    return {
      ok: true,
      created,
      updated,
      assigned,
      totalValid: result.valid.length,
      unresolvedSchools: [...unresolvedSchools],
      summary: result.summary,
    };
  });
}
