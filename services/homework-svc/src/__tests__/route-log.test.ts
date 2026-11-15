/**
 * homework-svc route log (P1 "Dead logs", lane T).
 *
 * homework-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `homeworkRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `homeworkRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { homeworkRouteLog } from "../lib/route-log.js";
import { emitHomeworkAudit } from "../lib/audit.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = homeworkRouteLog.logger;
  homeworkRouteLog.logger = createLogger("homework-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  homeworkRouteLog.logger = original;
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

const realFetch = globalThis.fetch;
const request = { headers: {}, ip: "203.0.113.9", auth: { sub: "u-1", role: "PARENT" } } as any;

test("an audit-svc refusal and an unreachable audit-svc reach the route log", async () => {
  lines.length = 0;
  try {
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as any;
    await emitHomeworkAudit({ request, eventType: "HOMEWORK_SESSION_STARTED", tenantId: "t-1", learnerId: "l-1" });
    assert.equal(lineWith("homework-svc audit emit non-2xx").status, 500);
    globalThis.fetch = (async () => {
      throw queryError();
    }) as any;
    await emitHomeworkAudit({ request, eventType: "HOMEWORK_SESSION_STARTED", tenantId: "t-1", learnerId: "l-1" });
    const line = lineWith("homework-svc audit emit failed");
    assert.equal(line.learnerId, "l-1");
    assert.equal(line.err.query, "insert into audit_events (details) values ($1)");
  } finally {
    globalThis.fetch = realFetch;
  }
  assertNoParams();
  void failingDb;
});
