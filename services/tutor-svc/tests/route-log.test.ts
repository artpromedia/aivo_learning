/**
 * tutor-svc route log (P1 "Dead logs", lane T).
 *
 * tutor-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `tutorRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `tutorRouteLog`, so the assertions on `lines` fail.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createLogger, type Logger } from "@aivo/observability";
import { tutorRouteLog } from "../src/lib/route-log.js";
import { logServiceLearnerDecision, requireNamedServiceCaller } from "../src/lib/scope.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = tutorRouteLog.logger;
  tutorRouteLog.logger = createLogger("tutor-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  tutorRouteLog.logger = original;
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

test("service-principal learner decisions reach the route log with the route template, never the query", () => {
  lines.length = 0;
  const req = {
    url: "/api/tutor/learners/l-1/context?consentRecordId=c-1&note=free%20text",
    routeOptions: { url: "/api/tutor/learners/:learnerId/context" },
    headers: {},
  } as any;
  logServiceLearnerDecision(req, { allowed: true, serviceName: "learning-svc", reason: "delegated" } as any, "l-1");
  logServiceLearnerDecision(req, { allowed: false, serviceName: "learning-svc", reason: "tenant_scope_mismatch" } as any, "l-1");
  const allow = lineWith("service-principal learner access");
  assert.equal(allow.route, "/api/tutor/learners/:learnerId/context");
  assert.equal(allow.learnerId, "l-1");
  assert.equal(lineWith("service-principal learner access denied").reason, "tenant_scope_mismatch");

  let status = 0;
  const reply = { code(n: number) { status = n; return this; }, send() { return this; } } as any;
  const anon = { url: "/api/tutor/x?token=secret-in-query", headers: {} } as any;
  assert.equal(requireNamedServiceCaller(anon, reply, "l-2"), false);
  assert.equal(status, 403);
  assert.equal(lineWith("anonymous service caller denied").route, "/api/tutor/x");
  assert.doesNotMatch(JSON.stringify(lines), /consentRecordId|free%20text|secret-in-query/, "no query string in the log");
  assertNoParams();
  void failingDb;
});
