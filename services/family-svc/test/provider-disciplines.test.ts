/** DV11 on real Postgres: adults confirm a provider's discipline; only published templates are served. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = dbSuiteSkip();

test("parent or the provider confirms a discipline; others cannot; templates are served only once published", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, users, learners, learnerTherapists, disciplineDataTemplates, agentReviewBatches } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { registerProviderDisciplineRoutes } = await import("../src/routes/provider-disciplines.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerProviderDisciplineRoutes(app);
  await app.ready();
  const created: string[] = [];
  let templateId: string | null = null;
  try {
    const [t] = await db.insert(tenants).values({ name: `dv11d-${crypto.randomBytes(4).toString("hex")}`, type: "B2C_FAMILY" } as any).returning();
    created.push(t.id);
    const mk = async (role: string) => (await db.insert(users).values({ tenantId: t.id, role, name: role, email: `${role.toLowerCase()}-${crypto.randomUUID()}@test.local` } as any).returning())[0];
    const parent = await mk("PARENT");
    const other = await mk("PARENT");
    const therapist = await mk("THERAPIST");
    const child = await mk("LEARNER");
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Kid" } as any).returning();
    const [assignment] = await db.insert(learnerTherapists).values({ tenantId: t.id, learnerId: learner.id, therapistEmail: therapist.email, therapistUserId: therapist.id, invitedBy: parent.id, specialty: "speech", status: "ACCEPTED" } as any).returning();
    const auth = async (u: any) => ({ authorization: `Bearer ${await signJWT({ sub: u.id, tenantId: t.id, role: u.role, email: u.email, name: u.name } as any)}` });
    const url = `/api/family/learners/${learner.id}/therapists/${assignment.id}/discipline`;

    const byParent = await app.inject({ method: "PUT", url, headers: await auth(parent), payload: { discipline: "slp" } });
    assert.equal(byParent.statusCode, 200, byParent.body);
    assert.equal(byParent.json().confirmedBy, "parent");
    const byProvider = await app.inject({ method: "PUT", url, headers: await auth(therapist), payload: { discipline: "ot" } });
    assert.equal(byProvider.json().confirmedBy, "provider");
    assert.equal((await app.inject({ method: "PUT", url, headers: await auth(other), payload: { discipline: "pt" } })).statusCode, 403);
    assert.equal((await app.inject({ method: "PUT", url, headers: await auth(parent), payload: { discipline: "speech" } })).statusCode, 400);
    const [stored] = await db.select({ d: learnerTherapists.discipline }).from(learnerTherapists).where(eq(learnerTherapists.id, assignment.id));
    assert.equal(stored.d, "ot");

    const none = await app.inject({ method: "GET", url: "/api/family/discipline-templates/tvi", headers: await auth(therapist) });
    assert.equal(none.statusCode, 404);
    assert.equal(none.json().error, "no_published_template");
    const now = new Date();
    // A reviewed template is never deleted and names its signer, so the
    // signer lives outside the cleaned-up tenant.
    const [rt] = await db.insert(tenants).values({ name: `dv11d-reviewer-${crypto.randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
    const [reviewer] = await db.insert(users).values({ tenantId: rt.id, role: "THERAPIST", name: "Template reviewer", email: `reviewer-${crypto.randomUUID()}@test.local` } as any).returning();
    const version = 900000 + Math.floor(Math.random() * 99999);
    const [tpl] = await db.insert(disciplineDataTemplates).values({ discipline: "tvi", version, fields: [{ key: "lighting", label: "Lighting" }], reviewedBy: reviewer.id, reviewedAt: now, publishedAt: now } as any).returning();
    templateId = tpl.id;
    const served = await app.inject({ method: "GET", url: "/api/family/discipline-templates/tvi", headers: await auth(therapist) });
    assert.equal(served.statusCode, 200, served.body);
    assert.equal(served.json().version, version);
    assert.equal(served.json().reviewedAt, now.toISOString());
    assert.equal(served.json().reviewedBy, reviewer.id);
    assert.equal(served.json().agentReviewedAt, null);
    assert.equal(served.json().agentBatch, null);

    await db.update(disciplineDataTemplates).set({ retiredAt: new Date() }).where(eq(disciplineDataTemplates.id, tpl.id));
    const batch = `dv11d-${crypto.randomUUID()}`;
    await db.insert(agentReviewBatches).values({ batch, scope: "discipline_data_templates" });
    const [agentTemplate] = await db.insert(disciplineDataTemplates).values({
      discipline: "tvi", version: version + 1, fields: [{ key: "contrast", label: "Contrast" }],
      agentWriter: "fixture-writer", agentReviewer: "fixture-reviewer", agentReviewedAt: now,
      agentBatch: batch, publishedAt: now,
    }).returning();
    templateId = agentTemplate.id;
    const agentServed = await app.inject({ method: "GET", url: "/api/family/discipline-templates/tvi", headers: await auth(therapist) });
    assert.equal(agentServed.statusCode, 200, agentServed.body);
    assert.equal(agentServed.json().reviewedAt, null);
    assert.equal(agentServed.json().reviewedBy, null);
    assert.equal(agentServed.json().agentReviewedAt, now.toISOString());
    assert.equal(agentServed.json().agentBatch, batch);
  } finally {
    await app.close();
    if (templateId) {
      const { sql } = await import("drizzle-orm");
      await db.execute(sql`UPDATE discipline_data_templates SET retired_at = now() WHERE id = ${templateId} AND retired_at IS NULL`);
    }
    await cleanupTenants(db, created);
    await closeDb(db);
  }
});
