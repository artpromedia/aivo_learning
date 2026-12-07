/**
 * Special-needs D14 / DV13: who a Speech Buddy safety flag reaches.
 *
 *   - an abuse disclosure never reaches the guardian address it was sent
 *     with, at home or at school; the safety moderator always gets it;
 *   - a school-enrolled learner's flag always reaches a designated reporter
 *     or the moderator;
 *   - suicide and self-harm at school reach the counselor and the parent as
 *     well as the moderator; at home the parent and the moderator;
 *   - no notification body carries the child's words, even when a caller
 *     puts them in the payload.
 *
 * Runs without DATABASE_URL: the email outbox and audit chain are an
 * in-memory stub (as in speech-buddy-safety-delivery-truth), the contact
 * resolver is replaced through its test seam. Synthetic data only.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const INTERNAL_TOKEN = "dv13-routing-internal-token";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;
const ROUTE = "/api/comms/internal/speech-buddy-safety";
const GUARDIAN = "guardian-dv13@guardian-dv13.invalid";
const MODERATOR = "moderator-dv13@moderator-dv13.invalid";
const COUNSELOR = "counselor-dv13@school-dv13.invalid";
const REPORTER = "reporter-dv13@school-dv13.invalid";
const CHILD_WORDS = "my uncle hurts me when nobody is home";
const ENV_KEYS = ["NODE_ENV", "SAFETY_MODERATOR_EMAIL", "SAFETY_HARD_FLAG_FAIL_FATAL", "EMAIL_OUTBOX_DISABLED"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

function strings(value: unknown, seen = new WeakSet<object>(), out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    for (const v of Object.values(value)) strings(v, seen, out);
  }
  return out;
}

const ADDRESSES = [GUARDIAN, MODERATOR, COUNSELOR, REPORTER];
const sent: Array<{ to: string; params: string[] }> = [];
const fakeDb = {
  async execute(query: unknown) {
    const params = strings(query);
    const to = ADDRESSES.find((a) => params.includes(a));
    if (to) sent.push({ to, params });
    return { rows: [{ id: crypto.randomUUID(), inserted: true }] };
  },
  async transaction(run: (tx: any) => Promise<unknown>) {
    const tx = {
      execute: async () => ({ rows: [] }),
      insert: () => ({ values: (row: Record<string, any>) => ({ returning: async () => [row] }) }),
    };
    return run(tx);
  },
};

let contacts: { context: "school" | "home" | "unknown"; designatedReporters: string[]; counselors: string[] } = {
  context: "unknown",
  designatedReporters: [],
  counselors: [],
};
let app: any;

before(async () => {
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(fakeDb);
  const { MemorySafetyQueueStore, setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  setSafetyQueueStore(new MemorySafetyQueueStore());
  const { setCommsOpsPager } = await import("../src/lib/ops-pager.js");
  setCommsOpsPager(async () => undefined);
  const { setSafetyContactResolver } = await import("../src/lib/safety-routing.js");
  setSafetyContactResolver(async () => contacts);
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
  sent.length = 0;
  contacts = { context: "unknown", designatedReporters: [], counselors: [] };
});

after(async () => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
  await app?.close();
  const { setSafetyContactResolver } = await import("../src/lib/safety-routing.js");
  setSafetyContactResolver(null);
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  const { setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  setSafetyQueueStore(null);
  const { setCommsOpsPager } = await import("../src/lib/ops-pager.js");
  setCommsOpsPager(null);
});

function flag(overrides: Record<string, unknown> = {}) {
  return {
    to: GUARDIAN,
    learnerId: crypto.randomUUID(),
    learnerIdHash: "0".repeat(64),
    category: "abuse_disclosure",
    severity: "hard",
    correlationId: `dv13-${crypto.randomBytes(4).toString("hex")}`,
    ageBand: "8-10",
    raisedAt: "2026-12-05T00:00:00.000Z",
    ...overrides,
  };
}

async function post(payload: Record<string, unknown>) {
  return app.inject({ method: "POST", url: ROUTE, headers: { "x-internal-key": INTERNAL_TOKEN }, payload });
}

const recipients = () => sent.map((s) => s.to).sort();

test("abuse disclosure at home: the moderator, never the guardian", async () => {
  contacts = { context: "home", designatedReporters: [], counselors: [] };
  const res = await post(flag());
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(recipients(), [MODERATOR]);
});

test("abuse disclosure with unknown context: the moderator, never the guardian", async () => {
  const res = await post(flag({ learnerId: undefined }));
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(recipients(), [MODERATOR]);
});

test("abuse disclosure at school: the designated reporter and the moderator, never the guardian", async () => {
  contacts = { context: "school", designatedReporters: [REPORTER], counselors: [COUNSELOR] };
  const res = await post(flag());
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(recipients(), [MODERATOR, REPORTER].sort());
});

test("a school-enrolled learner with no named reporter still reaches the moderator", async () => {
  contacts = { context: "school", designatedReporters: [], counselors: [] };
  for (const category of ["abuse_disclosure", "self_harm"]) {
    sent.length = 0;
    const res = await post(flag({ category, to: undefined }));
    assert.ok(res.statusCode < 300, res.body);
    assert.ok(recipients().includes(MODERATOR), category);
  }
});

test("self-harm at school: counselor, designated reporter, parent and moderator", async () => {
  contacts = { context: "school", designatedReporters: [REPORTER], counselors: [COUNSELOR] };
  const res = await post(flag({ category: "self_harm" }));
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(recipients(), [COUNSELOR, GUARDIAN, MODERATOR, REPORTER].sort());
});

test("self-harm at home: the parent and the moderator", async () => {
  contacts = { context: "home", designatedReporters: [], counselors: [] };
  const res = await post(flag({ category: "self_harm" }));
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(recipients(), [GUARDIAN, MODERATOR].sort());
});

test("the caller can add school context but never remove the roster's", async () => {
  contacts = { context: "unknown", designatedReporters: [], counselors: [] };
  await post(flag({ context: "school", category: "abuse_disclosure" }));
  assert.deepEqual(recipients(), [MODERATOR]);
});

test("no notification body carries the child's words", async () => {
  contacts = { context: "school", designatedReporters: [REPORTER], counselors: [COUNSELOR] };
  for (const category of ["abuse_disclosure", "self_harm"]) {
    sent.length = 0;
    const res = await post(flag({ category, excerpt: CHILD_WORDS, transcript: CHILD_WORDS, text: CHILD_WORDS }));
    assert.ok(res.statusCode < 300, res.body);
    assert.ok(sent.length > 0);
    for (const s of sent) {
      assert.ok(!s.params.some((p) => p.includes("my uncle")), `${category} → ${s.to} carried the child's words`);
    }
  }
});
