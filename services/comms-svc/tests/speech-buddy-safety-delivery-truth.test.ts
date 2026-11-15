/**
 * X14: POST /api/comms/internal/speech-buddy-safety used to answer 200
 * {status:"ok"} even when every send failed, so its only caller (ai-svc
 * speech_buddy/events.py) believed a human had been told and kept no copy;
 * and the audit append swallowed its errors with no trace in the response.
 * These tests pin the truthful contract:
 *
 *   - every send failed, hard flag: the flag is written to the safety queue
 *     and the route answers 202 "queued" (500 when the queue write fails),
 *     never 200 "ok";
 *   - X13: the queue is the Postgres store (here its in-memory twin), never
 *     the pod's file system: SAFETY_QUEUE_DIR points at an empty directory
 *     that must stay empty;
 *   - the moderator send failed but the guardian's was accepted: the missing
 *     moderator page is queued like an unconfigured moderator's
 *     (moderator "send_failed_queued", status "partial");
 *   - the guardian send failed but the moderator's was accepted: 200
 *     "partial", no queue entry;
 *   - every send failed, soft flag (no queue): 500;
 *   - the audit append failed: the delivery answer stands and the body
 *     carries audit:"failed"; ops is paged once for it (X14, owner accepted
 *     the recommended default on 2026-11-15), with ids and counts only, and
 *     a pager that throws does not change the answer.
 *
 * Runs without DATABASE_URL: the email outbox and the audit chain are
 * replaced by an in-memory stub that can be told to fail for one address or
 * for every audit append, and the safety queue by MemorySafetyQueueStore
 * (lib/safety-queue.ts), which can be told to fail every write. Synthetic
 * data only.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const INTERNAL_TOKEN = "x14-delivery-truth-internal-token";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;
const ROUTE = "/api/comms/internal/speech-buddy-safety";
const GUARDIAN = "guardian-x14@guardian-x14.invalid";
const MODERATOR = "moderator-x14@moderator-x14.invalid";
const ENV_KEYS = [
  "NODE_ENV",
  "SAFETY_MODERATOR_EMAIL",
  "SAFETY_QUEUE_DIR",
  "SAFETY_HARD_FLAG_FAIL_FATAL",
  "EMAIL_OUTBOX_DISABLED",
] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

/** Every string reachable from a drizzle SQL object (its bound params). */
function strings(value: unknown, seen = new WeakSet<object>(), out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    for (const v of Object.values(value)) strings(v, seen, out);
  }
  return out;
}

const stub = {
  failSendTo: new Set<string>(),
  failAudit: false,
  outbox: [] as string[],
  audits: [] as Array<Record<string, any>>,
};

const fakeDb = {
  async execute(query: unknown) {
    const params = strings(query);
    const to = [GUARDIAN, MODERATOR].find((a) => params.includes(a));
    if (to && stub.failSendTo.has(to)) throw new Error("synthetic outbox failure");
    if (to) stub.outbox.push(to);
    return { rows: [{ id: crypto.randomUUID(), inserted: true }] };
  },
  async transaction(run: (tx: any) => Promise<unknown>) {
    if (stub.failAudit) throw new Error("synthetic audit failure");
    const tx = {
      execute: async () => ({ rows: [] }),
      insert: () => ({
        values: (row: Record<string, any>) => ({
          returning: async () => {
            stub.audits.push(row);
            return [row];
          },
        }),
      }),
    };
    return run(tx);
  },
};

const pages: Array<Record<string, any>> = [];
let pagerThrows = false;

let app: any;
let queueDir = "";
let queue: any;

before(async () => {
  queueDir = await mkdtemp(path.join(tmpdir(), "x14-safety-queue-"));
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(fakeDb);
  const { MemorySafetyQueueStore, setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  queue = new MemorySafetyQueueStore();
  setSafetyQueueStore(queue);
  const { setCommsOpsPager } = await import("../src/lib/ops-pager.js");
  setCommsOpsPager(async (input) => {
    if (pagerThrows) throw new Error("synthetic pager failure");
    pages.push(input);
  });
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, fakeDb as any);
  await app.ready();
});

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.NODE_ENV = "production";
  process.env.SAFETY_MODERATOR_EMAIL = MODERATOR;
  process.env.SAFETY_QUEUE_DIR = queueDir;
  stub.failSendTo.clear();
  stub.failAudit = false;
  stub.outbox = [];
  stub.audits = [];
  queue.failWrites = false;
  pages.length = 0;
  pagerThrows = false;
});

