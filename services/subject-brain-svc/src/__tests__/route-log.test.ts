/**
 * subject-brain-svc route log (P1 "Dead logs", lane T).
 *
 * subject-brain-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `subjectBrainRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `subjectBrainRouteLog`, so the assertions on `lines` fail.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
const before = beforeAll, after = afterAll;
const assert = { ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(), equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b), doesNotMatch: (s: string, r: RegExp, m?: string) => expect(s, m).not.toMatch(r) };
import { createLogger, type Logger } from "@aivo/observability";
import { subjectBrainRouteLog } from "../lib/route-log.js";
import { buildApp } from "../server.js";
import { serviceHeaders } from "./support/service-headers.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = subjectBrainRouteLog.logger;
  subjectBrainRouteLog.logger = createLogger("subject-brain-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  subjectBrainRouteLog.logger = original;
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

test("a failed misconception refresh reaches the route log with the error reduced", async () => {
  lines.length = 0;
  const app = await buildApp({ misconceptionRepository: failingDb });
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/context",
      headers: serviceHeaders("learning-svc"),
      payload: {
        learnerId: "22222222-2222-2222-2222-222222222222",
        subject: "math",
        topic: "area of a rectangle",
        tenantId: "11111111-1111-1111-1111-111111111111",
        brainContext: {},
      },
    });
    assert.equal(res.statusCode, 200);
  } finally {
    await app.close();
  }
  const line = lineWith("subject-brain-svc: topic-match misconception hypothesis refresh failed");
  assert.equal(line.misconceptionId, "perimeter_for_area");
  assert.equal(line.err.query, "insert into audit_events (details) values ($1)");
  assertNoParams();
});
