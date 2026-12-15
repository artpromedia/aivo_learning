/**
 * /api/admin-svc/platform/system-health — per-source degradation.
 *
 * The platform home renders this read straight after login, so a single
 * broken table (missing migration, revoked grant) must degrade that signal
 * with a named issue instead of 500ing the landing page. Only a total DB
 * failure stays an error (503 with the underlying cause).
 *
 * The stub-db tests run everywhere; the last test exercises the real schema
 * and is skipped without DATABASE_URL (mirrors the other admin-svc suites).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP_DB = !process.env.DATABASE_URL;

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");

  const app = Fastify();
  registerPlatformRoutes(app, db);
  await app.ready();

  const token = await signJWT({
    sub: "platform-admin-test",
    role: "PLATFORM_ADMIN",
    email: "platform-admin@aivo.dev",
  } as any);
  return { app, auth: `Bearer ${token}` };
}

/**
 * Minimal drizzle-shaped stub: every `select()` starts a chain whose
 * `from/where/groupBy` return the chain and whose `await` resolves
 * `rowsFor(table)` — or rejects when `rowsFor` throws.
 */
function stubDb(rowsFor: (table: unknown) => unknown[]) {
  return {
    select() {
      let table: unknown;
      const chain: any = {
        from(t: unknown) {
          table = t;
          return chain;
        },
        where: () => chain,
        groupBy: () => chain,
        then(onFulfilled: any, onRejected: any) {
          return Promise.resolve()
            .then(() => rowsFor(table))
            .then(onFulfilled, onRejected);
        },
      };
      return chain;
    },
  };
}

function missingRelation(name: string): Error {
  // Shape of a DrizzleQueryError: SQL text in `message`, pg error in `cause`.
  return Object.assign(new Error(`Failed query: select count(*) from "${name}"`), {
    cause: new Error(`relation "${name}" does not exist`),
  });
}

test("system-health requires a bearer token", async () => {
  const { app } = await bootstrap(stubDb(() => []));
  const res = await app.inject({ method: "GET", url: "/api/admin-svc/platform/system-health" });
  assert.equal(res.statusCode, 401);
  await app.close();
});

test("one failing source degrades that signal instead of 500ing", async () => {
  const { aiUsageLog, learners, lessonRuns, tenants, users } = await import("@aivo/db");
  const db = stubDb((table) => {
    if (table === aiUsageLog) throw missingRelation("ai_usage_log");
    if (table === tenants) {
      return [
        { type: "B2B_DISTRICT", count: 2 },
        { type: "B2C_FAMILY", count: 3 },
      ];
    }
    if (table === users) return [{ count: 7 }];
    if (table === learners) return [{ count: 4 }];
    if (table === lessonRuns) return [{ count: 9 }];
    throw new Error("unexpected table in stub");
  });

  const { app, auth } = await bootstrap(db);
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/platform/system-health",
    headers: { authorization: auth },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.degraded, true);
  assert.deepEqual(
    body.issues.map((issue: any) => issue.source).sort(),
    ["ai_usage"],
  );
  assert.ok(body.issues.every((issue: any) => issue.error === 'relation "ai_usage_log" does not exist'));
  // Healthy sources still report real numbers…
  assert.equal(body.tenantsTotal, 5);
  assert.deepEqual(body.tenantCounts, {
    district: 2,
    school: 0,
    family: 3,
    nonprofit: 0,
    foundation: 0,
    sponsor: 0,
    unknown: 0,
  });
  assert.equal(body.usersTotal, 7);
  assert.equal(body.learnersTotal, 4);
  assert.equal(body.lessonRunsTotal, 9);
  // …while the failed one reports a typed UNAVAILABLE (null), never a
  // fabricated 0 that reads as a real "zero AI requests" measurement.
  assert.equal(body.aiRequests24h, null);
  assert.equal(body.aiEstimatedCostUsd24h, null);
  assert.equal(body.aiModelsActive24h, null);
  assert.equal(body.aiAvgLatencyMs24h, null);
  // Per-source availability map and service rows expose exactly which source
  // is down so the UI can render an explicit degraded state.
  assert.equal(body.sources.ai_usage, "unavailable");
  assert.equal("ai_usage_previous" in body.sources, false);
  assert.equal(body.sources.tenants, "ok");
  assert.equal(body.aiPrevious24hState, "unavailable");
  assert.equal(body.aiPrevious24h.requestCount, null);
  assert.equal(body.aiPrevious24h.avgLatencyMs, null);
  assert.equal(body.aiPrevious24h.estimatedCostUsd, null);
  const aiService = body.services.find((s: any) => s.name === "ai_usage");
  assert.equal(aiService.tone, "down");
  assert.equal(aiService.status, "Unavailable");
  assert.equal(body.services.some((s: any) => s.name === "ai_usage_previous"), false);
  const tenantService = body.services.find((s: any) => s.name === "tenants");
  assert.equal(tenantService.tone, "ok");
  await app.close();
});

