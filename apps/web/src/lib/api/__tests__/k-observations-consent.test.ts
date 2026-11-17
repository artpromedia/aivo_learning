/**
 * A2: POST /api/assessment/{prek,k}/observations requires active guardian
 * data-collection consent server-side and answers 409 guardian_consent_required
 * (or the BFF's COPPA_CONSENT_REQUIRED). Both body shapes must surface the
 * typed code so the facilitator screen stops retrying cleanly.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADULT_OBSERVER_REQUIRED,
  COPPA_CONSENT_REQUIRED,
  GUARDIAN_CONSENT_REQUIRED,
  IDEMPOTENCY_KEY_CONFLICT,
  OBSERVATIONS_INVALID,
  recordKObservation,
  recordPrekObservation,
} from "../k-observations";

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("k/prek observation consent refusal relabelling", () => {
  it.each([
    ["service 409 flat body", { error: "guardian_consent_required", code: "guardian_consent_required", action: "record_consent", retryable: false }],
    ["BFF 409 envelope", { status: "error", error: { code: COPPA_CONSENT_REQUIRED, message: "consent required", ref: "AIVO-BFF-COPPA-409" } }],
    ["flat COPPA_CONSENT_REQUIRED body", { code: COPPA_CONSENT_REQUIRED, message: "Guardian consent required" }],
  ])("maps %s to GUARDIAN_CONSENT_REQUIRED for recordKObservation and recordPrekObservation", async (_label, body) => {
    fetchMock.mockResolvedValue(respond(409, body));
    const kRes = await recordKObservation("l-1", { skillId: "ccss-math.K.CC.B.5", level: "independent" });
    expect(kRes.status).toBe("error");
    expect(kRes.status === "error" && kRes.error?.code).toBe(GUARDIAN_CONSENT_REQUIRED);

    const pRes = await recordPrekObservation("l-1", { skillId: "prek-math.PK.CC.1", level: "prompted" });
    expect(pRes.status).toBe("error");
    expect(pRes.status === "error" && pRes.error?.code).toBe(GUARDIAN_CONSENT_REQUIRED);
  });

  it("preserves existing stable error codes and leaves unknown 409 errors untyped", async () => {
    fetchMock.mockResolvedValueOnce(respond(400, { error: OBSERVATIONS_INVALID, code: OBSERVATIONS_INVALID }));
    const r400 = await recordKObservation("l-1", { skillId: "bad", level: "independent" });
    expect(r400.status === "error" && r400.error?.code).toBe(OBSERVATIONS_INVALID);

    fetchMock.mockResolvedValueOnce(respond(403, { error: ADULT_OBSERVER_REQUIRED }));
    const r403 = await recordKObservation("l-1", { skillId: "s", level: "independent" });
    expect(r403.status === "error" && r403.error?.code).toBe(ADULT_OBSERVER_REQUIRED);

    fetchMock.mockResolvedValueOnce(respond(409, { error: IDEMPOTENCY_KEY_CONFLICT }));
    const rConflict = await recordKObservation("l-1", { skillId: "s", level: "independent" });
    expect(rConflict.status === "error" && rConflict.error?.code).toBe(IDEMPOTENCY_KEY_CONFLICT);

    fetchMock.mockResolvedValueOnce(respond(409, { error: "other_conflict" }));
    const rOther = await recordKObservation("l-1", { skillId: "s", level: "independent" });
    expect(rOther.status === "error" && rOther.error?.code).toBe("SVC_409");
  });
});
