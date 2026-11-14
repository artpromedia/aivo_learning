/**
 * POST /api/family/quizzes/:id/submit — who a submission is recorded FOR, and
 * which quizzes a learner can be submitted to. Real Postgres.
 *
 * The route used to prefer a UUID `body.learnerId` over the LEARNER token and
 * skipped the relationship check for LEARNER callers, so any learner could
 * file a graded quiz_submissions row — and a QUIZ_SUBMITTED audit row — in
 * another learner's name, for any published quiz. Pinned here:
 *
 *   • a LEARNER token submits only as its own learner: the learner id comes
 *     from the token; a body learnerId naming anyone else (same family,
 *     another family, another tenant) is refused and writes nothing; an echo
 *     of the learner's own learners.id or users.id is the same learner;
 *   • the relationship guard applies to the learner too: the quiz's author
 *     must hold an ACCEPTED link to the learner or run a classroom the
 *     learner is actively enrolled in (the learner quiz list's scope);
 *   • on a learner's behalf: the owning parent and a linked teacher may
 *     submit; another family's parent, a co-parent seat, a caregiver (with
 *     or without a grant), a therapist, an unlinked teacher, a classroom
 *     teacher holding only the enrollment, and school / district admins of
 *     the own and of another tenant may not;
 *   • nothing is written for any refusal: no quiz_submissions row, no
 *     QUIZ_SUBMITTED audit row;
 *   • the same holds on the PRODUCTION-EQUIVALENT database role: family-svc
 *     deploys on the non-bypassing `app_runtime` role, where `learners` is
 *     row-level-secured and a read outside a tenant context sees no rows —
 *     a learner must still be able to submit as themself there (id echoes
 *     included), and a forged id must still be refused. `classrooms` and
 *     `classroom_enrollments` are row-level-secured as well, so the same
 *     case proves a learner whose only relationship to the author is an
 *     active enrollment is listed that teacher's quiz and can submit to it
 *     on that role (and that a removed enrollment still cannot).
 *
 * Written against the route's CONTRACT (status class, the learner a row is
 * recorded for, the audit actor), not against one implementation's error
 * strings, so the suite stays valid when the submit handler is reworked.
 * Where two refusals are equally correct the assertion says so: a quiz or a
 * learner of another tenant may answer 403 (no relationship) or 404 (not
 * visible in the caller's tenant) — never a 2xx, and never a write.
 *
 * Existence stays hidden (owner decision 2026-11-14, "return 404 for both"):
 * a published quiz that is not ASSIGNED to the acting learner answers the
 * exact response of an unknown quiz (404 `Quiz not available`, byte for
 * byte), and every refusal about WHO is acting is decided before the quiz is
 * read, so it is identical for an existing and a non-existent quiz id.
 *
 * Skipped without DATABASE_URL (repo pattern); FAILS instead of skipping
 * under AIVO_REQUIRE_DB_CERTIFICATION=1. The runtime-role case uses
 * AIVO_RLS_RUNTIME_DATABASE_URL (else DATABASE_URL as a passwordless
 * `app_runtime`, for local trust-auth clusters) and skips loudly when that
 * role is unavailable or not production-equivalent; under the certification
 * env that skip is a failure too.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DB_CERTIFICATION_REQUIRED, dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let F: Awaited<ReturnType<typeof seed>>;

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

type Person = { id: string; email: string };
type Kid = { id: string; userId: string };
type Quiz = { id: string; questionIds: string[] };

async function seed() {
  const {
    tenants, users, learners, learnerTeachers, schools, classrooms, classroomEnrollments, teacherQuizzes, quizQuestions,
    learnerParents, learnerAccessGrants, accessGrantPermissions, caseloadAssignments, schoolAdminAssignments,
  } = await import("@aivo/db");
  const { signJWT, permissionsForPreset, getLearnerPermission } = await import("@aivo/security");

  const mkTenant = async (label: string) => {
    const [t] = await db.insert(tenants).values({ name: uniq(label), type: "B2B_DISTRICT" } as any).returning();
    return t.id as string;
  };
  const mkUser = async (tenantId: string, role: string, name: string): Promise<Person> => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@quiz-binding.test`, emailVerified: true } as any)
      .returning();
    return u as Person;
  };
  const mkKid = async (tenantId: string, parent: Person, name: string, schoolId?: string): Promise<Kid> => {
    const u = await mkUser(tenantId, "LEARNER", name);
    const [l] = await db
      .insert(learners)
      .values({ tenantId, userId: u.id, parentId: parent.id, name, ...(schoolId ? { schoolId } : {}) } as any)
      .returning();
    return { id: l.id as string, userId: u.id };
  };
  const link = async (tenantId: string, kid: Kid, teacher: Person, invitedBy: Person, status: string, source = "parent_invited") =>
    db.insert(learnerTeachers).values({
      tenantId, learnerId: kid.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: invitedBy.id, status, source,
      ...(status === "ACCEPTED" ? { acceptedAt: new Date() } : {}),
    } as any);
  const mkQuiz = async (tenantId: string, teacher: Person, title: string, status = "published"): Promise<Quiz> => {
    const [quiz] = await db.insert(teacherQuizzes).values({ tenantId, teacherUserId: teacher.id, title, status } as any).returning();
    const questionIds: string[] = [];
    for (const [i, prompt] of ["Is 1/2 greater than 1/4?", "Is 3 an even number?"].entries()) {
      const [q] = await db
        .insert(quizQuestions)
        .values({ tenantId, quizId: quiz.id, sortOrder: i, type: "true_false", prompt, options: [], correctAnswer: i === 0 ? "true" : "false", points: 1 } as any)
        .returning();
      questionIds.push(q.id as string);
    }
    return { id: quiz.id as string, questionIds };
  };

  // ── The learner's tenant ──────────────────────────────────────────────
  const tenantId = await mkTenant("quiz-binding");
  const [school] = await db.insert(schools).values({ tenantId, name: uniq("qb-school") } as any).returning();
  const teacherA = await mkUser(tenantId, "TEACHER", "qb-teacher-linked");
  const teacherB = await mkUser(tenantId, "TEACHER", "qb-teacher-classroom");
  const teacherC = await mkUser(tenantId, "TEACHER", "qb-teacher-room-only");
  const teacherUnlinked = await mkUser(tenantId, "TEACHER", "qb-teacher-unlinked");
  const parent = await mkUser(tenantId, "PARENT", "qb-parent");
  const parent2 = await mkUser(tenantId, "PARENT", "qb-parent-2");
  const otherFamilyParent = await mkUser(tenantId, "PARENT", "qb-parent-other-family");

  // `linked` holds an ACCEPTED link to teacher A — the learner the forged
  // submissions name.
  const linked = await mkKid(tenantId, parent, "qb-linked", school.id);
  await link(tenantId, linked, teacherA, parent, "ACCEPTED");
  // A sibling with only a PENDING link, and one whose link was revoked.
  const pending = await mkKid(tenantId, parent, "qb-pending", school.id);
  await link(tenantId, pending, teacherA, parent, "PENDING");
  const former = await mkKid(tenantId, parent, "qb-former", school.id);
  await link(tenantId, former, teacherA, parent, "REVOKED");
  // `classKid` is enrolled in teacher B's classroom, with the roster link the
  // enroll flow writes beside the enrollment.
  const classKid = await mkKid(tenantId, parent2, "qb-class", school.id);
  const [roomB] = await db.insert(classrooms).values({ schoolId: school.id, tenantId, name: "Room B", teacherId: teacherB.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: roomB.id, learnerId: classKid.id } as any);
  await link(tenantId, classKid, teacherB, parent2, "ACCEPTED", "district");
  // `roomOnlyKid` holds ONLY an enrollment in teacher C's classroom; and a
  // learner whose enrollment there was removed.
  const roomOnlyKid = await mkKid(tenantId, parent2, "qb-room-only", school.id);
  const [roomC] = await db.insert(classrooms).values({ schoolId: school.id, tenantId, name: "Room C", teacherId: teacherC.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: roomC.id, learnerId: roomOnlyKid.id } as any);
  const removedKid = await mkKid(tenantId, parent2, "qb-removed", school.id);
  await db.insert(classroomEnrollments).values({ classroomId: roomC.id, learnerId: removedKid.id, removedAt: new Date() } as any);
  // Another family in the same tenant: no link to anyone.
  const stranger = await mkKid(tenantId, otherFamilyParent, "qb-stranger", school.id);

  const quizA = await mkQuiz(tenantId, teacherA, "Fractions check");
  const quizB = await mkQuiz(tenantId, teacherB, "Classroom quiz");
  const quizC = await mkQuiz(tenantId, teacherC, "Room C quiz");
  const quizDraft = await mkQuiz(tenantId, teacherA, "Unpublished", "draft");

  // Adults around `linked` who are NOT allowed to submit for them.
  const coParent = await mkUser(tenantId, "PARENT", "qb-coparent");
  await db.insert(learnerParents).values({
    tenantId, learnerId: linked.id, userId: coParent.id, parentEmail: coParent.email, isPrimary: false,
    source: "family_invitation", status: "ACCEPTED", invitedBy: parent.id, acceptedAt: new Date(),
  } as any);
  const caregiverGranted = await mkUser(tenantId, "CAREGIVER", "qb-caregiver-granted");
  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({ tenantId, learnerId: linked.id, grantedBy: parent.id, userId: caregiverGranted.id, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED" } as any)
    .returning();
  for (const key of permissionsForPreset("caregiver.full_support")) {
    await db.insert(accessGrantPermissions).values({ grantId: grant.id, permissionKey: key, sensitiveCategory: getLearnerPermission(key)?.sensitive ?? null, grantedBy: parent.id } as any);
  }
  const caregiverBare = await mkUser(tenantId, "CAREGIVER", "qb-caregiver-bare");
  const therapist = await mkUser(tenantId, "THERAPIST", "qb-therapist");
  await db.insert(caseloadAssignments).values({ tenantId, therapistUserId: therapist.id, learnerId: linked.id, organizationId: tenantId, status: "active", assignedBy: parent.id } as any);
  const schoolAdmin = await mkUser(tenantId, "SCHOOL_ADMIN", "qb-school-admin");
  await db.insert(schoolAdminAssignments).values({ tenantId, userId: schoolAdmin.id, schoolId: school.id, role: "SCHOOL_ADMIN" } as any);
  const districtAdmin = await mkUser(tenantId, "DISTRICT_ADMIN", "qb-district-admin");

  // ── Another tenant entirely ───────────────────────────────────────────
  const foreignTenantId = await mkTenant("quiz-binding-foreign");
  const foreignTeacher = await mkUser(foreignTenantId, "TEACHER", "qb-foreign-teacher");
  const foreignParent = await mkUser(foreignTenantId, "PARENT", "qb-foreign-parent");
  const foreignKid = await mkKid(foreignTenantId, foreignParent, "qb-foreign-kid");
  await link(foreignTenantId, foreignKid, foreignTeacher, foreignParent, "ACCEPTED");
  const foreignQuiz = await mkQuiz(foreignTenantId, foreignTeacher, "Foreign quiz");
  const foreignSchoolAdmin = await mkUser(foreignTenantId, "SCHOOL_ADMIN", "qb-foreign-school-admin");
  const foreignDistrictAdmin = await mkUser(foreignTenantId, "DISTRICT_ADMIN", "qb-foreign-district-admin");

  const token = (claims: Record<string, unknown>) => signJWT(claims as any, "10m");
  const adult = (u: Person, role: string, tenant = tenantId) => token({ sub: u.id, role, tenantId: tenant, email: u.email });
  /** The session pin-login mints: sub is the learner's users.id, plus the signed learners-row claim. */
  const learner = (kid: Kid, tenant = tenantId) => token({ sub: kid.userId, role: "LEARNER", tenantId: tenant, learnerId: kid.id });

  return {
    tenantId, foreignTenantId,
    linked, pending, former, classKid, roomOnlyKid, removedKid, stranger, foreignKid,
    quizA, quizB, quizC, quizDraft, foreignQuiz,
    ids: { parent: parent.id, teacherA: teacherA.id, teacherB: teacherB.id },
    token, learner,
    t: {
      parent: await adult(parent, "PARENT"),
      parent2: await adult(parent2, "PARENT"),
      otherFamilyParent: await adult(otherFamilyParent, "PARENT"),
      coParent: await adult(coParent, "PARENT"),
      teacherA: await adult(teacherA, "TEACHER"),
      teacherB: await adult(teacherB, "TEACHER"),
      teacherC: await adult(teacherC, "TEACHER"),
      teacherUnlinked: await adult(teacherUnlinked, "TEACHER"),
      caregiverGranted: await adult(caregiverGranted, "CAREGIVER"),
      caregiverBare: await adult(caregiverBare, "CAREGIVER"),
      therapist: await adult(therapist, "THERAPIST"),
      schoolAdmin: await token({ sub: schoolAdmin.id, role: "SCHOOL_ADMIN", tenantId, schoolId: school.id }),
      districtAdmin: await adult(districtAdmin, "DISTRICT_ADMIN"),
      foreignTeacher: await adult(foreignTeacher, "TEACHER", foreignTenantId),
      foreignParent: await adult(foreignParent, "PARENT", foreignTenantId),
      foreignSchoolAdmin: await adult(foreignSchoolAdmin, "SCHOOL_ADMIN", foreignTenantId),
      foreignDistrictAdmin: await adult(foreignDistrictAdmin, "DISTRICT_ADMIN", foreignTenantId),
    },
  };
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  db = createDb(process.env.DATABASE_URL!);
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await app.ready();
  F = await seed();
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  const tenantIds = [F?.tenantId, F?.foreignTenantId].filter(Boolean) as string[];
  // Table by table across BOTH tenants, children first: a row one tenant's
  // caller managed to write against the other tenant's quiz or learner (the
  // very thing this suite refuses) must not strand the fixtures.
  for (const tenantId of tenantIds) {
    await db
      .execute(sql`DELETE FROM access_grant_permissions WHERE grant_id IN (SELECT id FROM learner_access_grants WHERE tenant_id = ${tenantId})`)
      .catch(() => {});
    await db
      .execute(sql`DELETE FROM classroom_enrollments WHERE learner_id IN (SELECT id FROM learners WHERE tenant_id = ${tenantId})`)
      .catch(() => {});
    await db
      .execute(sql`DELETE FROM quiz_responses WHERE submission_id IN (SELECT s.id FROM quiz_submissions s JOIN teacher_quizzes q ON q.id = s.quiz_id WHERE q.tenant_id = ${tenantId})`)
      .catch(() => {});
    await db
      .execute(sql`DELETE FROM quiz_submissions WHERE quiz_id IN (SELECT id FROM teacher_quizzes WHERE tenant_id = ${tenantId})`)
      .catch(() => {});
  }
  for (const table of [
    "quiz_responses", "quiz_submissions", "quiz_questions", "teacher_quizzes", "learner_teachers", "learner_parents",
    "learner_access_grants", "caseload_assignments", "school_admin_assignments", "classrooms", "learners", "schools", "users",
  ]) {
    for (const tenantId of tenantIds) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE tenant_id = '${tenantId}'`)).catch(() => {});
    }
  }
  for (const tenantId of tenantIds) {
    await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`).catch(() => {});
  }
  await app?.close();
  await db?.$client?.end?.({ timeout: 2 });
});

