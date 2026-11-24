/**
 * today-resume/v1 through the real Today route on REAL PostgreSQL.
 *
 * `GET /api/learn/plan/today` composes the learner's plan from the web
 * journal's own tables (plans, immutable task occurrences, the local lesson
 * sessions) and, only for a request that asks, joins the learner's resume
 * source onto it. Gated on `pgSuiteDatabaseUrl()` (skips on PGlite-only runs;
 * FAILS without a database under `AIVO_REQUIRE_DB_CERTIFICATION=1`).
 *
 * The source itself is learning-svc's (its own Postgres suite:
 * services/learning-svc/tests/today-resume-routes.test.ts). Here the reader
 * is replaced by the source a given session would be answered with, so each
 * case pins what the COMPOSER does with it:
 *   in-progress draft .......... resume lands on the task that names the session
 *   older clients .............. nothing changes unless the request opts in
 *   child switching ............ another learner's source is never shown
 *   duplicate resume ........... one session, one task, the same on every read
 *   an empty day / a rest day .. the day keeps its state
 *   a withdrawn assignment ..... its task and its preview are gone together
 *   a changed content version .. carried as the signal; another version is not resumed
 *   no reward receipt .......... rewards only from the task's own confirmed grant
 */
import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  RecognitionGrantSchema,
  TODAY_RESUME_SOURCE_VERSION,
  TodayTasksV2Schema,
  TodayTasksVMSchema,
  type TodayResume,
  type TodayResumeSource,
  type TodayTaskV2,
  type TodayTasksV2VM,
} from "@aivo/tutor-surface-protocol";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import * as s from "../db/schema";

const cookieMock = vi.hoisted(() => ({ value: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (key: string) => (key === "aivo_session" && cookieMock.value ? { value: cookieMock.value } : undefined) }),
  headers: async () => ({ get: () => null }),
}));

const dbMock = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("../db/client", async (original) => {
  const real = await original<typeof import("../db/client")>();
  return { ...real, getDb: async () => dbMock.db as Db };
});

const dayContextMock = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../services/adaptive-plan/dayContext", () => ({
  readDayContext: async () => dayContextMock.value,
}));

/** What the resume reader answers for the current session, and how often it was asked. */
const sourceMock = vi.hoisted(() => ({ value: null as unknown, reads: 0 }));
vi.mock("../services/adaptive-plan/todayResume", async (original) => {
  const real = await original<typeof import("../services/adaptive-plan/todayResume")>();
  return {
    ...real,
    readTodayResumeSource: async () => {
      sourceMock.reads += 1;
      return sourceMock.value;
    },
  };
});

// Discovery is settled for these learners; the cases are about active days.
vi.mock("../services/adaptive-plan/discoveryReadiness", async (original) => {
  const readiness = await original<typeof import("../services/adaptive-plan/discoveryReadiness")>();
  return {
    ...readiness,
    resolveDiscoveryForToday: async (...args: Parameters<typeof readiness.resolveDiscoveryForToday>) => ({
      ...(await readiness.resolveDiscoveryForToday(...args)),
      activeLearningPermitted: true,
    }),
  };
});

