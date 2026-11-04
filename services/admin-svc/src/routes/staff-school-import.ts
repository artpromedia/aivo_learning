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
 * Writes are tenant-scoped to the caller's VERIFIED tenant (a body-supplied
 * tenantId is never trusted — redesign ground rule 8) and audited on
 * admin_audit_log. Idempotent: schools key on (tenant, name), teachers on
 * (tenant, email); a re-run updates in place.
 */
import type { FastifyInstance } from "fastify";
import crypto from "crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { schools, users, staffAssignments, districtAdminInvites, adminAuditLog, appendAudit } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import {
  validateEntityCsv,
  entityErrorReportCsv,
  entityTemplateCsv,
  type FieldSpec,
} from "../lib/csv-import.js";
import { notifyTenantAdmins } from "../lib/admin-notify.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): bulk school/staff
// imports are CUSTOMER mutations. Platform operators use audited
// impersonation, which arrives carrying the customer role + tenant.
const ALLOWED_ROLES = new Set(["DISTRICT_ADMIN", "SCHOOL_ADMIN"]);
const MAX_ROWS = 10_000;
const INVITE_TTL_HOURS = 72;

const IS_PROD = process.env.NODE_ENV === "production";
const COMMS_SVC_URL = process.env.COMMS_SVC_URL || (IS_PROD ? "" : "http://localhost:3010");
const WEB_BASE_URL = process.env.WEB_BASE_URL || "https://app.aivolearning.com";

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/** Fire the teacher-invite email (fail-soft: the invite row is already
 *  persisted, so a comms outage just means "resend" — never lose the invite). */
async function sendTeacherInvite(opts: {
  to: string;
  name: string;
  schoolName?: string;
  inviteUrl: string;
}): Promise<boolean> {
  if (!COMMS_SVC_URL) return false;
  const internalKey =
    process.env.INTERNAL_SERVICE_KEY || (IS_PROD ? "" : "aivo-internal-dev-key");
  try {
    const res = await fetch(`${COMMS_SVC_URL}/api/comms/internal/teacher-invite`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify(opts),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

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
    const payload = (await verifyJWT(auth.slice(7).trim(), { audience: BEARER_AUDIENCE })) as Caller;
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

/**
 * The tenant to write into: ALWAYS the caller's own verified tenant. A
 * request-body tenantId is never trusted (redesign ground rule 8); the
 * former PLATFORM_ADMIN body-targeting path is gone with P0-4 — operators
 * arrive via impersonation already scoped to the customer tenant.
 */
function effectiveTenantId(caller: Caller, _body: Record<string, unknown>): string | null {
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
    // Collect the ids of rows that persisted so the district provisioning-batch
    // history can reconcile the run against the DB (it verifies createdIds, not
    // client counts). Includes both newly-inserted and updated schools — every
    // one is a real, persisted `schools` row the reconcile can confirm.
    const createdIds: string[] = [];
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
        createdIds.push(existing.id);
      } else {
        const [ins] = await db.insert(schools).values({ tenantId, ...values }).returning({ id: schools.id });
        created += 1;
        if (ins?.id) createdIds.push(ins.id);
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
    return { ok: true, created, updated, totalValid: result.valid.length, createdIds, summary: result.summary };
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

    let invited = 0; // new teachers — invite enqueued, account created on accept
    let alreadyInvited = 0; // a pending invite already existed (idempotent)
    let updated = 0; // teacher already had an account — updated in place
    let assigned = 0; // existing teacher (re)assigned to a school
    let emailsSent = 0;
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

      // Existing account → update in place (no invite; they can already log in).
      if (existing) {
        await db
          .update(users)
          .set({ name, role, ...(schoolId ? { schoolId } : {}), updatedAt: new Date() })
          .where(eq(users.id, existing.id));
        updated += 1;
        if (schoolId) {
          const ins = await db
            .insert(staffAssignments)
            .values({ userId: existing.id, schoolId, roleAtSchool: role })
            .onConflictDoNothing({ target: [staffAssignments.userId, staffAssignments.schoolId] })
            .returning({ id: staffAssignments.id });
          if (ins.length) assigned += 1;
        }
        continue;
      }

      // New teacher → reuse the canonical token-hashed invite + accept flow
      // (district_admin_invites, role, schoolId). The account + school
      // assignment are created when the teacher accepts and sets a password.
      const [openInvite] = await db
        .select({ id: districtAdminInvites.id })
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.tenantId, tenantId),
            sql`lower(${districtAdminInvites.email}) = ${email}`,
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
          ),
        )
        .limit(1);
      if (openInvite) {
        alreadyInvited += 1;
        continue;
      }

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const [invite] = await db
        .insert(districtAdminInvites)
        .values({
          tenantId,
          email,
          name,
          role,
          schoolId: schoolId ?? null,
          invitedBy: caller.sub,
          tokenHash: hashInviteToken(rawToken),
          expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000),
        })
        .returning({ id: districtAdminInvites.id });
      invited += 1;

      const ok = await sendTeacherInvite({
        to: email,
        name,
        schoolName: row.school_name || undefined,
        inviteUrl: `${WEB_BASE_URL}/accept-invite?token=${rawToken}`,
      });
      if (ok) emailsSent += 1;
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "teacher.invited",
        actorId: caller.sub,
        actorEmail: caller.email ?? "",
        actorRole: caller.role,
        resourceType: "district_admin_invite",
        resourceId: invite.id,
        tenantId,
        details: { email, name, role, schoolId: schoolId ?? null, via: "csv_import" },
      });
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
        invited,
        alreadyInvited,
        updated,
        assigned,
        emailsSent,
        totalValid: result.valid.length,
        unresolvedSchools: [...unresolvedSchools],
      },
    });
    // Durable completion receipt in the admin task-center (the same
    // notification_tasks rows the topbar bell reads). Best-effort — the
    // audited import result above is the source of truth.
    void notifyTenantAdmins(db, {
      tenantId,
      roles: ["SCHOOL_ADMIN", "DISTRICT_ADMIN"],
      kind: "teachers_import_completed",
      title: `Staff import finished: ${invited} invited, ${updated} updated`,
      body:
        `${invited} invited, ${alreadyInvited} already invited, ${updated} updated, ${assigned} assigned` +
        (unresolvedSchools.size > 0 ? `; unresolved schools: ${[...unresolvedSchools].join(", ")}` : "") +
        ".",
      path: "/admin/school/staff",
      dedupeKey: `teachers_import_completed:${tenantId}:${new Date().toISOString()}`,
    }).catch(() => {
      /* best-effort */
    });
    return {
      ok: true,
      invited,
      alreadyInvited,
      updated,
      assigned,
      emailsSent,
      totalValid: result.valid.length,
      unresolvedSchools: [...unresolvedSchools],
      summary: result.summary,
    };
  });
}