/** Valid answers for a seeded quiz: the first is right, the second wrong (1 of 2 points). */
const answersFor = (quiz: Quiz) => [
  { questionId: quiz.questionIds[0], response: "true" },
  { questionId: quiz.questionIds[1], response: "true" },
];

function submit(token: string, quiz: Quiz | { id: string; questionIds?: string[] }, body: Record<string, unknown> = {}, target: any = app) {
  const answers = quiz.questionIds?.length ? answersFor(quiz as Quiz) : [];
  return target.inject({
    method: "POST",
    url: `/api/family/quizzes/${quiz.id}/submit`,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: { answers, ...body },
  });
}

async function submissionsFor(learnerId: string) {
  const { quizSubmissions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(quizSubmissions).where(eq(quizSubmissions.learnerId, learnerId));
}

/** QUIZ_SUBMITTED audit rows recorded about one learner. */
async function auditsFor(learnerId: string) {
  const { auditEvents } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  return db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "QUIZ_SUBMITTED"), sql`${auditEvents.details}->>'learnerId' = ${learnerId}`));
}

/** Everything written for a set of learners: `[submissions, audits]` per learner. */
async function writes(...kids: Kid[]) {
  const out: number[] = [];
  for (const k of kids) out.push((await submissionsFor(k.id)).length, (await auditsFor(k.id)).length);
  return out;
}

