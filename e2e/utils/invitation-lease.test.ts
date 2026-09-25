import { describe, expect, it } from "vitest";
import {
  invitationNamespace,
  maskToken,
  redactTokens,
  validateInvitationExpiry,
} from "./invitation-lease";

describe("invitation lease secrecy and isolation", () => {
  it("masks and redacts raw tokens", () => {
    expect(maskToken("abcdefghijkl")).toBe("abcd…12");
    expect(redactTokens("before secret after", ["secret"])).toBe("before [REDACTED] after");
  });

  it("isolates web consumers and attempts in the namespace", () => {
    const namespace = invitationNamespace("run-42", "identity acceptance", 3);
    expect(namespace).toContain("-web-");
    expect(namespace).toContain("identity-acceptance");
    expect(namespace).toContain("-a3");
  });

  it("rejects past and too-soon expiry", () => {
    expect(() => validateInvitationExpiry(new Date(Date.now() - 1).toISOString())).toThrow();
    expect(() => validateInvitationExpiry(new Date(Date.now() + 119_000).toISOString())).toThrow();
    expect(() => validateInvitationExpiry(new Date(Date.now() + 121_000).toISOString())).not.toThrow();
  });
});
