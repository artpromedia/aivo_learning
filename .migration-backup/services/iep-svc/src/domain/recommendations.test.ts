import { describe, expect, it } from "vitest";
import { computeRequiredChain, isChainComplete, requiredChainStepsFor } from "./recommendations.js";

const complete = {
  staffApproved: true,
  meetingHeldOrWrittenAgreement: true,
  priorWrittenNoticeIssued: true,
  parentConsentGranted: true,
  signaturesComplete: true,
  parentNotified: true,
};

describe("requiredChainStepsFor", () => {
  it("returns the full 5-step chain for material changes", () => {
    expect(requiredChainStepsFor("material")).toEqual([
      "staff_approval",
      "amendment_meeting_or_written_agreement",
      "prior_written_notice",
      "parent_consent",
      "authorized_signature",
    ]);
  });

  it("returns the short 2-step chain for minor changes", () => {
    expect(requiredChainStepsFor("minor")).toEqual(["staff_approval", "parent_notification"]);
  });
});

describe("computeRequiredChain / isChainComplete", () => {
  it("is incomplete for material until every step satisfies", () => {
    const chain = computeRequiredChain("material", { ...complete, parentConsentGranted: false });
    expect(isChainComplete(chain)).toBe(false);
    expect(chain.find((c) => c.step === "parent_consent")?.satisfied).toBe(false);
  });

  it("is complete for material once every step satisfies", () => {
    const chain = computeRequiredChain("material", complete);
    expect(isChainComplete(chain)).toBe(true);
  });

  it("minor changes never require a meeting, PWN, consent, or signature", () => {
    const chain = computeRequiredChain("minor", {
      staffApproved: true,
      meetingHeldOrWrittenAgreement: false,
      priorWrittenNoticeIssued: false,
      parentConsentGranted: false,
      signaturesComplete: false,
      parentNotified: true,
    });
    expect(isChainComplete(chain)).toBe(true);
  });

  it("an empty chain is never considered complete", () => {
    expect(isChainComplete([])).toBe(false);
  });
});
