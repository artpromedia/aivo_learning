/**
 * P7 (D03 handoff) — `engagement-cohort-outcomes.v1` against the real route
 * + Postgres:
 *
 *   - the tenant comes ONLY from the operator token (a cross-tenant learner
 *     never leaks into another tenant's counts);
 *   - abandonment classifies only lesson-SHELL runs whose 7-day resumable
 *     window elapsed: completed → not abandoned, open-and-stale → abandoned,
 *     younger runs and plain stage sessions are excluded;
 *   - no classifiable runs → `{status:"not_measured"}` — never a zero;
 *   - interventions is `{status:"not_measured"}` until B10.3–B10.5 exist;
 *   - a learner/parent token is 403, an impersonation token is 403
 *     `impersonation_refused`, missing bearer is 401, bad windowDays is 400.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;

const tenantId = randomUUID();
const otherTenantId = randomUUID();
const tokens: Record<string, string> = {};

const DAY = 86_400_000;
const shellData = { lessonShell: { tutorSlug: "nova", lesson: { steps: [] }, state: { stepIndex: 0 } } };

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners, lessonSessions } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  for (const [id, name] of [
    [tenantId, "P7 Tenant"],
    [otherTenantId, "P7 Other"],
  ] as const) {
    await db.insert(tenants).values({ id, name, type: "B2B_DISTRICT" } as any);
  }
  const seedLearner = async (tid: string, tag: string) => {
    const [parent] = await db
      .insert(users)
      .values({ tenantId: tid, name: `P7 Parent ${tag}`, role: "PARENT", email: `p7-p-${tag}-${randomUUID()}@test.local` } as any)
      .returning();
    const [child] = await db
      .insert(users)
      .values({ tenantId: tid, name: `P7 Kid ${tag}`, role: "LEARNER", email: `p7-l-${tag}-${randomUUID()}@test.local` } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tid, userId: child.id, parentId: parent.id, name: `P7 Kid ${tag}` } as any)
      .returning();
    return learner.id as string;
  };
  const learnerA = await seedLearner(tenantId, "a");
  const learnerOther = await seedLearner(otherTenantId, "o");

  const run = (lid: string, tid: string, ageDays: number, status: string, data: unknown) =>
    db.insert(lessonSessions).values({
      tenantId: tid,
      learnerId: lid,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Math",
      status,
      sessionData: data,
      startedAt: new Date(Date.now() - ageDays * DAY),
    } as any);

  // Classifiable shell runs for THIS tenant: two completed, two abandoned.
  await run(learnerA, tenantId, 10, "COMPLETED", shellData);
  await run(learnerA, tenantId, 12, "IN_PROGRESS", shellData);
  await run(learnerA, tenantId, 14, "ABANDONED", shellData);
  // PINNED (reconciliation F8): a RESUMED run that reached COMPLETED — even
  // if the completion landed after the 7-day resumable window — is counted
  // by its CURRENT status at read time, never re-classified as abandoned.
  // `started_at` is the one authoritative timestamp: it anchors both the
  // windowDays cohort and the 7-day classifiability cut.
  await run(learnerA, tenantId, 20, "COMPLETED", shellData);
  // Too young to classify (resumable window still open).
  await run(learnerA, tenantId, 2, "IN_PROGRESS", shellData);
  // A plain stage session (no lessonShell) is a different lifecycle.
  await run(learnerA, tenantId, 12, "IN_PROGRESS", { stagePlan: { beats: [] } });
  // Another tenant's abandoned shell run must not leak into the counts.
  await run(learnerOther, otherTenantId, 12, "IN_PROGRESS", shellData);

  const [admin] = await db
    .insert(users)
    .values({ tenantId, name: "P7 Admin", role: "DISTRICT_ADMIN", email: `p7-a-${randomUUID()}@test.local` } as any)
    .returning();
  const [emptyAdmin] = await db
    .insert(users)
    .values({ tenantId: otherTenantId, name: "P7 Admin O", role: "DISTRICT_ADMIN", email: `p7-ao-${randomUUID()}@test.local` } as any)
    .returning();
  tokens.admin = await signJWT({ sub: admin.id, tenantId, role: "DISTRICT_ADMIN" });
  tokens.otherAdmin = await signJWT({ sub: emptyAdmin.id, tenantId: otherTenantId, role: "DISTRICT_ADMIN" });
  tokens.parent = await signJWT({ sub: randomUUID(), tenantId, role: "PARENT" });
  // A VALID impersonation token (verifyJWT requires imp_exp/act/imp_sid):
  // even when it verifies, the route must refuse it.
  tokens.impersonated = await signJWT({
    sub: admin.id,
    tenantId,
    role: "DISTRICT_ADMIN",
    imp: true,
    imp_exp: Math.floor(Date.now() / 1000) + 600,
    act: randomUUID(),
    imp_sid: randomUUID(),
  } as any);
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  await teardown?.();
});

const get = (token: string | null, qs = "") =>
  app.inject({
    method: "GET",
    url: `/api/engagement/operator/cohort-outcomes${qs}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

describe("P7: cohort outcomes", { skip: SKIP }, () => {
  it("classifies shell runs honestly, tenant-scoped from the token", async () => {
    const res = await get(tokens.admin, "?windowDays=30");
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.contractVersion, "engagement-cohort-outcomes.v1");
    assert.equal(body.tenantId, tenantId);
    assert.equal(body.windowDays, 30);
    assert.equal(typeof body.cohortSize, "number");
    assert.deepEqual(
      { startedRuns: body.abandonment.startedRuns, abandonedRuns: body.abandonment.abandonedRuns },
      { startedRuns: 4, abandonedRuns: 2 },
      JSON.stringify(body.abandonment),
    );
    assert.equal(body.abandonment.abandonmentPct, 50);
    assert.ok(String(body.abandonment.basis).includes("7-day"), "the basis names the server definition");
    assert.deepEqual(body.interventions, { status: "not_measured" });
  });

  it("no classifiable runs reads not_measured, never zero", async () => {
    // The other tenant's only shell run is 12 days old — it predates an
    // 8-day window entirely, so nothing is classifiable there.
    const res = await get(tokens.otherAdmin, "?windowDays=8");
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().abandonment, { status: "not_measured" });
    assert.equal(res.json().tenantId, otherTenantId);
  });

  it("typed denials: role, impersonation, bearer, windowDays", async () => {
    const parent = await get(tokens.parent);
    assert.equal(parent.statusCode, 403);
    const imp = await get(tokens.impersonated);
    assert.equal(imp.statusCode, 403);
    assert.equal(imp.json().code, "impersonation_refused");
    const anon = await get(null);
    assert.equal(anon.statusCode, 401);
    const bad = await get(tokens.admin, "?windowDays=nope");
    assert.equal(bad.statusCode, 400);
  });
});
