import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(), serviceSession: vi.fn(), mint: vi.fn(), base: vi.fn(),
  canReadLearner: vi.fn(), appendAudit: vi.fn(),
}));
vi.mock("@/server/core/http", () => ({
  authorize: mocks.authorize,
  guard: async (fn: () => Promise<Response>) => fn(),
  fail: (code: string, message: string, status: number) =>
    NextResponse.json({ status: "error", error: { code, message } }, { status }),
}));
vi.mock("@/lib/services/auth", () => ({
  getServiceSession: mocks.serviceSession, mintServiceToken: mocks.mint,
}));
vi.mock("@/lib/services/registry", () => ({
  serviceBaseUrl: mocks.base,
  buildUpstreamUrl: (base: string, parts: string[]) => base + "/" + parts.map(encodeURIComponent).join("/"),
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({ db: "db-fixture" }) }));
vi.mock("@/server/core/scope", () => ({ assertCanReadLearner: mocks.canReadLearner }));
vi.mock("@/server/core/audit", () => ({ appendAudit: mocks.appendAudit }));
import { POST } from "../route";

const id = "00000000-0000-4000-8000-000000000002";
const body = { setting: "home", observed: "Support context", supportUsed: "Picture schedule",
  outcome: "worked-well", confidence: "medium", clientRequestId: "care-request-fixture" };
const receipt = { id: "care-receipt-fixture", kind: "care_evidence_recorded",
  actor: "caregiver-fixture", at: "2026-10-26T12:00:00.000Z" };
const request = () => new Request("https://app.example.test/api/care/adaptive/learners/" + id + "/evidence", {
  method: "POST", headers: { "content-type": "application/json", "idempotency-key": body.clientRequestId },
  body: JSON.stringify(body),
});
const invoke = () => POST(request(), { params: Promise.resolve({ learnerId: id }) });
const response = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  mocks.authorize.mockResolvedValue({ actor: { id: "caregiver-fixture", role: "caregiver", tenantId: "tenant-fixture" } });
  mocks.serviceSession.mockResolvedValue({ userId: "caregiver-fixture", role: "caregiver", tenantId: "tenant-fixture", accessToken: "native-token-fixture" });
  mocks.mint.mockResolvedValue(null);
  mocks.base.mockReturnValue("https://family.example.test");
  mocks.canReadLearner.mockResolvedValue(true);
  mocks.appendAudit.mockResolvedValue(undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("care support evidence forwarding route", () => {
  it("forwards the verified native credential, exact context and request key and returns only the persisted receipt", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(201, { status: "success", data: { receipt, deduped: false } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invoke();
    expect(result.status).toBe(201);
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(await result.json()).toEqual({ status: "success", data: { receipt, deduped: false } });
    expect(fetchMock).toHaveBeenCalledWith("https://family.example.test/api/family/learners/" + id + "/care-support-evidence", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ authorization: "Bearer native-token-fixture", "idempotency-key": body.clientRequestId }),
      body: JSON.stringify(body),
    }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.canReadLearner).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "caregiver-fixture" }), id);
    expect(mocks.appendAudit).toHaveBeenCalledTimes(1);
    expect(mocks.appendAudit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      tenantId: "tenant-fixture",
      actorId: "caregiver-fixture",
      action: "record_care_support_evidence",
      subjectId: id,
      details: { receiptId: receipt.id, deduped: false },
    }));
  });

  it("refuses an off-relationship learner before anything is forwarded, with no existence clue", async () => {
    mocks.canReadLearner.mockResolvedValue(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await invoke();
    expect(result.status).toBe(403);
    expect((await result.json()).error.code).toBe("FORBIDDEN");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.appendAudit).not.toHaveBeenCalled();
  });

  it("passes canonical forbidden and conflict outcomes without converting them into success", async () => {
    for (const status of [403, 409]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(status, {
        status: "error", error: { code: status === 403 ? "FORBIDDEN" : "IDEMPOTENCY_KEY_CONFLICT", message: "Refused" },
      })));
      const result = await invoke();
      expect(result.status).toBe(status);
      expect((await result.json()).status).toBe("error");
      expect(result.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(mocks.appendAudit).not.toHaveBeenCalled();
  });

  it("does not call upstream for a role mismatch or a different resolved session actor", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.authorize.mockResolvedValueOnce({ actor: { id: "caregiver-fixture", role: "parent" } });
    expect((await invoke()).status).toBe(403);
    mocks.serviceSession.mockResolvedValueOnce({ userId: "other-person", accessToken: "other-token" });
    expect((await invoke()).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stays unavailable when family storage is not configured", async () => {
    mocks.base.mockReturnValue(null);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await invoke();
    expect(result.status).toBe(503);
    expect((await result.json()).error.code).toBe("SERVICE_UNCONFIGURED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { status: 200, data: {} },
    { status: 500, data: { receipt } },
    { status: 201, data: { receipt: { ...receipt, id: " " } } },
    { status: 201, data: { receipt: { ...receipt, actor: "" } } },
    { status: 201, data: { receipt: { ...receipt, at: "invalid-time" } } },
  ])("rejects an invalid upstream success outcome (%j)", async ({ status, data }) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(status, { status: "success", data })));
    const result = await invoke();
    expect(result.status).toBe(502);
    expect((await result.json()).error.code).toBe("UPSTREAM_INVALID");
  });

  it("keeps an unconfirmed network outcome retryable with the same key and never retries automatically", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("fixture transport failure"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invoke();
    expect(result.status).toBe(502);
    expect((await result.json()).error.code).toBe("SERVICE_UNREACHABLE");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