function assertForbidden(res: any, label: string) {
  assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
}

/** The ONE quiz-dependent refusal: unknown, draft, other tenant, unassigned. */
const NOT_AVAILABLE_BODY = JSON.stringify({ error: "Quiz not available" });
function assertNotAvailable(res: any, label: string) {
  assert.equal(res.statusCode, 404, `${label}: ${res.body}`);
  assert.equal(res.body, NOT_AVAILABLE_BODY, `${label}: body is byte-identical to an unknown quiz`);
}

/** Two responses a caller cannot tell apart: status, content type and raw body. */
function assertIndistinguishable(a: any, b: any, label: string) {
  assert.equal(a.statusCode, b.statusCode, `${label}: status ${a.statusCode} vs ${b.statusCode} (${a.body} | ${b.body})`);
  assert.equal(a.headers["content-type"], b.headers["content-type"], `${label}: content-type`);
  assert.equal(a.body, b.body, `${label}: body`);
}

/** A refusal that never confirms success: the stated statuses only. */
function assertRefused(res: any, statuses: number[], label: string) {
  assert.ok(statuses.includes(res.statusCode), `${label}: expected one of ${statuses.join("/")}, got ${res.statusCode} ${res.body}`);
}

function assertAccepted(res: any, label: string) {
  assert.equal(res.statusCode, 201, `${label}: ${res.body}`);
  const body = res.json();
  assert.ok(body.submissionId, label);
  assert.equal(body.score, 1, label);
  assert.equal(body.maxScore, 2, label);
  return body as { submissionId: string };
}

