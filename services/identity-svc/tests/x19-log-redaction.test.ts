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
 * No database: the routes run against a scripted fake `db`, and the Fastify
 * logger writes into an array the assertions read.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { emailLogHash } from "@aivo/security";
import { registerAuthRoutes, tokenRejectionReason } from "../src/routes/auth.js";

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
  return {
    select: () => chain(next),
    update: () => chain(() => Promise.resolve([])),
    insert: () => chain(() => Promise.resolve([])),
    delete: () => chain(() => Promise.resolve([])),
    execute: () => Promise.resolve([]),
  };
}

async function build(selects: Array<Row[] | Error>) {
  const lines: Array<Record<string, any>> = [];
  const raw: string[] = [];
  const app = Fastify({
    logger: {
      level: "warn",
      stream: {
        write(line: string) {
          raw.push(line);
          lines.push(JSON.parse(line));
        },
      },
    },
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
  ["/api/auth/reset-password", "password reset rejected", "resetTokenId", "Invalid or expired reset link"],
  ["/api/auth/verify-email", "email verification rejected", "verificationTokenId", "Invalid or expired verification link"],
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
    const { app, lines } = await build([[row], []]);
    const res = await app.inject({ method: "POST", url: route, payload });
    assert.equal(res.statusCode, 400);
    const line = lines.find((l) => l.msg === msg);
    assert.ok(line);
    assert.equal(line.reason, "user_missing");
    assert.equal(line.userId, row.userId);
    await app.close();
  });
}

test("tokenRejectionReason names unknown, used and expired tokens", () => {
  const now = new Date("2026-11-15T12:00:00Z");
  assert.equal(tokenRejectionReason(undefined, now), "token_unknown");
  assert.equal(tokenRejectionReason(null, now), "token_unknown");
  assert.equal(tokenRejectionReason({ usedAt: now, expiresAt: new Date("2030-01-01") }, now), "token_used");
  assert.equal(tokenRejectionReason({ usedAt: null, expiresAt: new Date("2026-11-15T11:59:59Z") }, now), "token_expired");
});
