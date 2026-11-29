/**
 * IX04 §C1 — the tenant-svc half of integration-svc's SIS RosterWriter
 * contract. HttpRosterWriter (services/integration-svc/src/pipeline/load.ts)
 * has POSTed every non-user entity kind to these paths since the roster-sync
 * sprint, and every one of them 404'd: SIS sync could create staff accounts
 * (identity-svc) but never a school, a class or an enrollment.
 *
 *   POST /internal/roster/{kind}/upsert      {tenantId, provider, record}
 *   POST /internal/roster/{kind}/deactivate  {tenantId, provider, sourcedId, effectiveDate}
 *
 * for kind ∈ orgs | terms | courses | classes | enrollments. Writes land in
 * the REAL tables (schools, classrooms, classroom_enrollments) — not the
 * process-local roster import stores — with roster_entity_links mapping each
 * (tenant, provider, kind, sourcedId) to what it created. Learners resolve by
 * the SIS sourcedId identity-svc stamped on the learner's user
 * (users.external_id) — a student skipped there (no consent basis) is a 200
 * skip here, never an error that aborts the run.
 *
 * Soft-delete only: deactivation marks the link inactive and ends an
 * enrollment (removed_at); schools and classrooms are never deleted.
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer (lib/internal-service-auth.ts); these
 * paths are in the enterprise auth hook's skipPaths and stay registered
 * whatever districtEnterpriseMode says (a SIS run must not dead-end on a
 * 409 — the integration-svc sisSync flag governs whether a run happens).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  learners,
  lockClassroomRoster,
  ROSTER_ENTITY_KINDS,
  rosterEntityLinks,
  schools,
  syncStoredClassroomTeacherLinks,
  users,
  type RosterEntityKind,
  type SyncClassroomTeacherLinksResult,
} from "@aivo/db";
import { createServiceAuditClient } from "@aivo/audit-client";
import { createLogger } from "@aivo/observability";
import { bodyOf, guardInternalTenant, requireServiceToken } from "../lib/internal-service-auth.js";

export const INTERNAL_ROSTER_PATHS: readonly string[] = ROSTER_ENTITY_KINDS.flatMap((kind) => [
  `/internal/roster/${kind}/upsert`,
  `/internal/roster/${kind}/deactivate`,
]);

const PROVIDER_RE = /^[a-z0-9_]{1,64}$/;
const rosterLogger = createLogger("tenant-svc.sis-roster");

/** The ONLY roster fields ever persisted in roster_entity_links.attributes (non-PII). */
const ATTRIBUTE_ALLOWLIST = [
  "title",
  "type",
  "identifier",
  "parentSourcedId",
  "schoolSourcedId",
  "courseSourcedId",
  "classSourcedId",
  "termSourcedIds",
  "grades",
  "role",
  "startDate",
  "endDate",
] as const;

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function firstString(value: unknown, max: number): string | null {
  if (!Array.isArray(value)) return null;
  const hit = value.find((v) => typeof v === "string" && v.trim().length > 0);
  return typeof hit === "string" ? clip(hit.trim(), max) : null;
}

export function pickRosterAttributes(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ATTRIBUTE_ALLOWLIST) {
    const v = record[key];
    if (typeof v === "string" && v.length > 0) out[key] = clip(v, 255);
    else if (Array.isArray(v)) {
      const items = v.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 50);
      if (items.length > 0) out[key] = items.map((x) => clip(x, 255));
    }
  }
  return out;
}

type LinkTarget = {
  tenantId: string;
  provider: string;
  kind: RosterEntityKind;
  sourcedId: string;
};

const auditClient = createServiceAuditClient();

/**
 * One audit event per SIS roster write, after it ran (outcome from the reply
 * status). The calling pipeline's service token is the principal; the tenant
 * is the guarded one. Ids and the provider only — never roster attributes.
 */
