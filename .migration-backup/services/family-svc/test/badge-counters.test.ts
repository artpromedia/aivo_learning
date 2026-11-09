/**
 * The two navigation-badge counters.
 *
 * `@aivo/nav-registry` has declared `attention.count` (teacher home) and
 * `notes.due` (therapist notes) since it was written, and nothing served them.
 * The mobile shell therefore rendered no badge on either — correctly, because
 * the only alternative was to derive an "attention" or "overdue" state on the
 * device from a list, which would have been the app asserting something the
 * services never said.
 *
 * These endpoints are what those two badges now read. The rules they encode
 * are deliberately the ones the service ALREADY owns:
 *
 *   attention-count  — the roster's own `flag`: a learner who has never
 *                      started, or one working below 40% mastery.
 *   notes-due-count  — a session whose date has passed with an empty notes
 *                      column. A stored fact, not an inferred deadline.
 *
 * What these tests pin, beyond "it returns a number":
 *   • the count matches the flag rule the roster surface applies, so the badge
 *     and the list can never disagree;
 *   • a future session is NOT due, and a session that HAS a note is not due —
 *     the two ways a naive count would over-report;
 *   • whitespace-only notes count as missing (a saved-but-empty note is not a
 *     written note);
 *   • both are scoped to the caller's own roster/caseload, so one
 *     professional's number can never include another's learners.
 *
 * Skipped without DATABASE_URL — same convention as therapist-scope.test.ts.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

const DAY = 86_400_000;

test("teacher attention-count matches the roster's own flag rule, and is roster-scoped", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  const { tenants, users, learners, learnerTeachers, brainStates, lessonSessions } = await import("@aivo/db");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherRoutes(app);
  await app.ready();

  try {
    const stamp = Date.now().toString(36);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `badge-teacher-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();

    const mkUser = async (role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
        .returning();
      return u as { id: string; email: string };
    };

    const parent = await mkUser("PARENT", "badge-parent");
    const teacher = await mkUser("TEACHER", "badge-teacher");
    const otherTeacher = await mkUser("TEACHER", "badge-other-teacher");

    const mkLearner = async (name: string) => {
      const lu = await mkUser("LEARNER", `l-${name}`);
      const [l] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: lu.id, parentId: parent.id, name } as any)
        .returning();
      return l as { id: string };
    };

    const link = async (learnerId: string, t: { id: string; email: string }) =>
      db.insert(learnerTeachers).values({
        tenantId: tenant.id, learnerId, teacherEmail: t.email, teacherUserId: t.id,
        invitedBy: parent.id, status: "ACCEPTED",
      } as any);

    // FLAGGED — never started: no lesson session at all.
    const neverStarted = await mkLearner("never-started");
    await link(neverStarted.id, teacher);

    // FLAGGED — started but below the 40% mastery threshold.
    const struggling = await mkLearner("struggling");
    await link(struggling.id, teacher);
    await db.insert(lessonSessions).values({
      tenantId: tenant.id, learnerId: struggling.id, tutorSku: "sage", subject: "math",
      startedAt: new Date(Date.now() - DAY),
    } as any);
    await db.insert(brainStates).values({
      tenantId: tenant.id, learnerId: struggling.id, masteryLevels: { math: { add: 20 } },
    } as any);

    // NOT flagged — active and comfortably above the threshold.
    const healthy = await mkLearner("healthy");
    await link(healthy.id, teacher);
    await db.insert(lessonSessions).values({
      tenantId: tenant.id, learnerId: healthy.id, tutorSku: "sage", subject: "math",
      startedAt: new Date(Date.now() - DAY),
    } as any);
    await db.insert(brainStates).values({
      tenantId: tenant.id, learnerId: healthy.id, masteryLevels: { math: { add: 90 } },
    } as any);

    // Another teacher's flagged learner — must NOT appear in this teacher's count.
    const strangerLearner = await mkLearner("stranger-never-started");
    await link(strangerLearner.id, otherTeacher);

    const token = await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id, email: teacher.email });
    const headers = { authorization: `Bearer ${token}` };

    const res = await app.inject({ method: "GET", url: "/api/family/teacher/attention-count", headers });
    assert.equal(res.statusCode, 200, res.body);
    // GL-F09: the badge carries D03's two attention lists and a partial flag
    // as well as the total. This assertion is also the proof that they REACH
    // the client: the response schema used `additionalProperties: false`, so
    // until it declared these fields Fastify stripped them and the payload
    // was `{ count: 2 }` alone — the richer count existed only server-side.
    //
    // never-started is `needs_first_evidence` (no session, so a fortiori no
    // mastery observation); struggling is `measured_difficulty` (a current
    // measurement at 20%). A measured difficulty and a missing first
    // assessment are different lists and must stay countable apart.
    assert.deepEqual(res.json(), {
      count: 2,
      measuredDifficulty: 1,
      needsFirstEvidence: 1,
      partial: false,
    });

    // The badge and the list must never disagree: the count IS the number of
    // flagged rows the roster surface renders.
    const roster = await app.inject({ method: "GET", url: "/api/family/teacher/students", headers });
    assert.equal(roster.statusCode, 200);
    const flagged = (roster.json() as Array<{ flag?: unknown }>).filter((s) => Boolean(s.flag));
    assert.equal(flagged.length, 2, "count must equal the roster's flagged rows");

    // A teacher with an empty roster gets 0, not an error.
    const otherToken = await tokenFor({ sub: otherTeacher.id, role: "TEACHER", tenantId: tenant.id, email: otherTeacher.email });
    const otherRes = await app.inject({
      method: "GET", url: "/api/family/teacher/attention-count",
      headers: { authorization: `Bearer ${otherToken}` },
    });
    // Their one learner never started, so it is a missing first assessment
    // rather than a measured difficulty.
    assert.deepEqual(
      otherRes.json(),
      { count: 1, measuredDifficulty: 0, needsFirstEvidence: 1, partial: false },
      "the other teacher sees only their own flagged learner",
    );

    // Unauthenticated must not reach the count.
    const anon = await app.inject({ method: "GET", url: "/api/family/teacher/attention-count" });
    assert.equal(anon.statusCode, 401, anon.body);
  } finally {
    await app.close();
    await teardown();
  }
});

test("therapist notes-due-count counts only past sessions with no written note", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { tenants, users, learners, learnerTherapists, therapySessions } = await import("@aivo/db");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTherapistRoutes(app);
  await app.ready();

  try {
    const stamp = Date.now().toString(36);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `badge-therapist-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();

    const mkUser = async (role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
        .returning();
      return u as { id: string; email: string };
    };

    const parent = await mkUser("PARENT", "nd-parent");
    const therapist = await mkUser("THERAPIST", "nd-therapist");
    const stranger = await mkUser("THERAPIST", "nd-stranger");

    const lu = await mkUser("LEARNER", "nd-learner");
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: lu.id, parentId: parent.id, name: "Notes Due Learner" } as any)
      .returning();

    await db.insert(learnerTherapists).values({
      tenantId: tenant.id, learnerId: learner.id, therapistEmail: therapist.email,
      therapistUserId: therapist.id, invitedBy: parent.id, status: "ACCEPTED",
    } as any);

    const session = (sessionDate: Date, notes: string | null) =>
      db.insert(therapySessions).values({
        tenantId: tenant.id, learnerId: learner.id, sessionDate, notes,
      } as any);

    await session(new Date(Date.now() - 2 * DAY), null);      // DUE — held, no note
    await session(new Date(Date.now() - 1 * DAY), "   ");     // DUE — a blank note is not a note
    await session(new Date(Date.now() - 3 * DAY), "Worked on /s/ blends."); // written up
    await session(new Date(Date.now() + 2 * DAY), null);      // not held yet

    const token = await tokenFor({ sub: therapist.id, role: "THERAPIST", tenantId: tenant.id, email: therapist.email });
    const res = await app.inject({
      method: "GET", url: "/api/family/therapist/notes-due-count",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    // The therapist notes-due badge is a plain count (countResponse).
    assert.deepEqual(res.json(), { count: 2 });

    // Caseload-scoped: a therapist with no accepted link sees none of these.
    const strangerToken = await tokenFor({ sub: stranger.id, role: "THERAPIST", tenantId: tenant.id, email: stranger.email });
    const strangerRes = await app.inject({
      method: "GET", url: "/api/family/therapist/notes-due-count",
      headers: { authorization: `Bearer ${strangerToken}` },
    });
    assert.deepEqual(strangerRes.json(), { count: 0 }, "another therapist's sessions must not be counted");

    const anon = await app.inject({ method: "GET", url: "/api/family/therapist/notes-due-count" });
    assert.equal(anon.statusCode, 401, anon.body);
  } finally {
    await app.close();
    await teardown();
  }
});