after(async () => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
  await app?.close();
  const { setCommsOpsPager } = await import("../src/lib/ops-pager.js");
  setCommsOpsPager(null);
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  const { setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  setSafetyQueueStore(null);
  await rm(queueDir, { recursive: true, force: true });
});

function flag(overrides: Record<string, unknown> = {}) {
  return {
    learnerIdHash: "0".repeat(64),
    category: "self_harm",
    severity: "hard",
    correlationId: `x14-${crypto.randomBytes(4).toString("hex")}`,
    ageBand: "8-10",
    raisedAt: "2026-11-15T00:00:00.000Z",
    ...overrides,
  };
}

async function post(payload: Record<string, unknown>) {
  return app.inject({ method: "POST", url: ROUTE, headers: { "x-internal-key": INTERNAL_TOKEN }, payload });
}

async function queued(correlationId: string): Promise<Record<string, any> | null> {
  // X13: the pod file system is never the queue.
  assert.deepEqual(await readdir(queueDir), [], "nothing is written under SAFETY_QUEUE_DIR");
  return queue.byCorrelationId(correlationId) ?? null;
}

function lastAudit(correlationId: string): Record<string, any> | undefined {
  return stub.audits.filter((a) => a.resourceId === correlationId).at(-1)?.details;
}

test("every send accepted: 200 ok, nothing queued, no audit flag", async () => {
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "ok");
  assert.equal(res.json().moderator, undefined);
  assert.equal(res.json().audit, undefined);
  assert.deepEqual(stub.outbox.sort(), [GUARDIAN, MODERATOR].sort());
  assert.equal(await queued(payload.correlationId), null);
  assert.equal(lastAudit(payload.correlationId)?.moderatorPaged, true);
});

test("hard flag, every send failed: queued and 202, never 200 ok", async () => {
  stub.failSendTo.add(GUARDIAN).add(MODERATOR);
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 202, res.body);
  assert.equal(res.json().status, "queued");
  assert.equal(res.json().moderator, "send_failed_queued");
  assert.equal(res.json().results.length, 2);
  assert.ok(res.json().results.every((r: { status: string }) => r.status === "failed"));
  const entry = await queued(payload.correlationId);
  assert.ok(entry, "the flag is in the safety queue");
  assert.equal(entry.reason, "send_failed");
  assert.equal(entry.sentAt, null, "unsent until the resend job pages the moderator");
  assert.doesNotMatch(JSON.stringify(entry), /@/);
  const audit = lastAudit(payload.correlationId);
  assert.equal(audit?.moderatorPaged, false);
  assert.equal(audit?.moderatorQueued, true);
  assert.equal(audit?.acceptedCount, 0);
});

test("hard flag, moderator only, its send failed: queued and 202", async () => {
  stub.failSendTo.add(MODERATOR);
  const payload = flag({ category: "abuse_disclosure" });
  const res = await post(payload);
  assert.equal(res.statusCode, 202, res.body);
  assert.equal(res.json().status, "queued");
  assert.ok(await queued(payload.correlationId));
});

test("hard flag, every send failed and the queue is unwritable: 500 so the caller keeps its copy", async () => {
  stub.failSendTo.add(GUARDIAN).add(MODERATOR);
  queue.failWrites = true;
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 500, res.body);
  assert.equal(res.json().moderator, "send_failed_unqueued");
  assert.notEqual(res.json().status, "ok");
  assert.notEqual(res.json().status, "queued");
  assert.equal(await queued(payload.correlationId), null);
});

test("moderator send failed, guardian accepted: the missing page is queued; status partial", async () => {
  stub.failSendTo.add(MODERATOR);
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "partial");
  assert.equal(res.json().moderator, "send_failed_queued");
  assert.deepEqual(stub.outbox, [GUARDIAN]);
  const entry = await queued(payload.correlationId);
  assert.ok(entry);
  assert.equal(entry.reason, "send_failed");
  assert.equal(entry.sentAt, null);
  assert.equal(lastAudit(payload.correlationId)?.moderatorQueued, true);
});

