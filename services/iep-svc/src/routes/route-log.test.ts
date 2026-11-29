/**
 * iep-svc route log (P1 "Dead logs", lane T).
 *
 * iep-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `iepRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `iepRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test, vi } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { iepRouteLog } from "../lib/route-log.js";
import Fastify from "fastify";
import { registerHealthRoutes } from "./health.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = iepRouteLog.logger;
  iepRouteLog.logger = createLogger("iep-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  iepRouteLog.logger = original;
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

test("a failed readiness check reaches the route log with the error reduced", async () => {
  const app = Fastify({ logger: false });
  registerHealthRoutes(app, failingDb);
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({ method: "GET", url: "/readyz" });
    assert.equal(res.statusCode, 503, res.body);
  } finally {
    await app.close();
  }
  const line = lineWith("readiness check failed");
  assert.equal(line.level, "error");
  assert.equal(line.err.query, "insert into audit_events (details) values ($1)");
  assertNoParams();
});

test.each([
  { git: "primary-commit", agent: "fallback-commit", sha: "primary-commit" },
  { git: "", agent: "fallback-commit", sha: "fallback-commit" },
  { git: undefined, agent: undefined, sha: null },
])("liveness aliases serialize build SHA $sha", async ({ git, agent, sha }) => {
  vi.stubEnv("GIT_SHA", git);
  vi.stubEnv("AGENT_BUILD_SHA", agent);
  const app = Fastify();
  try {
    registerHealthRoutes(app, failingDb);
    for (const url of ["/health", "/api/iep/health", "/healthz"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ status: "ok", service: "iep-svc", sha });
    }
  } finally {
    vi.unstubAllEnvs();
    await app.close();
  }
});
