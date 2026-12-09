/**
 * X19 (rest of OLD1-SP-08): identity-svc log lines never carry an email
 * address, and refused password resets and email verifications are logged.
 *
 * Before this change forgot-password and send-verification-email logged
 * `{ email: normalizedEmail }`, and reset-password / verify-email answered
 * 400 without any log line, so a burst of refused links left no trace.
 * Now the failures log the user id or `emailHash: emailLogHash(...)`
 * (@aivo/security), and each refusal logs a reason code and the ids.
 *
 * No database: the routes run against a scripted fake `db`. Fastify is built
 * with `logger: false`, as src/index.ts builds it in every deployed pod (so
 * `request.log` is a no-op there); the lines are read from the
 * identity-svc route log (src/lib/route-log.ts), captured through its swap
 * point and passed through @aivo/observability's `sanitize`, which the real
 * logger applies to every line.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { emailLogHash } from "@aivo/security";
import { sanitize } from "@aivo/observability";
import { registerAuthRoutes, tokenRejectionReason } from "../src/routes/auth.js";
import { errorCode, identityRouteLog } from "../src/lib/route-log.js";

type Row = Record<string, unknown>;

/** A query chain: every builder method returns the chain; awaiting it yields `result`. */
function chain(result: () => Promise<unknown>): any {
  const target = function () {};
  return new Proxy(target, {
    get(_t, prop) {
      if (prop === "then") {
        return (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => result().then(ok, bad);
      }
      return () => chain(result);
    },
  });
}

/** Each db.select() takes the next scripted answer (an array, or an Error to throw). */
function fakeDb(selects: Array<Row[] | Error>) {
  const queue = [...selects];
  const next = () => {
    const v = queue.shift() ?? [];
    return v instanceof Error ? Promise.reject(v) : Promise.resolve(v);
  };
  const queries = {
    select: () => chain(next),
    update: () => chain(() => Promise.resolve([])),
    insert: () => chain(() => Promise.resolve([])),
    delete: () => chain(() => Promise.resolve([])),
    execute: () => Promise.resolve([]),
  };
  return {
    ...queries,
    transaction: <T>(work: (tx: typeof queries) => Promise<T>) => work(queries),
  };
}

async function build(selects: Array<Row[] | Error>) {
  const lines: Array<Record<string, any>> = [];
  const raw: string[] = [];
  const capture = (level: string) => (a: unknown, b?: unknown) => {
    const [msg, data] = typeof a === "string" ? [a, b] : [b, a];
    const line = { level, msg, ...(sanitize((data ?? {}) as Record<string, unknown>) as Record<string, unknown>) };
    raw.push(JSON.stringify(line));
    lines.push(line);
  };
  const realLogger = identityRouteLog.logger;
  identityRouteLog.logger = {
    info: capture("info"),
    warn: capture("warn"),
    error: capture("error"),
    debug: capture("debug"),
  } as typeof realLogger;
  // As src/index.ts builds it: request.log is Fastify's no-op logger.
  const app = Fastify({ logger: false });
  app.addHook("onClose", async () => {
    identityRouteLog.logger = realLogger;
  });
  await app.register(cookie);
  (app as any).db = fakeDb(selects);
  await registerAuthRoutes(app);
  await app.ready();
  return { app, lines, raw };
}

const ADDRESS = "Jane.Parent@Example.TEST";
const NORMALIZED = ADDRESS.toLowerCase();
const TOKEN = "a".repeat(64);

function assertNoAddress(raw: string[]) {
  const all = raw.join("\n").toLowerCase();
  assert.equal(all.includes(NORMALIZED), false, `a log line carries the address:\n${raw.join("")}`);
  assert.equal(all.includes("@example.test"), false, "a log line carries part of the address");
}

test("forgot-password handler error logs emailHash, never the address", async () => {
  const { app, lines, raw } = await build([new Error("db down")]);
  const res = await app.inject({ method: "POST", url: "/api/auth/forgot-password", payload: { email: ADDRESS } });
  assert.equal(res.statusCode, 200, "the generic answer is unchanged");
  const line = lines.find((l) => l.msg === "forgot-password handler error");
  assert.ok(line, "the handler error is still logged");
  assert.equal(line.emailHash, emailLogHash(NORMALIZED));
  assert.match(line.emailHash, /^[0-9a-f]{12}$/);
  assert.equal("email" in line, false);
  assertNoAddress(raw);
  await app.close();
});

test("a failed reset-email dispatch logs the user id, never the address", async (t) => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("comms unreachable");
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const user = { id: "11111111-1111-4111-8111-111111111111", email: NORMALIZED, name: "Jane" };
  const { app, lines, raw } = await build([[user]]);
  const res = await app.inject({ method: "POST", url: "/api/auth/forgot-password", payload: { email: ADDRESS } });
  assert.equal(res.statusCode, 200);
  const line = lines.find((l) => l.msg === "Failed to send password reset email");
  assert.ok(line, "the dispatch failure is logged");
  assert.equal(line.userId, user.id);
  assertNoAddress(raw);
  await app.close();
});