test("system-health counts sponsor tenant types without double-counting the total", async () => {
  const { aiUsageLog, learners, lessonRuns, tenants, users } = await import("@aivo/db");
  const db = stubDb((table) => {
    if (table === tenants) {
      return [
        { type: "B2B_DISTRICT", count: 3 },
        { type: "B2B_SCHOOL", count: 5 },
        { type: "B2C_FAMILY", count: 7 },
        { type: "B2B_NONPROFIT", count: 11 },
        { type: "B2B_FOUNDATION", count: 13 },
        { type: "UNRECOGNIZED", count: 17 },
      ];
    }
    if (table === users) return [{ count: 2 }];
    if (table === learners) return [{ count: 4 }];
    if (table === lessonRuns) return [{ count: 6 }];
    if (table === aiUsageLog)
      return [{ requestCount: 8, modelsActive: 1, avgLatencyMs: 10, estimatedCostUsd: "0.2" }];
    throw new Error("unexpected table in stub");
  });
  const { app, auth } = await bootstrap(db);
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/system-health",
      headers: { authorization: auth },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.deepEqual(body.tenantCounts, {
      district: 3,
      school: 5,
      family: 7,
      nonprofit: 11,
      foundation: 13,
      sponsor: 24,
      unknown: 17,
    });
    assert.equal(body.tenantsTotal, 56);
  } finally {
    await app.close();
  }
});

test("system-health exposes the previous 24-hour AI window without changing current metrics", async () => {
  const { aiUsageLog, learners, lessonRuns, tenants, users } = await import("@aivo/db");
  let aiReads = 0;
  const db = stubDb((table) => {
    if (table === aiUsageLog) {
      aiReads += 1;
      return aiReads === 1
        ? [{ requestCount: 7, modelsActive: 3, avgLatencyMs: 41, estimatedCostUsd: "0.75" }]
        : [{ requestCount: 4, avgLatencyMs: 63, estimatedCostUsd: "0.22" }];
    }
    if (table === tenants) return [];
    if (table === users) return [{ count: 5 }];
    if (table === learners) return [{ count: 6 }];
    if (table === lessonRuns) return [{ count: 8 }];
    throw new Error("unexpected table in stub");
  });
  const { app, auth } = await bootstrap(db);
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/system-health",
      headers: { authorization: auth },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.aiRequests24h, 7);
    assert.equal(body.aiAvgLatencyMs24h, 41);
    assert.equal(body.aiEstimatedCostUsd24h, 0.75);
    assert.equal(body.aiPrevious24hState, "ok");
    assert.deepEqual(
      {
        requestCount: body.aiPrevious24h.requestCount,
        avgLatencyMs: body.aiPrevious24h.avgLatencyMs,
        estimatedCostUsd: body.aiPrevious24h.estimatedCostUsd,
      },
      { requestCount: 4, avgLatencyMs: 63, estimatedCostUsd: 0.22 },
    );
    assert.equal(
      new Date(body.aiPrevious24h.windowEnd).getTime() -
        new Date(body.aiPrevious24h.windowStart).getTime(),
      24 * 60 * 60 * 1000,
    );
    assert.ok(Math.abs(new Date(body.aiPrevious24h.windowEnd).getTime() - (Date.now() - 24 * 60 * 60 * 1000)) < 10_000);
    assert.equal(body.sources.ai_usage, "ok");
  } finally {
    await app.close();
  }
});

