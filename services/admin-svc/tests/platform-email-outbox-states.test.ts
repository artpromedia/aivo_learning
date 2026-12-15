/**
 * Platform email operations read the outbox's real state machine: every
 * status is filterable, queued rows are never reported as sent, and a sent
 * row carries the provider message id (issue #43).
 *
 * Pure tab mapping always runs; the route test is DB-backed and skipped
 * without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

test("email tab keys map to outbox statuses; pending never includes sent", async () => {
  const { emailTabStatuses } = await import("../src/routes/settings.js");
  assert.deepEqual(emailTabStatuses("Sent"), ["sent"]);
  assert.deepEqual(emailTabStatuses("Pending"), ["pending", "sending"]);
  assert.deepEqual(emailTabStatuses("Failed"), ["failed", "dead_letter", "bounced", "complained"]);
  assert.deepEqual(emailTabStatuses("Dead letter"), ["dead_letter"]);
  assert.deepEqual(emailTabStatuses("Superseded"), ["superseded"]);
  assert.equal(emailTabStatuses("Delivered"), null);
  assert.equal(emailTabStatuses(undefined), null);
});

test("settings/emails pages every outbox status with provider ids", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, emailOutbox } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { inArray } = await import("drizzle-orm");
  const { registerSettingsRoutes } = await import("../src/routes/settings.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSettingsRoutes(app, db);
  await app.ready();
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000ef",
    role: "PLATFORM_ADMIN",
    email: "email-ops@aivo.dev",
  } as any);
  const auth = { Authorization: `Bearer ${token}` };

  const marker = `emailops${Date.now()}`;
  const statuses = ["pending", "sending", "sent", "failed", "dead_letter", "bounced", "complained", "superseded"];
  const inserted = await db
    .insert(emailOutbox)
    .values(
      statuses.map((status) => ({
        sendKind: "template",
        toEmail: `${marker}-${status}@example.test`,
        templateAlias: "verify_email",
        status,
        providerMessageId: ["sent", "bounced", "complained"].includes(status) ? `pm-${marker}-${status}` : null,
        sentAt: status === "sent" ? new Date() : null,
      })) as any,
    )
    .returning({ id: emailOutbox.id });
  const get = async (qs: string) => {
    const res = await app.inject({ method: "GET", url: `/api/admin-svc/settings/emails?q=${marker}&${qs}`, headers: auth });
    assert.equal(res.statusCode, 200, res.body);
    return res.json() as any;
  };
  const statusesOf = (b: any) => (b.rows as any[]).map((r) => r.status).sort();
  try {
    const all = await get("size=50");
    assert.equal(all.total, statuses.length);
    assert.equal(all.emails.length, all.rows.length, "pre-envelope `emails` key preserved");
    assert.deepEqual(statusesOf(all), [...statuses].sort());
    for (const s of statuses) assert.ok((all.counts[s] ?? 0) >= 1, `counts include ${s}`);

    const pending = await get("tab=Pending");
    assert.deepEqual(statusesOf(pending), ["pending", "sending"]);
    assert.ok(pending.rows.every((r: any) => r.providerMessageId === null), "queued rows have no provider id");

    const sent = await get("tab=Sent");
    assert.deepEqual(statusesOf(sent), ["sent"]);
    assert.equal(sent.rows[0].providerMessageId, `pm-${marker}-sent`);

    assert.deepEqual(statusesOf(await get("tab=Failed")), ["bounced", "complained", "dead_letter", "failed"]);
    assert.deepEqual(statusesOf(await get("status=dead_letter")), ["dead_letter"]);
    assert.deepEqual(statusesOf(await get("status=superseded")), ["superseded"]);

    const page1 = await get("size=3");
    assert.equal(page1.rows.length, 3);
    assert.ok(page1.nextCursor);
    const page2 = await get(`size=3&cursor=${encodeURIComponent(page1.nextCursor)}`);
    const page3 = await get(`size=3&cursor=${encodeURIComponent(page2.nextCursor)}`);
    const seen = [...page1.rows, ...page2.rows, ...page3.rows].map((r: any) => r.id);
    // One multi-row insert: every row shares created_at, so this pins the
    // id tie-break across pages — no row skipped, none repeated.
    assert.equal(new Set(seen).size, statuses.length, "keyset pages cover every row exactly once");
    assert.equal(page3.nextCursor, null);
  } finally {
    await db.delete(emailOutbox).where(inArray(emailOutbox.id, inserted.map((r: any) => r.id)));
    await app.close();
    await closeDb(db);
  }
});

test("D18 T2 (MK-2): masks recipient & subject and blocks email search for non-super/support roles", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, emailOutbox } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { registerSettingsRoutes } = await import("../src/routes/settings.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSettingsRoutes(app, db);
  await app.ready();

  const marker = `t2mask${Date.now()}`;
  const secretEmail = `${marker}.parent@family.example`;
  const secretSubject = `Weekly update for Maya ${marker}`;
  const secretLastError = `550 5.1.1 mailbox unavailable for ${secretEmail}`;
  const [inserted] = await db
    .insert(emailOutbox)
    .values({
      sendKind: "template",
      toEmail: secretEmail,
      subject: secretSubject,
      lastError: secretLastError,
      templateAlias: `weekly_digest_${marker}`,
      status: "sent",
      sentAt: new Date(),
    } as any)
    .returning({ id: emailOutbox.id });

  const makeAuth = async (role: string) => ({
    Authorization: `Bearer ${await signJWT({
      sub: "00000000-0000-0000-0000-0000000000f2",
      role,
      email: `${role.toLowerCase()}@aivo.dev`,
    } as any)}`,
  });

  try {
    const mktAuth = await makeAuth("MARKETING");
    const mktByTemplate = await app.inject({
      method: "GET",
      url: `/api/admin-svc/settings/emails?template=weekly_digest_${marker}`,
      headers: mktAuth,
    });
    assert.equal(mktByTemplate.statusCode, 200, mktByTemplate.body);
    const mktRows = mktByTemplate.json().rows as any[];
    assert.equal(mktRows.length, 1);
    assert.notEqual(mktRows[0].toEmail, secretEmail);
    assert.ok(!mktRows[0].toEmail.includes("family.example"), "domain must be masked");
    assert.equal(mktRows[0].subject, "[redacted]");
    assert.equal(mktRows[0].lastError, "[redacted]");

    const mktSearchEmail = await app.inject({
      method: "GET",
      url: `/api/admin-svc/settings/emails?q=${encodeURIComponent(secretEmail)}`,
      headers: mktAuth,
    });
    assert.equal(mktSearchEmail.statusCode, 200, mktSearchEmail.body);
    assert.equal((mktSearchEmail.json().rows as any[]).length, 0, "email search returns 0 rows for masked role");

    for (const role of ["SUPPORT", "PLATFORM_ADMIN"]) {
      const res = await app.inject({
        method: "GET",
        url: `/api/admin-svc/settings/emails?q=${encodeURIComponent(secretEmail)}`,
        headers: await makeAuth(role),
      });
      assert.equal(res.statusCode, 200, res.body);
      const rows = res.json().rows as any[];
      assert.equal(rows.length, 1, `${role} finds row by email`);
      assert.equal(rows[0].toEmail, secretEmail);
      assert.equal(rows[0].subject, secretSubject);
      assert.equal(rows[0].lastError, secretLastError);
    }
  } finally {
    await db.delete(emailOutbox).where(eq(emailOutbox.id, inserted.id));
    await app.close();
    await closeDb(db);
  }
});
