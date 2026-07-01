/**
 * F-31: the LOCAL insert path of POST /api/parent/learners must enforce the
 * plan/seat cap (mirroring identity-svc's 409 LEARNER_LIMIT) so a plan limit
 * holds even when identity-svc is not configured. Without identity-svc the
 * local insert is the only place the cap can be applied.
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

describe("F-31 local-path learner seat cap", () => {
  it("caps a family tenant at 1 learner per guardian (409 LEARNER_LIMIT)", async () => {
    const tenantId = crypto.randomUUID();
    const guardianId = crypto.randomUUID();
    await db.insert(schema.tenants).values({ id: tenantId, name: "Fam", type: "family", plan: "family" });
    actor = { id: guardianId, role: "parent", tenantId };

    const first = await post({ firstName: "Ada", grade: "g35" });
    expect(first.status).toBe(200);
    // The learner really persisted.
    const rows = await db.select().from(schema.learners).where(eq(schema.learners.tenantId, tenantId));
    expect(rows.length).toBe(1);

    // Second learner for the same guardian is blocked by the plan cap.
    const second = await post({ firstName: "Alan", grade: "g35" });
    expect(second.status).toBe(409);
    const body = await second.json();
    expect(body.error.code).toBe("LEARNER_LIMIT");
    // No orphan row was created.
    const after = await db.select().from(schema.learners).where(eq(schema.learners.tenantId, tenantId));
    expect(after.length).toBe(1);
  });

  it("allows more learners under a plan with a higher cap (pro → 3)", async () => {
    const tenantId = crypto.randomUUID();
    const guardianId = crypto.randomUUID();
    await db.insert(schema.tenants).values({ id: tenantId, name: "Fam", type: "family", plan: "pro" });
    actor = { id: guardianId, role: "parent", tenantId };

    for (let i = 0; i < 3; i++) {
      const res = await post({ firstName: `Kid${i}`, grade: "g35" });
      expect(res.status).toBe(200);
    }
    const fourth = await post({ firstName: "Kid4", grade: "g35" });
    expect(fourth.status).toBe(409);
    expect((await fourth.json()).error.code).toBe("LEARNER_LIMIT");
  });

  it("defaults an unknown tenant to the restrictive 1-learner family cap", async () => {
    const tenantId = crypto.randomUUID();
    const guardianId = crypto.randomUUID();
    // No tenant row inserted → treated as family/consumer context.
    actor = { id: guardianId, role: "parent", tenantId };

    expect((await post({ firstName: "Solo", grade: "g35" })).status).toBe(200);
    const blocked = await post({ firstName: "Extra", grade: "g35" });
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).error.code).toBe("LEARNER_LIMIT");
  });
});
