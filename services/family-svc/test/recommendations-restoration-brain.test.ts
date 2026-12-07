/**
 * CX1 / D12: a legacy_seed_restoration_v1 recommendation is applied by Brain.
 * family-svc forwards the parent's decision to Brain's resolve route with the
 * parent's own token, never applies it locally, and acknowledges only after
 * Brain accepts. Runs vs Postgres; Brain is stubbed at fetch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test("restoration decisions go through Brain's resolve route and are acknowledged only on success", { skip: SKIP }, async () => {
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "0";
  process.env.BRAIN_SVC_URL = "http://brain.test";
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, brainRecommendations } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { registerRecommendationRoutes } = await import("../src/routes/recommendations.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerRecommendationRoutes(app);
  await app.ready();

  const calls: { url: string; method?: string; auth?: string; body: any }[] = [];
  let brainReply = { status: 200, body: {} as unknown };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (!url.startsWith("http://brain.test/")) return realFetch(input, init);
    calls.push({ url, method: init?.method, auth: init?.headers?.authorization, body: JSON.parse(init?.body ?? "null") });
    return new Response(JSON.stringify(brainReply.body), { status: brainReply.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;

  const stamp = Date.now();
  const [t] = await db.insert(tenants).values({ name: `rec-restore-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  try {
    const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `rr-p-${stamp}@test.local` } as any).returning();
    const [lu] = await db.insert(users).values({ tenantId: t.id, name: "Kid", role: "LEARNER" } as any).returning();
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: lu.id, parentId: parent.id, name: "Kid" } as any).returning();
    const rec = async () => (await db.insert(brainRecommendations).values({
      tenantId: t.id, learnerId: learner.id, type: "brain_upgrade", title: "Restore the learner's starting brain",
      payload: { source: "legacy_seed_restoration_v1" }, status: "PENDING",
    } as any).returning())[0]!;
    const auth = `Bearer ${await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email } as any, "5m")}`;
    const respond = (id: string, payload: Record<string, unknown>) => app.inject({
      method: "POST", url: `/api/family/recommendations/${learner.id}/${id}/respond`, headers: { authorization: auth }, payload,
    });

    const a = await rec();
    const adjusted = await respond(a.id, { action: "ADJUSTED", amendedPayload: { x: 1 } });
    assert.equal(adjusted.statusCode, 422, adjusted.body);
    assert.equal(calls.length, 0, "an adjustment never reaches Brain");

    brainReply = { status: 503, body: { detail: "plan_tutor_entitlements_unavailable" } };
    const down = await respond(a.id, { action: "APPROVED" });
    assert.equal(down.statusCode, 503, down.body);
    const [still] = await db.select().from(brainRecommendations).where(eq(brainRecommendations.id, a.id));
    assert.equal(still!.status, "PENDING", "family-svc does not acknowledge what Brain refused");

    brainReply = { status: 200, body: { id: a.id, status: "APPROVED" } };
    const ok = await respond(a.id, { action: "APPROVED", notes: "yes" });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().effect.appliedVia, "brain");
    const last = calls.at(-1)!;
    assert.equal(last.method, "PUT");
    assert.equal(last.url, `http://brain.test/api/brain/recommendations/${a.id}/resolve`);
    assert.equal(last.auth, auth, "Brain gets the parent's own decision token");
    assert.deepEqual(last.body, { status: "APPROVED", parent_notes: "yes" });

    const b = await rec();
    const declined = await respond(b.id, { action: "DECLINED" });
    assert.equal(declined.statusCode, 200, declined.body);
    assert.deepEqual(calls.at(-1)!.body, { status: "DECLINED", parent_notes: null });
  } finally {
    globalThis.fetch = realFetch;
    await app.close();
    await db.delete(brainRecommendations).where(eq(brainRecommendations.tenantId, t.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
  }
});
