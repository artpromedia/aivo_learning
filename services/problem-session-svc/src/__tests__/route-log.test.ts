/**
 * problem-session-svc route log (P1 "Dead logs", lane T).
 *
 * problem-session-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `problemSessionRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `problemSessionRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { problemSessionRouteLog } from "../lib/route-log.js";
import { internalServiceHeaders } from "@aivo/security";
import { buildApp } from "../server.js";
import { InMemoryProblemSessionStore } from "../services/problem-session-store.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = problemSessionRouteLog.logger;
  problemSessionRouteLog.logger = createLogger("problem-session-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  problemSessionRouteLog.logger = original;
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

test("a failed recommendation-signal emission on complete reaches the route log", async () => {
  const LEARNER = "learner-routelog";
  const TENANT = "tenant-routelog";
  const db = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ id: LEARNER, userId: LEARNER, parentId: "parent-routelog", tenantId: TENANT }] }) }) }),
  } as any;
  const store = new InMemoryProblemSessionStore();
  const session = await store.createSession({ tenantId: TENANT, learnerId: LEARNER, subject: "math", source: "homework", sourceSessionId: "hw-routelog" });
  // The route reads the session once for access; the emitter's own read then fails.
  const realGet = store.getSession.bind(store);
  let reads = 0;
  store.getSession = (async (id: string) => {
    reads += 1;
    if (reads > 1) throw queryError();
    return realGet(id);
  }) as typeof store.getSession;
  const app = await buildApp({ store, db, skipJobs: true });
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${session.id}/complete`,
      headers: internalServiceHeaders({ serviceName: "tutor-svc", audience: "problem-session-svc", tenantId: TENANT }),
      payload: {},
    });
    assert.equal(res.statusCode, 200, res.body);
  } finally {
    await app.close();
  }
  const line = lineWith("[recommendation-signal-emitter] signal emission failed");
  assert.equal(line.problemSessionId, session.id);
  assert.equal(line.err.query, "insert into audit_events (details) values ($1)");
  assertNoParams();
  void failingDb;
});