function emitRosterWriteAudit(
  req: FastifyRequest,
  reply: FastifyReply,
  t: LinkTarget,
  op: "upsert" | "deactivate",
): void {
  void auditClient.emit({
    tenant_id: t.tenantId,
    actor: {
      id: "",
      role: "service",
      ip: String(req.ip ?? ""),
      ua: String(req.headers?.["user-agent"] ?? ""),
    },
    action: `tenant.sis_roster.${op}`,
    entity: { type: `roster_${t.kind}`, id: t.sourcedId },
    outcome: reply.statusCode < 400 ? "success" : "failure",
    details: { provider: t.provider, kind: t.kind },
    detailsAllowlist: ["provider", "kind"],
    request_id: String(req.id ?? req.headers?.["x-request-id"] ?? ""),
  });
}

async function findLink(db: any, t: LinkTarget): Promise<any | undefined> {
  const [row] = await db
    .select()
    .from(rosterEntityLinks)
    .where(
      and(
        eq(rosterEntityLinks.tenantId, t.tenantId),
        eq(rosterEntityLinks.provider, t.provider),
        eq(rosterEntityLinks.entityKind, t.kind),
        eq(rosterEntityLinks.sourcedId, t.sourcedId),
      ),
    )
    .limit(1);
  return row;
}

async function upsertLink(
  tx: any,
  t: LinkTarget,
  refs: { schoolId?: string | null; classroomId?: string | null; enrollmentId?: string | null; userId?: string | null },
  attributes: Record<string, unknown>,
): Promise<void> {
  const now = new Date();
  const set: Record<string, unknown> = { attributes, status: "active", deactivatedAt: null, updatedAt: now };
  for (const [k, v] of Object.entries(refs)) if (v !== undefined) set[k] = v;
  await tx
    .insert(rosterEntityLinks)
    .values({
      tenantId: t.tenantId,
      provider: t.provider,
      entityKind: t.kind,
      sourcedId: t.sourcedId,
      schoolId: refs.schoolId ?? null,
      classroomId: refs.classroomId ?? null,
      enrollmentId: refs.enrollmentId ?? null,
      userId: refs.userId ?? null,
      attributes,
    })
    .onConflictDoUpdate({
      target: [
        rosterEntityLinks.tenantId,
        rosterEntityLinks.provider,
        rosterEntityLinks.entityKind,
        rosterEntityLinks.sourcedId,
      ],
      set,
    });
}

function rosterLinkRejections(result: SyncClassroomTeacherLinksResult) {
  if (!result.rejected.length) return {};
  rosterLogger.warn("Some classroom members could not be linked", {
    rejected: result.rejected.map(({ kind, reason }) => ({ kind, reason })),
  });
  return { rosterLinkRejections: result.rejected };
}

/** Deactivate (soft) one linked entity. Shared by `/deactivate` and `status: tobedeleted`. */
async function deactivateEntity(db: any, t: LinkTarget, effective: Date) {
  const link = await findLink(db, t);
  if (!link) return { ok: true, skipped: "unknown_sourced_id" };
  const result = await db.transaction(async (tx: any) => {
    const classroom = t.kind === "enrollments" && link.classroomId
      ? await lockClassroomRoster(tx, t.tenantId, link.classroomId)
      : undefined;
    await tx
      .update(rosterEntityLinks)
      .set({ status: "inactive", deactivatedAt: effective, updatedAt: new Date() })
      .where(eq(rosterEntityLinks.id, link.id));
    if (classroom && link.enrollmentId) {
      const [removed] = await tx
        .update(classroomEnrollments)
        .set({ removedAt: sql`coalesce(${classroomEnrollments.removedAt}, ${effective.toISOString()}::timestamp)` })
        .where(and(eq(classroomEnrollments.id, link.enrollmentId), eq(classroomEnrollments.classroomId, classroom.id)))
        .returning({ learnerId: classroomEnrollments.learnerId });
      if (removed) {
        return syncStoredClassroomTeacherLinks(tx, {
          classroomId: classroom.id, tenantId: t.tenantId, source: "sis",
          learnerId: removed.learnerId, removedLearnerIds: [removed.learnerId],
        });
      }
    }
    if (classroom && link.userId && classroom.teacherId === link.userId) {
      // A teacher enrollment ending clears that teacher of record (only if
      // they still are); the classroom itself is never deleted.
      await tx
        .update(classrooms)
        .set({ teacherId: null })
        .where(
          and(
            eq(classrooms.id, classroom.id),
            eq(classrooms.tenantId, t.tenantId),
            eq(classrooms.teacherId, link.userId),
          ),
        );
      return syncStoredClassroomTeacherLinks(tx, {
        classroomId: classroom.id, tenantId: t.tenantId, source: "sis", removedTeacherIds: [link.userId],
      });
    }
  });
  return { ok: true, deactivated: true, ...(result ? rosterLinkRejections(result) : {}) };
}

