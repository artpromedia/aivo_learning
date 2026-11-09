/**
 * The staff-invitation delivery lifecycle (admin-estate Prompt 4, finding 7)
 * end to end over the real routes and the real database:
 *
 *   - creating an invite commits the row + audit + operation receipt + the
 *     outbox email TOGETHER and answers with the operation summary, the
 *     one-time inviteUrl and deliveryStatus "queued" — never "sent";
 *   - the directory reports the SEPARATED states: email_queued before the
 *     worker runs, email_delivered after a successful drain,
 *     email_failed (retryable) after the pipeline exhausts retries;
 *   - a failed delivery is replayable per-invite via resend (token
 *     rotation + fresh outbox row) with a per-invite cooldown;
 *   - copy-link rotates the token, audits, and never emails;
 *   - revoking cancels undelivered emails in the same transaction;
 *   - the raw invite URL is scrubbed from delivered outbox rows;
 *   - duplicate create with the same Idempotency-Key replays (one row),
 *     and a duplicate pending email answers 409.
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants, schools, schoolAdminAssignments, adaptiveEventOutbox } =
    await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolRoutes } = await import("../src/routes/school");
  const { createIdentityOutboxDeliver, runIdentityOutboxTick, IDENTITY_SOURCE } = await import(
    "../src/lib/staff-invite-operations"
  );
  const { eq, sql, and } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerSchoolRoutes(app as any);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Invite District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `Invite Campus ${stamp}` } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `invite-admin-${stamp}@aivo.dev`,
      name: "Invite Admin",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
      schoolId: school.id,
      passwordHash: "x",
    } as any)
    .returning();
  await db.insert(schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: admin.id,
    schoolId: school.id,
    role: "SCHOOL_ADMIN",
  } as any);
  const token = await signJWT({
    sub: admin.id,
    role: "SCHOOL_ADMIN",
    email: admin.email,
    name: "Invite Admin",
    tenantId: tenant.id,
    schoolId: school.id,
  } as any);

  return {
    app,
    db,
    tenant,
    school,
    admin,
    stamp,
    headers: { authorization: `Bearer ${token}` },
    adaptiveEventOutbox,
    eq,
    sql,
    and,
    createIdentityOutboxDeliver,
    runIdentityOutboxTick,
    IDENTITY_SOURCE,
  };
}

const log = { info: () => undefined, warn: () => undefined } as any;

/**
 * The outbox contract is at-least-once EVENTUAL delivery. The drain is
 * source-scoped and parallel test files enqueue onto the same source —
 * invite emails AND curriculum-publication rows for brain-svc (which fail
 * retryable here: BRAIN_SVC_URL is unset in tests) — so one 25-row batch
 * may not include our row. Tick until the predicate holds, bounded.
 */
async function tickUntil(
  b: Awaited<ReturnType<typeof bootstrap>>,
  deliver: Parameters<typeof b.runIdentityOutboxTick>[1],
  done: () => boolean | Promise<boolean>,
  maxTicks = 12,
) {
  const total = { requeued: 0, claimed: 0, delivered: 0, retried: 0, deadLettered: 0, scrubbed: 0 };
  for (let i = 0; i < maxTicks; i++) {
    if (await done()) break;
    const t = await b.runIdentityOutboxTick(b.db, deliver, log);
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += t[k];
    if (t.claimed === 0) break;
  }
  return total;
}