test("a LEARNER token submits only as its own learner: a body learnerId never overrides the token identity", { skip: SKIP }, async () => {
  const everyone = [F.linked, F.pending, F.classKid, F.stranger, F.foreignKid];
  const before = await writes(...everyone);

  // Naming another learner — whoever the caller is, whoever the victim is.
  const forgeries: Array<[string, string, Quiz, string]> = [
    ["another family's learner names the linked learner", await F.learner(F.stranger), F.quizA, F.linked.id],
    ["a sibling names the linked learner", await F.learner(F.pending), F.quizA, F.linked.id],
    ["a classroom learner names the linked learner on the victim's quiz", await F.learner(F.classKid), F.quizA, F.linked.id],
    ["the linked learner names a sibling on their own quiz", await F.learner(F.linked), F.quizA, F.pending.id],
    ["the linked learner names another family's learner", await F.learner(F.linked), F.quizA, F.stranger.id],
    ["the linked learner names a classroom learner on THAT learner's quiz", await F.learner(F.linked), F.quizB, F.classKid.id],
    ["the linked learner names a learner of another tenant", await F.learner(F.linked), F.quizA, F.foreignKid.id],
    // The victim's users.id is no more an override than their learners.id.
    ["another family's learner names the linked learner's users.id", await F.learner(F.stranger), F.quizA, F.linked.userId],
    // Legacy and pin-login token shapes (no learnerId claim; sub is the row id or the users.id).
    ["sub = users.id, no claim", await F.token({ sub: F.stranger.userId, role: "LEARNER", tenantId: F.tenantId }), F.quizA, F.linked.id],
    ["sub = learners.id, no claim", await F.token({ sub: F.stranger.id, role: "LEARNER", tenantId: F.tenantId }), F.quizA, F.linked.id],
  ];
  for (const [label, token, quiz, learnerId] of forgeries) {
    assertForbidden(await submit(token, quiz, { learnerId }), label);
  }
  // A LEARNER token that resolves to no learner at all cannot borrow one from
  // the body (400 "no learner" or 403 — never a write).
  const ghost = await F.token({ sub: randomUUID(), role: "LEARNER", tenantId: F.tenantId });
  assertRefused(await submit(ghost, F.quizA, { learnerId: F.linked.id }), [400, 403], "unresolvable learner token");
  // A malformed learnerId is not a way around it either.
  for (const learnerId of ["not-a-uuid", { id: F.linked.id }, 42]) {
    assertRefused(await submit(await F.learner(F.stranger), F.quizA, { learnerId }), [400, 403], `malformed learnerId ${JSON.stringify(learnerId)}`);
  }

  assert.deepEqual(await writes(...everyone), before, "no forged submission wrote a quiz_submissions or audit row for anyone");

  // The learner's own submission: recorded for the token's learner, audited as them.
  const own = assertAccepted(await submit(await F.learner(F.linked), F.quizA), "own submission, no body learnerId");
  // Echoing their own id — the learners-row id or their users.id — is still them.
  const echoRow = assertAccepted(await submit(await F.learner(F.linked), F.quizA, { learnerId: F.linked.id }), "echo of own learners.id");
  const echoUser = assertAccepted(await submit(await F.learner(F.linked), F.quizA, { learnerId: F.linked.userId }), "echo of own users.id");
  // Token shapes without the claim resolve to the same learner.
  const bySub = assertAccepted(await submit(await F.token({ sub: F.linked.userId, role: "LEARNER", tenantId: F.tenantId }), F.quizA), "sub = users.id");
  const byRow = assertAccepted(await submit(await F.token({ sub: F.linked.id, role: "LEARNER", tenantId: F.tenantId }), F.quizA), "sub = learners.id");

  const rows = await submissionsFor(F.linked.id);
  assert.deepEqual(
    rows.map((r: any) => r.id).sort(),
    [own, echoRow, echoUser, bySub, byRow].map((s) => s.submissionId).sort(),
    "every accepted submission is recorded for the token's learner",
  );
  for (const r of rows) {
    assert.equal(r.quizId, F.quizA.id);
    assert.equal(r.tenantId, F.tenantId);
  }
  const audits = await auditsFor(F.linked.id);
  assert.equal(audits.length, 5);
  assert.ok(audits.some((a: any) => a.resourceId === own.submissionId && a.userId === F.linked.userId), "audited with the learner as the actor");
  assert.ok(audits.every((a: any) => [F.linked.userId, F.linked.id].includes(a.userId)), "no audit row names another actor");
});