async function upsertOrg(db: any, t: LinkTarget, record: Record<string, unknown>) {
  const attributes = pickRosterAttributes(record);
  const existing = await findLink(db, t);
  if (record.type !== "school") {
    await upsertLink(db, t, {}, attributes);
    return { ok: true, schoolId: null, created: !existing };
  }
  const name = clip(str(record.name) ?? t.sourcedId, 255);
  return await db.transaction(async (tx: any) => {
    let schoolId: string | null = null;
    let created = false;
    if (existing?.schoolId) {
      const [school] = await tx
        .select({ id: schools.id })
        .from(schools)
        .where(and(eq(schools.id, existing.schoolId), eq(schools.tenantId, t.tenantId)))
        .limit(1);
      if (school) {
        await tx.update(schools).set({ name, updatedAt: new Date() }).where(eq(schools.id, school.id));
        schoolId = school.id;
      }
    }
    if (!schoolId) {
      // Adopt a school the district already created by hand when exactly one
      // same-tenant school carries this name; otherwise create it.
      // Only a HAND-MADE school is adoptable: one already mapped to an orgs
      // roster link (any provider / sourcedId, active or not — a school the
      // SIS itself created for another org) is never adopted, so two distinct
      // SIS orgs that share a name can't collapse into one school.
      const sameName: Array<{ id: string }> = await tx
        .select({ id: schools.id })
        .from(schools)
        .where(
          and(
            eq(schools.tenantId, t.tenantId),
            sql`lower(${schools.name}) = ${name.toLowerCase()}`,
            sql`not exists (
              select 1 from ${rosterEntityLinks}
              where ${rosterEntityLinks.tenantId} = ${t.tenantId}
                and ${rosterEntityLinks.entityKind} = 'orgs'
                and ${rosterEntityLinks.schoolId} = ${schools.id}
            )`,
          ),
        )
        .limit(2);
      if (sameName.length === 1) {
        schoolId = sameName[0].id;
      } else {
        const [school] = await tx
          .insert(schools)
          .values({ tenantId: t.tenantId, name })
          .returning({ id: schools.id });
        schoolId = school.id;
        created = true;
      }
    }
    await upsertLink(tx, t, { schoolId }, attributes);
    return { ok: true, schoolId, created };
  });
}

async function upsertClass(db: any, reply: FastifyReply, t: LinkTarget, record: Record<string, unknown>) {
  const schoolSourcedId = str(record.schoolSourcedId);
  const orgLink = schoolSourcedId
    ? await findLink(db, { ...t, kind: "orgs", sourcedId: schoolSourcedId })
    : undefined;
  // A deactivated / tobedeleted org is not a home for classes.
  if (!orgLink?.schoolId || orgLink.status !== "active") {
    return reply.status(422).send({ error: "school_unresolved" });
  }
  const schoolId: string = orgLink.schoolId;
  const values = {
    name: clip(str(record.title) ?? t.sourcedId, 255),
    gradeLevel: firstString(record.grades, 20),
    subject: firstString(record.subjects, 100),
  };
  const existing = await findLink(db, t);
  return await db.transaction(async (tx: any) => {
    let classroomId: string | null = null;
    let created = false;
    if (existing?.classroomId) {
      const updated: Array<{ id: string }> = await tx
        .update(classrooms)
        .set({ ...values, schoolId })
        .where(and(eq(classrooms.id, existing.classroomId), eq(classrooms.tenantId, t.tenantId)))
        .returning({ id: classrooms.id });
      classroomId = updated[0]?.id ?? null;
    }
    if (!classroomId) {
      const [row] = await tx
        .insert(classrooms)
        .values({ tenantId: t.tenantId, schoolId, ...values })
        .returning({ id: classrooms.id });
      classroomId = row.id;
      created = true;
    }
    await upsertLink(tx, t, { classroomId, schoolId }, pickRosterAttributes(record));
    return { ok: true, classroomId, created };
  });
}

