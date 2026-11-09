/**
 * The BFF consent gate answers a baseline start with 409
 * COPPA_CONSENT_REQUIRED. The transport labels an unknown 409 SVC_409, which
 * the mobile runner rendered as "Try again" — a retry that can never clear a
 * missing consent. Both body shapes must surface the typed code.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COPPA_CONSENT_REQUIRED, startAdaptiveBaseline } from "../baseline-new";

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("startAdaptiveBaseline consent gate", () => {
  it.each([
    ["the BFF envelope", { status: "error", error: { code: COPPA_CONSENT_REQUIRED, message: "consent", ref: "AIVO-BFF-COPPA-409" } }],
    ["a flat body", { code: COPPA_CONSENT_REQUIRED, message: "Guardian consent required" }],
    ["assessment-svc's own BD-1 refusal", { error: "guardian_consent_required", code: "guardian_consent_required", action: "record_consent" }],
  ])("types %s as COPPA_CONSENT_REQUIRED", async (_label, body) => {
    fetchMock.mockResolvedValue(respond(409, body));
    const res = await startAdaptiveBaseline("l-ada");
    expect(res.status).toBe("error");
    expect(res.status === "error" && res.error?.code).toBe(COPPA_CONSENT_REQUIRED);
  });

  it("leaves other 409s alone", async () => {
    fetchMock.mockResolvedValue(respond(409, { error: "something_else" }));
    const res = await startAdaptiveBaseline("l-ada");
    expect(res.status === "error" && res.error?.code).not.toBe(COPPA_CONSENT_REQUIRED);
  });
});
