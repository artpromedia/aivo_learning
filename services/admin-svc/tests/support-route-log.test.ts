/**
 * admin-svc route log (P1 "Dead logs", lane T).
 *
 * admin-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `adminRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `adminRouteLog`, so the assertions on `lines` fail.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createLogger, type Logger } from "@aivo/observability";
import { adminRouteLog } from "../src/lib/route-log.js";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { initKeys, signJWT } from "@aivo/security";
import { registerSupportRoutes } from "../src/routes/support.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = adminRouteLog.logger;
  adminRouteLog.logger = createLogger("admin-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  adminRouteLog.logger = original;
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

test("a failed support case read reaches the route log with the error reduced", async () => {
  await initKeys();
  const app = Fastify({ logger: false });
  registerSupportRoutes(app, failingDb);
  await app.ready();
  const token = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", email: "operator@example.com" } as any);
  lines.length = 0;
  try {
    const res = await app.inject({ method: "GET", url: `/api/admin-svc/support/tickets/${randomUUID()}`, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 503, res.body);
  } finally {
    await app.close();
  }
  const line = lineWith("support case read failed");
  assert.equal(line.event, "support_case_detail_unavailable");
  assert.equal(line.err.query, "insert into audit_events (details) values ($1)");
  assertNoParams();
  assert.doesNotMatch(JSON.stringify(lines), /operator@example\.com/, "no operator address in the log");
});
