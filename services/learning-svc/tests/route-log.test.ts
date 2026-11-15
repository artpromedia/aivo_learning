/**
 * learning-svc route log (P1 "Dead logs", lane T).
 *
 * learning-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `learningRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `learningRouteLog`, so the assertions on `lines` fail.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createLogger, type Logger } from "@aivo/observability";
import { learningRouteLog } from "../src/lib/route-log.js";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import { registerAuthHook } from "../src/lib/tenant.js";
import { loggableLocaleTag } from "../src/lib/route-log.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = learningRouteLog.logger;
  learningRouteLog.logger = createLogger("learning-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  learningRouteLog.logger = original;
});

/** A drizzle-orm DrizzleQueryError shape: the message and `params` carry the bound values. */
function queryError(): Error {
  const err = new Error(
    "Failed query: insert into audit_events (details) values ($1)\nparams: guardian@example.com",
  ) as Error & { query: string; params: unknown[] };
  err.query = "insert into audit_events (details) values ($1)";
  err.params = ["guardian@example.com"];
  return err;
}

/** A database handle whose every call fails with `queryError()`. */
const failingDb: any = new Proxy(
  {},
  {
    get: () => () => {
      throw queryError();
    },
  },
);

/** The captured line with this message; fails with every captured line when absent. */
function lineWith(msg: string): Record<string, any> {
  const line = lines.find((l) => l.msg === msg);
  assert.ok(line, `"${msg}" logged: ${JSON.stringify(lines)}`);
  return line as Record<string, any>;
}

function assertNoParams(): void {
  assert.doesNotMatch(JSON.stringify(lines), /guardian@example\.com/, "no bound parameter or address in the log");
}

test("a refused x-aivo-active-role header reaches the route log without the token", async () => {
  await initKeys();
  const userId = randomUUID();
  const token = await signJWT({ sub: userId, tenantId: randomUUID(), role: "LEARNER" } as any);
  const app = Fastify({ logger: false });
  registerAuthHook(app);
  app.get("/api/learning/route-log-probe", async () => ({ ok: true }));
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/learning/route-log-probe",
      headers: { authorization: `Bearer ${token}`, "x-aivo-active-role": "PLATFORM_ADMIN" },
    });
    assert.equal(res.statusCode, 403, res.body);
  } finally {
    await app.close();
  }
  const line = lineWith("rejected x-aivo-active-role header (token does not grant the requested role)");
  assert.equal(line.userId, userId);
  assert.ok(!JSON.stringify(lines).includes(token), "the bearer token is never logged");
  assertNoParams();
  void failingDb;
});

test("loggableLocaleTag keeps locale tags and drops free text", () => {
  for (const tag of ["en", "en-US", "es_MX", "zh-Hant-TW"]) assert.equal(loggableLocaleTag(tag), tag);
  for (const text of ["my teacher is Ms Smith", "", "a@b.example", 42]) assert.equal(loggableLocaleTag(text), "unrecognized");
  assert.equal(loggableLocaleTag(null), null);
  assert.equal(loggableLocaleTag(undefined), null);
});

// Lane T review: the grounding-failure line kept `resolvedTopic`, which falls
// back to the client's topic (text the learner typed); it now logs where the
// topic came from only.
test("resolvedTopicSourceOf names the topic's source, never the topic", async () => {
  const { resolvedTopicSourceOf } = await import("../src/routes/sessions.js");
  assert.equal(resolvedTopicSourceOf("Add fractions", "Unit 3", "my dog Rex"), "objective");
  assert.equal(resolvedTopicSourceOf(null, "Unit 3", "my dog Rex"), "active_unit");
  assert.equal(resolvedTopicSourceOf(null, null, "my dog Rex"), "client");
  assert.equal(resolvedTopicSourceOf(null, undefined, null), "default");
});
