/**
 * Per-learner subscription model: POST /api/parent/learners has NO local
 * learner cap. Subscriptions are strictly per learner — one subscription
 * covers exactly one learner, never two — so a parent may add any number of
 * learners; each starts on Free and gets its own subscription when the
 * parent buys a plan for that specific learner. (Supersedes F-31's
 * plan-tiered caps: free=1 / pro=3 / premium=5 are gone.)
 *
 * Seat-licensed (school/district) tenants stay capped by their contract in
 * identity-svc; that path is exercised in identity-svc's own suite.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as schema from "../db/schema";
import type { Actor } from "../core/rbac";

const ORIG_IDENTITY = process.env.IDENTITY_SVC_URL;

let db: Db;
let actor: Actor;

// Mock authorize() to return our test actor; keep ok/fail/guard real so the
// route's real Result envelope + status codes are exercised.
vi.mock("../core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("../core/http")>();
  return { ...real, authorize: async () => ({ actor }) };
});
vi.mock("@/server/core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/http")>();
  return { ...real, authorize: async () => ({ actor }) };
});
vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});

async function post(body: unknown) {
  const { POST } = await import("@/app/api/parent/learners/route");
  return POST(
    new Request("http://x/api/parent/learners", {
      method: "POST",
      // The canonical create requires an operation reference (428 without
      // one); each test call is its own operation.
      headers: { "idempotency-key": `seat-cap-test-${crypto.randomUUID()}` },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(async () => {
  delete process.env.IDENTITY_SVC_URL; // force the LOCAL insert path
  db = await createTestDb();
  vi.resetModules();
});
afterEach(() => {
  if (ORIG_IDENTITY === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = ORIG_IDENTITY;
});

describe("per-learner subscriptions — no learner cap on the local insert path", () => {
  it("lets a family guardian on the free plan add many learners (each will hold its own subscription)", async () => {
    const tenantId = crypto.randomUUID();
    const guardianId = crypto.randomUUID();
    await db.insert(schema.tenants).values({ id: tenantId, name: "Fam", type: "family", plan: "family" });
    actor = { id: guardianId, role: "parent", tenantId };

    for (let i = 0; i < 4; i++) {
      const res = await post({ firstName: `Kid${i}`, grade: "g35" });
      expect(res.status).toBe(200);
    }
    const rows = await db.select().from(schema.learners).where(eq(schema.learners.tenantId, tenantId));
    expect(rows.length).toBe(4);
  });

  it("never asks a parent to upgrade one learner's plan to add another learner (pro tenant, 4th learner ok)", async () => {
    const tenantId = crypto.randomUUID();
    const guardianId = crypto.randomUUID();
    await db.insert(schema.tenants).values({ id: tenantId, name: "Fam", type: "family", plan: "pro" });
    actor = { id: guardianId, role: "parent", tenantId };

    for (let i = 0; i < 4; i++) {
      const res = await post({ firstName: `Kid${i}`, grade: "g35" });
      expect(res.status).toBe(200);
    }
  });

  it("an unknown tenant (dev default) is also uncapped", async () => {
    const tenantId = crypto.randomUUID();
    const guardianId = crypto.randomUUID();
    // No tenant row inserted → family/consumer context.
    actor = { id: guardianId, role: "parent", tenantId };

    expect((await post({ firstName: "Solo", grade: "g35" })).status).toBe(200);
    expect((await post({ firstName: "Extra", grade: "g35" })).status).toBe(200);
    expect((await post({ firstName: "Third", grade: "g35" })).status).toBe(200);
  });
});
