/**
 * IX04 — grade passback against a REAL database with stub LMS platforms.
 *
 * The journey: a completed AIVO activity arrives at POST /internal/lms/events
 * (as a producer's outbox drain delivers it) → the intake matches it to the
 * teacher's assignment and records a ledger row → the drain posts a score to
 * the stub LMS. Covered:
 *   - LTI AGS: score appears at the stub line item (exact body, occurredAt
 *     timestamp, platform sub as userId, score+json content type);
 *   - replay never double-posts (intake idempotency + posted rows are final);
 *   - retry after a 503, then success; dead after a non-retryable 4xx;
 *     dead at max attempts; AGS token rejection is dead;
 *   - homework → completion only (no scoreGiven/scoreMaximum); graded vs
 *     completion assignments; skill_practice uses the ASSIGNED skill's mastery;
 *     a session_mastery_fold value (no BKT row) scores like a BKT one;
 *   - work outside an assignment / not enrolled / other tenant / created-after
 *     → nothing recorded; lmsAssignmentId narrows; unlinked learner → skipped;
 *   - provider flag off → rows untouched until it is on;
 *   - Google Classroom: teacher creates coursework via POST /api/lms/assignments,
 *     the learner's roster link is seeded (F4, consent required), completion
 *     → studentSubmissions.patch with {assignedGrade, draftGrade}; homework →
 *     no Classroom call;
 *   - Canvas submissions PUT and Schoology grades PUT bodies;
 *   - privacy: forbidden fields at intake → 422 and nothing recorded; an
 *     unknown sentinel field and every learner name/email never appear in
 *     ANY outbound request (URL or body) across the whole suite.
 *
 * Shared-database hygiene: the drains claim every tenant's due rows, so the
 * file holds the passback drain lock (ix04-journey-stubs.ts) throughout and
 * resets only rows its own run created, plus stale rows of finished runs.
 *
 * Skips without DATABASE_URL; fails closed under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { holdPassbackDrainLock, settleStaleAttempts } from "./ix04-journey-stubs.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const TOKEN = "ix04-passback-journey-token";
const lookup = async () => [{ address: "93.184.216.34", family: 4 as const }];

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: any;
  redirect?: string;
}

type Responder = (call: Call) => { status: number; json?: unknown; headers?: Record<string, string> } | undefined;

const calls: Call[] = [];
const responders: Responder[] = [];
const sentinels: string[] = [];

const stubFetch: typeof fetch = (async (input: any, init: any = {}) => {
  const url = String(input);
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries((init.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = String(v);
  let body: any = init.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      /* form-encoded token request */
    }
  }
  const call: Call = { method: String(init.method ?? "GET"), url, headers, body, redirect: init.redirect };
  calls.push(call);
  for (const r of [...responders].reverse()) {
    const hit = r(call);
    if (hit) {
      return new Response(hit.json === undefined ? null : JSON.stringify(hit.json), {
        status: hit.status,
        headers: { "content-type": "application/json", ...(hit.headers ?? {}) },
      });
    }
  }
  return new Response(JSON.stringify({ error: "no stub" }), { status: 404 });
}) as typeof fetch;

let db: any;
let teardown: (() => Promise<void>) | null = null;
let release: (() => Promise<void>) | null = null;
/** Every tenant this run seeded: the only tenants whose rows it may reset. */
const runTenants: string[] = [];
let app: FastifyInstance;
let S: any; // @aivo/db exports
let drainLmsPassbackOnce: typeof import("../passback/worker.js").drainLmsPassbackOnce;
const savedEnv = { ...process.env };

interface World {
  tenantId: string;
  teacherId: string;
  learnerId: string;
  learnerUserId: string;
  classroomId: string;
  platformId: string;
  deploymentRowId: string;
  contextRowId: string;
  resourceLinkId: string;
  issuer: string;
  host: string;
  lineitemUrl: string;
  platformSub: string;
  learnerName: string;
  learnerEmail: string;
}

async function seedWorld(opts: { linkLearner?: boolean; consent?: boolean } = {}): Promise<World> {
  const r = randomUUID().slice(0, 8);
  const tenantId = randomUUID();
  runTenants.push(tenantId);
  await db.insert(S.tenants).values({ id: tenantId, name: `IX04 District ${r}`, type: "B2B_DISTRICT" });
  if (opts.consent !== false) {
    await db
      .insert(S.tenantStudentDataConsent)
      .values({ tenantId, basis: "ferpa_school_official" })
      .onConflictDoNothing();
  }
  const mkUser = async (role: string, name: string, email: string) => {
    const [u] = await db.insert(S.users).values({ tenantId, name, role, email, emailVerified: true }).returning();
    return u;
  };
  const learnerName = `Sentinel Learner ${r}`;
  const learnerEmail = `sentinel-learner-${r}@learner.test`;
  sentinels.push(learnerName, learnerEmail);
  const teacher = await mkUser("TEACHER", `Teacher ${r}`, `teacher-${r}@school.test`);
  const parent = await mkUser("PARENT", `${learnerName} Family`, `parent-${r}@family.test`);
  const learnerUser = await mkUser("LEARNER", learnerName, learnerEmail);
  const [learner] = await db
    .insert(S.learners)
    .values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: learnerName, gradeLevel: "4" })
    .returning();
  const [school] = await db.insert(S.schools).values({ tenantId, name: `School ${r}` }).returning();
  const [classroom] = await db
    .insert(S.classrooms)
    .values({ tenantId, schoolId: school.id, name: `Class ${r}`, teacherId: teacher.id })
    .returning();
  await db.insert(S.classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id });

  const host = `lms-${r}.example.test`;
  const issuer = `https://${host}`;
  const [platform] = await db
    .insert(S.ltiPlatforms)
    .values({
      tenantId,
      issuer,
      clientId: `client-${r}`,
      jwksUrl: `${issuer}/jwks`,
      authTokenUrl: `${issuer}/token`,
      authLoginUrl: `${issuer}/auth`,
    })
    .returning();
  const [deployment] = await db
    .insert(S.ltiDeployments)
    .values({
      platformId: platform.id,
      deploymentId: `deploy-${r}`,
      registered: true,
      label: "Active district deployment",
    })
    .returning();
  const [ltiCtx] = await db
    .insert(S.ltiContexts)
    .values({
      deploymentId: deployment.id,
      ltiContextId: "context-1",
      title: `Class ${r}`,
    })
    .returning();
  const [resourceLink] = await db
    .insert(S.ltiResourceLinks)
    .values({
      contextId: ltiCtx.id,
      resourceLinkId: `rl-${r}`,
      title: "Fractions practice",
    })
    .returning();
  const platformSub = `platform-sub-${r}`;
  if (opts.linkLearner !== false) {
    await db.insert(S.lmsUserLinks).values({
      tenantId,
      provider: "lti",
      issuer,
      externalUserId: platformSub,
      aivoUserId: learnerUser.id,
      aivoLearnerId: learner.id,
      aivoRole: "LEARNER",
      matchedBy: "created",
    });
  }
  // The stub platform: client-credentials token + scores container.
  responders.push((c) => (c.url === `${issuer}/token` ? { status: 200, json: { access_token: `ags-${r}`, scope: "https://purl.imsglobal.org/spec/lti-ags/scope/score" } } : undefined));
  responders.push((c) => (c.url.startsWith(`${issuer}/api/lti/`) && c.url.includes("/scores") ? { status: 200, json: {} } : undefined));
  return {
    tenantId,
    teacherId: teacher.id,
    learnerId: learner.id,
    learnerUserId: learnerUser.id,
    classroomId: classroom.id,
    platformId: platform.id,
    deploymentRowId: deployment.id,
    contextRowId: ltiCtx.id,
    resourceLinkId: resourceLink.id,
    issuer,
    host,
    lineitemUrl: `${issuer}/api/lti/courses/1/line_items/${r}?type_id=aivo`,
    platformSub,
    learnerName,
    learnerEmail,
  };
}

