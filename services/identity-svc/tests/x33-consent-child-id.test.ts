/**
 * X33 — POST /api/consent stores the learner's users.id in
 * consent_records.child_id.
 *
 * The route proves ownership on learners (id + parent_id) and takes
 * `childId` as that learners.id. consent_records.child_id references
 * users.id, and every reader joins it to learners.user_id (family-svc
 * consent, admin-svc school overview and school actions, data-governance
 * reconciliation). The route used to store the learners.id itself: the
 * foreign key refused it, so a parent's grant for a real learner failed
 * with a 500 and wrote nothing. DB-backed; skips without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import { createDb, tenants, users, learners, consentRecords, auditEvents } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerConsentRoutes } from "../src/routes/consent.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

async function world() {
  const [tenant] = await db!.insert(tenants).values({ name: `X33 consent ${randomUUID()}`, type: "B2C_FAMILY" }).returning();
  const [parent, other] = await db!
    .insert(users)
    .values([
      { tenantId: tenant.id, name: "X33 Parent", role: "PARENT" },
      { tenantId: tenant.id, name: "X33 Other Parent", role: "PARENT" },
    ])
    .returning();
  const [childUser] = await db!
    .insert(users)
    .values({ tenantId: tenant.id, name: "X33 Child", role: "LEARNER" })
    .returning();
  const [learner] = await db!
    .insert(learners)
    .values({ tenantId: tenant.id, userId: childUser.id, parentId: parent.id, name: "X33 Child", dateOfBirth: "2016-01-01" })
    .returning();
  return { tenant, parent, other, childUser, learner };
}

test("X33: a parent's grant names the child by its learners.id and stores the learner's users.id", { skip: !db }, async () => {
  await initKeys();
  const w = await world();
  const app = Fastify();
  (app as any).db = db;
  await registerConsentRoutes(app);
  await app.ready();
  const as = async (sub: string) => ({
    authorization: `Bearer ${await signJWT({ sub, tenantId: w.tenant.id, role: "PARENT" } as any)}`,
  });

  const res = await app.inject({
    method: "POST",
    url: "/api/consent",
    headers: await as(w.parent.id),
    payload: { childId: w.learner.id, consentType: "data_processing", version: "1.0" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.childId, w.childUser.id);

  const [stored] = await db!.select().from(consentRecords).where(eq(consentRecords.id, body.id));
  assert.equal(stored.childId, w.childUser.id, "child_id is the learner's users.id");
  assert.equal(stored.parentId, w.parent.id);
  // What the readers join on finds it.
  const joined = await db!
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .innerJoin(learners, and(eq(consentRecords.childId, learners.userId), eq(consentRecords.parentId, learners.parentId)))
    .where(eq(learners.id, w.learner.id));
  assert.deepEqual(joined.map((r: any) => r.id), [body.id]);

  const [audit] = await db!
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.resourceId, body.id), eq(auditEvents.eventType, "CONSENT_GRANTED")));
  assert.equal((audit.details as any).childId, w.childUser.id);
  assert.equal((audit.details as any).learnerId, w.learner.id);

  // Another parent, an unknown id, and a users.id in place of the learners.id are refused.
  for (const [sub, childId] of [
    [w.other.id, w.learner.id],
    [w.parent.id, randomUUID()],
    [w.parent.id, w.childUser.id],
  ] as const) {
    const refused = await app.inject({
      method: "POST",
      url: "/api/consent",
      headers: await as(sub),
      payload: { childId, consentType: "data_processing", version: "1.0" },
    });
    assert.equal(refused.statusCode, 403, `${childId}: ${refused.body}`);
  }
  const all = await db!.select().from(consentRecords).where(eq(consentRecords.parentId, w.parent.id));
  assert.equal(all.length, 1, "refusals write nothing");
  await app.close();
});
