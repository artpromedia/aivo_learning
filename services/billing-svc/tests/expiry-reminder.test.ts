/**
 * Sprint 7 — billing expiry-reminder service tests. (Tasks #54, #63, #65)
 *
 * Confirms that the service no longer crashes with `ReferenceError: sql is not
 * defined` when executed against a stub DB. The unit suite passes a fake `db`
 * with `execute` so the import-bug regression — which only ever fires the SQL
 * — is caught here.
 *
 * The DEFAULT sender path is exercised against a stub HTTP server: the old
 * implementation POSTed to a route that never existed (`/api/comms/notifications`)
 * with no internal key, so these tests pin the real contract — comms-svc's
 * /api/comms/internal/renewal-reminder with x-internal-key + subscriptionId
 * and periodEnd in the body.
 */
import { test } from "node:test";
import assert from "node:assert";
import http from "node:http";
import { runDailyExpiryBatch } from "../src/lib/expiryReminderService.js";

function makeStubDb(rows: any[]) {
  const queries: string[] = [];
  return {
    queries,
    execute(q: any) {
      queries.push(
        q?.queryChunks?.map((c: any) => (typeof c === "string" ? c : "?")).join("") ?? "",
      );
      // The first query is the SELECT, subsequent queries are the INSERT and DELETE.
      // Return rows for the SELECT, empty for everything else.
      if (queries.length === 1) return Promise.resolve({ rows });
      return Promise.resolve({ rows: [] });
    },
  };
}

test("runs without ReferenceError when there are no due rows", async () => {
  const db = makeStubDb([]);
  const result = await runDailyExpiryBatch({
    db,
    sendReminder: async () => ({ ok: true }),
  });
  assert.equal(result.status, "ok");
  assert.equal(result.sent, 0);
  assert.equal(result.failed, 0);
});

test("counts sent + failed per row", async () => {
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const db = makeStubDb([
    { id: "s1", user_id: "u1", current_period_end: future },
    { id: "s2", user_id: "u2", current_period_end: future },
    { id: "s3", user_id: "u3", current_period_end: future },
  ]);
  const result = await runDailyExpiryBatch({
    db,
    sendReminder: async ({ subscriptionId }) =>
      subscriptionId === "s2" ? { ok: false, error: "boom" } : { ok: true },
  });
  assert.equal(result.sent, 2);
  assert.equal(result.failed, 1);
  assert.equal(result.status, "partial");
});

test("reports `failed` when nothing went out", async () => {
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const db = makeStubDb([{ id: "s1", user_id: "u1", current_period_end: future }]);
  const result = await runDailyExpiryBatch({
    db,
    sendReminder: async () => ({ ok: false, error: "down" }),
  });
  assert.equal(result.status, "failed");
});

// ─── Default sender path (no injected stub function) ────────────────────────

interface CapturedRequest {
  url: string | undefined;
  headers: http.IncomingHttpHeaders;
  body: any;
}

/** Stub comms-svc: records every request and answers with `statusCode`. */
async function withStubComms(
  statusCode: number,
  fn: (received: CapturedRequest[]) => Promise<void>,
): Promise<void> {
  const received: CapturedRequest[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      received.push({ url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : null });
      res.writeHead(statusCode, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "queued" }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  const prevUrl = process.env.COMMS_SVC_URL;
  const prevKey = process.env.INTERNAL_SERVICE_KEY;
  process.env.COMMS_SVC_URL = `http://127.0.0.1:${port}`;
  process.env.INTERNAL_SERVICE_KEY = "expiry-test-key";
  try {
    await fn(received);
  } finally {
    if (prevUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = prevUrl;
    if (prevKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
    else process.env.INTERNAL_SERVICE_KEY = prevKey;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("default sender hits /api/comms/internal/renewal-reminder with the internal key", async () => {
  await withStubComms(200, async (received) => {
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const db = makeStubDb([{ id: "sub-row-1", user_id: "u1", current_period_end: future }]);
    // No sendReminder injected — this exercises defaultSendReminder for real.
    const result = await runDailyExpiryBatch({ db });
    assert.equal(result.sent, 1);
    assert.equal(result.failed, 0);
    assert.equal(result.status, "ok");

    assert.equal(received.length, 1);
    const req = received[0]!;
    assert.equal(req.url, "/api/comms/internal/renewal-reminder");
    assert.equal(req.headers["x-internal-key"], "expiry-test-key");
    // subscriptionId + periodEnd are the comms-side dedupe/latch key.
    assert.equal(req.body.subscriptionId, "sub-row-1");
    assert.equal(req.body.parentId, "u1");
    assert.equal(req.body.periodEnd, future.toISOString());
    assert.match(String(req.body.renewalUrl), /\/parent\/settings\/billing$/);
  });
});

test("default sender surfaces a non-2xx comms response as a failed send", async () => {
  await withStubComms(500, async (received) => {
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const db = makeStubDb([{ id: "sub-row-2", user_id: "u2", current_period_end: future }]);
    const result = await runDailyExpiryBatch({ db });
    assert.equal(result.sent, 0);
    assert.equal(result.failed, 1);
    assert.equal(result.status, "failed");
    assert.equal(received.length, 1);
  });
});
