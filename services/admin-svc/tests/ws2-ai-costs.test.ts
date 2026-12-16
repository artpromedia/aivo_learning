/**
 * Addendum C6 (WS2) — GET /api/admin-svc/platform/ai-costs.
 *
 *  - the event list pages by keyset cursor (disjoint + exhaustive) and
 *    honours q / provider / modelFamily / tutorKey / tenantId;
 *  - spendByModelFamily is computed over the WHOLE window in SQL: it
 *    counts events beyond the returned sample (limit=1 still aggregates
 *    every event), groups dated model ids into one family, and excludes
 *    events outside the window;
 *  - typed 403 (permission_required), 422s, 503 when the store is down.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const OPERATOR = { sub: "c6c10000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-ai@aivo.dev" };
const TENANT = "c6c10000-1111-4000-8000-0000000000a1";
const EARLIER_ONLY_TENANT = "c6c10000-1111-4000-8000-0000000000b1";

async function buildApp(db: unknown) {
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const app = Fastify({ logger: false });
  registerPlatformRoutes(app, db);
  await app.ready();
  return app;
}

function sqlContainsLt(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  const anyNode = node as { value?: unknown; queryChunks?: unknown[] };
  if (Array.isArray(anyNode.value)) {
    if (anyNode.value.some((v) => typeof v === "string" && v.includes("<") && !v.includes("<="))) {
      return true;
    }
  }
  if (Array.isArray(anyNode.queryChunks)) {
    return anyNode.queryChunks.some((chunk) => sqlContainsLt(chunk));
  }
  return false;
}

interface StubQuery {
  fields: Record<string, unknown>;
  hasLtBound: boolean;
}

function aiCostsStub(rowsFor: (table: unknown, query: StubQuery) => unknown[]) {
  return {
    select(fields?: Record<string, unknown>) {
      let table: unknown;
      let hasLtBound = false;
      const chain: any = {
        from(value: unknown) {
          table = value;
          return chain;
        },
        leftJoin: () => chain,
        where(clause: unknown) {
          if (sqlContainsLt(clause)) hasLtBound = true;
          return chain;
        },
        groupBy: () => chain,
        orderBy: () => chain,
        limit: () => chain,
        then(onFulfilled: any, onRejected: any) {
          return Promise.resolve()
            .then(() => rowsFor(table, { fields: fields ?? {}, hasLtBound }))
            .then(onFulfilled, onRejected);
        },
      };
      return chain;
    },
  };
}

test("ai-costs: typed 403, 422s and fail-closed 503", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/ai-costs",
      headers: await bearer({ sub: OPERATOR.sub, role: "CUSTOMER_CARE" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "permission_required");
    capture("ai-costs.403", denied);

    const auth = await bearer(OPERATOR);
    for (const [qs, code] of [
      ["days=0", "invalid_days"],
      ["days=91", "invalid_days"],
      ["cursor=nope", "invalid_cursor"],
      ["provider=bad%20value", "invalid_provider"],
      ["tenantId=abc", "invalid_tenant_id"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: `/api/admin-svc/platform/ai-costs?${qs}`, headers: auth });
      assert.equal(res.statusCode, 422, qs);
      assert.equal(res.json().code, code, qs);
    }
    const down = await app.inject({ method: "GET", url: "/api/admin-svc/platform/ai-costs", headers: auth });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    capture("ai-costs.503", down);
  } finally {
    await app.close();
  }
});

test("ai-costs adds prior costs only to current tenant rows after a successful read", async () => {
  const { aiUsageLog, tenants } = await import("@aivo/db");
  const db = aiCostsStub((table, query) => {
    if (table === tenants) return [{ id: TENANT, name: "Current tenant", type: "B2B_DISTRICT" }];
    if (table === aiUsageLog) {
      if (!query.hasLtBound && "requestCount" in query.fields) {
        return [{
          tenantId: TENANT,
          requestCount: 2,
          estimatedCostUsd: "0.4",
          inputTokens: "10",
          outputTokens: "5",
          avgLatencyMs: 12,
        }];
      }
      if (query.hasLtBound && "estimatedCostUsd" in query.fields && !("requestCount" in query.fields)) {
        return [{ tenantId: EARLIER_ONLY_TENANT, estimatedCostUsd: "9.9" }];
      }
      return [];
    }
    throw new Error("unexpected table in stub");
  });
  const app = await buildApp(db);
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/ai-costs",
      headers: await bearer(OPERATOR),
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.previousCostState, "ok");
    assert.equal(body.tenants.length, 1);
    assert.equal(body.tenants[0].tenantId, TENANT);
    assert.equal(body.tenants[0].requestCount24h, 2);
    assert.equal(body.tenants[0].estimatedCostUsd24h, 0.4);
    assert.equal(body.tenants[0].previousCostUsd, 0);
    assert.ok(body.summary && Array.isArray(body.events));
  } finally {
    await app.close();
  }
});

test("ai-costs keeps current summaries and omits prior cost when the previous read fails", async () => {
  const { aiUsageLog, tenants } = await import("@aivo/db");
  const db = aiCostsStub((table, query) => {
    if (table === tenants) return [{ id: TENANT, name: "Current tenant", type: "B2B_DISTRICT" }];
    if (table === aiUsageLog) {
      if (!query.hasLtBound && "requestCount" in query.fields) {
        return [{
          tenantId: TENANT,
          requestCount: 3,
          estimatedCostUsd: "0.6",
          inputTokens: "15",
          outputTokens: "8",
          avgLatencyMs: 24,
        }];
      }
      if (query.hasLtBound && "estimatedCostUsd" in query.fields && !("requestCount" in query.fields)) {
        throw Object.assign(new Error("previous cost read unavailable"), { code: "08006" });
      }
      return [];
    }
    throw new Error("unexpected table in stub");
  });
  const app = await buildApp(db);
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/ai-costs",
      headers: await bearer(OPERATOR),
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.previousCostState, "unavailable");
    assert.equal(body.tenants.length, 1);
    assert.equal(body.tenants[0].tenantId, TENANT);
    assert.equal(body.tenants[0].requestCount24h, 3);
    assert.equal(body.tenants[0].estimatedCostUsd24h, 0.6);
    assert.equal(Object.hasOwn(body.tenants[0], "previousCostUsd"), false);
    assert.ok(body.summary && Array.isArray(body.events));
  } finally {
    await app.close();
  }
});

test("ai-costs: cursor/search/type filters; full-window spend by model family", { skip: !url }, async () => {
  const { createDb, closeDb, aiUsageLog, tenants, users, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const tutorKey = `ws2ai${Date.now()}`.slice(0, 50);
  try {
    await db.insert(tenants).values({ id: TENANT, name: "WS2 AI Tenant", type: "B2B_DISTRICT" } as never).onConflictDoNothing();
    const stamp = Date.now();
    const [parent] = await db
      .insert(users)
      .values({ email: `ws2-ai-parent-${stamp}@aivo.dev`, name: "P", role: "PARENT", tenantId: TENANT } as never)
      .returning();
    const [lu] = await db
      .insert(users)
      .values({ email: `ws2-ai-learner-${stamp}@aivo.dev`, name: "L", role: "LEARNER", tenantId: TENANT } as never)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: TENANT, userId: (lu as any).id, parentId: (parent as any).id, name: "WS2 Learner" } as never)
      .returning();

    const now = Date.now();
    const ev = (model: string, provider: string, cost: string | null, minutesAgo: number, withLearner = true) => ({
      provider,
      model,
      inputTokens: 100,
      outputTokens: 50,
      latencyMs: 300,
      estimatedCostUsd: cost,
      learnerId: withLearner ? (learner as any).id : null,
      tutorKey,
      createdAt: new Date(now - minutesAgo * 60_000),
    });
    await db.insert(aiUsageLog).values([
      ev("claude-3-5-sonnet-20241022", "anthropic", "0.010000", 5),
      ev("claude-3-5-sonnet-20240620", "anthropic", "0.020000", 10),
      ev("claude-3-5-sonnet-latest", "anthropic", "0.030000", 15),
      ev("gpt-4o-mini-2024-07-18", "openai", "0.001000", 20),
      ev("gpt-4o-mini", "openai", null, 25, false),
      // Outside the current 24-hour window, inside the previous 24-hour window and 3-day window.
      ev("gpt-4o-mini", "openai", "0.500000", 36 * 60),
    ] as never);

    const auth = await bearer(OPERATOR);
    const get = (qs: string) =>
      app.inject({ method: "GET", url: `/api/admin-svc/platform/ai-costs?tutorKey=${tutorKey}&${qs}`, headers: auth });

    // limit=1: the sample is one event, the aggregate still covers all five
    // in-window events (full window, not the sample).
    const one = await get("limit=1");
    assert.equal(one.statusCode, 200);
    const b = one.json();
    assert.equal(b.events.length, 1);
    assert.ok(b.eventsNextCursor);
    assert.equal(b.spendByModelFamily.days, 1);
    assert.equal(b.spendByModelFamily.requestCount, 5);
    assert.equal(b.previousCostState, "ok");
    const tenantSummary = b.tenants.find((row: any) => row.tenantId === TENANT);
    assert.ok(tenantSummary);
    assert.ok(tenantSummary.previousCostUsd >= 0.5);
    const fam = Object.fromEntries(b.spendByModelFamily.families.map((f: any) => [f.family, f]));
    assert.deepEqual(Object.keys(fam).sort(), ["claude-3-5-sonnet", "gpt-4o-mini"]);
    assert.equal(fam["claude-3-5-sonnet"].requestCount, 3);
    assert.ok(Math.abs(fam["claude-3-5-sonnet"].estimatedCostUsd - 0.06) < 1e-9);
    assert.deepEqual(fam["claude-3-5-sonnet"].models, [
      "claude-3-5-sonnet-20240620",
      "claude-3-5-sonnet-20241022",
      "claude-3-5-sonnet-latest",
    ]);
    assert.equal(fam["gpt-4o-mini"].requestCount, 2);
    assert.equal(fam["gpt-4o-mini"].unpricedRequests, 1);
    assert.equal(b.spendByModelFamily.families[0].family, "claude-3-5-sonnet", "ordered by spend");
    assert.ok(b.spendByModelFamily.sourceAsOf);
    assert.ok(b.readAt);
    // Existing fields are still present (additive change).
    assert.ok(b.summary && Array.isArray(b.tenants) && Array.isArray(b.events));
    capture("ai-costs.200", one);

    // A wider window picks up the older event.
    const wide = await get("limit=1&days=3");
    assert.equal(wide.json().spendByModelFamily.requestCount, 6);

    // Cursor pages: disjoint and exhaustive over the six events.
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await get(`limit=4${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      seen.push(...res.json().events.map((e: any) => e.id));
      cursor = res.json().eventsNextCursor;
      pages += 1;
    } while (cursor && pages < 5);
    assert.equal(pages, 2);
    assert.equal(seen.length, 6);
    assert.equal(new Set(seen).size, 6);

    // Type filters + search.
    const openai = await get("provider=openai&limit=50");
    assert.equal(openai.json().events.length, 3);
    assert.ok(openai.json().events.every((e: any) => e.provider === "openai"));
    const family = await get("modelFamily=claude-3-5-sonnet&limit=50");
    assert.equal(family.json().events.length, 3);
    assert.ok(family.json().events.every((e: any) => e.modelFamily === "claude-3-5-sonnet"));
    assert.equal(family.json().spendByModelFamily.families.length, 1);
    const byTenant = await get(`tenantId=${TENANT}&limit=50`);
    assert.equal(byTenant.json().events.length, 5, "the learner-less event has no tenant");
    const searched = await get("q=20240620&limit=50");
    assert.equal(searched.json().events.length, 1);
    assert.equal(searched.json().filters.q, "20240620");

    await db.delete(learners).where(eq(learners.id, (learner as any).id));
  } finally {
    await db.delete(aiUsageLog).where(eq(aiUsageLog.tutorKey, tutorKey));
    await app.close();
    await closeDb(db);
  }
});
