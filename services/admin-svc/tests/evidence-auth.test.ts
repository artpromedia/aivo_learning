/**
 * Evidence-route authorization (doc-03 reconciliation).
 *
 * The compliance evidence surface is managed by exactly two families —
 * Platform Super Admin and Security & Trust — matching the published access
 * matrix (compliance: M for super + security) and the `compliance.export`
 * step-up operation's ComplianceManage requirement. This suite pins the gate
 * both ways: the two compliance managers pass, every other platform family
 * is 403'd, and missing/garbage tokens are 401'd — all before any step-up or
 * DB work happens, so no DATABASE_URL is needed (the list route runs against
 * a stub drizzle chain).
 */
import { test } from "node:test";
import assert from "node:assert";

const ACCEPTED = ["PLATFORM_ADMIN", "SECURITY"] as const;
const REJECTED = [
  "DEVOPS",
  "FINANCE",
  "SALES",
  "MARKETING",
  "SUPPORT",
  "ENGINEERING",
  "CUSTOMER_CARE",
] as const;

/** Minimal drizzle-shaped stub: the list route's select().from().orderBy().limit(). */
const stubDb = {
  select: () => ({
    from: () => ({
      orderBy: () => ({
        limit: async () => [],
      }),
    }),
  }),
};

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { registerEvidenceRoutes } = await import("../src/routes/evidence.js");
  const app = Fastify();
  registerEvidenceRoutes(app, stubDb);
  await app.ready();
  return app;
}

async function tokenFor(role: string): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  const jwt = await signJWT({
    sub: `00000000-0000-0000-0000-0000000000e1`,
    role,
    email: `${role.toLowerCase()}@aivo.dev`,
  } as any);
  return `Bearer ${jwt}`;
}

test("compliance managers (super + Security & Trust) may list evidence bundles", async () => {
  const app = await bootstrap();
  try {
    for (const role of ACCEPTED) {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/compliance/evidence",
        headers: { authorization: await tokenFor(role) },
      });
      assert.equal(res.statusCode, 200, `${role}: ${res.body}`);
      assert.deepEqual(res.json(), { bundles: [] });
    }
  } finally {
    await app.close();
  }
});

test("every other platform family is refused before any read happens", async () => {
  const app = await bootstrap();
  try {
    for (const role of REJECTED) {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/compliance/evidence",
        headers: { authorization: await tokenFor(role) },
      });
      assert.equal(res.statusCode, 403, `${role} must be refused, got ${res.statusCode}`);
    }
  } finally {
    await app.close();
  }
});

test("the role gate fires on generate/download too, before the step-up verifier", async () => {
  const app = await bootstrap();
  try {
    // A refused role gets 403 from the FIRST preHandler — no identity-svc
    // round-trip, no step-up shape in the reply.
    const run = await app.inject({
      method: "POST",
      url: "/api/admin-svc/compliance/evidence/run",
      headers: { authorization: await tokenFor("FINANCE") },
    });
    assert.equal(run.statusCode, 403, run.body);
    assert.notEqual(run.json().error, "step_up_required");

    const dl = await app.inject({
      method: "GET",
      url: "/api/admin-svc/compliance/evidence/2026-08-01",
      headers: { authorization: await tokenFor("CUSTOMER_CARE") },
    });
    assert.equal(dl.statusCode, 403, dl.body);
  } finally {
    await app.close();
  }
});

test("missing or garbage bearer tokens are 401", async () => {
  const app = await bootstrap();
  try {
    const missing = await app.inject({ method: "GET", url: "/api/admin-svc/compliance/evidence" });
    assert.equal(missing.statusCode, 401);
    const garbage = await app.inject({
      method: "GET",
      url: "/api/admin-svc/compliance/evidence",
      headers: { authorization: "Bearer not-a-jwt" },
    });
    assert.equal(garbage.statusCode, 401);
  } finally {
    await app.close();
  }
});
