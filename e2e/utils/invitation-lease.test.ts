import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  invitationNamespace,
  maskToken,
  redactTokens,
  validateInvitationExpiry,
} from "./invitation-lease.ts";

describe("invitation lease secrecy and isolation", () => {
  it("masks and redacts raw tokens", () => {
    assert.equal(maskToken("abcdefghijkl"), "abcd…12");
    assert.equal(redactTokens("before secret after", ["secret"]), "before [REDACTED] after");
  });

  it("isolates web consumers and attempts in the namespace", () => {
    const namespace = invitationNamespace("run-42", "identity acceptance", 3);
    assert.match(namespace, /-web-/);
    assert.match(namespace, /identity-acceptance/);
    assert.match(namespace, /-a3/);
  });

  it("rejects past and too-soon expiry", () => {
    assert.throws(() => validateInvitationExpiry(new Date(Date.now() - 1).toISOString()));
    assert.throws(() => validateInvitationExpiry(new Date(Date.now() + 119_000).toISOString()));
    assert.doesNotThrow(() => validateInvitationExpiry(new Date(Date.now() + 121_000).toISOString()));
  });
});
