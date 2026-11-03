/**
 * Round 2 / R — the tenant engagement report (a reports-svc district/school
 * source) counts neither the activity nor the enrolment of a learner
 * released from the district: the learner keeps learning in the district
 * tenant (the row is not moved), but as the family's learner. Real Postgres;
 * skipped without DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";

const URL = process.env.DATABASE_URL;

describe.skipIf(!URL)("engagement report excludes released learners", () => {
  let db: any;
  let app: any;
  let tenantId = "";
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeAll(async () => {
    process.env.INTERNAL_SERVICE_TOKEN = "r-engagement-token";
    const t = await import("@aivo/db");
    db = t.createDb(URL!);
    const [tenant] = await db.insert(t.tenants).values({ name: `R eng ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT" }).returning();
    tenantId = tenant.id;
    const [parent] = await db
      .insert(t.users)
      .values({ tenantId, name: "P", role: "PARENT", email: `r-eng-${randomUUID()}@test.local` })
      .returning();
    for (const released of [false, true]) {
      const [l] = await db
        .insert(t.learners)
        .values({ tenantId, userId: parent.id, parentId: parent.id, name: "L", districtReleasedAt: released ? new Date() : null } as any)
        .returning();
      await db.insert(t.xpEvents).values({ tenantId, learnerId: l.id, eventType: "lesson_completed", xpAmount: 10 } as any);
    }
    const { registerInternalReportsRoutes } = await import("../routes/internal-reports.js");
    app = Fastify({ logger: false });
    registerInternalReportsRoutes(app, db);
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await db?.$client?.end?.();
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("dau/mau and enrolledLearners count only the unreleased learner", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/internal/reports/engagement?tenantId=${tenantId}`,
      headers: { authorization: "Bearer r-engagement-token" },
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.mau).toBe(1);
    expect(body.dau).toBe(1);
    expect(body.xpMau).toBe(1);
    expect(body.enrolledLearners).toBe(1);
    expect(body.cohortReturn30dPct).toBe(100);
  });
});
