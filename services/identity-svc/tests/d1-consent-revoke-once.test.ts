/**
 * Round 2 D1 — a repeated consent revocation records no second event.
 *
 * `DELETE /api/impersonation/consents/:id` used to append a
 * `support.consent.revoked` audit event on every call, so a second DELETE
 * showed a second revocation in both evidence reads. The event is now
 * conditional on the row actually changing state; the repeat is still a 200
 * (idempotent success) and says `alreadyRevoked: true`, with the original
 * `revokedAt`. Concurrent revokes serialize on the row lock: one event.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb, tenants, users, learners, sessions } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerSupportConsentRoutes } from "../src/routes/support-consents.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.D1_CAPTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2) + "\n");
}

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

async function world() {
  const [tenant] = await db!.insert(tenants).values({ name: "D1 consent revoke", type: "B2C_FAMILY" }).returning();
  const [parent] = await db!
    .insert(users)
    .values({ tenantId: tenant.id, name: "D1 Parent", role: "PARENT" })
    .returning();
  const children = await db!
    .insert(users)
    .values([1, 2].map((i) => ({ tenantId: tenant.id, name: `D1 Child ${i}`, role: "LEARNER" as const })))
    .returning();
  await db!.insert(learners).values(
    children.map((c: any) => ({
      tenantId: tenant.id,
      userId: c.id,
      parentId: parent.id,
      name: c.name,
      dateOfBirth: new Date("2015-01-01"),
    })),
  );
  const [login] = await db!
    .insert(sessions)
    .values({ userId: parent.id, refreshToken: randomUUID(), expiresAt: new Date(Date.now() + 3600000) })
    .returning();
  return { tenant, parent, children, login };
}

test("D1: a repeated consent revoke is an idempotent success with one event", { skip: !db }, async () => {
  await initKeys();
  const w = await world();
  const app = Fastify();
  registerSupportConsentRoutes(app, db);
  const token = await signJWT({ sub: w.parent.id, sid: w.login.id, tenantId: w.tenant.id, role: "PARENT" });
  const headers = { authorization: `Bearer ${token}` };
  const events = async (id: string) =>
    Number(
      rows(
        await db!.execute(
          sql`SELECT count(*)::int AS n FROM audit_events WHERE event_type='support.consent.revoked' AND resource_id=${id}`,
        ),
      )[0].n,
    );
  const grant = async (subjectUserId: string) => {
    const r = await app.inject({
      method: "POST",
      url: "/api/impersonation/consents",
      headers,
      payload: { subjectUserId, affirmed: true, expiresInSeconds: 3600 },
    });
    assert.equal(r.statusCode, 201, r.body);
    return r.json().id as string;
  };
  const revoke = (id: string) => app.inject({ method: "DELETE", url: `/api/impersonation/consents/${id}`, headers });
  try {
    // Sequential repeat.
    const id = await grant(w.children[0].id);
    const first = await revoke(id);
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().revoked, true);
    assert.equal(first.json().alreadyRevoked, false);
    assert.ok(first.json().revokedAt);
    capture("d1-consent-revoke.200.first", first.statusCode, first.json());
    assert.equal(await events(id), 1);

    const second = await revoke(id);
    assert.equal(second.statusCode, 200, second.body);
    assert.equal(second.json().revoked, true);
    assert.equal(second.json().alreadyRevoked, true);
    assert.equal(second.json().revokedAt, first.json().revokedAt, "the original revocation time is kept");
    capture("d1-consent-revoke.200.repeat", second.statusCode, second.json());
    assert.equal(await events(id), 1, "no second revocation event");
    assert.equal((await revoke(id)).statusCode, 200);
    assert.equal(await events(id), 1);

    // Concurrent revokes: exactly one changes state, exactly one event.
    const id2 = await grant(w.children[1].id);
    const results = await Promise.all([revoke(id2), revoke(id2), revoke(id2)]);
    for (const r of results) assert.equal(r.statusCode, 200, r.body);
    assert.equal(results.filter((r) => r.json().alreadyRevoked === false).length, 1);
    assert.equal(await events(id2), 1);

    // Unknown consent: still a 404, no event.
    const missing = randomUUID();
    assert.equal((await revoke(missing)).statusCode, 404);
    assert.equal(await events(missing), 0);
  } finally {
    await app.close();
  }
});
