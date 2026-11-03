/**
 * Round 2 / R — the interventions report source (reports-svc school
 * intervention summary) does not count a learner released from the
 * district. Real Postgres; skipped without DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { resolveServiceIdentity } from "@aivo/security";

const URL = process.env.DATABASE_URL;

describe.skipIf(!URL)("interventions report excludes released learners", () => {
  let db: any;
  let app: any;
  let tenantId = "";
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeAll(async () => {
    process.env.INTERNAL_SERVICE_TOKEN = "r-interventions-token";
    const t = await import("@aivo/db");
    db = t.createDb(URL!);
    const [tenant] = await db.insert(t.tenants).values({ name: `R int ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT" }).returning();
    tenantId = tenant.id;
    const [parent] = await db
      .insert(t.users)
      .values({ tenantId, name: "P", role: "PARENT", email: `r-int-${randomUUID()}@test.local` })
      .returning();
    for (const released of [false, true]) {
      const [l] = await db
        .insert(t.learners)
        .values({ tenantId, userId: parent.id, parentId: parent.id, name: "L", districtReleasedAt: released ? new Date() : null } as any)
        .returning();
      await db.insert(t.interventions).values({ learnerId: l.id, type: "reading", startDate: "2026-09-01" } as any);
    }
    const { registerInternalReportsRoutes } = await import("../routes/internal-reports.js");
    app = Fastify({ logger: false });
    app.addHook("onRequest", async (req: any) => {
      const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "recommendation-svc" });
      if (resolved.kind === "service") {
        req.enterpriseContext = { requestId: "t", actorId: resolved.identity.actorId, actorRole: "service" };
      }
    });
    registerInternalReportsRoutes(app, db);
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await db?.$client?.end?.();
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("counts only the unreleased learner's intervention", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/internal/reports/interventions?tenantId=${tenantId}`,
      headers: { "x-service-token": "r-interventions-token", "x-internal-service": "reports-svc" },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().interventions).toBe(1);
  });
});