const URL_ = pgSuiteDatabaseUrl();
const STAMP = `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;

describe.skipIf(!URL_)("today-resume/v1 on the Today route (real Postgres)", () => {
  let db: Db;
  let tenantId: string;
  let close: () => Promise<void> = async () => undefined;
  let seq = 0;

  async function seedLearner(): Promise<string> {
    seq += 1;
    const learnerId = `learner-resume-pg-${STAMP}-${seq}`;
    await db.insert(s.learners).values({ id: learnerId, tenantId, firstName: "Avery", lastName: `Resume${seq}`, grade: "3", guardianIds: [`parent-${STAMP}`] });
    return learnerId;
  }

  async function signInAs(learnerId: string): Promise<void> {
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    cookieMock.value = await sealSession({ userId: learnerId, tenantId, role: "learner" });
  }

  /** An in-progress lesson session in the web journal: it becomes Today's `resume` task. */
  async function seedOpenSession(learnerId: string): Promise<string> {
    const sessionId = `sess-local-${randomUUID()}`;
    await db.insert(s.webLessonShellSessions).values({
      id: sessionId,
      tenantId,
      learnerId,
      tutorSlug: "nova",
      subject: "Mathematics",
      mode: "lesson",
      status: "in_progress",
      startedAt: new Date(Date.now() - 20 * 60_000),
      sessionData: {
        lesson: {
          title: "Temperature graphs",
          objective: "Read a bar graph",
          why: "Graphs show change at a glance",
          already: [],
          byEnd: "You can compare days on a graph",
          skillCode: "ccss-math.3.MD.B.3",
          steps: [
            { id: "w1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
            { id: "g2", stage: "practice", kind: "mcq", prompt: "Which day was warmer than 16 degrees?", choices: [{ t: "Tuesday", correct: true }, { t: "Monday" }], hints: [] },
            { id: "r3", stage: "reflect", kind: "reflect", prompt: "What did you notice?", hints: [] },
          ],
          nextUp: "Line plots",
          homeworkTie: null,
        },
        state: { stepIndex: 1, outcomes: [], completedAt: null, activeMs: 60_000, startedAt: new Date(Date.now() - 20 * 60_000).toISOString() },
      },
    });
    return sessionId;
  }

  const assignment = (id: string, version = 1) => ({
    id, assignmentId: id, version, title: `Assignment ${id}`, subject: "math",
    objectiveSnapshot: { objectiveId: "3.MD.B.3" }, dueAt: null, minutes: 10, required: true,
  });

  function setDayContext(learnerId: string, over: Record<string, unknown> = {}): void {
    dayContextMock.value = {
      version: "learner-day-context/v1",
      learnerId,
      timezone: "UTC",
      timezoneSource: "family",
      availableMinutes: 60,
      restDays: [],
      offlineDays: [],
      truncated: false,
      assignments: [],
      completed: [],
      projectWork: [],
      ...over,
    };
  }

  const resume = (sessionId: string, over: Partial<TodayResume> = {}): TodayResume => ({
    contractVersion: "today-resume/v1",
    sessionId,
    stepId: "g2",
    workRevision: 2,
    artifactSummary: "Saved work: 1 typed line and 1 item placed.",
    artifactParts: [{ kind: "typed_step", count: 1 }, { kind: "placement", count: 1 }],
    outstandingQuestion: "Which day was warmer than 16 degrees?",
    helpUsed: false,
    savedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    confirmed: true,
    contentChanged: false,
    ...over,
  });

  type SourceSession = TodayResumeSource["sessions"][number];
  const sessionEntry = (sessionId: string, over: Partial<SourceSession> = {}): SourceSession => ({
    sessionId, tutorId: "nova", taskOccurrenceId: null, assignmentId: null, assignmentVersion: null, resume: resume(sessionId), ...over,
  });
  const sourceFor = (learnerId: string, sessions: SourceSession[] = [], rewards: TodayResumeSource["rewards"][number][] = []): TodayResumeSource => ({
    version: TODAY_RESUME_SOURCE_VERSION, learnerId, asOf: new Date().toISOString(), sessions, rewards,
  });

  async function readToday(opts: { query?: string; headers?: Record<string, string> } = {}) {
    const { GET } = await import("../../app/api/learn/plan/today/route");
    const response = await GET(new Request(`http://localhost/api/learn/plan/today${opts.query ?? ""}`, { headers: opts.headers ?? {} }));
    const body = (await response.json()) as { status: string; data?: { data: Record<string, any> } };
    expect(response.status, JSON.stringify(body).slice(0, 400)).toBe(200);
    const data = body.data!.data;
    return {
      response,
      data,
      v2: TodayTasksV2Schema.parse(data.todayTasksV2),
      v1: TodayTasksVMSchema.parse(data.todayTasksV1),
      negotiated: data.todayTasks as Record<string, any>,
    };
  }

  const tasksOf = (vm: TodayTasksV2VM): TodayTaskV2[] => [...(vm.primary ? [vm.primary] : []), ...vm.additional];
  const targetOf = (vm: TodayTasksV2VM, id: string) => tasksOf(vm).find((task) => task.id === id)?.target as ({ kind: string; resume?: TodayResume; rewards?: unknown } | undefined);
  const carrying = (vm: TodayTasksV2VM, field: "resume" | "rewards") => tasksOf(vm).filter((task) => field in task.target).map((task) => task.id);
  const shapeOf = (vm: TodayTasksV2VM) => tasksOf(vm).map((task) => ({ id: task.id, occurrenceId: task.occurrenceId, state: task.state, kind: task.target.kind, category: task.category }));

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(URL_!, { max: 6, onnotice: () => undefined });
    close = () => client.end({ timeout: 5 });
    db = drizzle(client, { schema: s }) as unknown as Db;
    await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    dbMock.db = db;
    const { DEFAULT_TENANT_ID } = await import("../core/rbac");
    tenantId = DEFAULT_TENANT_ID;
  }, 180_000);

  afterAll(async () => {
    dayContextMock.value = null;
    sourceMock.value = null;
    cookieMock.value = "";
    await close();
  });

  beforeEach(() => {
    sourceMock.value = null;
    sourceMock.reads = 0;
    dayContextMock.value = null;
  });

  it("in-progress draft and older clients: nothing changes unless the request opts in; then the resume lands on the task that names the session", async () => {
    const learnerId = await seedLearner();
    await signInAs(learnerId);
    const localSession = await seedOpenSession(learnerId);
    setDayContext(learnerId, { assignments: [assignment(`assign-a-${STAMP}`)] });
    const serviceSession = randomUUID();
    const resumeTaskId = `resume:${localSession}`;
    const assignmentTaskId = `assign-a-${STAMP}`;
    sourceMock.value = sourceFor(learnerId, [
      sessionEntry(localSession),
      sessionEntry(serviceSession, { assignmentId: assignmentTaskId, assignmentVersion: 1, resume: resume(serviceSession, { stepId: "n4~rt1", workRevision: 5, helpUsed: true }) }),
    ]);

    // A client built before the field: the source is not even read.
    const plain = await readToday();
    expect(sourceMock.reads).toBe(0);
    expect(plain.v2.dayStatus).toBe("active");
    expect(tasksOf(plain.v2).map((task) => task.id)).toEqual(expect.arrayContaining([resumeTaskId, assignmentTaskId]));
    expect(carrying(plain.v2, "resume")).toEqual([]);
    for (const wire of [plain.data.todayTasks, plain.data.todayTasksV1, plain.data.todayTasksV2, plain.data.items]) {
      expect(JSON.stringify(wire)).not.toContain('"resume":{');
      expect(JSON.stringify(wire)).not.toContain("artifactSummary");
    }
    const v2Only = await readToday({ query: "?schemaVersion=2" });
    expect(sourceMock.reads).toBe(0);
    expect(carrying(TodayTasksV2Schema.parse(v2Only.negotiated), "resume")).toEqual([]);

    // A client that asks.
    const asked = await readToday({ query: "?resume=1" });
    expect(sourceMock.reads).toBe(1);
    expect(asked.response.headers.get("cache-control")).toContain("no-store");
    expect(asked.response.headers.get("vary")).toContain("x-aivo-today-resume");
    expect(targetOf(asked.v2, resumeTaskId)).toMatchObject({ kind: "resume", sessionId: localSession, resume: resume(localSession, { savedAt: expect.any(String) as never }) });
    expect(targetOf(asked.v2, assignmentTaskId)).toMatchObject({ kind: "assignment", resume: { sessionId: serviceSession, stepId: "n4~rt1", workRevision: 5, helpUsed: true, confirmed: true, contentChanged: false } });
    expect(carrying(asked.v2, "resume").sort()).toEqual([assignmentTaskId, resumeTaskId].sort());
    // The plan itself is the same plan: same tasks, occurrences and states.
    expect(shapeOf(asked.v2)).toEqual(shapeOf(plain.v2));
    expect(asked.v2.totals).toEqual(plain.v2.totals);
    // The v1 projection and the legacy plan cards stay as every earlier build parses them.
    expect(JSON.stringify(asked.data.todayTasksV1)).not.toContain("artifactSummary");
    expect(JSON.stringify(asked.data.todayTasks)).not.toContain("artifactSummary");
    expect(JSON.stringify(asked.data.items)).not.toContain("artifactSummary");

    // The header opt-in, with the v2 alias negotiated too.
    const byHeader = await readToday({ query: "?schemaVersion=2", headers: { "x-aivo-today-resume": "1" } });
    expect(carrying(TodayTasksV2Schema.parse(byHeader.negotiated), "resume").sort()).toEqual([assignmentTaskId, resumeTaskId].sort());
    expect(carrying(byHeader.v2, "resume").sort()).toEqual([assignmentTaskId, resumeTaskId].sort());
  });

  it("child switching: a source that names another learner is never shown, whichever way the account switches", async () => {
    const first = await seedLearner();
    const second = await seedLearner();
    const firstSession = await seedOpenSession(first);
    const secondSession = await seedOpenSession(second);
    const firstSource = sourceFor(first, [sessionEntry(firstSession, { resume: resume(firstSession, { workRevision: 4 }) })]);
    const secondSource = sourceFor(second, [sessionEntry(secondSession, { resume: resume(secondSession, { workRevision: 9 }) })]);

    await signInAs(first);
    setDayContext(first);
    sourceMock.value = firstSource;
    const asFirst = await readToday({ query: "?resume=1" });
    expect(targetOf(asFirst.v2, `resume:${firstSession}`)?.resume?.workRevision).toBe(4);
    expect(JSON.stringify(asFirst.data)).not.toContain(secondSession);

    // The account switches to the second child while the first child's
    // source is still what an upstream (or a stale read) answers with.
    await signInAs(second);
    setDayContext(second);
    const stale = await readToday({ query: "?resume=1" });
    expect(carrying(stale.v2, "resume")).toEqual([]);
    expect(JSON.stringify(stale.data)).not.toContain(firstSession);
    expect(tasksOf(stale.v2).map((task) => task.id)).toContain(`resume:${secondSession}`);
    // A source forged to carry the first child's session under the second child's id still lands nowhere.
    sourceMock.value = sourceFor(second, [sessionEntry(firstSession, { resume: resume(firstSession, { workRevision: 4 }) })]);
    const forged = await readToday({ query: "?resume=1" });
    expect(carrying(forged.v2, "resume")).toEqual([]);

    // The second child's own source.
    sourceMock.value = secondSource;
    const asSecond = await readToday({ query: "?resume=1" });
    expect(carrying(asSecond.v2, "resume")).toEqual([`resume:${secondSession}`]);
    expect(targetOf(asSecond.v2, `resume:${secondSession}`)?.resume?.workRevision).toBe(9);

    // And back to the first child with the second child's source in hand.
    await signInAs(first);
    setDayContext(first);
    const back = await readToday({ query: "?resume=1" });
    expect(carrying(back.v2, "resume")).toEqual([]);
    expect(JSON.stringify(back.data)).not.toContain(secondSession);
  });

  it("duplicate resume: one session is described on one task, and every read says the same", async () => {
    const learnerId = await seedLearner();
    await signInAs(learnerId);
    const localSession = await seedOpenSession(learnerId);
    const assignmentId = `assign-d-${STAMP}`;
    setDayContext(learnerId, { assignments: [assignment(assignmentId)] });
    // The same session is named by its own resume task AND claims the assignment.
    sourceMock.value = sourceFor(learnerId, [sessionEntry(localSession, { assignmentId, assignmentVersion: 1 })]);
    const once = await readToday({ query: "?resume=1" });
    const twice = await readToday({ query: "?resume=1" });
    const holders = (vm: TodayTasksV2VM) => tasksOf(vm).filter((task) => (task.target as { resume?: TodayResume }).resume?.sessionId === localSession).map((task) => task.id);
    expect(holders(once.v2)).toHaveLength(1);
    expect(holders(twice.v2)).toEqual(holders(once.v2));
    expect(targetOf(twice.v2, holders(twice.v2)[0]!)?.resume).toEqual(targetOf(once.v2, holders(once.v2)[0]!)?.resume);
    expect(shapeOf(twice.v2)).toEqual(shapeOf(once.v2));

    // Two sessions that both claim the assignment: neither is presented as its saved work.
    sourceMock.value = sourceFor(learnerId, [
      sessionEntry(randomUUID(), { assignmentId, assignmentVersion: 1 }),
      sessionEntry(randomUUID(), { assignmentId, assignmentVersion: 1 }),
    ]);
    const ambiguous = await readToday({ query: "?resume=1" });
    expect("resume" in targetOf(ambiguous.v2, assignmentId)!).toBe(false);
    // No plan row or occurrence was written twice by reading.
    const plans = await db.select().from(s.webAdaptiveDailyPlans).where(eq(s.webAdaptiveDailyPlans.learnerId, learnerId));
    expect(plans).toHaveLength(1);
  });

  it("an empty day and a rest day keep their state", async () => {
    // Empty: no assignment and no open session. A source that lists a session has nowhere to land.
    const empty = await seedLearner();
    await signInAs(empty);
    setDayContext(empty);
    sourceMock.value = sourceFor(empty, [sessionEntry(randomUUID())]);
    const plain = await readToday();
    const asked = await readToday({ query: "?resume=1" });
    expect(carrying(asked.v2, "resume")).toEqual([]);
    expect(shapeOf(asked.v2)).toEqual(shapeOf(plain.v2));
    expect(asked.v2.dayStatus).toBe(plain.v2.dayStatus);
    expect(asked.v2.primary?.id ?? null).toBe(plain.v2.primary?.id ?? null);
    expect("resume" in (targetOf(asked.v2, "reset:calm") ?? {})).toBe(false);

    // A family rest day with a lesson left open from yesterday.
    const resting = await seedLearner();
    await signInAs(resting);
    const openSession = await seedOpenSession(resting);
    setDayContext(resting, { restDays: [new Date().toISOString().slice(0, 10)] });
    sourceMock.value = sourceFor(resting, [sessionEntry(openSession)]);
    const rest = await readToday({ query: "?resume=1" });
    expect(rest.v2.dayStatus).toBe("rest_day");
    expect(rest.v2.restDayReason).toBe("family_rest_day");
    expect(rest.v2.primary).toBeNull();
    expect(carrying(rest.v2, "resume")).toEqual([]);
    // The same learner on an ordinary day is told about the open work.
    setDayContext(resting);
    const ordinary = await readToday({ query: "?resume=1" });
    expect(ordinary.v2.dayStatus).toBe("active");
    expect(carrying(ordinary.v2, "resume")).toEqual([`resume:${openSession}`]);
  });

  it("a withdrawn assignment: its task and its preview are gone together, even if a source still lists the session", async () => {
    const learnerId = await seedLearner();
    await signInAs(learnerId);
    const assignmentId = `assign-w-${STAMP}`;
    const session = randomUUID();
    const source = sourceFor(learnerId, [sessionEntry(session, { assignmentId, assignmentVersion: 1 })]);
    setDayContext(learnerId, { assignments: [assignment(assignmentId)] });
    sourceMock.value = source;
    const live = await readToday({ query: "?resume=1" });
    expect(targetOf(live.v2, assignmentId)?.resume?.sessionId).toBe(session);

    // The teacher withdraws it: the day context no longer lists it.
    setDayContext(learnerId);
    const withdrawn = await readToday({ query: "?resume=1" });
    expect(tasksOf(withdrawn.v2).map((task) => task.id)).not.toContain(assignmentId);
    expect(carrying(withdrawn.v2, "resume")).toEqual([]);
    expect(JSON.stringify(withdrawn.data.todayTasksV2)).not.toContain(session);
    // And with the source answering as learning-svc does once it is withdrawn (no session).
    sourceMock.value = sourceFor(learnerId);
    expect(carrying((await readToday({ query: "?resume=1" })).v2, "resume")).toEqual([]);
  });

  it("a changed content version is carried as the signal; a session started under another assignment version is not resumed", async () => {
    const learnerId = await seedLearner();
    await signInAs(learnerId);
    const assignmentId = `assign-c-${STAMP}`;
    const session = randomUUID();
    setDayContext(learnerId, { assignments: [assignment(assignmentId, 2)] });

    // Saved under version 1; Today now serves version 2.
    sourceMock.value = sourceFor(learnerId, [sessionEntry(session, { assignmentId, assignmentVersion: 1 })]);
    const moved = await readToday({ query: "?resume=1" });
    expect(targetOf(moved.v2, assignmentId)).toMatchObject({ kind: "assignment", assignmentVersion: 2 });
    expect("resume" in targetOf(moved.v2, assignmentId)!).toBe(false);

    // Same version, and the step's content changed since the save.
    sourceMock.value = sourceFor(learnerId, [sessionEntry(session, { assignmentId, assignmentVersion: 2, resume: resume(session, { contentChanged: true }) })]);
    const changed = await readToday({ query: "?resume=1" });
    expect(targetOf(changed.v2, assignmentId)?.resume).toMatchObject({ sessionId: session, workRevision: 2, contentChanged: true });
  });

  it("no reward receipt: a completed task carries rewards only from its own confirmed grant; an unreadable source changes nothing", async () => {
    const learnerId = await seedLearner();
    await signInAs(learnerId);
    const assignmentId = `assign-r-${STAMP}`;
    setDayContext(learnerId, { assignments: [assignment(assignmentId)] });
    const before = await readToday();
    const occurrenceId = tasksOf(before.v2).find((task) => task.id === assignmentId)!.occurrenceId;
    const sessionId = randomUUID();
    const completionId = randomUUID();
    await db
      .update(s.webAdaptiveTaskOccurrences)
      .set({ state: "completed", launchedSessionId: sessionId, completionId, completedAt: new Date() })
      .where(eq(s.webAdaptiveTaskOccurrences.id, occurrenceId));
    const grant = RecognitionGrantSchema.parse({ completionId, grantedAt: new Date().toISOString(), effortStars: 2, xpAwarded: 15, earnedCardIds: [], avatarUnlockIds: [] });

    // Completed, and no grant has landed.
    sourceMock.value = sourceFor(learnerId);
    const pending = await readToday({ query: "?resume=1" });
    const done = tasksOf(pending.v2).find((task) => task.id === assignmentId)!;
    expect(done).toMatchObject({ state: "completed", completionId, sessionId });
    expect(carrying(pending.v2, "rewards")).toEqual([]);

    // A grant for some other completion is not this task's reward.
    const otherCompletion = randomUUID();
    sourceMock.value = sourceFor(learnerId, [], [{ sessionId, completionId: otherCompletion, grant: { ...grant, completionId: otherCompletion } }]);
    expect(carrying((await readToday({ query: "?resume=1" })).v2, "rewards")).toEqual([]);

    // The confirmed grant of this completion.
    sourceMock.value = sourceFor(learnerId, [], [{ sessionId, completionId, grant }]);
    const granted = await readToday({ query: "?resume=1" });
    expect(carrying(granted.v2, "rewards")).toEqual([assignmentId]);
    expect(targetOf(granted.v2, assignmentId)?.rewards).toEqual(grant);
    expect(JSON.stringify(granted.data.todayTasksV1)).not.toContain("effortStars");
    // Not without the opt-in.
    expect(carrying((await readToday()).v2, "rewards")).toEqual([]);

    // The source is unavailable, or is not the contract: the same Today, no rewards, still 200.
    for (const bad of [null, { nope: true }, { ...sourceFor(learnerId, [], [{ sessionId, completionId, grant }]), version: "today-resume-source/v0" }]) {
      sourceMock.value = bad;
      const closed = await readToday({ query: "?resume=1" });
      expect(carrying(closed.v2, "rewards")).toEqual([]);
      expect(carrying(closed.v2, "resume")).toEqual([]);
      expect(shapeOf(closed.v2)).toEqual(shapeOf(granted.v2));
    }
  });
});
