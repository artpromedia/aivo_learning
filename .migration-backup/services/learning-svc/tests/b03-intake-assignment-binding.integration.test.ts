/**
 * B03 (frontend audit F04) — the learning-svc side of the correction
 * contract: homework-intake /confirm accepts { assignmentId, version } and
 * BINDS the intake to the tutor-svc assignment (shared DB), refusing a
 * stale version and another learner's assignment. Corrections on tutor-svc
 * then rebind this same intake instead of creating a new generic one
 * (proved in tutor-svc/tests/b03-homework-correction.test.ts).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seed() {
  const { tenants, users, learners, homeworkAssignments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b03i-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `b03i-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "L", email: `b03i-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "L" } as any).returning();
  const [otherChild] = await db.insert(users).values({ tenantId: t.id, name: "O", email: `b03i-o-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [other] = await db.insert(learners).values({ tenantId: t.id, userId: otherChild.id, parentId: parent.id, name: "O" } as any).returning();
  const [assignment] = await db
    .insert(homeworkAssignments)
    .values({
      learnerId: learner.id,
      subject: "math",
      detectedSubject: "MATH",
      homeworkMode: "STANDARD",
      status: "READY",
      extractedProblems: [{ number: 1, problem_text: "2+2" }],
      currentVersion: 2,
    } as any)
    .returning();
  const [foreign] = await db
    .insert(homeworkAssignments)
    .values({
      learnerId: other.id,
      subject: "math",
      detectedSubject: "MATH",
      homeworkMode: "STANDARD",
      status: "READY",
      currentVersion: 1,
    } as any)
    .returning();
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, assignmentId: assignment.id, foreignAssignmentId: foreign.id, token };
}

async function createIntake(s: Awaited<ReturnType<typeof seed>>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/homework/intake",
    headers: { authorization: `Bearer ${s.token}` },
    payload: { learnerId: s.learnerId, subject: "math", text: "What is 2 + 2?" },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 300));
  return res.json().intakeId as string;
}

async function confirm(s: Awaited<ReturnType<typeof seed>>, intakeId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/homework/intake/${intakeId}/confirm`,
    headers: { authorization: `Bearer ${s.token}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

test("confirm with { assignmentId, version } binds the intake to the assignment", { skip: SKIP }, async () => {
  const s = await seed();
  const intakeId = await createIntake(s);
  const res = await confirm(s, intakeId, { assignmentId: s.assignmentId, version: 2 });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.assignmentId, s.assignmentId);
  assert.equal(res.body.assignmentVersion, 2);
  const { homeworkIntakes } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(homeworkIntakes).where(eq(homeworkIntakes.id, intakeId));
  assert.equal(row.assignmentId, s.assignmentId, "the binding is persisted");
  assert.equal(row.assignmentVersion, 2);
});

test("confirm refuses a stale assignment version (409 stale_version)", { skip: SKIP }, async () => {
  const s = await seed();
  const intakeId = await createIntake(s);
  const res = await confirm(s, intakeId, { assignmentId: s.assignmentId, version: 1 });
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.equal(res.body.code, "stale_version");
  assert.equal(res.body.currentVersion, 2);
});

test("confirm refuses another learner's assignment (404) and a half binding (400)", { skip: SKIP }, async () => {
  const s = await seed();
  const intakeId = await createIntake(s);
  const foreign = await confirm(s, intakeId, { assignmentId: s.foreignAssignmentId, version: 1 });
  assert.equal(foreign.status, 404, JSON.stringify(foreign.body));
  assert.equal(foreign.body.code, "assignment_not_found");
  const half = await confirm(s, intakeId, { assignmentId: s.assignmentId });
  assert.equal(half.status, 400);
  assert.equal(half.body.code, "assignment_binding_invalid");
  // Still pending after refusals: a plain confirm succeeds.
  const plain = await confirm(s, intakeId, {});
  assert.equal(plain.status, 200);
  assert.equal(plain.body.assignmentId, null, "no binding was silently kept");
});