test("system-health previous AI failure leaves every existing field unchanged", async (t) => {
  const { aiUsageLog, learners, lessonRuns, tenants, users } = await import("@aivo/db");
  let aiReads = 0;
  let failPrevious = false;
  const db = stubDb((table) => {
    if (table === aiUsageLog) {
      aiReads += 1;
      if (failPrevious && aiReads === 4) throw missingRelation("ai_usage_log");
      return [{ requestCount: 3, modelsActive: 2, avgLatencyMs: 28, estimatedCostUsd: "0.31" }];
    }
    if (table === tenants) return [];
    if (table === users) return [{ count: 5 }];
    if (table === learners) return [{ count: 6 }];
    if (table === lessonRuns) return [{ count: 8 }];
    throw new Error("unexpected table in stub");
  });
  const { app, auth } = await bootstrap(db);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  try {
    const successfulRes = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/system-health",
      headers: { authorization: auth },
    });
    assert.equal(successfulRes.statusCode, 200);
    const successfulBody = successfulRes.json();
    failPrevious = true;
    const failedRes = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/system-health",
      headers: { authorization: auth },
    });
    assert.equal(failedRes.statusCode, 200);
    const body = failedRes.json();
    const existingFields = ({ aiPrevious24h: _previous, aiPrevious24hState: _state, ...rest }: any) =>
      rest;
    assert.deepEqual(existingFields(body), existingFields(successfulBody));
    assert.deepEqual(body.sources, successfulBody.sources);
    assert.deepEqual(body.services, successfulBody.services);
    assert.deepEqual(body.issues, successfulBody.issues);
    assert.equal(body.degraded, successfulBody.degraded);
    assert.equal(body.degraded, false);
    assert.deepEqual(body.issues, []);
    assert.equal("ai_usage_previous" in body.sources, false);
    assert.equal(body.services.some((s: any) => s.name === "ai_usage_previous"), false);
    assert.equal(body.aiRequests24h, 3);
    assert.equal(body.aiAvgLatencyMs24h, 28);
    assert.equal(body.aiEstimatedCostUsd24h, 0.31);
    assert.equal(body.aiPrevious24hState, "unavailable");
    assert.equal(body.aiPrevious24h.requestCount, null);
    assert.equal(body.aiPrevious24h.avgLatencyMs, null);
    assert.equal(body.aiPrevious24h.estimatedCostUsd, null);
    assert.equal(typeof body.aiPrevious24h.windowStart, "string");
    assert.equal(typeof body.aiPrevious24h.windowEnd, "string");
    assert.equal(
      new Date(body.aiPrevious24h.windowEnd).getTime() -
        new Date(body.aiPrevious24h.windowStart).getTime(),
      24 * 60 * 60 * 1000,
    );
  } finally {
    t.mock.timers.reset();
    await app.close();
  }
});

test("a failed tenants read yields null counts, not an all-zero object", async () => {
  const { aiUsageLog, learners, lessonRuns, tenants, users } = await import("@aivo/db");
  const db = stubDb((table) => {
    if (table === tenants) throw missingRelation("tenants");
    if (table === users) return [{ count: 7 }];
    if (table === learners) return [{ count: 4 }];
    if (table === lessonRuns) return [{ count: 9 }];
    if (table === aiUsageLog)
      return [{ requestCount: 3, modelsActive: 1, avgLatencyMs: 12, estimatedCostUsd: "0.5" }];
    throw new Error("unexpected table in stub");
  });
  const { app, auth } = await bootstrap(db);
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/platform/system-health",
    headers: { authorization: auth },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  // tenantCounts and tenantsTotal are null (unavailable), NOT {district:0,...}.
  assert.equal(body.tenantCounts, null);
  assert.equal(body.tenantsTotal, null);
  assert.equal(body.sources.tenants, "unavailable");
  await app.close();
});

test("all sources failing returns 503 with the underlying cause", async () => {
  const db = stubDb(() => {
    throw Object.assign(new Error("Failed query: select count(*)"), {
      cause: new Error("connect ECONNREFUSED 10.0.0.1:6432"),
    });
  });

  const { app, auth } = await bootstrap(db);
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/platform/system-health",
    headers: { authorization: auth },
  });
  assert.equal(res.statusCode, 503);
  const body = res.json();
  assert.equal(body.error, "system_health_unavailable");
  assert.equal(body.detail, "connect ECONNREFUSED 10.0.0.1:6432");
  assert.equal(body.issues.length, 5);
  await app.close();
});

test("returns healthy metrics against the real schema", { skip: SKIP_DB }, async () => {
  const { closeDb, createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, auth } = await bootstrap(db);
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/platform/system-health",
    headers: { authorization: auth },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.degraded, false);
  assert.deepEqual(body.issues, []);
  assert.equal(body.aiPrevious24hState, "ok");
  assert.equal(typeof body.aiPrevious24h.requestCount, "number");
  assert.equal(typeof body.aiPrevious24h.avgLatencyMs, "number");
  assert.equal(typeof body.aiPrevious24h.estimatedCostUsd, "number");
  for (const field of [
    "tenantsTotal",
    "usersTotal",
    "learnersTotal",
    "lessonRunsTotal",
    "lessonRunsCompleted",
    "aiRequests24h",
    "aiModelsActive24h",
    "aiAvgLatencyMs24h",
    "aiEstimatedCostUsd24h",
  ]) {
    assert.equal(typeof body[field], "number", `${field} should be a number`);
  }
  await app.close();
  await closeDb(db);
});