/** Upsert classroom_enrollments (re-enrol clears removed_at). */
export async function upsertEnrollment(
  tx: any,
  classroomId: string,
  learnerId: string,
): Promise<{ enrollmentId: string; created: boolean }> {
  const [existing] = await tx
    .select({ id: classroomEnrollments.id, removedAt: classroomEnrollments.removedAt })
    .from(classroomEnrollments)
    .where(and(eq(classroomEnrollments.classroomId, classroomId), eq(classroomEnrollments.learnerId, learnerId)))
    .limit(1);
  if (existing) {
    if (existing.removedAt) {
      await tx
        .update(classroomEnrollments)
        .set({ removedAt: null })
        .where(eq(classroomEnrollments.id, existing.id));
    }
    return { enrollmentId: existing.id, created: false };
  }
  const [row] = await tx
    .insert(classroomEnrollments)
    .values({ classroomId, learnerId })
    .onConflictDoUpdate({
      target: [classroomEnrollments.classroomId, classroomEnrollments.learnerId],
      set: { removedAt: null },
    })
    .returning({ id: classroomEnrollments.id });
  return { enrollmentId: row.id, created: true };
}

async function upsertRosterEnrollment(
  db: any,
  reply: FastifyReply,
  t: LinkTarget,
  record: Record<string, unknown>,
) {
  const classSourcedId = str(record.classSourcedId);
  const classLink = classSourcedId
    ? await findLink(db, { ...t, kind: "classes", sourcedId: classSourcedId })
    : undefined;
  if (!classLink?.classroomId) return reply.status(422).send({ error: "class_unresolved" });
  // The SIS removed this class: never (re-)enrol anyone into it (that would
  // clear removed_at). A 200 skip, so one stale row can't abort the run.
  if (classLink.status !== "active") return { ok: true, skipped: "class_inactive" };
  const classroomId: string = classLink.classroomId;
  const role = String(record.role ?? "").toLowerCase();
  const userSourcedId = str(record.userSourcedId);
  const attributes = pickRosterAttributes(record);

  if (role === "student") {
    const [learner] = userSourcedId
      ? await db
          .select({ id: learners.id })
          .from(users)
          .innerJoin(learners, and(eq(learners.userId, users.id), eq(learners.tenantId, t.tenantId)))
          .where(
            and(
              eq(users.tenantId, t.tenantId),
              eq(users.externalId, userSourcedId),
              eq(users.role, "LEARNER"),
              isNull(users.deactivatedAt),
            ),
          )
          .limit(1)
      : [];
    if (!learner) return { ok: true, skipped: "learner_unresolved" };
    return await db.transaction(async (tx: any) => {
      if (!await lockClassroomRoster(tx, t.tenantId, classroomId)) {
        return reply.status(422).send({ error: "class_unresolved" });
      }
      const { enrollmentId } = await upsertEnrollment(tx, classroomId, learner.id);
      await upsertLink(tx, t, { enrollmentId, classroomId, userId: null }, attributes);
      const result = await syncStoredClassroomTeacherLinks(tx, {
        classroomId, tenantId: t.tenantId, source: "sis", learnerId: learner.id,
      });
      return { ok: true, enrollmentId, ...rosterLinkRejections(result) };
    });
  }

  if (role === "teacher") {
    const [teacher] = userSourcedId
      ? await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              eq(users.tenantId, t.tenantId),
              eq(users.externalId, userSourcedId),
              eq(users.role, "TEACHER"),
              isNull(users.deactivatedAt),
            ),
          )
          .limit(1)
      : [];
    if (!teacher) return { ok: true, skipped: "teacher_unresolved" };
    return await db.transaction(async (tx: any) => {
      const classroom = await lockClassroomRoster(tx, t.tenantId, classroomId);
      if (!classroom) return reply.status(422).send({ error: "class_unresolved" });
      await upsertLink(tx, t, { userId: teacher.id, classroomId, enrollmentId: null }, attributes);
      // A secondary SIS reference is metadata when a primary teacher already
      // leads the class. Only actual classroom staff confer access.
      if (record.primary !== false || !classroom.teacherId) {
        await tx.update(classrooms).set({ teacherId: teacher.id }).where(eq(classrooms.id, classroom.id));
        const removedTeacherIds = classroom.teacherId && classroom.teacherId !== teacher.id ? [classroom.teacherId] : [];
        const result = await syncStoredClassroomTeacherLinks(tx, {
          classroomId, tenantId: t.tenantId, source: "sis", actorUserId: teacher.id, removedTeacherIds,
        });
        return { ok: true, userId: teacher.id, ...rosterLinkRejections(result) };
      }
      return { ok: true, userId: teacher.id };
    });
  }

  return { ok: true, skipped: "role_not_rostered" };
}

