import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/brain/[learnerId]/approve/route";
import { makeParentBrainDecision } from "@/lib/brain-clone/parent-decision";
import { CanonicalBrainWriteError } from "../services/brain/canonicalWrites";
import { BrainDecisionConflict } from "../services/brain/clone";

const { approve, getDb, parent } = vi.hoisted(() => ({
  approve: vi.fn(),
  getDb: vi.fn(),
  parent: { id: "parent-1", role: "parent", tenantId: "tenant-1" },
}));

vi.mock("@/server/core/http", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/core/http")>(),
  authorize: vi.fn(async () => ({ actor: parent })),
}));
vi.mock("@/server/db/client", () => ({ getDb }));
vi.mock("@/server/services/brain/clone", () => ({
  approveBrainClone: approve,
  BrainDecisionConflict: class BrainDecisionConflict extends Error {},
}));

const learnerId = "learner-1";
const decision = makeParentBrainDecision({
  brainId: "brain-1", brainVersion: 2, profileRevisionId: "profile-1", profileVersion: 1,
}, "approved", true, true);

function post(body: unknown) {
  return POST(new Request(`https://aivo.test/api/brain/${learnerId}/approve`, {
    method: "POST",
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ learnerId }) });
}

describe("parent brain decision BFF", () => {
  beforeEach(() => {
    approve.mockReset();
    getDb.mockReset();
    getDb.mockResolvedValue({ local: "test only" });
  });

  it("requires explicit acknowledgements and the displayed revision at ingress", async () => {
    for (const body of [{}, { ...decision, raiAcknowledged: false }, { ...decision, consentGiven: "true" }]) {
      const response = await post(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("INVALID_BRAIN_DECISION");
    }
    expect(approve).not.toHaveBeenCalled();
  });

  it("returns the exact receipt without another service read", async () => {
    const receipt = { ...decision, id: "receipt-1", learnerId, version: 3 };
    approve.mockResolvedValue(receipt);
    const response = await post(decision);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "success", data: receipt });
    expect(approve).toHaveBeenCalledOnce();
    expect(approve).toHaveBeenCalledWith(await getDb(), parent, learnerId, decision);
  });

  it("distinguishes updated profile, absent guardian consent, and an unknown write result", async () => {
    approve
      .mockRejectedValueOnce(new BrainDecisionConflict("stale_brain_review"))
      .mockRejectedValueOnce(new CanonicalBrainWriteError("approve", "active_guardian_consent_required", 409))
      .mockRejectedValueOnce(new CanonicalBrainWriteError("approve", "unreachable"));
    const stale = await post(decision);
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe("BRAIN_REVIEW_CHANGED");
    const consent = await post(decision);
    expect(consent.status).toBe(409);
    expect((await consent.json()).error.code).toBe("GUARDIAN_CONSENT_REQUIRED");
    const unknown = await post(decision);
    expect(unknown.status).toBe(503);
    expect((await unknown.json()).error).toMatchObject({
      code: "BRAIN_DECISION_UNAVAILABLE", retryable: true, action: "retry_same_decision",
    });
  });
});