test("the relationship guard applies to a learner's own submission: only quizzes of a linked or classroom teacher", { skip: SKIP }, async () => {
  const everyone = [F.pending, F.former, F.stranger, F.classKid, F.roomOnlyKid, F.removedKid, F.linked];
  const before = await writes(...everyone);

  const refused: Array<[string, Kid, Quiz]> = [
    ["a PENDING link is not a relationship", F.pending, F.quizA],
    ["a revoked link is not a relationship", F.former, F.quizA],
    ["no link at all", F.stranger, F.quizA],
    ["a classroom learner and a linked-only teacher's quiz", F.classKid, F.quizA],
    ["a linked learner and a classroom teacher's quiz", F.linked, F.quizB],
    ["a removed enrollment is not a relationship", F.removedKid, F.quizC],
    ["one classroom's learner and another classroom teacher's quiz", F.classKid, F.quizC],
  ];
  // Unassigned answers exactly like an unknown quiz: existence stays hidden.
  for (const [label, kid, quiz] of refused) {
    assertNotAvailable(await submit(await F.learner(kid), quiz), label);
  }
  // A draft and an unknown quiz are simply not available.
  assertNotAvailable(await submit(await F.learner(F.linked), F.quizDraft), "a draft");
  assertNotAvailable(await submit(await F.learner(F.linked), { id: randomUUID() }), "an unknown quiz");
  assert.deepEqual(await writes(...everyone), before, "nothing written for a refused submission");

  // An active classroom enrollment IS the relationship — with or without a
  // teacher link beside it.
  assertAccepted(await submit(await F.learner(F.classKid), F.quizB), "classroom learner, roster link");
  assertAccepted(await submit(await F.learner(F.roomOnlyKid), F.quizC), "classroom learner, enrollment only");
  assert.equal((await submissionsFor(F.classKid.id)).length, 1);
  assert.equal((await submissionsFor(F.roomOnlyKid.id)).length, 1);
});

test("on a learner's behalf: the owning parent and a linked teacher submit; every other role is refused and writes nothing", { skip: SKIP }, async () => {
  const before = await writes(F.linked, F.stranger, F.roomOnlyKid, F.classKid);

  const refused: Array<[string, string, Quiz, Kid]> = [
    ["PARENT of another family", F.t.otherFamilyParent, F.quizA, F.linked],
    ["PARENT of the classroom learner, naming the linked learner", F.t.parent2, F.quizA, F.linked],
    ["co-parent seat (a read relationship)", F.t.coParent, F.quizA, F.linked],
    ["CAREGIVER with a full grant", F.t.caregiverGranted, F.quizA, F.linked],
    ["CAREGIVER without a grant", F.t.caregiverBare, F.quizA, F.linked],
    ["THERAPIST with the learner on caseload", F.t.therapist, F.quizA, F.linked],
    ["SCHOOL_ADMIN of the learner's campus", F.t.schoolAdmin, F.quizA, F.linked],
    ["DISTRICT_ADMIN of the learner's tenant", F.t.districtAdmin, F.quizA, F.linked],
    ["TEACHER with no link to the learner", F.t.teacherUnlinked, F.quizA, F.linked],
    ["TEACHER linked to a different learner", F.t.teacherB, F.quizA, F.linked],
    ["TEACHER of the classroom holding only the enrollment (no teacher link)", F.t.teacherC, F.quizC, F.roomOnlyKid],
  ];
  for (const [label, token, quiz, kid] of refused) {
    assertForbidden(await submit(token, quiz, { learnerId: kid.id }), label);
  }
  // The caller's relationship is fine but the QUIZ is not the learner's: that
  // is a quiz-dependent outcome, so it answers the one 404.
  const unassigned: Array<[string, string, Quiz, Kid]> = [
    ["linked teacher, a quiz whose author has no link to the learner", F.t.teacherA, F.quizB, F.linked],
    ["owning parent, a quiz whose author has no link to the learner", F.t.parent, F.quizB, F.linked],
    ["owning parent of an unlinked learner", F.t.otherFamilyParent, F.quizA, F.stranger],
  ];
  for (const [label, token, quiz, kid] of unassigned) {
    assertNotAvailable(await submit(token, quiz, { learnerId: kid.id }), label);
  }
  // An adult must name the learner; there is no "self" for them.
  for (const token of [F.t.parent, F.t.teacherA]) {
    assert.equal((await submit(token, F.quizA)).statusCode, 400);
    assert.equal((await submit(token, F.quizA, { learnerId: "not-a-uuid" })).statusCode, 400);
  }
  assert.deepEqual(await writes(F.linked, F.stranger, F.roomOnlyKid, F.classKid), before, "nothing written for a refused submission");

  // Supported delegated access: the owning parent, the linked teacher, and
  // the classroom teacher holding the roster link the enroll flow writes.
  const byParent = assertAccepted(await submit(F.t.parent, F.quizA, { learnerId: F.linked.id }), "owning parent");
  const byTeacher = assertAccepted(await submit(F.t.teacherA, F.quizA, { learnerId: F.linked.id }), "linked teacher");
  const byClassTeacher = assertAccepted(await submit(F.t.teacherB, F.quizB, { learnerId: F.classKid.id }), "classroom teacher");

  const linkedAudits = await auditsFor(F.linked.id);
  assert.ok(linkedAudits.some((a: any) => a.resourceId === byParent.submissionId && a.userId === F.ids.parent), "the parent is the audited actor");
  assert.ok(linkedAudits.some((a: any) => a.resourceId === byTeacher.submissionId && a.userId === F.ids.teacherA), "the teacher is the audited actor");
  const classAudits = await auditsFor(F.classKid.id);
  assert.ok(classAudits.some((a: any) => a.resourceId === byClassTeacher.submissionId && a.userId === F.ids.teacherB));
});

