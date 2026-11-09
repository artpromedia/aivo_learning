/**
 * B05 item 9 — status-page-svc's service-down and outbox-escalation alerts
 * posted to /api/comms/alerts/admin, a route comms-svc never had. Both now go
 * through sendOpsAlert to comms-svc's /api/comms/internal/ops-alert with the
 * internal key; comms-svc's tests/ops-alert-route.test.ts asserts the other
 * side of the same contract.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sendOpsAlert, OPS_ALERT_PATH } from "../src/statuspage/ops-alert.js";

function recordingFetch(status = 202) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ status: "queued" }), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe("ops alert contract (status-page-svc → comms-svc)", () => {
  it("posts the documented body to /api/comms/internal/ops-alert with x-internal-key", async () => {
    const { calls, fetchImpl } = recordingFetch();
    const result = await sendOpsAlert(
      { severity: "critical", title: "Service down: tutor-svc", message: "Health check failed 3 consecutive times for tutor-svc." },
      { fetchImpl, env: { COMMS_SVC_URL: "http://comms:3010/", INTERNAL_SERVICE_TOKEN: "tok-123", NODE_ENV: "production" } },
    );
    expect(result).toEqual({ sent: true, status: 202 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://comms:3010/api/comms/internal/ops-alert");
    expect(OPS_ALERT_PATH).toBe("/api/comms/internal/ops-alert");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["x-internal-key"]).toBe("tok-123");
    expect(headers["x-service-token"]).toBeUndefined();
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      severity: "critical",
      title: "Service down: tutor-svc",
      message: "Health check failed 3 consecutive times for tutor-svc.",
      source: "status-page-svc",
    });
  });

  it("does not send without a comms URL in production or without a token", async () => {
    const { calls, fetchImpl } = recordingFetch();
    expect(
      await sendOpsAlert({ severity: "critical", title: "t", message: "m" }, { fetchImpl, env: { NODE_ENV: "production", INTERNAL_SERVICE_TOKEN: "x" } }),
    ).toEqual({ sent: false, reason: "no_comms_url" });
    expect(
      await sendOpsAlert({ severity: "critical", title: "t", message: "m" }, { fetchImpl, env: { COMMS_SVC_URL: "http://comms" } }),
    ).toEqual({ sent: false, reason: "no_token" });
    expect(calls).toHaveLength(0);
  });

  it("reports a rejected alert instead of treating it as delivered", async () => {
    const { fetchImpl } = recordingFetch(404);
    const result = await sendOpsAlert(
      { severity: "critical", title: "t", message: "m" },
      { fetchImpl, env: { COMMS_SVC_URL: "http://comms", INTERNAL_SERVICE_TOKEN: "x" } },
    );
    expect(result).toEqual({ sent: false, reason: "rejected", status: 404 });
  });

  it("no caller still targets the route comms-svc does not define", () => {
    for (const file of ["../src/routes/status.ts", "../src/routes/ops-alerts-outbox.ts"]) {
      const src = readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");
      expect(src).not.toContain("/api/comms/alerts/admin");
      expect(src).toContain("sendOpsAlert(");
    }
  });
});
