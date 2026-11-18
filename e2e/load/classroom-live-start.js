/**
 * E3 Classroom Live — Class-Start Concurrency Load Benchmark (A23).
 *
 * Supports two execution modes from the same file:
 *   1. k6 load test (`k6 run e2e/load/classroom-live-start.js`):
 *      - Exports `options` and `default` VU function against `BASE_URL`,
 *        `SESSION_ID`, and `LEARNER_TOKENS_JSON` (array of 30 learner JWTs).
 *   2. Node HTTP harness (`DATABASE_URL=... node e2e/load/classroom-live-start.js`):
 *      - Boots a real `learning-svc` Fastify HTTP server on localhost against
 *        PostgreSQL (`DATABASE_URL`), provisions a synthetic school + classroom +
 *        assignment + 30 enrolled learners, starts a live classroom session as
 *        the teacher, and fires 30 simultaneous learner join + `/me` state +
 *        teacher `/signals` HTTP requests concurrently.
 *      - Asserts:
 *          * 0 HTTP 5xx responses
 *          * 30/30 learners joined with lessonEntry returned
 *          * Join p95 <= 1500ms and `/me` p95 <= 1000ms
 *      - Emits structured JSON metrics to stdout for release evidence.
 */

export const CLASSROOM_SIZE = Number((typeof __ENV !== "undefined" && __ENV.CLASSROOM_SIZE) || process.env.CLASSROOM_SIZE || 30);

export const options = {
  scenarios: {
    class_start_burst: {
      executor: "per-vu-iterations",
      vus: CLASSROOM_SIZE,
      iterations: 1,
      maxDuration: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate==0"],
    "http_req_duration{step:join}": ["p(95)<1500"],
    "http_req_duration{step:me}": ["p(95)<1000"],
  },
};

// k6 entrypoint (resolved dynamically only when running inside the k6 runtime)
export default async function k6Scenario() {
  const k6Http = await import("k6/http");
  const { check } = await import("k6");
  const env = typeof __ENV !== "undefined" ? __ENV : {};
  const baseUrl = String(env.BASE_URL || "http://127.0.0.1:4003").replace(/\/$/, "");
  const sessionId = String(env.SESSION_ID || "");
  const tokens = JSON.parse(String(env.LEARNER_TOKENS_JSON || "[]"));
  const vuIndex = ((typeof __VU !== "undefined" ? __VU : 1) - 1) % Math.max(1, tokens.length);
  const token = tokens[vuIndex] || env.AUTH_TOKEN || "";
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  const joinRes = k6Http.default.post(
    `${baseUrl}/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/join`,
    "{}",
    { headers, tags: { step: "join" } },
  );
  check(joinRes, {
    "join status is 200": (r) => r.status === 200,
    "join no 5xx": (r) => r.status < 500,
  });

  const meRes = k6Http.default.get(
    `${baseUrl}/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/me`,
    { headers, tags: { step: "me" } },
  );
  check(meRes, {
    "me status is 200": (r) => r.status === 200,
    "me no 5xx": (r) => r.status < 500,
  });
}

function percentile(sortedMs, p) {
  if (sortedMs.length === 0) return 0;
  const idx = Math.min(sortedMs.length - 1, Math.max(0, Math.ceil((p / 100) * sortedMs.length) - 1));
  return Number(sortedMs[idx].toFixed(2));
}

function summarizeLatencies(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, n) => acc + n, 0);
  return {
    count: sorted.length,
    minMs: sorted.length ? Number(sorted[0].toFixed(2)) : 0,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
    meanMs: sorted.length ? Number((sum / sorted.length).toFixed(2)) : 0,
  };
}

