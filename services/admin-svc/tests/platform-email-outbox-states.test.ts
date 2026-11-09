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
