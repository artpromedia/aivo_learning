/**
 * data-governance-svc route log (P1 "Dead logs", lane T).
 *
 * data-governance-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `dataGovernanceRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `dataGovernanceRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { dataGovernanceRouteLog } from "../lib/route-log.js";
import Fastify from "fastify";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerDsarRoutes } from "../routes/dsar/index.js";
import * as store from "../services/dsar-store.js";
import { registerExportJobRoutes } from "../routes/export-jobs.js";
import { exportJobStore } from "../services/export-job-store.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = dataGovernanceRouteLog.logger;
  dataGovernanceRouteLog.logger = createLogger("data-governance-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  dataGovernanceRouteLog.logger = original;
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

test("the DSAR operator-read fallback reaches the route log with ids only, never the caller's filters", async () => {
  store.clearDsarStoreForTest();
  await store.createDsar({
    tenantId: "aaaaaaaa-1111-4111-8111-111111111111",
    type: "access",
    subjectId: "subject-1",
    subjectEmail: "guardian@example.com",
    requesterId: "requester-1",
    requesterRole: "parent",
  });
  const app = Fastify();
  registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc" });
  registerDsarRoutes(app);
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({
      url: "/dsar?q=guardian@example.com&type=access",
      headers: { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": "aaaaaaaa-1111-4111-8111-111111111111" },
    });
    assert.equal(res.statusCode, 200, res.body);
  } finally {
    await app.close();
    store.clearDsarStoreForTest();
  }
  const line = lineWith("DSAR operator read (no durable audit sink)");
  assert.equal(line.eventType, "privacy.request.queue_read");
  assert.equal(line.actorId, "op-1");
  assert.equal(line.details, undefined, "the query filters are not logged");
  assertNoParams();
  void failingDb;
});

// Lane T review: export-jobs.ts held two request.log lines the gate's lexer
// missed (a regex literal with a quote opened a "string" that hid the rest of
// the file). On the old code this line never reached the route log.
test("the export list read failure reaches the route log, reduced (no bound parameter)", async () => {
  const app = Fastify({ logger: false });
  registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc", skipPaths: ["/api/governance/exports/download"] });
  registerExportJobRoutes(app as any, {});
  await app.ready();
  const original = exportJobStore.list;
  exportJobStore.list = async () => {
    throw queryError();
  };
  lines.length = 0;
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/governance/exports",
      headers: { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": "aaaaaaaa-1111-4111-8111-111111111111" },
    });
    assert.equal(res.statusCode, 503, res.body);
  } finally {
    exportJobStore.list = original;
    await app.close();
  }
  const line = lineWith("export list read failed");
  assert.ok(line.err, "the error is logged, reduced");
  assertNoParams();
});
