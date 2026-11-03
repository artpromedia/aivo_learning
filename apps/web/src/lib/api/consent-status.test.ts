import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConsentStatus } from "./consent-status";
import { getConsentStatus } from "./index";

const valid = { learnerId: "learner/1", active: true, thirdPartyAi: false };
afterEach(() => vi.unstubAllGlobals());
describe("strict learner-bound consent status", () => {
  it.each([[true, true], [true, false], [false, false], [false, true]])("accepts explicit booleans active=%s thirdPartyAi=%s", (active, thirdPartyAi) => {
    expect(parseConsentStatus({ ...valid, active, thirdPartyAi }, valid.learnerId)).toEqual({ ...valid, active, thirdPartyAi });
  });
  it.each([undefined, null, [], {}, { ...valid, learnerId: "other" }, { active: true, thirdPartyAi: false },
    { ...valid, active: undefined }, { ...valid, thirdPartyAi: undefined }, { ...valid, active: null },
    { ...valid, active: "false" }, { ...valid, thirdPartyAi: 0 }])("rejects invalid, incomplete or mismatched payloads: %j", (wire) => {
    expect(parseConsentStatus(wire, valid.learnerId)).toBeNull();
  });
  it("rejects an empty requested learner id even if echoed by the server", () => {
    expect(parseConsentStatus({ ...valid, learnerId: "" }, "")).toBeNull();
  });
  it("uses the existing compliance route and parses the success envelope", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "success", data: valid })));
    vi.stubGlobal("fetch", fetcher);
    expect(await getConsentStatus(valid.learnerId)).toEqual({ status: "success", data: valid });
    expect(fetcher.mock.calls[0][0]).toBe("/api/compliance/consent?learnerId=learner%2F1");
  });
  it.each([null, {}, { ...valid, learnerId: "other" }, { ...valid, active: "false" }])("turns an invalid successful read into an error, never not-given", async (data) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "success", data }))));
    expect(await getConsentStatus(valid.learnerId)).toMatchObject({ status: "error", error: { code: "INVALID_CONSENT_STATUS" } });
  });
  it("preserves backend failures without inventing consent data", async () => {
    const failure = { status: "error", error: { code: "FORBIDDEN", message: "Access denied" } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(failure), { status: 403 })));
    expect(await getConsentStatus(valid.learnerId)).toEqual(failure);
  });
});
