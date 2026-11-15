/**
 * P1 review ("Dead logs"): status-page-svc builds Fastify with
 * `logger: false`, so the audit emitter's `req.log.warn` lines were never
 * written in a deployed pod. They now go through statusPageRouteLog (the
 * @aivo/observability logger). On the old code the capture below stays empty:
 * the warn went to the request's no-op logger.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { statusPageRouteLog } from "../src/lib/route-log.js";
import { emitStatusAudit } from "../src/statuspage/audit.js";

const original = statusPageRouteLog.logger;

afterEach(() => {
  statusPageRouteLog.logger = original;
  vi.unstubAllGlobals();
});

function capture() {
  const lines: Array<[unknown, unknown]> = [];
  const push = (a: unknown, b?: unknown) => void lines.push([a, b]);
  statusPageRouteLog.logger = { info: push, warn: push, error: push, debug: push } as any;
  return lines;
}

// The Fastify request a `logger: false` app hands a route: its log is a no-op.
const noopLog = { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() };
const req = { log: noopLog } as any;

describe("status audit failures reach the service log", () => {
  it("a non-2xx audit answer is logged with the action and status", async () => {
    const lines = capture();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    await emitStatusAudit(req, "STATUS_INCIDENT_DECLARED", "inc-1");
    expect(lines).toEqual([[{ action: "STATUS_INCIDENT_DECLARED", status: 503 }, "status audit non-2xx"]]);
    expect(noopLog.warn).not.toHaveBeenCalled();
  });

  it("an unreachable audit service is logged", async () => {
    const lines = capture();
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("connect ECONNREFUSED");
    }));
    await emitStatusAudit(req, "STATUS_COMPONENT_CHANGED", null);
    expect(lines).toEqual([[{ action: "STATUS_COMPONENT_CHANGED", err: "connect ECONNREFUSED" }, "status audit failed"]]);
  });
});