test("invite → queued → delivered lifecycle, with idempotent create", { skip: SKIP }, async () => {
  const b = await bootstrap();
  try {
    const email = `t-${b.stamp}@aivo.dev`;
    const idemKey = `invite-${b.stamp}`;
    const create = () =>
      b.app.inject({
        method: "POST",
        url: `/api/school/teachers?schoolId=${b.school.id}`,
        headers: { ...b.headers, "idempotency-key": idemKey },
        payload: { email, name: "Terry Teacher" },
      });

    const res = await create();
    assert.equal(res.statusCode, 200);
    const body = res.json() as any;
    assert.ok(body.invite.id);
    assert.match(body.inviteUrl, /\/accept-invite\?token=/);
    assert.equal(body.operation.persistenceStatus, "committed");
    assert.equal(body.operation.auditStatus, "confirmed");
    assert.equal(body.operation.deliveryStatus, "queued");

    // Directory truth BEFORE any worker runs: email_queued, never "sent".
    const list1 = await b.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    const invite1 = (list1.json() as any).pendingInvites.find((i: any) => i.email === email);
    assert.equal(invite1.state, "email_queued");
    assert.equal(invite1.delivery.queued, 1);

    // Idempotent duplicate: replayed, same operation id, no inviteUrl leak.
    const dup = await create();
    assert.equal(dup.statusCode, 200);
    const dupBody = dup.json() as any;
    assert.equal(dupBody.operation.operationId, body.operation.operationId);
    assert.equal(dupBody.operation.replayed, true);
    assert.equal(dupBody.inviteUrl, undefined);

    // The worker delivers to comms-svc (stubbed): state flips to delivered
    // and the raw URL is scrubbed from the durable row.
    const sent: any[] = [];
    const deliver = b.createIdentityOutboxDeliver({
      commsBaseUrl: "http://comms.test",
      internalKey: "k",
      fetchImpl: (async (_url: string, init: any) => {
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200 } as any;
      }) as any,
      log,
    });
    const tick = await tickUntil(b, deliver, () => sent.some((m) => m.to === email));
    assert.ok(tick.delivered >= 1);
    // The drain is source-scoped and the suite runs files in parallel, so
    // other tests' invite emails may ride the same batch — pin to ours.
    const mine = sent.filter((m) => m.to === email);
    assert.equal(mine.length, 1);
    assert.match(mine[0].inviteUrl, /accept-invite/);

    const list2 = await b.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    const invite2 = (list2.json() as any).pendingInvites.find((i: any) => i.email === email);
    assert.equal(invite2.state, "email_delivered");
    assert.deepEqual(invite2.delivery, {
      queued: 0,
      accepted: 1,
      failed: 0,
      retryable: false,
      latest: "delivered",
    });

    const [outboxRow] = await b.db
      .select()
      .from(b.adaptiveEventOutbox)
      .where(b.sql`${b.adaptiveEventOutbox.payload} ->> 'inviteId' = ${invite2.id}`);
    assert.equal(outboxRow.status, "delivered");
    assert.equal((outboxRow.payload as any).inviteUrl, undefined);
    assert.equal((outboxRow.payload as any).to, email);

    // A second OPEN invite for the same email is a 409 conflict.
    const conflict = await b.app.inject({
      method: "POST",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
      payload: { email, name: "Terry Again" },
    });
    assert.equal(conflict.statusCode, 409);
  } finally {
    await b.app.close();
  }
});

