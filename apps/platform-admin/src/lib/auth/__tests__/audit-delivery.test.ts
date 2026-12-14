import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildHighRiskAuditEvent, emitPlatformAudit, emitPlatformAuditAcked } from "@/lib/auth/audit";
import { highRiskAllowedAfter } from "@aivo/admin-contracts/receipt";

const EVENT = buildHighRiskAuditEvent({
  actor: "op_1",
  role: "PLATFORM_ADMIN",
  permission: "tenant:write",
  action: "tenant.suspend",
  reason: "billing dispute",
  targetResource: "tenant/t_1",
  mfaAssurance: "aal2",
  requestId: "req_1",
  result: "ok",
  timestamp: "2026-07-25T00:00:00Z",
});

describe("audit delivery status (packet A5, AAUD-01)", () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    process.env.AUDIT_SVC_URL = "https://audit.internal";
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.AUDIT_SVC_URL;
    vi.restoreAllMocks();
  });

  it("confirms when audit-svc acknowledges with a reference id", async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ id: "aud_42" }), { status: 200 })) as never;
    const delivery = await emitPlatformAuditAcked(EVENT);
    expect(delivery).toEqual({ status: "confirmed", ref: "aud_42" });
  });

  it("reports delayed — not confirmed — when audit-svc accepts without an ack id", async () => {
    // The old code treated ANY completion as success; an endpoint that
    // predates the ack contract is recorded locally but not confirmable.
    global.fetch = vi.fn(async () => new Response("{}", { status: 202 })) as never;
    const delivery = await emitPlatformAuditAcked(EVENT);
    expect(delivery.status).toBe("delayed");
    expect(delivery.ref).toBeNull();
  });

  it("reports delayed when audit-svc is unreachable or erroring", async () => {
    global.fetch = vi.fn(async () => { throw new Error("ECONNREFUSED"); }) as never;
    expect((await emitPlatformAuditAcked(EVENT)).status).toBe("delayed");

    global.fetch = vi.fn(async () => new Response("nope", { status: 500 })) as never;
    expect((await emitPlatformAuditAcked(EVENT)).status).toBe("delayed");
  });

  it("reports delayed when no audit service is configured — the stdout line is the record", async () => {
    delete process.env.AUDIT_SVC_URL;
    const delivery = await emitPlatformAuditAcked(EVENT);
    expect(delivery.status).toBe("delayed");
  });

  it("reports failed only when even the local stdout write failed", async () => {
    vi.spyOn(console, "log").mockImplementation(() => { throw new Error("EPIPE"); });
    const delivery = await emitPlatformAuditAcked(EVENT);
    expect(delivery.status).toBe("failed");
  });

  it("always writes the durable stdout line before talking to the network", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    global.fetch = vi.fn(async () => { throw new Error("down"); }) as never;
    await emitPlatformAuditAcked(EVENT);
    expect(log).toHaveBeenCalledTimes(1);
    const line = JSON.parse(String(log.mock.calls[0][0]));
    expect(line.kind).toBe("platform.high_risk_audit");
    expect(line.action).toBe("tenant.suspend");
  });

  it("blocks the next high-risk operation after an unacknowledged failed delivery", () => {
    expect(highRiskAllowedAfter([{ auditStatus: "delayed" }])).toBe(true);
    expect(highRiskAllowedAfter([{ auditStatus: "failed" }])).toBe(false);
  });

  it("D18 T9 (OPS-3): sends audit-svc service bearer credential and emitPlatformAudit returns delivery status", async () => {
    process.env.INTERNAL_SERVICE_TOKEN = "svc-audit-secret-123";
    let sentHeaders: Record<string, string> | undefined;
    global.fetch = vi.fn(async (_url, init) => {
      sentHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(JSON.stringify({ id: "aud_99" }), { status: 201 });
    }) as never;
    try {
      const delivery = await emitPlatformAudit(EVENT);
      expect(sentHeaders?.authorization).toBe("Bearer svc-audit-secret-123");
      expect(delivery).toEqual({ status: "confirmed", ref: "aud_99" });
    } finally {
      delete process.env.INTERNAL_SERVICE_TOKEN;
    }
  });
});