async function ltiAssignment(
  w: World,
  over: {
    activityType?: string;
    activityId?: string;
    gradingMode?: string;
    scoreMaximum?: number;
    status?: string;
    lineitemUrl?: string;
    resourceLinkId?: string | null;
  } = {},
) {
  let effectiveResourceLinkId: string | null;
  if (over.resourceLinkId !== undefined) {
    effectiveResourceLinkId = over.resourceLinkId;
  } else {
    const { eq } = await import("drizzle-orm");
    const existing = await db
      .select({ id: S.lmsAssignments.id })
      .from(S.lmsAssignments)
      .where(eq(S.lmsAssignments.resourceLinkId, w.resourceLinkId))
      .limit(1);
    if (existing.length === 0) {
      effectiveResourceLinkId = w.resourceLinkId;
    } else {
      const [extraLink] = await db
        .insert(S.ltiResourceLinks)
        .values({
          contextId: w.contextRowId,
          resourceLinkId: `rl-${randomUUID().slice(0, 8)}`,
          title: "Fractions practice",
        })
        .returning();
      effectiveResourceLinkId = extraLink.id;
    }
  }
  const [row] = await db
    .insert(S.lmsAssignments)
    .values({
      tenantId: w.tenantId,
      provider: "lti",
      platformId: w.platformId,
      resourceLinkId: effectiveResourceLinkId,
      issuer: w.issuer,
      lineitemUrl: over.lineitemUrl ?? w.lineitemUrl,
      externalCourseId: "context-1",
      classroomId: w.classroomId,
      activityType: over.activityType ?? "tutor_unit",
      activityId: over.activityId ?? "fractions",
      title: "Fractions practice",
      gradingMode: over.gradingMode ?? "graded",
      scoreMaximum: over.scoreMaximum ?? 100,
      createdByUserId: w.teacherId,
      status: over.status ?? "active",
    })
    .returning();
  return row;
}

function lessonEvent(w: World, over: Record<string, unknown> = {}) {
  return {
    schema: "aivo.lms-activity-event/1",
    eventType: "learning.lesson_completed",
    sourceEventId: `lesson-${randomUUID()}`,
    tenantId: w.tenantId,
    learnerId: w.learnerId,
    occurredAt: new Date().toISOString(),
    activity: { tutorSlug: "fractions", unitId: "u1", skillIds: ["math.frac.add", "math.frac.sub"] },
    completion: "completed",
    masteryScore: 0.8,
    skillMastery: { "math.frac.add": 0.9, "math.frac.sub": 0.3 },
    masteryBasis: "bkt_p_mastery",
    ...over,
  };
}

async function postEvent(body: any, tenantHeader?: string) {
  return app.inject({
    method: "POST",
    url: "/internal/lms/events",
    headers: { "x-service-token": TOKEN, "x-tenant-id": tenantHeader ?? body.tenantId },
    payload: body,
  });
}

async function drain(over: Record<string, unknown> = {}) {
  return drainLmsPassbackOnce(db, { fetchImpl: stubFetch, lookup, isEnabled: () => true, ...over } as any);
}

async function attemptsFor(learnerId: string) {
  const { eq } = await import("drizzle-orm");
  return db.select().from(S.lmsPassbackAttempts).where(eq(S.lmsPassbackAttempts.learnerId, learnerId));
}

/**
 * Retire pending/failed rows of `tenantIds` — only ever tenants this run
 * seeded (runTenants), never another suite's.
 */
async function resetRunAttempts(tenantIds: string[]) {
  if (tenantIds.length === 0) return;
  const { and, inArray } = await import("drizzle-orm");
  await db
    .update(S.lmsPassbackAttempts)
    .set({ status: "dead", lastError: "test_reset" })
    .where(and(inArray(S.lmsPassbackAttempts.status, ["pending", "failed"]), inArray(S.lmsPassbackAttempts.tenantId, tenantIds)));
}

const scoreCalls = (w: World) => calls.filter((c) => c.url.startsWith(`https://${w.host}/`) && c.url.includes("/scores"));
const future = (ms: number) => new Date(Date.now() + ms);

