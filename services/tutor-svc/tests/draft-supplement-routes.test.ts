/**
 * Draft (pending human review) supplements on the deterministic session
 * routes: `POST /api/tutors/:tutorKey/plan` and
 * `POST /api/tutor/:tutorKey/surface-beats`.
 *
 *   - drafts are layered ONLY on server-held packs and only when
 *     AIVO_DRAFT_TUTOR_CONTENT allows;
 *   - a response that serves a draft activity discloses the supplement
 *     (digest + status) — the pack's review never covers it;
 *   - with drafts denied, no draft activity is ever served.
 *
 * `planSession` picks among candidates with Math.random; the tests pin it
 * so the appended draft candidate is chosen deterministically.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorServedSurfaces } from "@aivo/db";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";
import { registerTutorSurfaceRoutes } from "../src/routes/tutorSurface.js";
import {
  DRAFT_ACTIVITY_ID_PREFIX,
  findDraftSupplement,
  supplementDigest,
} from "../src/content-packs/draft-supplements.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const SERVICE_AUTH = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };

async function withPolicyAndRng<T>(policy: string, rngValue: number, fn: () => Promise<T>): Promise<T> {
  const prior = process.env.AIVO_DRAFT_TUTOR_CONTENT;
  const priorRandom = Math.random;
  process.env.AIVO_DRAFT_TUTOR_CONTENT = policy;
  Math.random = () => rngValue;
  try {
    return await fn();
  } finally {
    Math.random = priorRandom;
    if (prior === undefined) delete process.env.AIVO_DRAFT_TUTOR_CONTENT;
    else process.env.AIVO_DRAFT_TUTOR_CONTENT = prior;
  }
}

function chain(get: () => unknown[]): any {
  const c: any = {
    where: () => c,
    orderBy: () => c,
    limit: () => c,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) => Promise.resolve(get()).then(res, rej),
  };
  return c;
}

function surfaceApp(served: Record<string, unknown>[][]): FastifyInstance {
  const db = {
    select: () => ({
      from: (table: unknown) => chain(() => (table === learners ? [{ id: LEARNER, tenantId: TENANT }] : [])),
    }),
    // The discovery release gate reads this learner as unmanaged (no registry row).
    execute: withUnmanagedDiscovery(async () => { throw new Error("unexpected execute in fixture"); }),
    insert: (table: unknown) => ({
      values(v: Record<string, unknown> | Record<string, unknown>[]) {
        if (table === tutorServedSurfaces) served.push(Array.isArray(v) ? v : [v]);
        return { returning: () => Promise.resolve([]) };
      },
    }),
  };
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = SERVICE_AUTH;
  });
  registerTutorSurfaceRoutes(app, db);
  return app;
}

function sessionApp(): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = SERVICE_AUTH;
  });
  registerTutorSessionRoutes(app, { execute: withUnmanagedDiscovery(async () => { throw new Error("unexpected execute in fixture"); }) } as any);
  return app;
}

describe("surface-beats route — draft supplements", () => {
  const supplement = findDraftSupplement("chrono-history-k2-starter", "2.0.0")!;

  it("discloses the supplement when a draft activity is served", async () => {
    const served: Record<string, unknown>[][] = [];
    const app = surfaceApp(served);
    const res = await withPolicyAndRng("allow", 0.99, () =>
      app.inject({
        method: "POST",
        url: "/api/tutor/chrono/surface-beats",
        payload: { learnerId: LEARNER, functioningLevel: "STANDARD" },
      }),
    );
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    const beatsText = JSON.stringify(body.beats);
    assert.ok(
      supplement.activities.some((a) => beatsText.includes(a.id)),
      "the pinned rng serves an appended draft candidate",
    );
    assert.deepEqual(body.draftSupplement, {
      digest: supplementDigest(supplement),
      activityIds: supplement.activities.map((a) => a.id),
      status: "draft_pending_review",
    });
  });

  it("never serves draft activities when the policy denies them", async () => {
    const served: Record<string, unknown>[][] = [];
    const app = surfaceApp(served);
    const res = await withPolicyAndRng("deny", 0.99, () =>
      app.inject({
        method: "POST",
        url: "/api/tutor/chrono/surface-beats",
        payload: { learnerId: LEARNER, functioningLevel: "STANDARD" },
      }),
    );
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().draftSupplement, undefined);
    assert.ok(!JSON.stringify(res.json().beats).includes(DRAFT_ACTIVITY_ID_PREFIX + "chrono"));
    for (const row of served.flat() as Array<{ activityId?: string }>) {
      assert.ok(!String(row.activityId ?? "").startsWith(DRAFT_ACTIVITY_ID_PREFIX));
    }
  });
});

describe("generic plan route — draft supplements", () => {
  const supplement = findDraftSupplement("math-k-fall-2026", "2.0.0")!;
  // The supplement is bound to the K math pack. Since the owner-approved PreK
  // program every tutor's PRE_K pack is `authored` and leads its defaults, so
  // the planning band must resolve to K for that pack to be chosen; a service
  // caller's `gradeBand` is the trusted override for exactly that.
  const body = { learnerId: LEARNER, tenantId: TENANT, functioningLevel: "STANDARD", gradeBand: "K", consentRecordId: "consent-draft-test" };

  // The plan route verifies family consent server-side in the caller's
  // tenant scope; this non-production suite grants it via the dev allow-list.
  let priorDevConsents: string | undefined;
  before(() => {
    priorDevConsents = process.env.TUTOR_DEV_CONSENTS;
    process.env.TUTOR_DEV_CONSENTS = `${TENANT}:${LEARNER}:consent-draft-test`;
  });
  after(() => {
    if (priorDevConsents === undefined) delete process.env.TUTOR_DEV_CONSENTS;
    else process.env.TUTOR_DEV_CONSENTS = priorDevConsents;
  });

  it("discloses the supplement when the plan serves a draft activity", async () => {
    const app = sessionApp();
    const res = await withPolicyAndRng("allow", 0.99, () =>
      app.inject({ method: "POST", url: "/api/tutors/nova/plan", payload: body }),
    );
    assert.equal(res.statusCode, 200, res.body);
    const plan = res.json();
    assert.equal(plan.contentPackSource, "authored");
    const ids: string[] = plan.activities.map((a: { id: string }) => a.id);
    assert.ok(ids.some((id) => id.startsWith(DRAFT_ACTIVITY_ID_PREFIX)), "the pinned rng serves an appended draft candidate");
    assert.equal(plan.draftSupplement.digest, supplementDigest(supplement));
    assert.equal(plan.draftSupplement.status, "draft_pending_review");
  });

  it("serves only reviewed activities, with no disclosure, when drafts are denied", async () => {
    const app = sessionApp();
    const res = await withPolicyAndRng("deny", 0.99, () =>
      app.inject({ method: "POST", url: "/api/tutors/nova/plan", payload: body }),
    );
    assert.equal(res.statusCode, 200, res.body);
    const plan = res.json();
    assert.equal(plan.draftSupplement, undefined);
    assert.ok(plan.activities.every((a: { id: string }) => !a.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX)));
  });

  it("uses a caller-supplied pack exactly as sent (no drafts layered)", async () => {
    const app = sessionApp();
    const { getSeededPack } = await import("@aivo/content-pack");
    const pack = getSeededPack("math-k-fall-2026")!;
    const res = await withPolicyAndRng("allow", 0.99, () =>
      app.inject({ method: "POST", url: "/api/tutors/nova/plan", payload: { ...body, contentPack: pack } }),
    );
    assert.equal(res.statusCode, 200, res.body);
    const plan = res.json();
    assert.equal(plan.contentPackSource, "request");
    assert.equal(plan.draftSupplement, undefined);
    assert.ok(plan.activities.every((a: { id: string }) => !a.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX)));
  });
});