test("another tenant: no learner, parent, teacher or admin of one tenant submits into the other", { skip: SKIP }, async () => {
  const before = await writes(F.linked, F.foreignKid, F.stranger);
  // 403 (no relationship) today; a tenant-scoped quiz or learner lookup
  // answers 404 (not visible). Both refuse; neither may write.
  const CROSS_TENANT = [403, 404];

  const attempts: Array<[string, string, Quiz, Record<string, unknown>]> = [
    ["foreign LEARNER, own identity, this tenant's quiz", await F.learner(F.foreignKid, F.foreignTenantId), F.quizA, {}],
    ["foreign LEARNER naming this tenant's learner", await F.learner(F.foreignKid, F.foreignTenantId), F.quizA, { learnerId: F.linked.id }],
    ["foreign PARENT naming this tenant's learner", F.t.foreignParent, F.quizA, { learnerId: F.linked.id }],
    ["foreign TEACHER naming this tenant's learner on this tenant's quiz", F.t.foreignTeacher, F.quizA, { learnerId: F.linked.id }],
    ["foreign TEACHER naming this tenant's learner on their OWN quiz", F.t.foreignTeacher, F.foreignQuiz, { learnerId: F.linked.id }],
    ["foreign SCHOOL_ADMIN", F.t.foreignSchoolAdmin, F.quizA, { learnerId: F.linked.id }],
    ["foreign DISTRICT_ADMIN", F.t.foreignDistrictAdmin, F.quizA, { learnerId: F.linked.id }],
    ["this tenant's LEARNER, a foreign quiz", await F.learner(F.linked), F.foreignQuiz, {}],
    ["this tenant's linked teacher, a foreign quiz", F.t.teacherA, F.foreignQuiz, { learnerId: F.linked.id }],
    ["this tenant's linked teacher naming a foreign learner", F.t.teacherA, F.quizA, { learnerId: F.foreignKid.id }],
    ["this tenant's parent naming a foreign learner", F.t.parent, F.quizA, { learnerId: F.foreignKid.id }],
  ];
  for (const [label, token, quiz, body] of attempts) {
    assertRefused(await submit(token, quiz, body), CROSS_TENANT, label);
  }
  assert.deepEqual(await writes(F.linked, F.foreignKid, F.stranger), before, "nothing written in either tenant");

  // Inside its own tenant the foreign family is an ordinary one.
  assertAccepted(await submit(await F.learner(F.foreignKid, F.foreignTenantId), F.foreignQuiz), "foreign learner, own tenant's quiz");
  const [row] = await submissionsFor(F.foreignKid.id);
  assert.equal(row.tenantId, F.foreignTenantId);
});

function runtimeUrl(): string {
  if (process.env.AIVO_RLS_RUNTIME_DATABASE_URL) return process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 requires an explicitly provisioned AIVO_RLS_RUNTIME_DATABASE_URL (a disposable app_runtime login); " +
        "the passwordless app_runtime fallback is for local trust-auth clusters only",
    );
  }
  const u = new URL(process.env.DATABASE_URL!);
  u.username = "app_runtime";
  u.password = "";
  return u.toString();
}