describe.skipIf(SKIP)("IX04 passback journey (real database, stub LMS)", () => {
  beforeAll(async () => {
    const jose = await import("jose");
    const { privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
    process.env.LTI_PRIVATE_KEY = await jose.exportPKCS8(privateKey);
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "true";
    process.env.AIVO_FEATURE_LTI_13 = "true";
    S = await import("@aivo/db");
    const { initKeys } = await import("@aivo/security");
    await initKeys();
    const provisioned = await S.provisionTestDatabase();
    db = provisioned.db;
    teardown = provisioned.teardown;
    // This file drains every tenant's due rows: serialize with the other
    // passback-draining DB suites (ix04-journey-stubs.ts holdPassbackDrainLock).
    release = await holdPassbackDrainLock(db);
    ({ drainLmsPassbackOnce } = await import("../passback/worker.js"));
    const Fastify = (await import("fastify")).default;
    const { registerLmsEventRoutes } = await import("../routes/lms-events.js");
    const { registerLmsAssignmentRoutes } = await import("../routes/lms-assignments.js");
    const { registerLtiOidcRoutes } = await import("../routes/lti.js");
    app = Fastify({ logger: false });
    registerLmsEventRoutes(app, db);
    registerLtiOidcRoutes(app, db);
    registerLmsAssignmentRoutes(app, db, {
      fetchImpl: stubFetch,
      lookup,
      tenantSvcUrl: "http://tenant-svc.test",
      appUrl: "https://app.example.test",
    });
    await app.ready();
    await settleStaleAttempts(db, S);
  }, 120_000);

  afterAll(async () => {
    try {
      // Privacy, suite-wide: nothing about the learner and no field outside the
      // allowlist ever left in ANY outbound request.
      if (calls.length > 0) {
        const { findForbiddenField } = await import("../passback/event.js");
        for (const call of calls) {
          const serialized = `${call.url} ${typeof call.body === "string" ? call.body : JSON.stringify(call.body ?? null)}`;
          for (const s of sentinels) expect(serialized).not.toContain(s);
          expect(serialized).not.toContain("SENTINEL-UNKNOWN-FIELD");
          if (call.body && typeof call.body === "object" && !call.url.startsWith("http://tenant-svc.test")) {
            const field = findForbiddenField(call.body);
            // Canvas's assignment.name is the assignment TITLE the API requires.
            expect(field === null || field === "assignment.name").toBe(true);
          }
        }
      }
    } finally {
      // Retire what this run leaves pending/failed (the flag-off Canvas rows
      // below), so a later suite's drain never claims them.
      if (db && runTenants.length > 0) await resetRunAttempts(runTenants);
      await app?.close();
      await release?.();
      await teardown?.();
      for (const k of ["LTI_PRIVATE_KEY", "INTERNAL_SERVICE_TOKEN", "AIVO_FEATURE_CLASSROOM_SYNC", "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS"]) {
        if (savedEnv[k] === undefined) delete process.env[k];
        else process.env[k] = savedEnv[k];
      }
    }
  });

  it("LTI: a completed lesson posts a mastery score to the stub line item", async () => {
    const w = await seedWorld();
    const assignment = await ltiAssignment(w);
    const ev = lessonEvent(w, { learnerProfileSecret: "SENTINEL-UNKNOWN-FIELD" });
    const res = await postEvent(ev);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ matched: 1, recorded: 1 });

    const [row] = await attemptsFor(w.learnerId);
    expect(row).toMatchObject({
      assignmentId: assignment.id,
      status: "pending",
      scoreBasis: "mastery",
      scoreGiven: 80,
      scoreMaximum: 100,
      gradingProgress: "FullyGraded",
      activityProgress: "Completed",
      idempotencyKey: S.lmsPassbackIdempotencyKey(assignment.id, "learning.lesson_completed", ev.sourceEventId),
    });

    await drain();
    const posted = scoreCalls(w);
    expect(posted).toHaveLength(1);
    const call = posted[0];
    expect(call.method).toBe("POST");
    // agsScoresUrl: /scores on the PATH, the line item's query kept.
    expect(new URL(call.url).pathname.endsWith("/scores")).toBe(true);
    expect(new URL(call.url).searchParams.get("type_id")).toBe("aivo");
    expect(call.headers["content-type"]).toBe("application/vnd.ims.lis.v1.score+json");
    expect(call.headers.authorization).toMatch(/^Bearer ags-/);
    expect(call.body).toEqual({
      userId: w.platformSub,
      scoreGiven: 80,
      scoreMaximum: 100,
      activityProgress: "Completed",
      gradingProgress: "FullyGraded",
      timestamp: ev.occurredAt,
    });
    const tokenCall = calls.find((c) => c.url === `${w.issuer}/token`);
    expect(String(tokenCall?.body)).toContain("scope=https%3A%2F%2Fpurl.imsglobal.org%2Fspec%2Flti-ags%2Fscope%2Fscore");
    // Neither the token mint nor the score POST may follow a redirect off the
    // pre-checked URL.
    expect(tokenCall?.redirect).toBe("error");
    expect(call.redirect).toBe("error");
    const [after] = await attemptsFor(w.learnerId);
    expect(after).toMatchObject({ status: "posted", attempts: 1, lastStatusCode: 200, lastError: null });
    expect(after.postedAt).toBeInstanceOf(Date);
  });

  it("round 2 / R: the district's LMS records nothing for a learner released from the district", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    const { eq } = await import("drizzle-orm");
    await db.update(S.learners).set({ districtReleasedAt: new Date() } as any).where(eq(S.learners.id, w.learnerId));
    const res = await postEvent(lessonEvent(w));
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ matched: 0, recorded: 0 });
    await drain();
    expect(scoreCalls(w)).toHaveLength(0);
    expect(await attemptsFor(w.learnerId)).toHaveLength(0);
  });

  it("a re-delivered event and a re-run of the drain never double-post", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    const ev = lessonEvent(w);
    expect((await postEvent(ev)).json()).toEqual({ matched: 1, recorded: 1 });
    await drain();
    expect((await postEvent(ev)).json()).toEqual({ matched: 1, recorded: 0 });
    await drain({ now: future(24 * 3600_000) });
    expect(scoreCalls(w)).toHaveLength(1);
    expect(await attemptsFor(w.learnerId)).toHaveLength(1);
  });

  it("retries after a 503 with backoff, then posts", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    let first = true;
    responders.push((c) => {
      if (c.url.startsWith(`https://${w.host}/`) && c.url.includes("/scores") && first) {
        first = false;
        return { status: 503 };
      }
      return undefined;
    });
    await postEvent(lessonEvent(w));
    const before = Date.now();
    await drain();
    const [failed] = await attemptsFor(w.learnerId);
    expect(failed).toMatchObject({ status: "failed", attempts: 1, lastStatusCode: 503, lastError: "http_503" });
    expect(failed.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(before + 29_000);
    // Not due yet → untouched.
    await drain();
    expect(scoreCalls(w)).toHaveLength(1);
    await drain({ now: future(10 * 60_000) });
    const [posted] = await attemptsFor(w.learnerId);
    expect(posted).toMatchObject({ status: "posted", attempts: 2, lastStatusCode: 200, lastError: null });
    expect(scoreCalls(w)).toHaveLength(2);
  });

  it("a non-retryable 4xx dead-letters and is never re-sent", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    responders.push((c) => (c.url.startsWith(`https://${w.host}/`) && c.url.includes("/scores") ? { status: 400 } : undefined));
    await postEvent(lessonEvent(w));
    await drain();
    const [dead] = await attemptsFor(w.learnerId);
    expect(dead).toMatchObject({ status: "dead", attempts: 1, lastStatusCode: 400, lastError: "http_400" });
    await drain({ now: future(24 * 3600_000) });
    expect(scoreCalls(w)).toHaveLength(1);
  });

  it("a retryable failure at max attempts dead-letters; a rejected AGS token is dead", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    responders.push((c) => (c.url.startsWith(`https://${w.host}/`) && c.url.includes("/scores") ? { status: 503 } : undefined));
    await postEvent(lessonEvent(w));
    const { eq } = await import("drizzle-orm");
    await db.update(S.lmsPassbackAttempts).set({ maxAttempts: 1 }).where(eq(S.lmsPassbackAttempts.learnerId, w.learnerId));
    await drain();
    expect((await attemptsFor(w.learnerId))[0]).toMatchObject({ status: "dead", lastError: "http_503" });

    const w2 = await seedWorld();
    const assignment2 = await ltiAssignment(w2);
    await db.update(S.lmsAssignments).set({ createdAt: new Date(Date.now() - 3600_000) }).where(eq(S.lmsAssignments.id, assignment2.id));
    responders.push((c) => (c.url === `${w2.issuer}/token` ? { status: 401 } : undefined));
    await postEvent(lessonEvent(w2));
    await drain();
    expect((await attemptsFor(w2.learnerId))[0]).toMatchObject({ status: "dead", lastError: "ags_token_rejected" });
    expect(scoreCalls(w2)).toHaveLength(0);
  });

  it("homework posts completion only — never a score — even on a completion assignment", async () => {
    const w = await seedWorld();
    await ltiAssignment(w, { activityType: "homework", activityId: "tutor:fractions", gradingMode: "completion", scoreMaximum: 10 });
    const res = await postEvent({
      schema: "aivo.lms-activity-event/1",
      eventType: "homework.session.completed",
      sourceEventId: `hw-${randomUUID()}`,
      tenantId: w.tenantId,
      learnerId: w.learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "fractions" },
      completion: "completed",
    });
    expect(res.json()).toEqual({ matched: 1, recorded: 1 });
    const [row] = await attemptsFor(w.learnerId);
    expect(row).toMatchObject({ scoreBasis: "completion_only", scoreGiven: null, basisReason: "homework_completion_only", gradingProgress: "PendingManual" });
    await drain();
    const [call] = scoreCalls(w);
    expect(Object.keys(call.body).sort()).toEqual(["activityProgress", "gradingProgress", "timestamp", "userId"]);
    expect(call.body.gradingProgress).toBe("PendingManual");
  });

  it("graded vs completion assignments, and skill_practice uses the assigned skill's mastery", async () => {
    const w = await seedWorld();
    const graded = await ltiAssignment(w, { activityId: "fractions", lineitemUrl: `${w.issuer}/api/lti/li/graded` });
    const completion = await ltiAssignment(w, { activityId: "fractions:u1", gradingMode: "completion", scoreMaximum: 10, lineitemUrl: `${w.issuer}/api/lti/li/completion` });
    const skill = await ltiAssignment(w, { activityType: "skill_practice", activityId: "math.frac.sub", lineitemUrl: `${w.issuer}/api/lti/li/skill` });
    expect((await postEvent(lessonEvent(w))).json()).toEqual({ matched: 3, recorded: 3 });
    const rows = await attemptsFor(w.learnerId);
    const byAssignment = new Map(rows.map((r: any) => [r.assignmentId, r]));
    expect(byAssignment.get(graded.id)).toMatchObject({ scoreBasis: "mastery", scoreGiven: 80 });
    expect(byAssignment.get(completion.id)).toMatchObject({ scoreBasis: "completion_credit", scoreGiven: 10, scoreMaximum: 10 });
    expect(byAssignment.get(skill.id)).toMatchObject({ scoreBasis: "mastery", scoreGiven: 30 });
    await drain();
    const byPath = new Map(scoreCalls(w).map((c) => [new URL(c.url).pathname, c.body]));
    expect(byPath.get("/api/lti/li/graded/scores")).toMatchObject({ scoreGiven: 80, scoreMaximum: 100 });
    expect(byPath.get("/api/lti/li/completion/scores")).toMatchObject({ scoreGiven: 10, scoreMaximum: 10 });
    expect(byPath.get("/api/lti/li/skill/scores")).toMatchObject({ scoreGiven: 30, scoreMaximum: 100 });
  });

  it("session_mastery_fold (no BKT row) scores like BKT: 0.8 → 8/10; completion and homework unchanged; outside 0..1 → 400", async () => {
    const w = await seedWorld();
    const graded = await ltiAssignment(w, { scoreMaximum: 10, lineitemUrl: `${w.issuer}/api/lti/li/fold-graded` });
    const completion = await ltiAssignment(w, { gradingMode: "completion", scoreMaximum: 10, lineitemUrl: `${w.issuer}/api/lti/li/fold-completion` });
    const homework = await ltiAssignment(w, { activityType: "homework", activityId: "tutor:fractions", scoreMaximum: 10, lineitemUrl: `${w.issuer}/api/lti/li/fold-homework` });
    // learning-svc's fallback when learner_skill_mastery has no row for the
    // session's graph skills: the lesson's own post-completion fold.
    const fold = { masteryBasis: "session_mastery_fold", masteryScore: 0.8, skillMastery: { "math.frac.add": 0.8 } };
    const hwEvent = {
      schema: "aivo.lms-activity-event/1",
      eventType: "homework.session.completed",
      sourceEventId: `hw-${randomUUID()}`,
      tenantId: w.tenantId,
      learnerId: w.learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "fractions" },
      completion: "completed",
    };

    // The 0..1 bound holds for this basis too, and homework carries no basis
    // at all; every refusal records nothing.
    for (const [over, field] of [
      [{ masteryScore: 1.2 }, "masteryScore"],
      [{ skillMastery: { "math.frac.add": -0.1 } }, "skillMastery"],
    ] as const) {
      const res = await postEvent(lessonEvent(w, { ...fold, ...over }));
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: "invalid_event", field });
    }
    const scoredHomework = await postEvent({ ...hwEvent, masteryBasis: "session_mastery_fold" });
    expect(scoredHomework.statusCode).toBe(400);
    expect(scoredHomework.json()).toEqual({ error: "invalid_event", field: "masteryBasis" });
    expect(await attemptsFor(w.learnerId)).toHaveLength(0);

    expect((await postEvent(lessonEvent(w, fold))).json()).toEqual({ matched: 2, recorded: 2 });
    expect((await postEvent(hwEvent)).json()).toEqual({ matched: 1, recorded: 1 });
    const byAssignment = new Map((await attemptsFor(w.learnerId)).map((r: any) => [r.assignmentId, r]));
    expect(byAssignment.get(graded.id)).toMatchObject({ scoreBasis: "mastery", scoreGiven: 8, scoreMaximum: 10, basisReason: null, gradingProgress: "FullyGraded" });
    expect(byAssignment.get(completion.id)).toMatchObject({ scoreBasis: "completion_credit", scoreGiven: 10, scoreMaximum: 10, basisReason: null });
    expect(byAssignment.get(homework.id)).toMatchObject({ scoreBasis: "completion_only", scoreGiven: null, basisReason: "homework_completion_only", gradingProgress: "PendingManual" });

    await drain();
    const byPath = new Map(scoreCalls(w).map((c) => [new URL(c.url).pathname, c.body]));
    expect(byPath.get("/api/lti/li/fold-graded/scores")).toMatchObject({ userId: w.platformSub, scoreGiven: 8, scoreMaximum: 10, gradingProgress: "FullyGraded" });
    expect(byPath.get("/api/lti/li/fold-completion/scores")).toMatchObject({ scoreGiven: 10, scoreMaximum: 10 });
    expect(Object.keys(byPath.get("/api/lti/li/fold-homework/scores")).sort()).toEqual(["activityProgress", "gradingProgress", "timestamp", "userId"]);
  });

  it("work outside an assignment records nothing (no assignment, not enrolled, archived, created after, other tenant)", async () => {
    const w = await seedWorld();
    expect((await postEvent(lessonEvent(w, { activity: { tutorSlug: "geometry" } }))).json()).toEqual({ matched: 0, recorded: 0 });
    await ltiAssignment(w, { activityId: "geometry", status: "archived", lineitemUrl: `${w.issuer}/api/lti/li/archived` });
    expect((await postEvent(lessonEvent(w, { activity: { tutorSlug: "geometry" } }))).json()).toEqual({ matched: 0, recorded: 0 });
    // Assignment created AFTER the activity happened.
    await ltiAssignment(w, { activityId: "algebra" });
    expect((await postEvent(lessonEvent(w, { activity: { tutorSlug: "algebra" }, occurredAt: new Date(Date.now() - 3600_000).toISOString() }))).json()).toEqual({ matched: 0, recorded: 0 });
    // Another tenant's event can never reach this tenant's assignment.
    const other = await seedWorld();
    const ev = lessonEvent(w, { activity: { tutorSlug: "algebra" }, tenantId: other.tenantId });
    expect((await postEvent(ev)).json()).toEqual({ matched: 0, recorded: 0 });
    // Un-enrolled learner.
    const { eq } = await import("drizzle-orm");
    await db.update(S.classroomEnrollments).set({ removedAt: new Date() }).where(eq(S.classroomEnrollments.learnerId, w.learnerId));
    expect((await postEvent(lessonEvent(w, { activity: { tutorSlug: "algebra" } }))).json()).toEqual({ matched: 0, recorded: 0 });
    expect(await attemptsFor(w.learnerId)).toHaveLength(0);
  });

  it("activity.lmsAssignmentId narrows to that assignment; an unlinked learner is recorded as skipped and never sent", async () => {
    const w = await seedWorld();
    const a = await ltiAssignment(w, { lineitemUrl: `${w.issuer}/api/lti/li/a` });
    await ltiAssignment(w, { lineitemUrl: `${w.issuer}/api/lti/li/b` });
    expect((await postEvent(lessonEvent(w, { activity: { tutorSlug: "fractions", lmsAssignmentId: a.id } }))).json()).toEqual({ matched: 1, recorded: 1 });

    const u = await seedWorld({ linkLearner: false });
    await ltiAssignment(u);
    expect((await postEvent(lessonEvent(u))).json()).toEqual({ matched: 1, recorded: 1 });
    expect((await attemptsFor(u.learnerId))[0]).toMatchObject({ status: "skipped", lastError: "learner_not_linked" });
    await drain();
    expect(scoreCalls(u)).toHaveLength(0);
  });

  it("forbidden fields at intake → 422 and nothing recorded", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    for (const extra of [
      { accommodations: ["extended_time"] },
      { activity: { tutorSlug: "fractions", iepGoalIds: ["g"] } },
      { learner: { functioningLevel: "emerging" } },
      { sensoryProfile: { noise: "low" } },
      { deliveryBand: "K-2" },
      { name: w.learnerName },
      { email: w.learnerEmail },
    ]) {
      const res = await postEvent(lessonEvent(w, extra));
      expect(res.statusCode).toBe(422);
      expect(res.json().error).toBe("forbidden_field");
    }
    expect(await attemptsFor(w.learnerId)).toHaveLength(0);
  });

  it("a delayed retry never overwrites a newer grade (older row is skipped as superseded)", async () => {
    const { eq } = await import("drizzle-orm");
    const w = await seedWorld();
    const assignment = await ltiAssignment(w);
    // The assignment predates both completions.
    await db.update(S.lmsAssignments).set({ createdAt: new Date(Date.now() - 3600_000) }).where(eq(S.lmsAssignments.id, assignment.id));
    let first = true;
    responders.push((c) => {
      if (c.url.startsWith(`https://${w.host}/`) && c.url.includes("/scores") && first) {
        first = false;
        return { status: 503 };
      }
      return undefined;
    });
    // A (older) fails with a 503 …
    const a = lessonEvent(w, { masteryScore: 0.4, occurredAt: new Date(Date.now() - 60_000).toISOString() });
    await postEvent(a);
    await drain();
    // … B (newer) posts while A waits out its backoff …
    const b = lessonEvent(w, { masteryScore: 0.9 });
    await postEvent(b);
    await drain();
    expect(scoreCalls(w).map((c) => c.body.scoreGiven)).toEqual([40, 90]);
    // … and A's retry must not replace B's grade.
    await drain({ now: future(10 * 60_000) });
    expect(scoreCalls(w)).toHaveLength(2);
    const rows = await attemptsFor(w.learnerId);
    expect(rows.find((r: any) => r.sourceEventId === a.sourceEventId)).toMatchObject({ status: "skipped", lastError: "superseded", attempts: 1 });
    expect(rows.find((r: any) => r.sourceEventId === b.sourceEventId)).toMatchObject({ status: "posted" });

    // Both due in one pass: only the newest posts.
    const w2 = await seedWorld();
    const assignment2 = await ltiAssignment(w2);
    await db.update(S.lmsAssignments).set({ createdAt: new Date(Date.now() - 3600_000) }).where(eq(S.lmsAssignments.id, assignment2.id));
    const older = lessonEvent(w2, { masteryScore: 0.2, occurredAt: new Date(Date.now() - 60_000).toISOString() });
    const newer = lessonEvent(w2, { masteryScore: 0.7 });
    await postEvent(newer);
    await postEvent(older);
    await drain();
    expect(scoreCalls(w2).map((c) => c.body.scoreGiven)).toEqual([70]);
    const rows2 = await attemptsFor(w2.learnerId);
    expect(rows2.find((r: any) => r.sourceEventId === older.sourceEventId)).toMatchObject({ status: "skipped", lastError: "superseded", attempts: 0 });
  });

  it("rows wait untouched while the provider flag is off, and post once it is on", async () => {
    const w = await seedWorld();
    await ltiAssignment(w);
    await postEvent(lessonEvent(w));
    await drain({ isEnabled: (f: string) => f !== "lti13" });
    expect((await attemptsFor(w.learnerId))[0]).toMatchObject({ status: "pending", attempts: 0 });
    expect(scoreCalls(w)).toHaveLength(0);
    await drain();
    expect((await attemptsFor(w.learnerId))[0]).toMatchObject({ status: "posted" });
  });

  describe("API providers", () => {
    async function connection(w: World, connectorId: string, config: Record<string, unknown>, credentials: Record<string, unknown>) {
      const [c] = await db
        .insert(S.integrationConnections)
        .values({
          tenantId: w.tenantId,
          connectorId,
          connectorName: connectorId,
          connectorType: "lms",
          status: "active",
          connectedAt: new Date(),
          credentials,
          config,
        })
        .returning();
      return c;
    }

    it("Google Classroom: teacher assigns via the API, completion posts studentSubmissions.patch", async () => {
      const w = await seedWorld();
      const r = randomUUID().slice(0, 8);
      const courseId = `gc-course-${r}`;
      const conn = await connection(w, "google_classroom", { syncMode: "classwork_submissions" }, { accessToken: `gc-token-${r}` });
      // classroom-sync already knows the course and that this teacher owns it.
      await db.insert(S.externalCourses).values({ tenantId: w.tenantId, connectionId: conn.id, provider: "google_classroom", externalId: courseId, name: `Grade 4 Math ${r}`, ownerExternalId: `g-teacher-${r}` });
      await db.insert(S.integrationRosterMappings).values({ connectionId: conn.id, externalId: `g-teacher-${r}`, externalType: "teacher", aivoId: w.teacherId, aivoType: "teacher" });
      responders.push((c) =>
        c.url === "http://tenant-svc.test/internal/lms/course-link" && c.body?.externalCourseId === courseId
          ? { status: 200, json: { classroomId: w.classroomId, created: false } }
          : undefined,
      );
      responders.push((c) =>
        c.method === "POST" && c.url === `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork`
          ? { status: 200, json: { id: `cw-${r}`, title: "echo", description: "provider body never stored" } }
          : undefined,
      );
      const { signJWT } = await import("@aivo/security");
      const teacherToken = await signJWT({ sub: w.teacherId, role: "TEACHER", tenantId: w.tenantId });
      const create = await app.inject({
        method: "POST",
        url: "/api/lms/assignments",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: {
          connectionId: conn.id,
          externalCourseId: courseId,
          activityType: "tutor_unit",
          activityId: "fractions",
          title: "Fractions — week 3",
          gradingMode: "graded",
          scoreMaximum: 50,
          dueAt: "2026-11-01T15:30:00.000Z",
        },
      });
      expect(create.statusCode).toBe(201);
      const { assignmentId, externalAssignmentId } = create.json();
      expect(externalAssignmentId).toBe(`cw-${r}`);
      const cwCall = calls.find((c) => c.method === "POST" && c.url.endsWith(`/courses/${courseId}/courseWork`))!;
      expect(cwCall.headers.authorization).toBe(`Bearer gc-token-${r}`);
      expect(cwCall.body).toEqual({
        title: "Fractions — week 3",
        workType: "ASSIGNMENT",
        state: "PUBLISHED",
        maxPoints: 50,
        materials: [{ link: { url: `https://app.example.test/lti/activities/${assignmentId}` } }],
        dueDate: { year: 2026, month: 11, day: 1 },
        dueTime: { hours: 15, minutes: 30 },
      });
      const linkCall = calls.find((c) => c.url === "http://tenant-svc.test/internal/lms/course-link" && c.body?.externalCourseId === courseId)!;
      expect(linkCall.headers.authorization).toBe(`Bearer ${TOKEN}`);
      expect(linkCall.body).toEqual({
        tenantId: w.tenantId,
        provider: "google_classroom",
        issuer: "https://classroom.googleapis.com",
        externalCourseId: courseId,
        // The PROVIDER COURSE name, never the assignment title.
        title: `Grade 4 Math ${r}`,
        teacherUserId: w.teacherId,
      });
      const { eq } = await import("drizzle-orm");
      const [row] = await db.select().from(S.lmsAssignments).where(eq(S.lmsAssignments.id, assignmentId));
      expect(row).toMatchObject({
        tenantId: w.tenantId,
        provider: "google_classroom",
        connectionId: conn.id,
        issuer: "https://classroom.googleapis.com",
        externalCourseId: courseId,
        externalAssignmentId: `cw-${r}`,
        classroomId: w.classroomId,
        gradingMode: "graded",
        scoreMaximum: 50,
        status: "active",
        createdByUserId: w.teacherId,
      });

      // F4: the classroom-sync roster resolved the learner's Google id; with a
      // live district consent basis the passback links it (matched_by roster).
      const googleUserId = `g-user-${r}`;
      await db.insert(S.integrationRosterMappings).values({ connectionId: conn.id, externalId: googleUserId, externalType: "student", aivoId: w.learnerId, aivoType: "learner" });
      await db.insert(S.tenantStudentDataConsent).values({ tenantId: w.tenantId, basis: "ferpa_school_official" }).onConflictDoNothing();
      responders.push((c) =>
        c.method === "GET" && c.url.startsWith(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWork/cw-${r}/studentSubmissions?userId=`)
          ? { status: 200, json: { studentSubmissions: [{ id: `sub-${r}`, userId: googleUserId }] } }
          : undefined,
      );
      responders.push((c) =>
        c.method === "PATCH" && c.url.includes(`/courses/${courseId}/courseWork/cw-${r}/studentSubmissions/sub-${r}`) ? { status: 200, json: {} } : undefined,
      );
      expect((await postEvent(lessonEvent(w))).json()).toEqual({ matched: 1, recorded: 1 });
      const [link] = await db.select().from(S.lmsUserLinks).where(eq(S.lmsUserLinks.aivoLearnerId, w.learnerId));
      expect(link).toBeTruthy();
      const googleLinks = (await db.select().from(S.lmsUserLinks).where(eq(S.lmsUserLinks.tenantId, w.tenantId))).filter((l: any) => l.provider === "google_classroom");
      expect(googleLinks).toEqual([expect.objectContaining({ externalUserId: googleUserId, matchedBy: "roster", aivoRole: "LEARNER", issuer: "https://classroom.googleapis.com" })]);
      await drain();
      const patch = calls.find((c) => c.method === "PATCH" && c.url.includes(`/studentSubmissions/sub-${r}`))!;
      expect(new URL(patch.url).searchParams.get("updateMask")).toBe("assignedGrade,draftGrade");
      expect(patch.body).toEqual({ assignedGrade: 40, draftGrade: 40 });
      const getCall = calls.find((c) => c.method === "GET" && c.url.includes(`/courseWork/cw-${r}/studentSubmissions`))!;
      expect(new URL(getCall.url).searchParams.get("userId")).toBe(googleUserId);
      const rows = await attemptsFor(w.learnerId);
      expect(rows.find((x: any) => x.assignmentId === assignmentId)).toMatchObject({ status: "posted" });

      // Homework on Classroom: completion only → no Classroom call at all.
      const [hw] = await db
        .insert(S.lmsAssignments)
        .values({ tenantId: w.tenantId, provider: "google_classroom", connectionId: conn.id, issuer: "https://classroom.googleapis.com", externalCourseId: courseId, externalAssignmentId: `cw-hw-${r}`, classroomId: w.classroomId, activityType: "homework", activityId: "tutor:fractions", title: "HW", gradingMode: "graded" })
        .returning();
      await postEvent({ schema: "aivo.lms-activity-event/1", eventType: "homework.session.completed", sourceEventId: `hw-${r}`, tenantId: w.tenantId, learnerId: w.learnerId, occurredAt: new Date().toISOString(), activity: { tutorSlug: "fractions" }, completion: "completed" });
      await drain();
      expect((await attemptsFor(w.learnerId)).find((x: any) => x.assignmentId === hw.id)).toMatchObject({ status: "skipped", lastError: "completion_unsupported_by_provider" });
      expect(calls.some((c) => c.url.includes(`cw-hw-${r}`))).toBe(false);
    });

    it("Google Classroom: no live consent basis → no roster link, the attempt is skipped", async () => {
      const w = await seedWorld({ consent: false });
      const r = randomUUID().slice(0, 8);
      const conn = await connection(w, "google_classroom", {}, { accessToken: "t" });
      await db.insert(S.integrationRosterMappings).values({ connectionId: conn.id, externalId: `g-${r}`, externalType: "student", aivoId: w.learnerId, aivoType: "learner" });
      await db.insert(S.lmsAssignments).values({ tenantId: w.tenantId, provider: "google_classroom", connectionId: conn.id, issuer: "https://classroom.googleapis.com", externalCourseId: `c-${r}`, externalAssignmentId: `w-${r}`, classroomId: w.classroomId, activityType: "tutor_unit", activityId: "fractions", title: "T" });
      expect((await postEvent(lessonEvent(w))).json()).toEqual({ matched: 1, recorded: 1 });
      expect((await attemptsFor(w.learnerId))[0]).toMatchObject({ status: "skipped", lastError: "learner_not_linked" });
    });

    it("teacher assignment creation is tenant- and course-scoped, authorised before any course-link", async () => {
      const w = await seedWorld();
      const other = await seedWorld();
      const r = randomUUID().slice(0, 8);
      const conn = await connection(w, "google_classroom", {}, { accessToken: "t" });
      const { signJWT } = await import("@aivo/security");
      const body = (externalCourseId: string) => ({ connectionId: conn.id, externalCourseId, activityType: "tutor_unit", activityId: "fractions", title: "T", gradingMode: "graded" });
      const post = (token: string, externalCourseId: string) =>
        app.inject({ method: "POST", url: "/api/lms/assignments", headers: { authorization: `Bearer ${token}` }, payload: body(externalCourseId) });
      const courseLinkCalls = () => calls.filter((c) => c.url === "http://tenant-svc.test/internal/lms/course-link" && c.body?.tenantId === w.tenantId);

      const foreign = await signJWT({ sub: other.teacherId, role: "TEACHER", tenantId: other.tenantId });
      const res = await post(foreign, `linked-${r}`);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: "connection_not_found" });

      const [stranger] = await db.insert(S.users).values({ tenantId: w.tenantId, name: "Stranger", role: "TEACHER", email: `stranger-${r}@school.test` }).returning();
      const strangerToken = await signJWT({ sub: stranger.id, role: "TEACHER", tenantId: w.tenantId });
      const teacherToken = await signJWT({ sub: w.teacherId, role: "TEACHER", tenantId: w.tenantId });
      const issuer = "https://classroom.googleapis.com";

      // An arbitrary course id AIVO does not know → 404, and no classroom is created.
      const unknown = await post(teacherToken, `unknown-${r}`);
      expect(unknown.statusCode).toBe(404);
      expect(unknown.json()).toEqual({ error: "course_not_found" });

      // A linked course whose classroom another teacher teaches.
      await db.insert(S.lmsCourseLinks).values({ tenantId: w.tenantId, provider: "google_classroom", issuer, externalCourseId: `linked-${r}`, classroomId: w.classroomId, title: "Course" });
      const denied = await post(strangerToken, `linked-${r}`);
      expect(denied.statusCode).toBe(403);
      expect(denied.json()).toEqual({ error: "not_course_teacher" });

      // An unlinked synced course the provider says someone else owns: a
      // same-tenant teacher cannot claim it through course-link.
      await db.insert(S.externalCourses).values({ tenantId: w.tenantId, connectionId: conn.id, provider: "google_classroom", externalId: `synced-${r}`, name: "Synced", ownerExternalId: `owner-${r}` });
      const claim = await post(strangerToken, `synced-${r}`);
      expect(claim.statusCode).toBe(403);
      expect(claim.json()).toEqual({ error: "not_course_teacher" });

      // A linked course with no teacher of record and no provider ownership.
      const [school] = await db.insert(S.schools).values({ tenantId: w.tenantId, name: `S2 ${r}` }).returning();
      const [orphan] = await db.insert(S.classrooms).values({ tenantId: w.tenantId, schoolId: school.id, name: "No teacher" }).returning();
      await db.insert(S.lmsCourseLinks).values({ tenantId: w.tenantId, provider: "google_classroom", issuer, externalCourseId: `noteacher-${r}`, classroomId: orphan.id, title: "Course" });
      const noTeacher = await post(strangerToken, `noteacher-${r}`);
      expect(noTeacher.statusCode).toBe(403);
      expect((await db.select().from(S.classrooms).where((await import("drizzle-orm")).eq(S.classrooms.id, orphan.id)))[0].teacherId).toBeNull();

      // None of the refusals above reached tenant-svc.
      expect(courseLinkCalls()).toHaveLength(0);

      const learnerToken = await signJWT({ sub: w.learnerUserId, role: "LEARNER", tenantId: w.tenantId });
      expect((await post(learnerToken, `linked-${r}`)).statusCode).toBe(403);
    });

    it("teacher assignment creation refuses a skill-check assessment (it could never post) before any provider call", async () => {
      const w = await seedWorld();
      const r = randomUUID().slice(0, 8);
      const conn = await connection(w, "google_classroom", {}, { accessToken: "t" });
      // A course this teacher may assign on — only the activity is refused.
      await db.insert(S.lmsCourseLinks).values({ tenantId: w.tenantId, provider: "google_classroom", issuer: "https://classroom.googleapis.com", externalCourseId: `sc-${r}`, classroomId: w.classroomId, title: "Course" });
      const { signJWT } = await import("@aivo/security");
      const teacherToken = await signJWT({ sub: w.teacherId, role: "TEACHER", tenantId: w.tenantId });
      const before = calls.length;
      const res = await app.inject({
        method: "POST",
        url: "/api/lms/assignments",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { connectionId: conn.id, externalCourseId: `sc-${r}`, activityType: "assessment", activityId: "skill-check:math", title: "Math skill check", gradingMode: "graded" },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: "invalid_request", field: "activityId", reason: "skill_check_not_server_scored" });
      expect(calls.length).toBe(before);
      const { eq } = await import("drizzle-orm");
      expect(await db.select().from(S.lmsAssignments).where(eq(S.lmsAssignments.tenantId, w.tenantId))).toHaveLength(0);
    });

    it("assignment reads are tenant-scoped; a learner reads only an enrolled classroom's assignment", async () => {
      const w = await seedWorld();
      const a = await ltiAssignment(w);
      const other = await seedWorld();
      const { signJWT } = await import("@aivo/security");
      const learnerToken = await signJWT({ sub: w.learnerUserId, role: "LEARNER", tenantId: w.tenantId });
      const mine = await app.inject({ method: "GET", url: `/api/lms/assignments/${a.id}`, headers: { authorization: `Bearer ${learnerToken}` } });
      expect(mine.statusCode).toBe(200);
      expect(mine.json()).toEqual({ id: a.id, provider: "lti", activityType: "tutor_unit", activityId: "fractions", title: "Fractions practice", gradingMode: "graded", scoreMaximum: 100, status: "active", classroomId: w.classroomId });
      const foreignTeacher = await signJWT({ sub: other.teacherId, role: "TEACHER", tenantId: other.tenantId });
      expect((await app.inject({ method: "GET", url: `/api/lms/assignments/${a.id}`, headers: { authorization: `Bearer ${foreignTeacher}` } })).statusCode).toBe(404);
      const foreignLearner = await signJWT({ sub: other.learnerUserId, role: "LEARNER", tenantId: w.tenantId });
      expect((await app.inject({ method: "GET", url: `/api/lms/assignments/${a.id}`, headers: { authorization: `Bearer ${foreignLearner}` } })).statusCode).toBe(404);
      // PATCH: the creator switches the assignment to completion-only.
      const teacherToken = await signJWT({ sub: w.teacherId, role: "TEACHER", tenantId: w.tenantId });
      const patched = await app.inject({ method: "PATCH", url: `/api/lms/assignments/${a.id}`, headers: { authorization: `Bearer ${teacherToken}` }, payload: { gradingMode: "completion" } });
      expect(patched.statusCode).toBe(200);
      expect(patched.json().gradingMode).toBe("completion");
      expect((await app.inject({ method: "PATCH", url: `/api/lms/assignments/${a.id}`, headers: { authorization: `Bearer ${foreignTeacher}` }, payload: { status: "archived" } })).statusCode).toBe(404);
    });

    it("Canvas submissions PUT and Schoology grades PUT carry exactly the contract bodies", async () => {
      const w = await seedWorld();
      const r = randomUUID().slice(0, 8);
      const canvasOrigin = `https://canvas-${r}.example.test`;
      const canvas = await connection(w, "canvas_lms", { canvasUrl: `${canvasOrigin}/` }, { apiToken: `cv-${r}` });
      const sgyBase = `https://sgy-${r}.example.test/v1`;
      const sgy = await connection(w, "schoology", { schoologyApiBase: sgyBase }, { accessToken: `sg-${r}` });
      const [ca] = await db.insert(S.lmsAssignments).values({ tenantId: w.tenantId, provider: "canvas", connectionId: canvas.id, issuer: canvasOrigin, externalCourseId: "101", externalAssignmentId: "202", classroomId: w.classroomId, activityType: "tutor_unit", activityId: "fractions", title: "T", gradingMode: "completion", scoreMaximum: 5 }).returning();
      const [sa] = await db.insert(S.lmsAssignments).values({ tenantId: w.tenantId, provider: "schoology", connectionId: sgy.id, issuer: `https://sgy-${r}.example.test`, externalCourseId: "sec-1", externalAssignmentId: "asg-1", classroomId: w.classroomId, activityType: "assessment", activityId: "fractions-check", title: "T", gradingMode: "graded", scoreMaximum: 20 }).returning();
      await db.insert(S.lmsUserLinks).values([
        { tenantId: w.tenantId, provider: "canvas", issuer: canvasOrigin, externalUserId: `cu-${r}`, aivoUserId: w.learnerUserId, aivoLearnerId: w.learnerId, aivoRole: "LEARNER", matchedBy: "roster" },
        { tenantId: w.tenantId, provider: "schoology", issuer: `https://sgy-${r}.example.test`, externalUserId: `su-${r}`, aivoUserId: w.learnerUserId, aivoLearnerId: w.learnerId, aivoRole: "LEARNER", matchedBy: "roster" },
      ]);
      responders.push((c) => (c.method === "PUT" && c.url.startsWith(canvasOrigin) ? { status: 200, json: {} } : undefined));
      responders.push((c) => (c.method === "GET" && c.url.startsWith(`${sgyBase}/sections/sec-1/enrollments`) ? { status: 200, json: { enrollment: [{ id: `enr-${r}`, uid: `su-${r}` }] } } : undefined));
      responders.push((c) => (c.method === "PUT" && c.url === `${sgyBase}/sections/sec-1/grades` ? { status: 200, json: {} } : undefined));

      await postEvent(lessonEvent(w));
      await postEvent({ schema: "aivo.lms-activity-event/1", eventType: "assessment.completed", sourceEventId: `att-${r}`, tenantId: w.tenantId, learnerId: w.learnerId, occurredAt: new Date().toISOString(), activity: { assessmentId: "fractions-check" }, completion: "completed", masteryScore: 0.75, masteryBasis: "assessment_fraction_correct" });
      await drain();

      const canvasPut = calls.find((c) => c.method === "PUT" && c.url.startsWith(canvasOrigin))!;
      expect(canvasPut.url).toBe(`${canvasOrigin}/api/v1/courses/101/assignments/202/submissions/cu-${r}`);
      expect(canvasPut.headers.authorization).toBe(`Bearer cv-${r}`);
      expect(canvasPut.body).toEqual({ submission: { posted_grade: "complete" } });
      const sgyPut = calls.find((c) => c.method === "PUT" && c.url === `${sgyBase}/sections/sec-1/grades`)!;
      expect(sgyPut.body).toEqual({ grades: { grade: [{ type: "assignment", assignment_id: "asg-1", enrollment_id: `enr-${r}`, grade: 15 }] } });
      const rows = await attemptsFor(w.learnerId);
      expect(rows.find((x: any) => x.assignmentId === ca.id)).toMatchObject({ status: "posted", scoreBasis: "completion_credit" });
      expect(rows.find((x: any) => x.assignmentId === sa.id)).toMatchObject({ status: "posted", scoreGiven: 15 });

      // The Canvas assignment's grading_type is fixed at create time: switching
      // the AIVO mode alone would post grades Canvas cannot take.
      const { signJWT } = await import("@aivo/security");
      const { eq } = await import("drizzle-orm");
      await db.update(S.lmsAssignments).set({ createdByUserId: w.teacherId }).where(eq(S.lmsAssignments.id, ca.id));
      const teacherToken = await signJWT({ sub: w.teacherId, role: "TEACHER", tenantId: w.tenantId });
      const refused = await app.inject({ method: "PATCH", url: `/api/lms/assignments/${ca.id}`, headers: { authorization: `Bearer ${teacherToken}` }, payload: { gradingMode: "graded" } });
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toEqual({ error: "grading_mode_fixed_by_provider" });
      const same = await app.inject({ method: "PATCH", url: `/api/lms/assignments/${ca.id}`, headers: { authorization: `Bearer ${teacherToken}` }, payload: { gradingMode: "completion", status: "archived" } });
      expect(same.statusCode).toBe(200);
    });

    it("ineligible rows never starve eligible ones; archived assignments settle as skipped", async () => {
      const { eq } = await import("drizzle-orm");
      const w = await seedWorld();
      const r = randomUUID().slice(0, 8);
      const canvasOrigin = `https://canvas-hol-${r}.example.test`;
      const canvas = await connection(w, "canvas_lms", { canvasUrl: canvasOrigin }, { apiToken: `cv-${r}` });
      const [ca] = await db.insert(S.lmsAssignments).values({ tenantId: w.tenantId, provider: "canvas", connectionId: canvas.id, issuer: canvasOrigin, externalCourseId: "1", externalAssignmentId: "2", classroomId: w.classroomId, activityType: "tutor_unit", activityId: "fractions", title: "T", gradingMode: "graded" }).returning();
      const archived = await ltiAssignment(w, { lineitemUrl: `${w.issuer}/api/lti/li/archived-hol` });
      const live = await ltiAssignment(w, { lineitemUrl: `${w.issuer}/api/lti/li/live-hol` });
      const old = new Date(Date.now() - 3600_000);
      const row = (assignmentId: string, i: string, occurredAt: Date) => ({
        tenantId: w.tenantId,
        assignmentId,
        learnerId: w.learnerId,
        sourceEventType: "learning.lesson_completed",
        sourceEventId: `hol-${i}`,
        idempotencyKey: S.lmsPassbackIdempotencyKey(assignmentId, "learning.lesson_completed", `hol-${i}`),
        status: "pending",
        scoreBasis: "mastery",
        scoreGiven: 50,
        scoreMaximum: 100,
        activityProgress: "Completed",
        gradingProgress: "FullyGraded",
        occurredAt,
        nextAttemptAt: old,
      });
      const LIMIT = 5;
      // > LIMIT due rows on an assignment the teacher then archives, and > LIMIT
      // due rows for a provider whose flag is off — all older than the one
      // eligible row.
      await db.insert(S.lmsPassbackAttempts).values(Array.from({ length: LIMIT + 3 }, (_, i) => row(archived.id, `a${i}`, new Date(old.getTime() + i))));
      await db.insert(S.lmsPassbackAttempts).values(Array.from({ length: LIMIT + 3 }, (_, i) => row(ca.id, `c${i}`, new Date(old.getTime() + 100 + i))));
      await db.update(S.lmsAssignments).set({ status: "archived" }).where(eq(S.lmsAssignments.id, archived.id));
      const [fresh] = await db.insert(S.lmsPassbackAttempts).values({ ...row(live.id, "fresh", new Date()), nextAttemptAt: new Date() }).returning();
      // Only this test's rows are due: retire what this run's earlier tests
      // left pending/failed (stale rows of finished runs were settled in
      // beforeAll; the drain lock keeps the other draining suites out).
      await resetRunAttempts(runTenants.filter((t) => t !== w.tenantId));

      const result = await drain({ limit: LIMIT, isEnabled: (f: string) => f === "lti13" });
      expect(result).toMatchObject({ sent: 1, walked: 1, settled: LIMIT + 3 });
      const [after] = await db.select().from(S.lmsPassbackAttempts).where(eq(S.lmsPassbackAttempts.id, fresh.id));
      expect(after).toMatchObject({ status: "posted", attempts: 1 });
      const all = await attemptsFor(w.learnerId);
      const archivedRows = all.filter((x: any) => x.assignmentId === archived.id);
      expect(archivedRows).toHaveLength(LIMIT + 3);
      for (const x of archivedRows) expect(x).toMatchObject({ status: "skipped", lastError: "assignment_inactive", attempts: 0 });
      // Flag-off rows wait untouched (no lease, no attempt) …
      const canvasRows = all.filter((x: any) => x.assignmentId === ca.id);
      for (const x of canvasRows) expect(x).toMatchObject({ status: "pending", attempts: 0, nextAttemptAt: old });
      expect(calls.some((c) => c.url.startsWith(canvasOrigin))).toBe(false);
      expect(calls.some((c) => c.url.includes("/li/archived-hol"))).toBe(false);
    });

    it("blocks queued LTI passback when resourceLinkId is null, deployment is revoked, or kill switch is engaged", async () => {
      const { eq } = await import("drizzle-orm");
      await resetRunAttempts(runTenants);

      // 1) resourceLinkId === null → dead as resource_link_missing, 0 outbound calls
      const wMissingLink = await seedWorld();
      const missingLinkAssignment = await ltiAssignment(wMissingLink, { resourceLinkId: null });
      await postEvent(lessonEvent(wMissingLink));
      await drain();
      expect(scoreCalls(wMissingLink)).toHaveLength(0);
      expect((await attemptsFor(wMissingLink.learnerId)).find((x: any) => x.assignmentId === missingLinkAssignment.id)).toMatchObject({
        status: "dead",
        lastError: "resource_link_missing",
      });

      // 2) queued before deployment revocation → skipped as deployment_inactive, 0 outbound calls
      const wRevoked = await seedWorld();
      const revokedAssignment = await ltiAssignment(wRevoked);
      await postEvent(lessonEvent(wRevoked));
      await db.update(S.ltiDeployments).set({ label: "revoked" }).where(eq(S.ltiDeployments.id, wRevoked.deploymentRowId));
      await drain();
      expect(scoreCalls(wRevoked)).toHaveLength(0);
      expect((await attemptsFor(wRevoked.learnerId)).find((x: any) => x.assignmentId === revokedAssignment.id)).toMatchObject({
        status: "dead",
        lastError: "deployment_inactive",
      });

      // 3) queued before AIVO_KILL_LTI_13=true → untouched while killed, posts once kill switch clears
      const wKill = await seedWorld();
      const killAssignment = await ltiAssignment(wKill);
      await postEvent(lessonEvent(wKill));
      process.env.AIVO_KILL_LTI_13 = "true";
      try {
        const whileKilled = await drain();
        expect(whileKilled.sent).toBe(0);
        expect(scoreCalls(wKill)).toHaveLength(0);
        expect((await attemptsFor(wKill.learnerId)).find((x: any) => x.assignmentId === killAssignment.id)).toMatchObject({
          status: "pending",
          attempts: 0,
        });
      } finally {
        delete process.env.AIVO_KILL_LTI_13;
      }
      await drain();
      expect(scoreCalls(wKill)).toHaveLength(1);
      expect((await attemptsFor(wKill.learnerId)).find((x: any) => x.assignmentId === killAssignment.id)).toMatchObject({
        status: "posted",
      });
    });

    it("enforces syncMode=classwork_submissions and write scopes on Google Classroom assignment creation and passback", async () => {
      await resetRunAttempts(runTenants);
      const w = await seedWorld();
      const r = randomUUID().slice(0, 8);
      const courseId = `gc-ro-${r}`;
      const { signJWT } = await import("@aivo/security");
      const teacherToken = await signJWT({ sub: w.teacherId, role: "TEACHER", tenantId: w.tenantId });

      // Read-only syncMode ("roster") refuses POST /api/lms/assignments with 409 sync_mode_read_only
      const roConn = await connection(w, "google_classroom", { syncMode: "roster" }, { accessToken: `gc-ro-tok-${r}` });
      await db.insert(S.lmsCourseLinks).values({
        tenantId: w.tenantId,
        provider: "google_classroom",
        issuer: "https://classroom.googleapis.com",
        externalCourseId: courseId,
        classroomId: w.classroomId,
        title: "Read Only Course",
      });
      const refusedMode = await app.inject({
        method: "POST",
        url: "/api/lms/assignments",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: {
          connectionId: roConn.id,
          externalCourseId: courseId,
          activityType: "tutor_unit",
          activityId: "fractions",
          title: "Blocked by roster mode",
          gradingMode: "graded",
        },
      });
      expect(refusedMode.statusCode).toBe(409);
      expect(refusedMode.json()).toEqual({ error: "sync_mode_read_only" });

      // Read-only granted scopes (no classroom.coursework.students) refuse assignment creation & queued passback
      const roScopeConn = await connection(
        w,
        "google_classroom",
        { syncMode: "classwork_submissions" },
        {
          accessToken: `gc-roscope-${r}`,
          scopes: [
            "https://www.googleapis.com/auth/classroom.courses.readonly",
            "https://www.googleapis.com/auth/classroom.student-submissions.students.readonly",
          ],
        },
      );
      responders.push((c) =>
        c.url === "http://tenant-svc.test/internal/lms/course-link" && c.body?.externalCourseId === courseId
          ? { status: 200, json: { classroomId: w.classroomId, created: false } }
          : undefined,
      );
      const refusedScope = await app.inject({
        method: "POST",
        url: "/api/lms/assignments",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: {
          connectionId: roScopeConn.id,
          externalCourseId: courseId,
          activityType: "tutor_unit",
          activityId: "fractions",
          title: "Blocked by read-only scope",
          gradingMode: "graded",
        },
      });
      expect(refusedScope.statusCode).toBe(409);
      expect(refusedScope.json()).toEqual({ error: "missing_write_scope" });

      const [existingRow] = await db
        .insert(S.lmsAssignments)
        .values({
          tenantId: w.tenantId,
          provider: "google_classroom",
          connectionId: roScopeConn.id,
          issuer: "https://classroom.googleapis.com",
          externalCourseId: courseId,
          externalAssignmentId: `cw-roscope-${r}`,
          classroomId: w.classroomId,
          activityType: "tutor_unit",
          activityId: "fractions",
          title: "Queued before scope downgrade",
          gradingMode: "graded",
        })
        .returning();
      await db.insert(S.lmsUserLinks).values({
        tenantId: w.tenantId,
        provider: "google_classroom",
        issuer: "https://classroom.googleapis.com",
        externalUserId: `g-ro-${r}`,
        aivoUserId: w.learnerUserId,
        aivoLearnerId: w.learnerId,
        aivoRole: "LEARNER",
        matchedBy: "roster",
      });
      await postEvent(lessonEvent(w));
      await drain();
      expect(calls.some((c) => c.url.includes(`cw-roscope-${r}`))).toBe(false);
      expect((await attemptsFor(w.learnerId)).find((x: any) => x.assignmentId === existingRow.id)).toMatchObject({
        status: "dead",
        lastError: "missing_write_scope",
      });
    });

    it("GET /api/lti/assignments/:assignmentId resolves bound activity for launched learner/teacher and rejects cross-tenant or revoked launches", async () => {
      const { eq } = await import("drizzle-orm");
      const { listCatalogActivities } = await import("../lti/activity-catalog.js");
      const sampleActivity = listCatalogActivities({ limit: 1 }).activities[0];
      const wA = await seedWorld();
      const wB = await seedWorld();
      const a = await ltiAssignment(wA, {
        activityType: sampleActivity.activityType,
        activityId: sampleActivity.activityId,
      });
      const { signJWT } = await import("@aivo/security");

      // Tenant A enabled via district_settings while Tenant B disabled when fleet flag is false
      await db.insert(S.districtSettings).values([
        { tenantId: wA.tenantId, featureOverrides: { lti13: true } },
        { tenantId: wB.tenantId, featureOverrides: { lti13: false } },
      ]);
      const bAssignment = await ltiAssignment(wB);

      process.env.AIVO_FEATURE_LTI_13 = "false";
      try {
        const learnerAToken = await signJWT({ sub: wA.learnerUserId, role: "LEARNER", tenantId: wA.tenantId });
        const teacherAToken = await signJWT({ sub: wA.teacherId, role: "TEACHER", tenantId: wA.tenantId });
        const learnerBToken = await signJWT({ sub: wB.learnerUserId, role: "LEARNER", tenantId: wB.tenantId });

        const okLearner = await app.inject({
          method: "GET",
          url: `/api/lti/assignments/${a.id}`,
          headers: { authorization: `Bearer ${learnerAToken}` },
        });
        expect(okLearner.statusCode).toBe(200);
        expect(okLearner.json()).toMatchObject({
          assignment: {
            id: a.id,
            tenantId: wA.tenantId,
            provider: "lti",
            activityType: sampleActivity.activityType,
            activityId: sampleActivity.activityId,
            resourceLinkBound: true,
            lineitemBound: true,
          },
          activity: {
            activityType: sampleActivity.activityType,
            activityId: sampleActivity.activityId,
          },
          viewerRole: "LEARNER",
          learnerId: wA.learnerId,
        });

        const okTeacher = await app.inject({
          method: "GET",
          url: `/api/lti/assignments/${a.id}`,
          headers: { authorization: `Bearer ${teacherAToken}` },
        });
        expect(okTeacher.statusCode).toBe(200);
        expect(okTeacher.json().viewerRole).toBe("TEACHER");

        // Cross-tenant learner B reading Tenant A assignment → 404
        const crossTenant = await app.inject({
          method: "GET",
          url: `/api/lti/assignments/${a.id}`,
          headers: { authorization: `Bearer ${learnerBToken}` },
        });
        expect(crossTenant.statusCode).toBe(404);

        // Tenant B own assignment while Tenant B lti13=false → 409 feature_disabled
        const disabledTenant = await app.inject({
          method: "GET",
          url: `/api/lti/assignments/${bAssignment.id}`,
          headers: { authorization: `Bearer ${learnerBToken}` },
        });
        expect(disabledTenant.statusCode).toBe(409);
        expect(disabledTenant.json()).toMatchObject({ error: "feature_disabled", feature: "lti13" });

        // Revoked deployment on Tenant A → 409 deployment_inactive
        await db.update(S.ltiDeployments).set({ label: "revoked" }).where(eq(S.ltiDeployments.id, wA.deploymentRowId));
        const revoked = await app.inject({
          method: "GET",
          url: `/api/lti/assignments/${a.id}`,
          headers: { authorization: `Bearer ${learnerAToken}` },
        });
        expect(revoked.statusCode).toBe(409);
        expect(revoked.json()).toMatchObject({ error: "deployment_inactive" });
      } finally {
        process.env.AIVO_FEATURE_LTI_13 = "true";
      }
    });
  });
});
