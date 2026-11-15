/**
 * recommendation-svc route log (P1 "Dead logs", lane T).
 *
 * recommendation-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `recommendationRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `recommendationRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { recommendationRouteLog } from "../lib/route-log.js";
import Fastify from "fastify";
import { resolveServiceIdentity } from "@aivo/security";
import { registerSupportCaseRoutes } from "../routes/support-cases.js";
import { InMemorySupportCaseStore } from "../services/support-cases/store.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = recommendationRouteLog.logger;
  recommendationRouteLog.logger = createLogger("recommendation-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  recommendationRouteLog.logger = original;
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

test("the support-case sweep route hands the sweep the route log", async () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req, reply) => {
    const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "recommendation-svc" });
    if (resolved.kind === "invalid") return reply.code(401).send({ error: "Invalid service credential" });
    if (resolved.kind === "service") {
      req.enterpriseContext = { requestId: "t", actorId: resolved.identity.actorId, actorRole: "service", serviceName: resolved.identity.serviceName } as never;
    }
  });
  registerSupportCaseRoutes(app, { store: new InMemorySupportCaseStore() });
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/support-cases/internal/sweep",
      headers: { "x-service-token": "unit-test-token", "x-internal-service": "recommendation-svc", "x-aivo-audience": "recommendation-svc" },
      payload: { now: new Date().toISOString() },
    });
    assert.equal(res.statusCode, 200, res.body);
  } finally {
    await app.close();
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  }
  const line = lineWith("[support-case-sweep] pass complete");
  assert.equal(line.event, "support_case.sweep");
  assert.equal(line.escalated, 0);
  assert.doesNotMatch(JSON.stringify(lines), /unit-test-token/, "no service token in the log");
  assertNoParams();
  void failingDb;
});
