/**
 * DB-08: a school admin names the adults who receive a school's safety
 * routing (D14): designated reporters, counselors and the school nurse.
 * A contact is revoked, never deleted or edited, so the record of who was
 * named when stays whole. Only active staff of the same tenant can be named.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, isNull } from "drizzle-orm";
import { appendAudit, auditEvents, schoolSafeguardingContacts, schools, users, withTenantContext } from "@aivo/db";
import { requireSchoolAdmin } from "../hooks/require-school-admin.js";

const ROLES = ["designated_reporter", "counselor", "school_nurse", "records_officer"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_STAFF = new Set(["LEARNER", "PARENT"]);

async function auditContact(db: any, req: any, eventType: string, contactId: string, details: Record<string, unknown>) {
  await appendAudit(db, "audit_events", auditEvents, {
    tenantId: req.tenantId,
    userId: req.user.sub,
    eventType,
    resourceType: "school_safeguarding_contact",
    resourceId: contactId,
    details,
    ipAddress: req.ip ?? null,
    userAgent: req.headers?.["user-agent"] ?? null,
  });
}

async function schoolInScope(db: any, req: any, reply: any): Promise<string | null> {
  const schoolId = req.schoolId as string | undefined;
  if (!schoolId || !UUID_RE.test(schoolId)) {
    reply.status(400).send({ error: "schoolId is required", code: "school_required" });
    return null;
  }
  const [school] = await db
    .select({ id: schools.id })
    .from(schools)
    .where(and(eq(schools.id, schoolId), eq(schools.tenantId, req.tenantId)));
  if (!school) {
    reply.status(404).send({ error: "School not found", code: "school_not_found" });
    return null;
  }
  return school.id;
}

export async function registerSafeguardingContactRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get("/api/school/safeguarding-contacts/access-list", { preHandler: requireSchoolAdmin }, async (req: any, reply) => {
    const schoolId = await schoolInScope(db, req, reply);
    if (!schoolId) return;
    const contacts = await withTenantContext(db, req.tenantId, (tx) => tx
      .select({ name: users.name, position: schoolSafeguardingContacts.role })
      .from(schoolSafeguardingContacts)
      .innerJoin(users, and(eq(users.id, schoolSafeguardingContacts.userId), eq(users.tenantId, req.tenantId)))
      .where(and(
        eq(schoolSafeguardingContacts.tenantId, req.tenantId),
        eq(schoolSafeguardingContacts.schoolId, schoolId),
        isNull(schoolSafeguardingContacts.revokedAt),
        isNull(users.deactivatedAt),
      ))
      .orderBy(users.name, schoolSafeguardingContacts.role));
    await auditContact(db, req, "SAFEGUARDING_ACCESS_LIST_READ", schoolId, { schoolId });
    return reply.header("cache-control", "no-store").send({ schoolId, contacts });
  });

  app.get("/api/school/safeguarding-contacts", { preHandler: requireSchoolAdmin }, async (req: any, reply) => {
    const schoolId = await schoolInScope(db, req, reply);
    if (!schoolId) return;
    const rows = await withTenantContext(db, req.tenantId, (tx: any) => tx
      .select({
        id: schoolSafeguardingContacts.id,
        userId: schoolSafeguardingContacts.userId,
        role: schoolSafeguardingContacts.role,
        name: users.name,
        email: users.email,
        namedAt: schoolSafeguardingContacts.namedAt,
      })
      .from(schoolSafeguardingContacts)
      .innerJoin(users, eq(users.id, schoolSafeguardingContacts.userId))
      .where(
        and(
          eq(schoolSafeguardingContacts.tenantId, req.tenantId),
          eq(schoolSafeguardingContacts.schoolId, schoolId),
          isNull(schoolSafeguardingContacts.revokedAt),
        ),
      ));
    return { schoolId, contacts: rows };
  });

  app.post("/api/school/safeguarding-contacts", { preHandler: requireSchoolAdmin }, async (req: any, reply) => {
    const schoolId = await schoolInScope(db, req, reply);
    if (!schoolId) return;
    const body = (req.body ?? {}) as { userId?: string; role?: string };
    if (!body.userId || !UUID_RE.test(body.userId) || !ROLES.includes(body.role as never)) {
      return reply.status(400).send({ error: `userId and a role of ${ROLES.join(", ")} are required`, code: "invalid_contact" });
    }
    const [person] = await db
      .select({ id: users.id, role: users.role, deactivatedAt: users.deactivatedAt })
      .from(users)
      .where(and(eq(users.id, body.userId), eq(users.tenantId, req.tenantId)));
    if (!person || person.deactivatedAt || NOT_STAFF.has(String(person.role))) {
      return reply.status(422).send({ error: "Only active staff of this district can be named", code: "not_eligible_staff" });
    }
    const named = await withTenantContext(db, req.tenantId, async (tx: any) => {
    const [existing] = await tx
      .select({ id: schoolSafeguardingContacts.id })
      .from(schoolSafeguardingContacts)
      .where(
        and(
          eq(schoolSafeguardingContacts.schoolId, schoolId),
          eq(schoolSafeguardingContacts.userId, body.userId!),
          eq(schoolSafeguardingContacts.role, body.role!),
          isNull(schoolSafeguardingContacts.revokedAt),
        ),
      );
    if (existing) return { id: existing.id as string, alreadyNamed: true };
    const [row] = await tx
      .insert(schoolSafeguardingContacts)
      .values({ tenantId: req.tenantId, schoolId, userId: body.userId, role: body.role!, namedBy: req.user.sub })
      .returning({ id: schoolSafeguardingContacts.id });
    return { id: row.id as string, alreadyNamed: false };
    });
    if (!named.alreadyNamed) await auditContact(db, req, "SAFEGUARDING_CONTACT_NAMED", named.id, { schoolId, userId: body.userId, role: body.role });
    return reply.status(named.alreadyNamed ? 200 : 201).send(named);
  });

  app.delete("/api/school/safeguarding-contacts/:contactId", { preHandler: requireSchoolAdmin }, async (req: any, reply) => {
    const schoolId = await schoolInScope(db, req, reply);
    if (!schoolId) return;
    const { contactId } = req.params as { contactId: string };
    if (!UUID_RE.test(contactId)) return reply.status(404).send({ error: "Contact not found", code: "contact_not_found" });
    const [row] = await withTenantContext<Array<{ id: string }>>(db, req.tenantId, (tx: any) => tx
      .update(schoolSafeguardingContacts)
      .set({ revokedAt: new Date(), revokedBy: req.user.sub })
      .where(
        and(
          eq(schoolSafeguardingContacts.id, contactId),
          eq(schoolSafeguardingContacts.tenantId, req.tenantId),
          eq(schoolSafeguardingContacts.schoolId, schoolId),
          isNull(schoolSafeguardingContacts.revokedAt),
        ),
      )
      .returning({ id: schoolSafeguardingContacts.id }));
    if (!row) return reply.status(404).send({ error: "Contact not found", code: "contact_not_found" });
    await auditContact(db, req, "SAFEGUARDING_CONTACT_REVOKED", row.id, { schoolId });
    return { id: row.id, revoked: true };
  });
}