export async function runNodeClassroomStartBenchmark({
  classroomSize = CLASSROOM_SIZE,
  joinP95SloMs = 1500,
  meP95SloMs = 1000,
} = {}) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run the Node classroom-live-start benchmark");
  }
  process.env.NODE_ENV = process.env.NODE_ENV || "test";
  process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "true";

  const { createRequire } = await import("node:module");
  const path = await import("node:path");
  const { pathToFileURL, fileURLToPath } = await import("node:url");
  const here = path.dirname(fileURLToPath(import.meta.url));
  const svcRoot = path.resolve(here, "../../services/learning-svc");
  const svcRequire = createRequire(path.join(svcRoot, "package.json"));

  // Register tsx loader if TypeScript sources are imported directly under plain node
  try {
    const tsxApi = svcRequire("tsx/esm/api");
    if (tsxApi?.register) tsxApi.register();
  } catch {
    // Already running under tsx or compiled environment
  }

  const Fastify = svcRequire("fastify");
  const security = await import(pathToFileURL(svcRequire.resolve("@aivo/security")).href);
  const schema = await import(pathToFileURL(svcRequire.resolve("@aivo/db")).href);
  await security.initKeys();
  const sign = (claims) => security.signJWT(claims, "30m");

  const provisioned = await schema.provisionTestDatabase(databaseUrl);
  const { db, teardown } = provisioned;

  const { registerAuthHook } = await import(pathToFileURL(path.join(svcRoot, "src/lib/tenant.ts")).href);
  const { registerAssignmentRoutes } = await import(pathToFileURL(path.join(svcRoot, "src/routes/assignments.ts")).href);
  const { registerClassroomLiveRoutes } = await import(pathToFileURL(path.join(svcRoot, "src/routes/classroom-live.ts")).href);

  const app = Fastify({ logger: false });
  registerAuthHook(app);
  registerAssignmentRoutes(app, db);
  registerClassroomLiveRoutes(app, db);
  const baseUrl = await app.listen({ port: 0, host: "127.0.0.1" });

  try {
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    const { tenants, schools, users, learners, classrooms, classroomEnrollments } = schema;
    const [tenant] = await db.insert(tenants).values({ name: `load-e3-${stamp}`, type: "B2B_SCHOOL" }).returning();
    const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `Load School ${stamp}` }).returning();

    const [teacherUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "Lead Teacher", email: `teacher-${stamp}@load.local`, role: "TEACHER" })
      .returning();
    const teacherToken = await sign({ sub: teacherUser.id, tenantId: tenant.id, role: "TEACHER" });

    const [parentUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "Parent", email: `parent-${stamp}@load.local`, role: "PARENT" })
      .returning();

    const [classroom] = await db
      .insert(classrooms)
      .values({
        tenantId: tenant.id,
        schoolId: school.id,
        name: "Science 6A Live Burst",
        subject: "science",
        teacherId: teacherUser.id,
      })
      .returning();

    const enrolledLearners = [];
    for (let i = 0; i < classroomSize; i++) {
      const [u] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: `Learner ${i + 1}`,
          email: `learner-${i + 1}-${stamp}@load.local`,
          role: "LEARNER",
        })
        .returning();
      const [l] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: u.id,
          parentId: parentUser.id,
          name: `Learner ${i + 1}`,
          gradeLevel: "6",
        })
        .returning();
      await db.insert(classroomEnrollments).values({
        classroomId: classroom.id,
        learnerId: l.id,
      });
      const token = await sign({ sub: u.id, tenantId: tenant.id, role: "LEARNER" });
      enrolledLearners.push({ learnerId: l.id, userId: u.id, token });
    }

    // Create assignment for all 30 roster learners
    const createAssignmentRes = await fetch(`${baseUrl}/api/learning/assignments`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${teacherToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        classroomId: classroom.id,
        title: "Ecosystems Class Start",
        subject: "science",
        learnerIds: enrolledLearners.map((l) => l.learnerId),
        objectiveSnapshot: { skillCode: "SCI.6.ECO.1", unitTitle: "Ecosystems" },
      }),
    });
    if (createAssignmentRes.status !== 201 && createAssignmentRes.status !== 200) {
      throw new Error(`Failed to create assignment: HTTP ${createAssignmentRes.status} ${await createAssignmentRes.text()}`);
    }
    const assignmentBody = await createAssignmentRes.json();
    const assignmentId = assignmentBody.id ?? assignmentBody.assignment?.id;

    // Teacher starts live classroom session
    const startT0 = performance.now();
    const startSessionRes = await fetch(
      `${baseUrl}/api/learning/classes/${encodeURIComponent(classroom.id)}/live-sessions`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${teacherToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          clientRequestId: `start-${stamp}`,
          assignmentId,
        }),
      },
    );
    const startMs = Number((performance.now() - startT0).toFixed(2));
    if (startSessionRes.status !== 201 && startSessionRes.status !== 200) {
      throw new Error(`Failed to start classroom live session: HTTP ${startSessionRes.status} ${await startSessionRes.text()}`);
    }
    const liveSession = await startSessionRes.json();
    const sessionId = liveSession.sessionId;

    // Fire 30 simultaneous learner joins + /me reads concurrently
    const burstWallStart = performance.now();
    const results = await Promise.all(
      enrolledLearners.map(async (learner) => {
        const headers = {
          authorization: `Bearer ${learner.token}`,
          "content-type": "application/json",
        };
        const joinT0 = performance.now();
        const joinRes = await fetch(
          `${baseUrl}/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/join`,
          { method: "POST", headers, body: "{}" },
        );
        const joinMs = performance.now() - joinT0;
        const joinJson = await joinRes.json().catch(() => null);

        const meT0 = performance.now();
        const meRes = await fetch(
          `${baseUrl}/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/me`,
          { method: "GET", headers },
        );
        const meMs = performance.now() - meT0;
        const meJson = await meRes.json().catch(() => null);

        return {
          learnerId: learner.learnerId,
          joinStatus: joinRes.status,
          joinMs,
          hasLessonEntry: Boolean(joinJson?.lessonEntry?.body?.assignmentId),
          meStatus: meRes.status,
          meMs,
          effectiveState: meJson?.effectiveState ?? null,
        };
      }),
    );
    const burstWallMs = Number((performance.now() - burstWallStart).toFixed(2));

    // Teacher reads live signals across all 30 joined learners
    const sigT0 = performance.now();
    const signalsRes = await fetch(
      `${baseUrl}/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/signals`,
      { headers: { authorization: `Bearer ${teacherToken}` } },
    );
    const signalsMs = Number((performance.now() - sigT0).toFixed(2));
    const signalsJson = await signalsRes.json();

    const server5xx = results.filter((r) => r.joinStatus >= 500 || r.meStatus >= 500).length + (signalsRes.status >= 500 ? 1 : 0);
    const joinedOk = results.filter((r) => r.joinStatus === 200 && r.hasLessonEntry).length;
    const meOk = results.filter((r) => r.meStatus === 200 && r.effectiveState === "working").length;
    const signalsJoined = Array.isArray(signalsJson?.learners)
      ? signalsJson.learners.filter((l) => l.joinStatus === "joined").length
      : 0;

    const joinSummary = summarizeLatencies(results.map((r) => r.joinMs));
    const meSummary = summarizeLatencies(results.map((r) => r.meMs));

    const summary = {
      benchmark: "classroom-live-start",
      classroomSize,
      startSessionMs: startMs,
      concurrentBurstWallMs: burstWallMs,
      teacherSignalsMs: signalsMs,
      http5xxCount: server5xx,
      joinedCount: joinedOk,
      meWorkingCount: meOk,
      teacherSignalsJoinedCount: signalsJoined,
      joinLatency: joinSummary,
      meLatency: meSummary,
      slo: {
        zero5xx: server5xx === 0,
        allJoined: joinedOk === classroomSize && signalsJoined === classroomSize,
        joinP95WithinSlo: joinSummary.p95Ms <= joinP95SloMs,
        meP95WithinSlo: meSummary.p95Ms <= meP95SloMs,
      },
    };

    console.log(JSON.stringify(summary, null, 2));

    if (
      !summary.slo.zero5xx ||
      !summary.slo.allJoined ||
      !summary.slo.joinP95WithinSlo ||
      !summary.slo.meP95WithinSlo
    ) {
      throw new Error(`Classroom live class-start SLO check failed: ${JSON.stringify(summary.slo)}`);
    }
    return summary;
  } finally {
    await app.close();
    await teardown?.();
  }
}

const isNodeMain =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());

if (isNodeMain && typeof __ENV === "undefined") {
  runNodeClassroomStartBenchmark().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