test("send-verification-email handler error logs emailHash, never the address", async () => {
  const { app, lines, raw } = await build([new Error("db down")]);
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/send-verification-email",
    payload: { email: ADDRESS },
  });
  assert.equal(res.statusCode, 200);
  const line = lines.find((l) => l.msg === "send-verification-email handler error");
  assert.ok(line);
  assert.equal(line.emailHash, emailLogHash(NORMALIZED));
  assertNoAddress(raw);
  await app.close();
});

const past = new Date(Date.now() - 60_000);
const future = new Date(Date.now() + 60 * 60_000);
const tokenRow = (over: Row) => ({
  id: "22222222-2222-4222-8222-222222222222",
  userId: "33333333-3333-4333-8333-333333333333",
  usedAt: null,
  expiresAt: future,
  ...over,
});

for (const [route, msg, idKey, answer] of [
  ["/api/auth/reset-password", "password reset rejected", "resetRecordId", "Invalid or expired reset link"],
  ["/api/auth/verify-email", "email verification rejected", "verificationRecordId", "Invalid or expired verification link"],
] as const) {
  const payload = route === "/api/auth/reset-password" ? { token: TOKEN, newPassword: "irrelevant-pass-1" } : { token: TOKEN };

  test(`${route}: an unknown token is refused and logged with reason token_unknown`, async () => {
    const { app, lines, raw } = await build([[]]);
    const res = await app.inject({ method: "POST", url: route, payload });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, answer, "the caller's answer is unchanged");
    const line = lines.find((l) => l.msg === msg);
    assert.ok(line, `a refused ${route} must be logged`);
    assert.equal(line.reason, "token_unknown");
    assert.equal(line[idKey], null);
    assert.equal(raw.join("").includes(TOKEN), false, "the token never reaches the log");
    await app.close();
  });

  for (const [reason, row] of [
    ["token_used", tokenRow({ usedAt: past })],
    ["token_expired", tokenRow({ expiresAt: past })],
  ] as const) {
    test(`${route}: ${reason} is logged with the token and user ids`, async () => {
      const { app, lines } = await build([[row]]);
      const res = await app.inject({ method: "POST", url: route, payload });
      assert.equal(res.statusCode, 400);
      const line = lines.find((l) => l.msg === msg);
      assert.ok(line);
      assert.equal(line.reason, reason);
      assert.equal(line[idKey], row.id);
      assert.equal(line.userId, row.userId);
      await app.close();
    });
  }

  test(`${route}: a token whose user is gone is logged as user_missing`, async () => {
    const row = tokenRow({});
    const { app, lines, raw } = await build([[row], []]);
    const res = await app.inject({ method: "POST", url: route, payload });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, answer);
    const line = lines.find((l) => l.msg === msg);
    assert.ok(line);
    assert.equal(line.reason, "user_missing");
    assert.equal(line[idKey], row.id);
    assert.equal(line.userId, row.userId);
    assert.equal(raw.join("").includes(TOKEN), false);
    assertNoAddress(raw);
    await app.close();
  });
}

test("verify-email does not classify a failed user lookup as a missing user", async (t) => {
  const { app, lines } = await build([[tokenRow({})], new Error("database unavailable")]);
  t.after(() => app.close());
  const res = await app.inject({ method: "POST", url: "/api/auth/verify-email", payload: { token: TOKEN } });
  assert.equal(res.statusCode, 500);
  assert.ok(!lines.some((line) => line.reason === "user_missing"));
});

test("a Drizzle query error is logged by its code, never by its message or params", async () => {
  // drizzle-orm 0.45 DrizzleQueryError: message "Failed query: ...\nparams: ...",
  // own enumerable `query` and `params`, and the driver error as `cause`.
  const queryError = Object.assign(new Error(`Failed query: select ... where email = $1\nparams: ${NORMALIZED}`), {
    query: "select ... where email = $1",
    params: [NORMALIZED],
    cause: Object.assign(new Error("connection terminated"), { code: "57P01" }),
  });
  assert.equal(errorCode(queryError), "57P01");
  const { app, lines, raw } = await build([queryError]);
  const res = await app.inject({ method: "POST", url: "/api/auth/forgot-password", payload: { email: ADDRESS } });
  assert.equal(res.statusCode, 200);
  const line = lines.find((l) => l.msg === "forgot-password handler error");
  assert.ok(line);
  assert.equal(line.err, "57P01");
  assertNoAddress(raw);
  await app.close();
});

test("tokenRejectionReason names unknown, used and expired tokens", () => {
  const now = new Date("2026-11-15T12:00:00Z");
  assert.equal(tokenRejectionReason(undefined, now), "token_unknown");
  assert.equal(tokenRejectionReason(null, now), "token_unknown");
  assert.equal(tokenRejectionReason({ usedAt: now, expiresAt: new Date("2030-01-01") }, now), "token_used");
  assert.equal(tokenRejectionReason({ usedAt: null, expiresAt: new Date("2026-11-15T11:59:59Z") }, now), "token_expired");
});
