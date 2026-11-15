/**
 * DELETE /api/consent/:id commits the revocation with its audit row.
 *
 * The route used to set consent_records.revoked_at and only then append the
 * CONSENT_REVOKED audit_events row, outside any transaction: a failed append
 * left a revoked consent with no audit row (round-one review of the
 * deferred-items burn-down; the same defect 87f2e0a40 fixed for the SCIM
 * group and roster writes). Both now commit in one transaction; a failed
 * append rolls the revocation back and the request is a 500 that carries no
 * query text.
 *
 * audit_events.ip_address is varchar(45): an over-long forwarded address
 * makes the append fail, with no mocking (the trick
 * internal-roster-audit-atomicity.test.ts uses). DB-backed; skips without
 * DATABASE_URL.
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

const UNAUDITABLE = { "x-forwarded-for": "f".repeat(80) };

async function world() {
  await initKeys();
  const [tenant] = await db!
    .insert(tenants)
    .values({ name: `Consent revoke ${randomUUID()}`, type: "B2C_FAMILY" })
    .returning();
  const [parent, other] = await db!
    .insert(users)
    .values([
      { tenantId: tenant.id, name: "Revoke Parent", role: "PARENT" },
      { tenantId: tenant.id, name: "Revoke Other Parent", role: "PARENT" },
    ])
    .returning();
  const [childUser] = await db!
    .insert(users)
    .values({ tenantId: tenant.id, name: "Revoke Child", role: "LEARNER" })
    .returning();
  await db!
    .insert(learners)
    .values({ tenantId: tenant.id, userId: childUser.id, parentId: parent.id, name: "Revoke Child", dateOfBirth: "2016-01-01" });
  const [record] = await db!
    .insert(consentRecords)
    .values({ parentId: parent.id, childId: childUser.id, consentType: "data_processing", version: "1.0" })
    .returning();
  const app = Fastify();
  (app as any).db = db;
  await registerConsentRoutes(app);
  await app.ready();
  const as = async (sub: string) => ({
    authorization: `Bearer ${await signJWT({ sub, tenantId: tenant.id, role: "PARENT" } as any)}`,
  });
  const revoked = async () =>
    (await db!.select().from(consentRecords).where(eq(consentRecords.id, record.id)))[0].revokedAt;
  const audits = async () =>
    (
      await db!
        .select()
        .from(auditEvents)
        .where(and(eq(auditEvents.resourceId, record.id), eq(auditEvents.eventType, "CONSENT_REVOKED")))
    ).length;
  return { app, parent, other, record, as, revoked, audits };
}

test("a failed audit append rolls the revocation back and answers a generic 500", { skip: !db }, async () => {
  const w = await world();
  const res = await w.app.inject({
    method: "DELETE",
    url: `/api/consent/${w.record.id}`,
    headers: { ...(await w.as(w.parent.id)), ...UNAUDITABLE },
  });
  assert.equal(res.statusCode, 500, res.body);
  assert.equal(/insert into|update |Failed query|audit_events|consent_records/i.test(res.body), false, "no query text reaches the caller");
  assert.equal(await w.revoked(), null, "the revocation must not commit without its audit row");
  assert.equal(await w.audits(), 0);
  await w.app.close();
});

test("a revocation commits with exactly one CONSENT_REVOKED audit row", { skip: !db }, async () => {
  const w = await world();
  const res = await w.app.inject({
    method: "DELETE",
    url: `/api/consent/${w.record.id}`,
    headers: await w.as(w.parent.id),
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().id, w.record.id);
  assert.ok(await w.revoked(), "revoked_at is set");
  assert.equal(await w.audits(), 1);
  await w.app.close();
});

test("another parent's, an unknown and a non-UUID id are 404 and write nothing", { skip: !db }, async () => {
  const w = await world();
  for (const [sub, id] of [
    [w.other.id, w.record.id],
    [w.parent.id, randomUUID()],
    [w.parent.id, "not-a-uuid"],
  ] as const) {
    const res = await w.app.inject({ method: "DELETE", url: `/api/consent/${id}`, headers: await w.as(sub) });
    assert.equal(res.statusCode, 404, `${id}: ${res.body}`);
  }
  assert.equal(await w.revoked(), null);
  assert.equal(await w.audits(), 0);
  await w.app.close();
});

test("a repeat revoke keeps the first revocation time and its one audit row, and answers as the first did (P1 review)", { skip: !db }, async () => {
  // The route used to overwrite revoked_at on every DELETE and append a
  // second CONSENT_REVOKED row; the first revocation time is evidence.
  const w = await world();
  const first = await w.app.inject({ method: "DELETE", url: `/api/consent/${w.record.id}`, headers: await w.as(w.parent.id) });
  assert.equal(first.statusCode, 200, first.body);
  const firstAt = await w.revoked();
  assert.ok(firstAt);
  await new Promise((r) => setTimeout(r, 20));
  const again = await w.app.inject({ method: "DELETE", url: `/api/consent/${w.record.id}`, headers: await w.as(w.parent.id) });
  assert.equal(again.statusCode, 200, again.body);
  assert.deepEqual(again.json(), first.json(), "the repeat answers with the first revocation's record");
  assert.equal((await w.revoked())!.getTime(), firstAt!.getTime(), "revoked_at is not overwritten");
  assert.equal(await w.audits(), 1, "no second CONSENT_REVOKED row");
  // Another parent still cannot learn the record exists.
  const other = await w.app.inject({ method: "DELETE", url: `/api/consent/${w.record.id}`, headers: await w.as(w.other.id) });
  assert.equal(other.statusCode, 404, other.body);
  await w.app.close();
});
