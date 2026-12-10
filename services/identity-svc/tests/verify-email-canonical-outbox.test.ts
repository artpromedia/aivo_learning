/**
 * Verification email: one canonical outbox row per token, `sent` only from a
 * provider acceptance (issue #43).
 *
 * identity-svc owns the row (written with the token, in one transaction) and
 * hands comms-svc the same dedupe key, so every dispatch outcome — accepted,
 * refused, unreachable, slow, or accepted-then-response-lost — leaves exactly
 * one `pending` row. Only the comms outbox worker, holding a provider message
 * id, moves it to `sent`.
 *
 * The comms side is the real `registerNotificationRoutes` app behind a small
 * HTTP front that can refuse, delay, or drop the response after comms has
 * processed the request. Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { assertCheckEmail } from "./helpers/public-registration.js";
import http from "node:http";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

type Mode = "ok" | "refuse" | "delay" | "drop-after-accept";
let mode: Mode = "ok";
let commsCalls = 0;

process.env.INTERNAL_SERVICE_TOKEN ??= "verify-email-outbox-test-token";
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;

async function buildSetup() {
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);

  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import(
    "../../comms-svc/src/routes/notifications.js"
  );
  const comms = Fastify({ logger: false });
  registerNotificationRoutes(comms, db);
  await comms.ready();

  const front = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      commsCalls++;
      if (mode === "refuse") {
        res.writeHead(503, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "unavailable" }));
        return;
      }
      if (mode === "delay") await new Promise((r) => setTimeout(r, 300));
      const out = await comms.inject({
        method: req.method as "POST",
        url: req.url!,
        headers: req.headers as Record<string, string>,
        payload: Buffer.concat(chunks),
      });
      if (mode === "drop-after-accept") {
        req.socket.destroy();
        return;
      }
      res.writeHead(out.statusCode, { "content-type": "application/json" });
      res.end(out.body);
    });
  });
  await new Promise<void>((r) => front.listen(0, "127.0.0.1", () => r()));
  const { port } = front.address() as { port: number };
  process.env.COMMS_SVC_URL = `http://127.0.0.1:${port}`;

  const cookie = (await import("@fastify/cookie")).default;
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db, comms, front };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

after(async () => {
  if (!cached) return;
  await cached.app.close();
  await cached.comms.close();
  const { closeDb } = await import("@aivo/db");
  await closeDb(cached.db);
  await new Promise((r) => cached!.front.close(r));
});

const PASSWORD = "Sup3r-Str0ng-Pass!";
const stamp = () => `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

async function register(email: string) {
  const { app } = await setup();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: PASSWORD, name: "Outbox Parent", role: "PARENT" },
  });
  assertCheckEmail(res);
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await (app as any).db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return row.id as string;
}

async function resend(email: string) {
  const { app } = await setup();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/send-verification-email",
    payload: { email },
  });
  assert.equal(res.statusCode, 200, res.body);
}

async function rowsFor(email: string) {
  const { db } = await setup();
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email));
}

async function tokensFor(userId: string) {
  const { db } = await setup();
  const { emailVerificationTokens } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(emailVerificationTokens).where(eq(emailVerificationTokens.userId, userId));
}

function assertCanonicalPending(row: any, userId: string, tokenHash: string) {
  assert.equal(row.dedupeKey, `verify-email|${userId}|${tokenHash.slice(0, 16)}`);
  assert.equal(row.sendKind, "template");
  assert.equal(row.templateAlias, "verify_email");
  assert.equal(row.status, "pending", `accepted-for-delivery is not delivered; got ${row.status}`);
  assert.equal(row.providerMessageId, null, "no provider id before the worker delivers");
  assert.equal(row.sentAt, null);
}

for (const m of ["ok", "refuse", "delay", "drop-after-accept"] as const) {
  test(`registration with comms "${m}" leaves exactly one pending canonical row`, async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    mode = m;
    const email = `canon-${m}-${stamp()}@example.test`;
    const userId = await register(email);
    const rows = await rowsFor(email);
    assert.equal(rows.length, 1, `one row per token, got ${rows.length}`);
    const [token] = await tokensFor(userId);
    assertCanonicalPending(rows[0], userId, token.tokenHash);
    if (m === "refuse") assert.match(String(rows[0].lastError), /HTTP 503/);
    if (m === "ok" || m === "delay") assert.equal(rows[0].lastError, null);
  });
}

test("comms unreachable: row stays pending with the failure recorded", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { front } = await setup();
  mode = "ok";
  const email = `canon-down-${stamp()}@example.test`;
  const saved = front.listeners("request");
  front.removeAllListeners("request");
  front.on("request", (req) => req.socket.destroy());
  try {
    const userId = await register(email);
    const rows = await rowsFor(email);
    assert.equal(rows.length, 1);
    const [token] = await tokensFor(userId);
    assertCanonicalPending(rows[0], userId, token.tokenHash);
    assert.match(String(rows[0].lastError), /unreachable/);
  } finally {
    front.removeAllListeners("request");
    for (const l of saved) front.on("request", l as any);
  }
});

test("replayed comms dispatch with the same key collapses onto the canonical row", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { comms } = await setup();
  mode = "ok";
  const email = `canon-replay-${stamp()}@example.test`;
  const userId = await register(email);
  const [row] = await rowsFor(email);
  const model = row.templateModel as { verifyUrl: string; name: string };
  for (let i = 0; i < 3; i++) {
    const res = await comms.inject({
      method: "POST",
      url: "/api/comms/internal/verify-email",
      headers: { "x-internal-key": process.env.INTERNAL_SERVICE_TOKEN! },
      payload: { to: email, verifyUrl: model.verifyUrl, name: model.name, dedupeKey: row.dedupeKey },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { status: "duplicate", outboxId: row.id });
  }
  const rows = await rowsFor(email);
  assert.equal(rows.length, 1);
  const [token] = await tokensFor(userId);
  assertCanonicalPending(rows[0], userId, token.tokenHash);
});

test("comms rejects a malformed dedupe key rather than enqueueing under it", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { comms } = await setup();
  const res = await comms.inject({
    method: "POST",
    url: "/api/comms/internal/verify-email",
    headers: { "x-internal-key": process.env.INTERNAL_SERVICE_TOKEN! },
    payload: { to: "x@example.test", verifyUrl: "https://x.test/verify-email?token=a", dedupeKey: "other|key" },
  });
  assert.equal(res.statusCode, 400, res.body);
});

test("resend retires the old link: its undelivered row is superseded, the new one is pending", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  mode = "ok";
  const email = `canon-resend-${stamp()}@example.test`;
  const userId = await register(email);
  await resend(email);
  const tokens = await tokensFor(userId);
  assert.equal(tokens.length, 2);
  const live = tokens.filter((tk: any) => tk.usedAt === null);
  assert.equal(live.length, 1, "exactly one redeemable token after resend");
  const rows = await rowsFor(email);
  assert.equal(rows.length, 2, "one row per token");
  const pending = rows.filter((r: any) => r.status === "pending");
  assert.equal(pending.length, 1);
  assertCanonicalPending(pending[0], userId, live[0].tokenHash);
  const superseded = rows.filter((r: any) => r.status === "superseded");
  assert.equal(superseded.length, 1, "the retired link must not still be delivered");
});

test("parallel resends leave one redeemable token and one deliverable row", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  mode = "delay";
  const email = `canon-parallel-${stamp()}@example.test`;
  const userId = await register(email);
  await Promise.all([resend(email), resend(email), resend(email)]);
  const tokens = await tokensFor(userId);
  assert.equal(tokens.length, 4);
  const live = tokens.filter((tk: any) => tk.usedAt === null);
  assert.equal(live.length, 1, "serialized per user: one redeemable token");
  const rows = await rowsFor(email);
  assert.equal(rows.length, 4, "one row per token, never two");
  const deliverable = rows.filter((r: any) => r.status === "pending");
  assert.equal(deliverable.length, 1);
  assertCanonicalPending(deliverable[0], userId, live[0].tokenHash);
  assert.ok(rows.every((r: any) => r.status !== "sent"), "nothing is sent without a provider");
});

test("a row already reserved by the worker is not superseded by a resend", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { db } = await setup();
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  mode = "ok";
  const email = `canon-inflight-${stamp()}@example.test`;
  await register(email);
  const [first] = await rowsFor(email);
  await db.update(emailOutbox).set({ status: "sending" } as any).where(eq(emailOutbox.id, first.id));
  await resend(email);
  const rows = await rowsFor(email);
  const byId = new Map(rows.map((r: any) => [r.id, r]));
  assert.equal((byId.get(first.id) as any).status, "sending", "worker-owned rows are left to the worker");
});

test("redeeming a link before its email drains supersedes that queued email", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app } = await setup();
  mode = "ok";
  const email = `canon-redeemed-${stamp()}@example.test`;
  await register(email);
  const [queued] = await rowsFor(email);
  assert.equal(queued.status, "pending");
  const token = new URL((queued.templateModel as { verifyUrl: string }).verifyUrl).searchParams.get("token");
  const res = await app.inject({ method: "POST", url: "/api/auth/verify-email", payload: { token } });
  assert.equal(res.statusCode, 200, res.body);
  const [after] = await rowsFor(email);
  assert.equal(after.status, "superseded", "a used link must not be emailed");
  assert.equal(after.providerMessageId, null);
});
