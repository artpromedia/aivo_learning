import { afterEach, describe, expect, it, vi } from "vitest";
import { applyRepresentationReceipt, requestRepresentationReceipt } from "../lesson-representations";

afterEach(() => vi.unstubAllGlobals());

describe("representation apply transport", () => {
  it("sends the server-offered simplify-words kind without translating it to an example", async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ status: "pending" }) });
    vi.stubGlobal("fetch", fetch);
    const body = { requestId: "req", stepId: "step", planVersion: 1, contentVersion: "v1", kind: "simplify_words" as const };
    expect((await requestRepresentationReceipt("session", body)).status).toBe("success");
    expect(fetch.mock.calls[0][1].body).toBe(JSON.stringify(body));
  });
  it.each([202, 500])("does not accept an applied body on HTTP %i", async (status) => {
    const fetch = vi.fn().mockResolvedValue({ status, ok: status < 300, json: async () => ({ status: "applied", requestId: "req", revisionId: "rev", planVersion: 2 }) });
    vi.stubGlobal("fetch", fetch);
    const result = await applyRepresentationReceipt("session", "req", { revisionId: "rev", planVersion: 2 });
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe(`SVC_${status}`);
  });
  it("accepts HTTP 200 and sends the expected BFF path and body", async () => {
    const ack = { status: "applied", requestId: "req", revisionId: "rev", planVersion: 2 };
    const fetch = vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ack });
    vi.stubGlobal("fetch", fetch);
    expect(await applyRepresentationReceipt("session", "req", { revisionId: "rev", planVersion: 2 })).toEqual({ status: "success", data: ack });
    expect(fetch.mock.calls[0][0]).toContain("/api/bff/learning/api/learning/lesson-shell/session/representations/req/apply");
    expect(fetch.mock.calls[0][1].body).toBe(JSON.stringify({ revisionId: "rev", planVersion: 2 }));
  });
  it("retains HTTP status on an opaque error envelope", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 401, ok: false, json: async () => ({ status: "error", error: { code: "DENIED", message: "denied" } }) }));
    const result = await applyRepresentationReceipt("session", "req", { revisionId: "rev", planVersion: 2 });
    expect(result.error?.details?.httpStatus).toBe(401);
  });
  it("rejects success envelopes on an HTTP 500 request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 500, ok: false, json: async () => ({ status: "success", data: {} }) }));
    const result = await requestRepresentationReceipt("session", { requestId: "req", stepId: "step", planVersion: 1, contentVersion: "v1", kind: "plain_example" });
    expect(result.error?.code).toBe("SVC_500");
  });
});