function parseCommon(
  reply: FastifyReply,
  body: Record<string, unknown>,
): { provider: string } | null {
  const provider = body.provider;
  if (typeof provider !== "string" || !PROVIDER_RE.test(provider)) {
    reply.status(400).send({ error: "invalid_request", field: "provider" });
    return null;
  }
  return { provider };
}

function validSourcedId(v: unknown): v is string {
  return typeof v === "string" && v.length >= 1 && v.length <= 255;
}

export function registerInternalRosterRoutes(app: FastifyInstance, db: any): void {
  for (const kind of ROSTER_ENTITY_KINDS) {
    app.post(
      `/internal/roster/${kind}/upsert`,
      { preHandler: requireServiceToken },
      async (req: FastifyRequest, reply: FastifyReply) => {
        const body = bodyOf(req);
        const guard = await guardInternalTenant(db, req, reply, body);
        if (!guard.ok) return reply;
        const common = parseCommon(reply, body);
        if (!common) return reply;
        const record = body.record;
        if (!record || typeof record !== "object" || Array.isArray(record)) {
          return reply.status(400).send({ error: "invalid_request", field: "record" });
        }
        const rec = record as Record<string, unknown>;
        if (!validSourcedId(rec.sourcedId)) {
          return reply.status(400).send({ error: "invalid_request", field: "record.sourcedId" });
        }
        const t: LinkTarget = { tenantId: guard.tenantId, provider: common.provider, kind, sourcedId: rec.sourcedId };
        // OneRoster `tobedeleted` arriving through upsert = deactivate.
        if (rec.status === "tobedeleted") {
          const result = await deactivateEntity(db, t, new Date());
          emitRosterWriteAudit(req, reply, t, "deactivate");
          return result;
        }
        const result = await (async () => {
          switch (kind) {
            case "orgs":
              return upsertOrg(db, t, rec);
            case "terms":
            case "courses":
              await upsertLink(db, t, {}, pickRosterAttributes(rec));
              return { ok: true, recorded: true };
            case "classes":
              return upsertClass(db, reply, t, rec);
            case "enrollments":
              return upsertRosterEnrollment(db, reply, t, rec);
          }
        })();
        emitRosterWriteAudit(req, reply, t, "upsert");
        return result;
      },
    );

    app.post(
      `/internal/roster/${kind}/deactivate`,
      { preHandler: requireServiceToken },
      async (req: FastifyRequest, reply: FastifyReply) => {
        const body = bodyOf(req);
        const guard = await guardInternalTenant(db, req, reply, body);
        if (!guard.ok) return reply;
        const common = parseCommon(reply, body);
        if (!common) return reply;
        if (!validSourcedId(body.sourcedId)) {
          return reply.status(400).send({ error: "invalid_request", field: "sourcedId" });
        }
        let effective = new Date();
        if (body.effectiveDate !== undefined && body.effectiveDate !== null) {
          const parsed = typeof body.effectiveDate === "string" ? new Date(body.effectiveDate) : null;
          if (!parsed || Number.isNaN(parsed.getTime())) {
            return reply.status(400).send({ error: "invalid_request", field: "effectiveDate" });
          }
          effective = parsed;
        }
        const t: LinkTarget = { tenantId: guard.tenantId, provider: common.provider, kind, sourcedId: body.sourcedId };
        const result = await deactivateEntity(db, t, effective);
        emitRosterWriteAudit(req, reply, t, "deactivate");
        return result;
      },
    );
  }
}
