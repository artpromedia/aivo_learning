/**
 * K12-7: the two "no bank can measure this learner" refusals from
 * POST /api/baseline/:id/start must reach the runner as typed, non-retryable
 * codes. The transport labels an unknown 503 SVC_503, which the runners
 * render as the retry card — a retry that can never succeed.
 *
 *   503 bank_insufficient  the approved bank cannot measure this grade band
 *   503 bank_unavailable   the environment has no frozen, review-approved bank
 *                          at all (typed since K12-7; previously an untyped 500)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASELINE_BANK_INSUFFICIENT, BASELINE_BANK_UNAVAILABLE, startAdaptiveBaseline } from "../baseline-new";
import { classifyBaselineStartError } from "@/lib/onboarding/baseline-routing";

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("startAdaptiveBaseline bank refusals", () => {
  it.each([
    [BASELINE_BANK_INSUFFICIENT, { error: "bank_insufficient", code: "bank_insufficient" }],
    [BASELINE_BANK_UNAVAILABLE, { error: "bank_unavailable", code: "bank_unavailable", reason: "no_servable_bank", retryable: false }],
  ])("types a 503 %s and routes it to the not-available-yet state", async (code, body) => {
    fetchMock.mockResolvedValue(respond(503, body));
    const res = await startAdaptiveBaseline("l-ada");
    expect(res.status).toBe("error");
    const served = res.status === "error" ? res.error?.code : undefined;
    expect(served).toBe(code);
    expect(classifyBaselineStartError(served)).toBe("grade_unsupported");
  });

  it("leaves an untyped 503 on the generic path: it is never promoted to a capability refusal", async () => {
    fetchMock.mockResolvedValue(respond(503, { error: "upstream_timeout" }));
    const res = await startAdaptiveBaseline("l-ada");
    const served = res.status === "error" ? res.error?.code : undefined;
    expect(served).not.toBe(BASELINE_BANK_UNAVAILABLE);
    expect(served).not.toBe(BASELINE_BANK_INSUFFICIENT);
    expect(classifyBaselineStartError(served)).not.toBe("grade_unsupported");
  });
});
