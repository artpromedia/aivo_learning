import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  invitationNamespace,
  maskToken,
  redactTokens,
  safeApiPathname,
  validateInvitationExpiry,
} from "./invitation-lease.ts";

describe("invitation lease secrecy and isolation", () => {
  it("masks and redacts raw tokens", () => {
    assert.equal(maskToken("abcdefghijkl"), "abcd…12");
    assert.equal(redactTokens("before secret after", ["secret"]), "before [REDACTED] after");
  });

  it("reduces a request URL to a token-safe API pathname", () => {
    const token = "Zk9q3v8mX1pL7sT2wY5uB0nC4dF6gH8j";
    // Query strings are dropped whole — that is where invitation tokens travel.
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/family/api/access/invitations/resolve?token=${token}&email=a%40b`, [token]),
      "/api/bff/family/api/access/invitations/resolve",
    );
    // A registered token embedded in the path is redacted by value…
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/family/api/family/collaboration/invite/${token}`, [token]),
      "/api/bff/family/api/family/collaboration/invite/[REDACTED]",
    );
    // …and an unregistered long non-UUID segment is collapsed, while ids survive.
    const id = "5f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/family/api/access/invitations/${id}/accept`, []),
      `/api/bff/family/api/access/invitations/${id}/accept`,
    );
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/identity/api/invites/${token}/preview`, []),
      "/api/bff/identity/api/invites/[opaque]/preview",
    );
    // Non-API and unparsable URLs are not summarised at all.
    assert.equal(safeApiPathname("https://staging.example/_next/static/chunk.js", []), null);
    assert.equal(safeApiPathname("not a url", []), null);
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