test("on the non-bypassing app_runtime role (learners under RLS) a learner still submits as themself and a forged id is refused", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");

  let runtimeDb: any = null;
  let skipReason: string | null = null;
  try {
    runtimeDb = createDb(runtimeUrl());
    const rows = (await runtimeDb.execute(
      sql`select current_user as u, r.rolsuper as s, r.rolbypassrls as b,
                 (select tableowner from pg_tables where schemaname = 'public' and tablename = 'learners') as owner
            from pg_roles r where r.rolname = current_user`,
    )) as any;
    const row = (rows.rows ?? rows)[0] as { u: string; s: boolean; b: boolean; owner: string | null };
    if (row.s || row.b) skipReason = `runtime role ${row.u} is superuser/bypassrls — RLS would not be enforced`;
    else if (row.u !== "app_runtime") skipReason = `runtime role is ${row.u}, not the production-equivalent app_runtime role`;
    else if (row.owner === row.u) skipReason = `runtime role ${row.u} owns learners — RLS without FORCE does not bind the owner`;
  } catch (err) {
    // First line only: a driver error's message can carry the failed statement.
    skipReason = `cannot connect as the RLS runtime role: ${String((err as Error).message).split("\n")[0]}`;
  }
  if (skipReason) {
    if (runtimeDb) await closeDb(runtimeDb);
    prerequisiteSkipOrFail(skipReason); // throws under the certification env: this case never skips there
    return t.skip(skipReason);
  }

  const runtimeApp = Fastify({ logger: false });
  (runtimeApp as any).db = runtimeDb;
  await registerTeacherQuizRoutes(runtimeApp);
  await runtimeApp.ready();
  try {
    // The two connections really differ: outside a tenant context the runtime
    // role sees none of the learner rows the owner connection seeded.
    const unscoped = (await runtimeDb.execute(sql`select count(*)::int as n from learners where id = ${F.linked.id}`)) as any;
    assert.equal(Number((unscoped.rows ?? unscoped)[0].n), 0, "RLS hides learners outside a tenant context");

    const before = await writes(F.linked, F.stranger, F.pending);
    const session = await F.learner(F.linked);
    // Forged ids are refused on this role exactly as on the owner role.
    assertForbidden(await submit(await F.learner(F.stranger), F.quizA, { learnerId: F.linked.id }, runtimeApp), "another family's learner names the linked learner");
    assertForbidden(await submit(session, F.quizA, { learnerId: F.pending.id }, runtimeApp), "the linked learner names a sibling");
    assertNotAvailable(await submit(await F.learner(F.stranger), F.quizA, {}, runtimeApp), "no relationship to the quiz author");
    assertIndistinguishable(
      await submit(await F.learner(F.stranger), F.quizA, {}, runtimeApp),
      await submit(await F.learner(F.stranger), { id: randomUUID(), questionIds: F.quizA.questionIds }, {}, runtimeApp),
      "runtime role: unassigned vs unknown",
    );
    assert.deepEqual(await writes(F.linked, F.stranger, F.pending), before, "nothing written for a refusal");

    // The learner's own submission — bare, and echoing either of their own ids.
    const accepted = [
      assertAccepted(await submit(session, F.quizA, {}, runtimeApp), "own submission"),
      assertAccepted(await submit(session, F.quizA, { learnerId: F.linked.id }, runtimeApp), "echo of own learners.id"),
      assertAccepted(await submit(session, F.quizA, { learnerId: F.linked.userId }, runtimeApp), "echo of own users.id"),
      // And on their behalf, by the owning parent.
      assertAccepted(await submit(F.t.parent, F.quizA, { learnerId: F.linked.id }, runtimeApp), "owning parent"),
    ].map((s) => s.submissionId);
    const rows = (await submissionsFor(F.linked.id)).filter((r: any) => accepted.includes(r.id));
    assert.equal(rows.length, 4, "every accepted submission is recorded for the linked learner");

    // The classroom half of the relationship guard reads classrooms and
    // classroom_enrollments, which are row-level-secured too: outside a
    // tenant context this role sees none of them. A learner whose ONLY
    // relationship to the quiz author is an active enrollment must still be
    // able to take that teacher's quiz here — and see it in their list.
    const hidden = (await runtimeDb.execute(sql`select count(*)::int as n from classroom_enrollments where learner_id = ${F.roomOnlyKid.id}`)) as any;
    assert.equal(Number((hidden.rows ?? hidden)[0].n), 0, "RLS hides classroom enrollments outside a tenant context");
    const roomOnly = await F.learner(F.roomOnlyKid);
    const enrolledBefore = (await submissionsFor(F.roomOnlyKid.id)).length;
    const viaEnrollment = assertAccepted(await submit(roomOnly, F.quizC, {}, runtimeApp), "classroom learner, enrollment only");
    const enrolledRows = await submissionsFor(F.roomOnlyKid.id);
    assert.equal(enrolledRows.length, enrolledBefore + 1);
    assert.ok(enrolledRows.some((r: any) => r.id === viaEnrollment.submissionId), "recorded for the enrolled learner");
    const listed = await runtimeApp.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: { authorization: `Bearer ${roomOnly}` } });
    assert.equal(listed.statusCode, 200, listed.body);
    assert.deepEqual(listed.json().quizzes.map((q: any) => q.id), [F.quizC.id], "the classroom teacher's quiz is listed for an enrolled learner");
    // The enrollment is still the only thing that grants it: a removed
    // enrollment, another classroom's learner and a learner of another tenant
    // are refused on this role exactly as on the owner role.
    const guardBefore = await writes(F.removedKid, F.classKid, F.foreignKid);
    assertNotAvailable(await submit(await F.learner(F.removedKid), F.quizC, {}, runtimeApp), "a removed enrollment is not a relationship");
    assertNotAvailable(await submit(await F.learner(F.classKid), F.quizC, {}, runtimeApp), "another classroom's learner");
    assertRefused(await submit(await F.learner(F.foreignKid, F.foreignTenantId), F.quizC, {}, runtimeApp), [403, 404], "a learner of another tenant");
    assert.deepEqual(await writes(F.removedKid, F.classKid, F.foreignKid), guardBefore, "nothing written for a refusal");
  } finally {
    await runtimeApp.close();
    await closeDb(runtimeDb);
  }
});