test("moderator send failed, guardian accepted, SAFETY_HARD_FLAG_FAIL_FATAL=1: 500, the guardian is still emailed", async () => {
  stub.failSendTo.add(MODERATOR);
  process.env.SAFETY_HARD_FLAG_FAIL_FATAL = "1";
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 500, res.body);
  assert.deepEqual(stub.outbox, [GUARDIAN]);
  assert.ok(await queued(payload.correlationId));
});

test("guardian send failed, moderator accepted: 200 partial, nothing queued", async () => {
  stub.failSendTo.add(GUARDIAN);
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "partial");
  assert.equal(res.json().moderator, undefined);
  assert.deepEqual(stub.outbox, [MODERATOR]);
  assert.equal(await queued(payload.correlationId), null);
});

test("soft flag, its only send failed: 500, never 200 ok", async () => {
  stub.failSendTo.add(GUARDIAN);
  const payload = flag({ to: GUARDIAN, severity: "soft", category: "profanity" });
  const res = await post(payload);
  assert.equal(res.statusCode, 500, res.body);
  assert.equal(res.json().results[0].status, "failed");
  assert.equal(await queued(payload.correlationId), null);
});

test("audit append failed: the delivery answer stands and the body says audit failed", async () => {
  stub.failAudit = true;
  const payload = flag({ to: GUARDIAN });
  const res = await post(payload);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "ok");
  assert.equal(res.json().audit, "failed");
  assert.deepEqual(stub.outbox.sort(), [GUARDIAN, MODERATOR].sort());
  // X14: ops is paged once for the missing audit row, with ids and counts only.
  assert.equal(pages.length, 1);
  assert.equal(pages[0].severity, "warning");
  assert.equal(pages[0].title, "Speech Buddy safety alert sent without its audit row");
  assert.equal(pages[0].context.correlationId, payload.correlationId);
  assert.equal(pages[0].context.acceptedCount, 2);
  assert.equal(pages[0].context.moderatorPaged, true);
  const text = JSON.stringify(pages[0]);
  for (const secret of [GUARDIAN, MODERATOR, payload.learnerIdHash]) assert.ok(!text.includes(secret), "no address or learner hash in the page");
});

test("audit append failed and the pager throws: the delivery answer still stands", async () => {
  stub.failAudit = true;
  pagerThrows = true;
  const res = await post(flag({ to: GUARDIAN }));
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "ok");
  assert.equal(res.json().audit, "failed");
});

test("audit append failed and the pager hangs: the answer does not wait for the page", async () => {
  // X14: ai-svc gives this route 2 s (events.py); OpsAlertClient.page can
  // take up to its 5 s attempt timeout. An answer held for the page would
  // make ai-svc queue and re-send the flag, paging the moderator twice.
  stub.failAudit = true;
  const { setCommsOpsPager } = await import("../src/lib/ops-pager.js");
  let released = false;
  let release: () => void = () => {};
  const hanging = new Promise<void>((resolve) => { release = () => { released = true; resolve(); }; });
  setCommsOpsPager(async (input) => {
    pages.push(input);
    await hanging;
  });
  try {
    const answered = await Promise.race([
      post(flag({ to: GUARDIAN })).then((res: any) => res),
      new Promise((resolve) => setTimeout(() => resolve("timed_out"), 1500)),
    ]);
    assert.notEqual(answered, "timed_out", "the route answered while the page was still pending");
    assert.equal((answered as any).statusCode, 200, (answered as any).body);
    assert.equal((answered as any).json().audit, "failed");
    assert.equal(pages.length, 1, "the page was still raised");
    assert.equal(released, false);
  } finally {
    release();
    setCommsOpsPager(async (input) => {
      if (pagerThrows) throw new Error("synthetic pager failure");
      pages.push(input);
    });
  }
});

test("an audit row that was written raises no ops alert", async () => {
  const res = await post(flag({ to: GUARDIAN }));
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().audit, undefined);
  assert.equal(pages.length, 0);
});

test("emitCommsAudit reports whether the row was written", async () => {
  const { emitCommsAudit } = await import("../src/lib/audit.js");
  const request = { headers: {}, ip: null, log: { warn() {} } } as any;
  const input = { db: fakeDb, request, eventType: "SAFETY_ALERT_DISPATCHED" as const, tenantId: null };
  assert.equal(await emitCommsAudit(input), true);
  stub.failAudit = true;
  assert.equal(await emitCommsAudit(input), false);
});
