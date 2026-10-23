import { describe, expect, it } from "vitest";
import { inviteReasonFromPreview } from "../reason";

describe("invite denial codes outrank HTTP status", () => {
  it.each([
    [403, "IDENTITY_VERIFICATION_REQUIRED", "verification_required"],
    [403, "WRONG_ACCOUNT", "wrong_account"],
    [401, "SSO_REAUTH_REQUIRED", "reauth_required"],
    [409, "SEAT_LIMIT_REACHED", "seat_limit"],
  ])("%i %s → %s", (status, code, reason) => {
    expect(inviteReasonFromPreview(status, code)).toBe(reason);
  });
  it("keeps the status mapping when no known code is present", () => {
    expect(inviteReasonFromPreview(403, null)).toBe("revoked");
    expect(inviteReasonFromPreview(410, "SOMETHING")).toBe("expired");
  });
});