function take(token: string, quizId: string, query = "", target: any = app) {
  return target.inject({ method: "GET", url: `/api/family/quizzes/${quizId}${query}`, headers: { authorization: `Bearer ${token}` } });
}

function ownRead(token: string, quizId: string, submissionId: string, query = "", target: any = app) {
  return target.inject({ method: "GET", url: `/api/family/quizzes/${quizId}/submissions/${submissionId}${query}`, headers: { authorization: `Bearer ${token}` } });
}

test("existence stays hidden: unassigned, unknown, draft and another tenant's quiz are one 404, and a refused actor is refused the same for any quiz id", { skip: SKIP }, async () => {
  const everyone = [F.linked, F.pending, F.stranger, F.classKid, F.foreignKid];
  const before = await writes(...everyone);
  const unknownId = randomUUID();
  const sub = randomUUID();
  // Every call shape for one quiz id: take, submit, own-submission read. The
  // submit body is the same for every id (quizB's question ids), so only the
  // quiz differs.
  const calls = (token: string, quizId: string, learnerId?: string) => {
    const q = learnerId ? `?learnerId=${learnerId}` : "";
    return Promise.all([
      take(token, quizId, q),
      submit(token, { id: quizId, questionIds: F.quizB.questionIds }, learnerId ? { learnerId } : {}),
      ownRead(token, quizId, sub, q),
    ]);
  };
  const SHAPES = ["take", "submit", "own submission read"];

  // 1. A learner: unassigned (quizB's author has no link to them), unknown,
  //    draft and another tenant's quiz — identical 404 on every call shape.
  const learnerToken = await F.learner(F.linked);
  const unknown = await calls(learnerToken, unknownId);
  for (const [label, quizId] of [["unassigned", F.quizB.id], ["draft", F.quizDraft.id], ["another tenant's", F.foreignQuiz.id]] as const) {
    const res = await calls(learnerToken, quizId);
    res.forEach((r, i) => {
      assertNotAvailable(r, `${label} quiz, ${SHAPES[i]}`);
      assertIndistinguishable(r, unknown[i], `${label} vs unknown quiz, ${SHAPES[i]}`);
    });
  }
  unknown.forEach((r, i) => assertNotAvailable(r, `unknown quiz, ${SHAPES[i]}`));

  // 2. An adult with a live relationship naming the learner: the quiz not
  //    being the learner's is the same 404 as no quiz at all.
  const parentUnknown = await calls(F.t.parent, unknownId, F.linked.id);
  const parentUnassigned = await calls(F.t.parent, F.quizB.id, F.linked.id);
  parentUnassigned.forEach((r, i) => {
    assertNotAvailable(r, `owning parent, unassigned quiz, ${SHAPES[i]}`);
    assertIndistinguishable(r, parentUnknown[i], `owning parent, unassigned vs unknown, ${SHAPES[i]}`);
  });

  // 3. Refused actors: the refusal is decided before the quiz is read, so an
  //    existing (even assigned-to-the-victim) quiz and a non-existent id
  //    answer identically.
  const refusedActors: Array<[string, string, string | undefined, number, string]> = [
    ["a learner naming another learner", await F.learner(F.stranger), F.linked.id, 403, "learner_identity_mismatch"],
    ["a learner naming a learner of another tenant", learnerToken, F.foreignKid.id, 403, "learner_identity_mismatch"],
    ["an unlinked teacher naming the learner", F.t.teacherUnlinked, F.linked.id, 403, "no_relationship"],
    ["a parent of another family naming the learner", F.t.otherFamilyParent, F.linked.id, 403, "no_relationship"],
    ["a foreign teacher naming the learner", F.t.foreignTeacher, F.linked.id, 403, "no_relationship"],
    ["PLATFORM_ADMIN", await F.token({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId: F.tenantId }), F.linked.id, 403, "learner_or_linked_adult_required"],
    ["THERAPIST", F.t.therapist, F.linked.id, 403, "learner_or_linked_adult_required"],
    ["an adult that names no learner", F.t.teacherUnlinked, undefined, 400, "learnerId required"],
  ];
  for (const [label, token, learnerId, status, marker] of refusedActors) {
    const existing = await calls(token, F.quizA.id, learnerId);
    const missing = await calls(token, unknownId, learnerId);
    existing.forEach((r, i) => {
      assert.equal(r.statusCode, status, `${label}, existing quiz, ${SHAPES[i]}: ${r.body}`);
      assert.ok(r.body.includes(marker), `${label}, ${SHAPES[i]}: ${r.body}`);
      assertIndistinguishable(r, missing[i], `${label}: existing vs non-existent quiz, ${SHAPES[i]}`);
    });
  }
  assert.deepEqual(await writes(...everyone), before, "no refused call wrote a submission or audit row");

  // 4. The assigned learner and their owning parent still take, submit and
  //    read their own result.
  const taken = await take(learnerToken, F.quizA.id);
  assert.equal(taken.statusCode, 200, taken.body);
  assert.deepEqual(taken.json().questions.map((q: any) => q.id).sort(), [...F.quizA.questionIds].sort());
  assert.equal((await take(F.t.parent, F.quizA.id, `?learnerId=${F.linked.id}`)).statusCode, 200);
  const own = assertAccepted(await submit(learnerToken, F.quizA), "assigned learner submits");
  const read = await ownRead(learnerToken, F.quizA.id, own.submissionId);
  assert.equal(read.statusCode, 200, read.body);
  assert.equal(read.json().submission.learnerId, F.linked.id);
});
