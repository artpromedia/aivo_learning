import { describe, expect, it } from "vitest";
import { familyRequestReference, nextFamilyRequestState } from "./family-requests.js";

describe("family request state machine", () => {
  it("walks the happy path", () => {
    expect(nextFamilyRequestState("submitted", "acknowledge")).toBe("acknowledged");
    expect(nextFamilyRequestState("acknowledged", "start_review")).toBe("in_review");
    expect(nextFamilyRequestState("in_review", "respond")).toBe("responded");
    expect(nextFamilyRequestState("responded", "family_reply")).toBe("in_review");
    expect(nextFamilyRequestState("responded", "close")).toBe("closed");
  });

  it("lets the family amend only before review and withdraw while open", () => {
    expect(nextFamilyRequestState("submitted", "amend")).toBe("submitted");
    expect(nextFamilyRequestState("acknowledged", "amend")).toBe("acknowledged");
    expect(nextFamilyRequestState("in_review", "amend")).toBeNull();
    for (const s of ["submitted", "acknowledged", "in_review", "responded"]) expect(nextFamilyRequestState(s, "withdraw")).toBe("withdrawn");
  });

  it("treats withdrawn and closed as terminal and rejects illegal staff moves", () => {
    for (const s of ["withdrawn", "closed"]) {
      for (const c of ["amend", "family_reply", "withdraw", "acknowledge", "start_review", "respond", "close"] as const) {
        expect(nextFamilyRequestState(s, c)).toBeNull();
      }
    }
    expect(nextFamilyRequestState("acknowledged", "acknowledge")).toBeNull();
    expect(nextFamilyRequestState("responded", "respond")).toBeNull();
    expect(nextFamilyRequestState("in_review", "start_review")).toBeNull();
  });

  it("builds an unambiguous reference", () => {
    expect(familyRequestReference(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]))).toBe("FR-ABCDEFGH");
    expect(familyRequestReference(new Uint8Array(8).fill(255))).toMatch(/^FR-[A-Z2-9]{8}$/);
  });
});