test("failed delivery → email_failed → resend rotates and recovers", { skip: SKIP }, async () => {
  const b = await bootstrap();
  try {
    const email = `f-${b.stamp}@aivo.dev`;
    const created = await b.app.inject({
      method: "POST",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
      payload: { email, name: "Fiona Failing" },
    });
    assert.equal(created.statusCode, 200);
    const inviteId = (created.json() as any).invite.id;
    const firstUrl = (created.json() as any).inviteUrl as string;

    // Exhaust the pipeline: comms answers 500 until the row dead-letters.
    const failingDeliver = b.createIdentityOutboxDeliver({
      commsBaseUrl: "http://comms.test",
      internalKey: "k",
      fetchImpl: (async () => ({ ok: false, status: 500 })) as any,
      log,
    });
    // maxAttempts defaults to 8; force the terminal state quickly.
    await b.db
      .update(b.adaptiveEventOutbox)
      .set({ maxAttempts: 1 })
      .where(b.sql`${b.adaptiveEventOutbox.payload} ->> 'inviteId' = ${inviteId}`);
    const tick = await tickUntil(b, failingDeliver, async () => {
      const [row] = await b.db
        .select()
        .from(b.adaptiveEventOutbox)
        .where(b.sql`${b.adaptiveEventOutbox.payload} ->> 'inviteId' = ${inviteId}`);
      return row?.status === "dead_letter";
    });
    assert.ok(tick.deadLettered >= 1);

    const list = await b.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    const inviteRow = (list.json() as any).pendingInvites.find((i: any) => i.id === inviteId);
    assert.equal(inviteRow.state, "email_failed");
    assert.equal(inviteRow.delivery.retryable, true);

    // The operation's receipt-level delivery status agrees (dead letter →
    // failed, manual retry available). Receipt truth is covered in depth by
    // the db-layer tests; here we assert the invite-level projection only.

    // Resend: rotates the token, enqueues a NEW email; the old link dies.
    const resend = await b.app.inject({
      method: "POST",
      url: `/api/school/teachers/invites/${inviteId}/resend?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    assert.equal(resend.statusCode, 200);
    assert.equal((resend.json() as any).operation.deliveryStatus, "queued");

    // Cooldown: an immediate second resend is refused with Retry-After.
    const tooSoon = await b.app.inject({
      method: "POST",
      url: `/api/school/teachers/invites/${inviteId}/resend?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    assert.equal(tooSoon.statusCode, 429);
    assert.equal(tooSoon.headers["retry-after"], "60");

    // The resent email delivers with a DIFFERENT link than the original.
    const sent: any[] = [];
    const okDeliver = b.createIdentityOutboxDeliver({
      commsBaseUrl: "http://comms.test",
      internalKey: "k",
      fetchImpl: (async (_url: string, init: any) => {
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200 } as any;
      }) as any,
      log,
    });
    await tickUntil(b, okDeliver, () => sent.some((m) => m.to === email));
    const mine = sent.filter((m) => m.to === email);
    assert.equal(mine.length, 1);
    assert.notEqual(mine[0].inviteUrl, firstUrl);

    const after = await b.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    const afterRow = (after.json() as any).pendingInvites.find((i: any) => i.id === inviteId);
    // Recency truth (release-certification fix): the resend ROTATED the
    // token, voiding the dead-lettered original — the LATEST email
    // delivered, so the invite is delivered. The historical failure stays
    // countable in the snapshot without pinning the state.
    assert.equal(afterRow.delivery.accepted, 1);
    assert.equal(afterRow.delivery.failed, 1);
    assert.equal(afterRow.delivery.latest, "delivered");
    assert.equal(afterRow.state, "email_delivered");
  } finally {
    await b.app.close();
  }
});

test("copy-link rotates without emailing; revoke cancels pending email", { skip: SKIP }, async () => {
  const b = await bootstrap();
  try {
    const email = `l-${b.stamp}@aivo.dev`;
    const created = await b.app.inject({
      method: "POST",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
      payload: { email, name: "Lina Link" },
    });
    const inviteId = (created.json() as any).invite.id;
    const originalUrl = (created.json() as any).inviteUrl as string;

    const link = await b.app.inject({
      method: "POST",
      url: `/api/school/teachers/invites/${inviteId}/link?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    assert.equal(link.statusCode, 200);
    const linkBody = link.json() as any;
    assert.match(linkBody.inviteUrl, /accept-invite/);
    assert.notEqual(linkBody.inviteUrl, originalUrl);
    // No delivery side-effects: the link operation enqueues nothing.
    assert.equal(linkBody.operation.deliveryStatus, "none");

    // Revoke BEFORE the queued create-email delivered: the email row is
    // canceled in the same transaction (dead-letter, explicit reason).
    const revoke = await b.app.inject({
      method: "DELETE",
      url: `/api/school/teachers/invites/${inviteId}?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    assert.equal(revoke.statusCode, 200);
    assert.equal((revoke.json() as any).success, true);

    const rows = await b.db
      .select()
      .from(b.adaptiveEventOutbox)
      .where(b.sql`${b.adaptiveEventOutbox.payload} ->> 'inviteId' = ${inviteId}`);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "dead_letter");
    assert.match(rows[0].lastError ?? "", /revoked/);

    // Nothing delivers for a revoked invite (other tests' emails may still
    // ride this drain — pin to this invite's address).
    const sent: any[] = [];
    const deliver = b.createIdentityOutboxDeliver({
      commsBaseUrl: "http://comms.test",
      internalKey: "k",
      fetchImpl: (async (_url: string, init: any) => {
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200 } as any;
      }) as any,
      log,
    });
    await b.runIdentityOutboxTick(b.db, deliver, log);
    assert.equal(sent.filter((m) => m.to === email).length, 0);

    // And the directory no longer lists it as pending.
    const list = await b.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${b.school.id}`,
      headers: b.headers,
    });
    assert.equal(
      (list.json() as any).pendingInvites.find((i: any) => i.id === inviteId),
      undefined,
    );
  } finally {
    await b.app.close();
  }
});
