import { describe, expect, it } from "vitest";
import { inviteReasonFromPreview } from "../reason";

describe("invite denial codes outrank HTTP status", () => {
  it.each([
    [403, "policy.denied_email_unverified", "verification_required"],
    [403, "policy.denied_recipient_mismatch", "wrong_account"],
    [409, "policy.denied_seat_limit", "seat_limit"],
  ])("%i %s → %s", (status, code, reason) => {
    expect(inviteReasonFromPreview(status, code)).toBe(reason);
  });
  it("keeps the status mapping when no known code is present", () => {
    expect(inviteReasonFromPreview(403, null)).toBe("revoked");
    expect(inviteReasonFromPreview(410, "SOMETHING")).toBe("expired");
  });
});
