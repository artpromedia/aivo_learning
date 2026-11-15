/**
 * comms-svc route log (P1 "Dead logs", lane T).
 *
 * comms-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `commsRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `commsRouteLog`, so the assertions on `lines` fail.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createLogger, type Logger } from "@aivo/observability";
import { commsRouteLog } from "../src/lib/route-log.js";
import { emitCommsAudit } from "../src/lib/audit.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = commsRouteLog.logger;
  commsRouteLog.logger = createLogger("comms-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  commsRouteLog.logger = original;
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

test("a failed audit append reaches the route log with the error reduced", async () => {
  lines.length = 0;
  const request = { headers: {}, ip: "203.0.113.9", auth: { sub: "u-1", role: "PARENT" } } as any;
  const ok = await emitCommsAudit({ db: failingDb, request, eventType: "NOTIFICATION_SENT", tenantId: "t-1", resourceId: "n-1" } as any);
  assert.equal(ok, false);
  const line = lineWith("comms-svc audit append failed");
  assert.equal(line.resourceId, "n-1");
  assert.equal(line.err.query, "insert into audit_events (details) values ($1)");
  assertNoParams();
  assert.doesNotMatch(JSON.stringify(lines), /203\.0\.113\.9/, "no client address in the log");
});
