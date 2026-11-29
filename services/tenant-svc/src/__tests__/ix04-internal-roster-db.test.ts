/**
 * IX04 §C1 — tenant-svc /internal/roster/{kind}/{upsert,deactivate} against
 * real Postgres, driven by integration-svc's ACTUAL HttpRosterWriter (its
 * fetch routed into app.inject), so the request bodies are exactly the ones
 * the SIS pipeline sends.
 *
 * Proves: orgs → schools (+ adoption of a hand-made school), terms/courses
 * recorded, classes → classrooms, student enrollments → classroom_enrollments
 * via the learner's SIS sourcedId, teacher enrollments → teacher of record,
 * soft deactivation (removed_at / link inactive, nothing deleted), re-enrol,
 * `tobedeleted`, typed skips that never abort a run, and tenant isolation
 * (another tenant's org link never resolves).
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without one.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  createDb,
  learnerTeachers,
  learners,
  resolveTeacherLink,
  rosterEntityLinks,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { buildApp } from "../server.js";
// The real writer (no runtime deps beyond fetch) — the contract under test.
import { HttpRosterWriter } from "../../../integration-svc/src/pipeline/load.js";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
// AIVO_REQUIRE_REAL_DB=1 (the CI DB-backed job) turns the skip into a failure.
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && !URL) {
  throw new Error("IX04 tenant-svc DB suite requires real Postgres (AIVO_TEST_DATABASE_URL / DATABASE_URL)");
}
const describeIf = URL ? describe : describe.skip;
const TOKEN = "ix04-tenant-roster-db-token";

describeIf("IX04 tenant-svc internal roster (real tables)", () => {
  let app: FastifyInstance;
  let db: ReturnType<typeof createDb>;
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeAll(async () => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    db = createDb(URL);
    app = await buildApp({ db }); // real enterprise auth hook: skipPaths must let these through
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    if (savedToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = savedToken;
  });

  /** Response bodies the writer saw, by "<verb> <kind>/<sourcedId>". */
  function writerFor(tenantId: string, provider = "oneroster") {
    const responses: Array<{ path: string; status: number; body: any }> = [];
    const fetchImpl = (async (url: string, init: any) => {
      const path = new globalThis.URL(url).pathname;
      const res = await app.inject({ method: "POST", url: path, headers: init.headers, payload: init.body });
      responses.push({ path, status: res.statusCode, body: res.json() });
      return { ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode } as Response;
    }) as unknown as typeof fetch;
    const writer = new HttpRosterWriter(
      {
        identitySvcUrl: "http://identity.test",
        tenantSvcUrl: "http://tenant.test",
        serviceToken: TOKEN,
        tenantId,
        provider,
      },
      fetchImpl,
    );
    return { writer, responses, last: () => responses[responses.length - 1] };
  }

  async function newTenant() {
    const [t] = await db
      .insert(tenants)
      .values({ name: `IX04 Roster ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT" } as any)
      .returning();
    return t;
  }

  async function seedLearner(tenantId: string, sourcedId: string) {
    const [parent] = await db.insert(users).values({ tenantId, name: "Fam", role: "PARENT" } as any).returning();
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: "Kid", role: "LEARNER", externalId: sourcedId } as any)
      .returning();
    const [l] = await db.insert(learners).values({ tenantId, userId: u.id, parentId: parent.id, name: "Kid" } as any).returning();
    return { userId: u.id, learnerId: l.id, parentId: parent.id };
  }

  async function link(tenantId: string, kind: string, sourcedId: string) {
    const [row] = await db
      .select()
      .from(rosterEntityLinks)
      .where(
        and(
          eq(rosterEntityLinks.tenantId, tenantId),
          eq(rosterEntityLinks.entityKind, kind as any),
          eq(rosterEntityLinks.sourcedId, sourcedId),
        ),
      );
    return row;
  }

  it("full SIS load: orgs → terms/courses → classes → enrollments land in the real tables", async () => {
    const tenant = await newTenant();
    const { writer, last } = writerFor(tenant.id);
    const s = randomUUID().slice(0, 8);

    await writer.upsert("orgs", { sourcedId: `district-${s}`, name: "Springfield USD", type: "district", provider: "oneroster", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, schoolId: null, created: true });

    await writer.upsert("orgs", { sourcedId: `school-${s}`, name: "Lincoln Elementary", type: "school", parentSourcedId: `district-${s}`, identifier: "NCES-1", status: "active" } as any);
    const schoolRes = last().body;
    expect(schoolRes.ok).toBe(true);
    expect(schoolRes.created).toBe(true);
    const [school] = await db.select().from(schools).where(eq(schools.id, schoolRes.schoolId));
    expect(school.tenantId).toBe(tenant.id);
    expect(school.name).toBe("Lincoln Elementary");
    const orgLink = await link(tenant.id, "orgs", `school-${s}`);
    expect(orgLink.attributes).toEqual({ type: "school", identifier: "NCES-1", parentSourcedId: `district-${s}` });

    // Idempotent re-upsert renames, never duplicates.
    await writer.upsert("orgs", { sourcedId: `school-${s}`, name: "Lincoln Elem.", type: "school", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, schoolId: schoolRes.schoolId, created: false });
    expect((await db.select().from(schools).where(eq(schools.tenantId, tenant.id))).length).toBe(1);

    await writer.upsert("terms", { sourcedId: `term-${s}`, title: "Fall", type: "semester", startDate: "2026-08-20", endDate: "2026-12-20", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, recorded: true });
    await writer.upsert("courses", { sourcedId: `course-${s}`, title: "Math 3", grades: ["03"], status: "active" } as any);
    expect(last().body).toEqual({ ok: true, recorded: true });

    await writer.upsert("classes", {
      sourcedId: `class-${s}`,
      title: "Grade 3 Math – Room B",
      type: "scheduled",
      grades: ["03"],
      subjects: ["Mathematics"],
      courseSourcedId: `course-${s}`,
      schoolSourcedId: `school-${s}`,
      termSourcedIds: [`term-${s}`],
      status: "active",
    } as any);
    const classRes = last().body;
    expect(classRes.created).toBe(true);
    const [classroom] = await db.select().from(classrooms).where(eq(classrooms.id, classRes.classroomId));
    expect(classroom).toMatchObject({ tenantId: tenant.id, schoolId: school.id, gradeLevel: "03", subject: "Mathematics", name: "Grade 3 Math – Room B" });

    const kid = await seedLearner(tenant.id, `stu-${s}`);
    await writer.upsert("enrollments", { sourcedId: `enr-${s}`, classSourcedId: `class-${s}`, schoolSourcedId: `school-${s}`, userSourcedId: `stu-${s}`, role: "student", status: "active" } as any);
    const enr = last().body;
    expect(enr.ok).toBe(true);
    const [row] = await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.id, enr.enrollmentId));
    expect(row).toMatchObject({ classroomId: classroom.id, learnerId: kid.learnerId, removedAt: null });

    const [teacher] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "T", role: "TEACHER", externalId: `tch-${s}`, email: `tch-${s}@d.test` } as any)
      .returning();
    await db.insert(learnerTeachers).values({
      tenantId: tenant.id, learnerId: kid.learnerId, teacherEmail: teacher.email!, teacherUserId: teacher.id,
      invitedBy: kid.parentId, source: "parent_invited", status: "REVOKED", revokedAt: new Date(),
    });
    await writer.upsert("enrollments", { sourcedId: `enr-t-${s}`, classSourcedId: `class-${s}`, schoolSourcedId: `school-${s}`, userSourcedId: `tch-${s}`, role: "teacher", primary: true, status: "active" } as any);
    expect(last().body).toEqual({ ok: true, userId: teacher.id });
    const [withTeacher] = await db.select().from(classrooms).where(eq(classrooms.id, classroom.id));
    expect(withTeacher.teacherId).toBe(teacher.id);
    const principal = { sub: teacher.id, tenantId: tenant.id };
    expect(await resolveTeacherLink(db, principal, kid.learnerId)).toMatchObject({ allow: true, relationship: "district_teacher" });

    // Soft deactivation: the enrollment ends; nothing is deleted.
    const effective = "2026-11-01T00:00:00.000Z";
    await writer.softDelete("enrollments", { sourcedId: `enr-${s}` }, effective);
    expect(last().body).toEqual({ ok: true, deactivated: true });
    const [ended] = await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.id, enr.enrollmentId));
    expect(ended.removedAt).toBeTruthy();
    expect(await resolveTeacherLink(db, principal, kid.learnerId)).toMatchObject({ allow: false });
    const endedLink = await link(tenant.id, "enrollments", `enr-${s}`);
    expect(endedLink.status).toBe("inactive");
    expect(new Date(endedLink.deactivatedAt).toISOString()).toBe(effective);

    // Re-enrol clears removed_at on the SAME row.
    await writer.upsert("enrollments", { sourcedId: `enr-${s}`, classSourcedId: `class-${s}`, schoolSourcedId: `school-${s}`, userSourcedId: `stu-${s}`, role: "student", status: "active" } as any);
    expect(last().body.enrollmentId).toBe(enr.enrollmentId);
    const [back] = await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.id, enr.enrollmentId));
    expect(back.removedAt).toBeNull();
    expect(await resolveTeacherLink(db, principal, kid.learnerId)).toMatchObject({ allow: true, relationship: "district_teacher" });
    expect((await link(tenant.id, "enrollments", `enr-${s}`)).status).toBe("active");

    // `tobedeleted` through upsert = deactivate; the teacher of record clears.
    await writer.upsert("enrollments", { sourcedId: `enr-t-${s}`, classSourcedId: `class-${s}`, userSourcedId: `tch-${s}`, role: "teacher", status: "tobedeleted" } as any);
    expect(last().body).toEqual({ ok: true, deactivated: true });
    const [noTeacher] = await db.select().from(classrooms).where(eq(classrooms.id, classroom.id));
    expect(noTeacher.teacherId).toBeNull();
    expect(await resolveTeacherLink(db, principal, kid.learnerId)).toMatchObject({ allow: false });

    // Classes/orgs deactivate the link only — the classroom and school stay.
    await writer.softDelete("classes", { sourcedId: `class-${s}` }, effective);
    await writer.softDelete("orgs", { sourcedId: `school-${s}` }, effective);
    expect((await db.select().from(classrooms).where(eq(classrooms.id, classroom.id))).length).toBe(1);
    expect((await db.select().from(schools).where(eq(schools.id, school.id))).length).toBe(1);
  });

  it("typed skips (200) never abort a run; unresolvable parents fail loudly (422)", async () => {
    const tenant = await newTenant();
    const { writer, last, responses } = writerFor(tenant.id);
    const s = randomUUID().slice(0, 8);
    await writer.upsert("orgs", { sourcedId: `school-${s}`, name: "Oak", type: "school", status: "active" } as any);
    await writer.upsert("classes", { sourcedId: `class-${s}`, title: "Art", schoolSourcedId: `school-${s}`, termSourcedIds: [], status: "active" } as any);

    // Learner skipped at identity-svc (no consent basis) → not resolvable here.
    await writer.upsert("enrollments", { sourcedId: `e1-${s}`, classSourcedId: `class-${s}`, userSourcedId: `nobody-${s}`, role: "student", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, skipped: "learner_unresolved" });
    await writer.upsert("enrollments", { sourcedId: `e2-${s}`, classSourcedId: `class-${s}`, userSourcedId: `nobody-${s}`, role: "teacher", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, skipped: "teacher_unresolved" });
    await writer.upsert("enrollments", { sourcedId: `e3-${s}`, classSourcedId: `class-${s}`, userSourcedId: `x-${s}`, role: "aide", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, skipped: "role_not_rostered" });
    await writer.softDelete("classes", { sourcedId: `never-seen-${s}` }, new Date().toISOString());
    expect(last().body).toEqual({ ok: true, skipped: "unknown_sourced_id" });
    expect(responses.every((r) => r.status === 200)).toBe(true);

    await expect(
      writer.upsert("classes", { sourcedId: `class2-${s}`, title: "Lost", schoolSourcedId: `missing-${s}`, termSourcedIds: [], status: "active" } as any),
    ).rejects.toThrow(/422/);
    expect(last().body).toEqual({ error: "school_unresolved" });
    await expect(
      writer.upsert("enrollments", { sourcedId: `e4-${s}`, classSourcedId: `missing-${s}`, userSourcedId: "u", role: "student", status: "active" } as any),
    ).rejects.toThrow(/422/);
    expect(last().body).toEqual({ error: "class_unresolved" });
  });

  it("tenant isolation: another tenant's org link never resolves; header must match body", async () => {
    const tenantA = await newTenant();
    const tenantB = await newTenant();
    const s = randomUUID().slice(0, 8);
    const a = writerFor(tenantA.id);
    await a.writer.upsert("orgs", { sourcedId: `school-${s}`, name: "A School", type: "school", status: "active" } as any);

    const b = writerFor(tenantB.id);
    await expect(
      b.writer.upsert("classes", { sourcedId: `class-${s}`, title: "B Class", schoolSourcedId: `school-${s}`, termSourcedIds: [], status: "active" } as any),
    ).rejects.toThrow(/422/);
    expect((await db.select().from(classrooms).where(eq(classrooms.tenantId, tenantB.id))).length).toBe(0);

    const mismatch = await app.inject({
      method: "POST",
      url: "/internal/roster/orgs/upsert",
      headers: { authorization: `Bearer ${TOKEN}`, "x-tenant-id": tenantA.id },
      payload: { tenantId: tenantB.id, provider: "oneroster", record: { sourcedId: "x", type: "school", name: "X" } },
    });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json()).toEqual({ error: "tenant_mismatch" });

    const unknown = await app.inject({
      method: "POST",
      url: "/internal/roster/orgs/upsert",
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: { tenantId: randomUUID(), provider: "oneroster", record: { sourcedId: "x" } },
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ error: "tenant_not_found" });

    const badProvider = await app.inject({
      method: "POST",
      url: "/internal/roster/orgs/upsert",
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: { tenantId: tenantA.id, provider: "One Roster!", record: { sourcedId: "x" } },
    });
    expect(badProvider.statusCode).toBe(400);
    expect(badProvider.json()).toEqual({ error: "invalid_request", field: "provider" });
  });

  it("a hand-made school with the same name is adopted, not duplicated", async () => {
    const tenant = await newTenant();
    const [manual] = await db.insert(schools).values({ tenantId: tenant.id, name: "Maple Middle" } as any).returning();
    const { writer, last } = writerFor(tenant.id, "clever");
    await writer.upsert("orgs", { sourcedId: "clever-maple", name: "maple middle", type: "school", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, schoolId: manual.id, created: false });
    expect((await db.select().from(schools).where(eq(schools.tenantId, tenant.id))).length).toBe(1);
  });

  it("a school the SIS created for one org is never adopted by a different same-name org", async () => {
    const tenant = await newTenant();
    const { writer, last } = writerFor(tenant.id);
    const s = randomUUID().slice(0, 8);
    await writer.upsert("orgs", { sourcedId: `west-${s}`, name: "Central High", type: "school", status: "active" } as any);
    const first = last().body;
    expect(first.created).toBe(true);
    await writer.upsert("orgs", { sourcedId: `east-${s}`, name: "central high", type: "school", status: "active" } as any);
    const second = last().body;
    expect(second.ok).toBe(true);
    expect(second.created).toBe(true);
    expect(second.schoolId).not.toBe(first.schoolId);
    expect((await db.select().from(schools).where(eq(schools.tenantId, tenant.id))).length).toBe(2);

    // Even once the first org is deactivated its school stays its own.
    await writer.softDelete("orgs", { sourcedId: `west-${s}` }, new Date().toISOString());
    const other = writerFor(tenant.id, "clever");
    await other.writer.upsert("orgs", { sourcedId: `c-${s}`, name: "Central High", type: "school", status: "active" } as any);
    const third = other.last().body;
    expect(third.created).toBe(true);
    expect([first.schoolId, second.schoolId]).not.toContain(third.schoolId);
  });

  it("an inactive class or org is never a parent: no re-enrolment into a removed class", async () => {
    const tenant = await newTenant();
    const { writer, last, responses } = writerFor(tenant.id);
    const s = randomUUID().slice(0, 8);
    await writer.upsert("orgs", { sourcedId: `school-${s}`, name: `Birch ${s}`, type: "school", status: "active" } as any);
    await writer.upsert("classes", { sourcedId: `class-${s}`, title: "Music", schoolSourcedId: `school-${s}`, termSourcedIds: [], status: "active" } as any);
    const classroomId = last().body.classroomId;
    const kid = await seedLearner(tenant.id, `stu-${s}`);
    const enrolment = { sourcedId: `enr-${s}`, classSourcedId: `class-${s}`, userSourcedId: `stu-${s}`, role: "student", status: "active" };
    await writer.upsert("enrollments", enrolment as any);
    const enrollmentId = last().body.enrollmentId;
    await writer.softDelete("enrollments", { sourcedId: `enr-${s}` }, new Date().toISOString());

    // The SIS removes the class; a stale enrolment row then arrives.
    await writer.softDelete("classes", { sourcedId: `class-${s}` }, new Date().toISOString());
    await writer.upsert("enrollments", enrolment as any);
    expect(last().status).toBe(200);
    expect(last().body).toEqual({ ok: true, skipped: "class_inactive" });
    const [row] = await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.id, enrollmentId));
    expect(row.removedAt).toBeTruthy();
    // A brand-new enrolment into the removed class is skipped too (teacher as well).
    await writer.upsert("enrollments", { ...enrolment, sourcedId: `enr2-${s}` } as any);
    expect(last().body).toEqual({ ok: true, skipped: "class_inactive" });
    await writer.upsert("enrollments", { sourcedId: `enr-t-${s}`, classSourcedId: `class-${s}`, userSourcedId: `t-${s}`, role: "teacher", status: "active" } as any);
    expect(last().body).toEqual({ ok: true, skipped: "class_inactive" });
    expect(
      (await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.classroomId, classroomId))).filter(
        (e: any) => e.learnerId === kid.learnerId && !e.removedAt,
      ),
    ).toHaveLength(0);
    expect(responses.every((r) => r.status === 200)).toBe(true);

    // The class re-asserted active by the SIS resolves again.
    await writer.upsert("classes", { sourcedId: `class-${s}`, title: "Music", schoolSourcedId: `school-${s}`, termSourcedIds: [], status: "active" } as any);
    await writer.upsert("enrollments", enrolment as any);
    expect(last().body.enrollmentId).toBe(enrollmentId);

    // A deactivated org is not a home for (new or updated) classes.
    await writer.softDelete("orgs", { sourcedId: `school-${s}` }, new Date().toISOString());
    await expect(
      writer.upsert("classes", { sourcedId: `class3-${s}`, title: "Drama", schoolSourcedId: `school-${s}`, termSourcedIds: [], status: "active" } as any),
    ).rejects.toThrow(/422/);
    expect(last().body).toEqual({ error: "school_unresolved" });
    expect(await link(tenant.id, "classes", `class3-${s}`)).toBeUndefined();
  });
});
