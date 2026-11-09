import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationReceipt } from "@aivo/admin-contracts/receipt";

// receipts.ts is a server-only module; neutralize the Next.js guard and the
// cookie-backed session/mint modules so the delivery logic runs under vitest.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ readPlatformSession: vi.fn() }));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: vi.fn(() => false),
  mintPlatformServiceToken: vi.fn(async () => null),
}));

import { persistOperationReceipt } from "@/lib/auth/receipts";
import { readPlatformSession } from "@/lib/auth/session";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";

const SESSION = {
  userId: "op_1",
  role: "PLATFORM_ADMIN",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: Date.now(),
  accessToken: "tok_live",
};

function receipt(over: Partial<OperationReceipt> = {}): OperationReceipt {
  return {
    operationId: "op-77",
    actionKey: "tenant.suspend",
    actionLabel: "Suspend tenant",
    resource: { type: "tenant", id: "t_1", name: "Riverside USD" },
    scope: { org: "tenant-a" },
    actor: { id: "op_1", name: "Ada Ops" },
    impersonator: null,
    reason: "billing dispute",
    reference: null,
    diff: [],
    result: "ok",
    at: "2026-07-25T00:00:00.000Z",
    auditStatus: "confirmed",
    delivery: { queued: 0, accepted: 0, failed: 0, retryable: false },
    auditRef: "aud_1",
    jobId: null,
    followUp: null,
    rollback: { available: false, because: "reversible via resume" },
    items: [],
    failedServices: [],
    breakGlass: false,
    ...over,
  };
}

describe("persistOperationReceipt (packet A5)", () => {
  const realFetch = global.fetch;
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.AUDIT_SVC_URL = "https://audit.internal";
    log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.mocked(readPlatformSession).mockResolvedValue(SESSION as never);
    vi.mocked(isJwtExpired).mockReturnValue(false);
    vi.mocked(mintPlatformServiceToken).mockResolvedValue(null);
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.AUDIT_SVC_URL;
    vi.restoreAllMocks();
  });

  it("POSTs the receipt to audit-svc with the session's service-auth headers", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    global.fetch = fetchMock as never;
    await persistOperationReceipt(receipt());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://audit.internal/receipts");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer tok_live");
    expect(headers["x-aivo-user"]).toBe("op_1");
    expect(headers["x-aivo-surface"]).toBe("platform-admin");
    expect((JSON.parse(String(init.body)) as OperationReceipt).operationId).toBe("op-77");
  });

  it("mints a fresh token when the session's access token is expired", async () => {
    vi.mocked(isJwtExpired).mockReturnValue(true);
    vi.mocked(mintPlatformServiceToken).mockResolvedValue("tok_minted");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    global.fetch = fetchMock as never;
    await persistOperationReceipt(receipt());
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok_minted");
  });

  it("always writes the durable stdout line BEFORE talking to the network", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("down");
    }) as never;
    await persistOperationReceipt(receipt());
    const first = JSON.parse(String(log.mock.calls[0][0]));
    expect(first.kind).toBe("platform.operation_receipt");
    expect(first.operationId).toBe("op-77");
  });

  it("swallows network errors after a structured failure line — never throws", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as never;
    await expect(persistOperationReceipt(receipt())).resolves.toBeUndefined();
    const lines = log.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(lines.some((l) => l.kind === "platform.operation_receipt.delivery_failed")).toBe(true);

    global.fetch = vi.fn(async () => new Response("nope", { status: 500 })) as never;
    await expect(persistOperationReceipt(receipt())).resolves.toBeUndefined();
  });

  it("skips the network when no audit service is configured — stdout is the record", async () => {
    delete process.env.AUDIT_SVC_URL;
    const fetchMock = vi.fn();
    global.fetch = fetchMock as never;
    await persistOperationReceipt(receipt());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(String(log.mock.calls[0][0])).kind).toBe("platform.operation_receipt");
  });

  it("skips delivery (with a structured line) when there is no valid platform session", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue(null as never);
    const fetchMock = vi.fn();
    global.fetch = fetchMock as never;
    await persistOperationReceipt(receipt());
    expect(fetchMock).not.toHaveBeenCalled();
    const lines = log.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(lines.some((l) => l.kind === "platform.operation_receipt.delivery_skipped")).toBe(true);
  });
});
