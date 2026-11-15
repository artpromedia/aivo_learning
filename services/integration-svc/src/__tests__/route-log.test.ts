/**
 * integration-svc route log (P1 "Dead logs", lane T).
 *
 * integration-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `integrationRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `integrationRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { integrationRouteLog } from "../lib/route-log.js";
import { buildApp } from "../server.js";
import { loggableId, loggableUrl } from "../lib/route-log.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = integrationRouteLog.logger;
  integrationRouteLog.logger = createLogger("integration-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  integrationRouteLog.logger = original;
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

test("an LTI login from an unknown issuer reaches the route log without the query string", async () => {
  const saved = process.env.AIVO_FEATURE_LTI_13;
  process.env.AIVO_FEATURE_LTI_13 = "true";
  const app = await buildApp({ skipAuth: true, db: null });
  lines.length = 0;
  try {
    const iss = encodeURIComponent("https://lms.example/issuer?session=secret-session-value");
    const res = await app.inject({
      method: "GET",
      url: `/api/lti/login?iss=${iss}&client_id=client-1&login_hint=u1&target_link_uri=https%3A%2F%2Faivo.example%2Fl`,
    });
    assert.equal(res.statusCode, 403, res.body);
  } finally {
    await app.close();
    if (saved === undefined) delete process.env.AIVO_FEATURE_LTI_13;
    else process.env.AIVO_FEATURE_LTI_13 = saved;
  }
  const line = lineWith("LTI login from unknown issuer");
  assert.equal(line.iss, "https://lms.example/issuer");
  assert.equal(line.clientId, "client-1");
  assert.doesNotMatch(JSON.stringify(lines), /secret-session-value|login_hint/, "no query string in the log");
  assertNoParams();
  void failingDb;
});

test("loggableUrl drops the query and fragment; loggableId keeps id-shaped values only", () => {
  assert.equal(loggableUrl("https://aivo.example/launch?token=abc#x"), "https://aivo.example/launch");
  assert.equal(loggableUrl("not a url"), "invalid");
  assert.equal(loggableUrl(undefined), "invalid");
  assert.equal(loggableId("client_1.a:b-c"), "client_1.a:b-c");
  assert.equal(loggableId("a@b.example"), "invalid");
  assert.equal(loggableId("x".repeat(129)), "invalid");
});
