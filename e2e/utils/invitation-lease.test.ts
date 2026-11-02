import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  CONTROLLER_TIMEOUT_MS,
  WEB_INVITATION_LEASE_SCOPE,
  invitationNamespace,
  maskToken,
  redactTokens,
  safeApiPathname,
  validateInvitationExpiry,
} from "./invitation-lease.ts";

// Runs from e2e/ or the repo root (no import.meta here: utils/ is Playwright-loaded CommonJS).
const REQUIRED_STATE = ["fixtures/required-state.yaml", "e2e/fixtures/required-state.yaml"]
  .map((rel) => path.resolve(rel))
  .find((abs) => existsSync(abs));

describe("invitation lease secrecy and isolation", () => {
  it("scopes the web cleanup to a lease resource required-state.yaml declares", () => {
    assert.ok(REQUIRED_STATE, "run from e2e/ or the repository root");
    const requiredState = readFileSync(REQUIRED_STATE, "utf8");
    const block = requiredState.slice(requiredState.indexOf("\nmutableLeases:"));
    const resources = block.match(/^\s{4}- (\S+)$/gm)?.map((line) => line.trim().slice(2)) ?? [];
    assert.ok(resources.includes(WEB_INVITATION_LEASE_SCOPE), `mutableLeases.resources must list ${WEB_INVITATION_LEASE_SCOPE} (the controller refuses an unknown --lease-resources)`);
  });

  it("bounds one controller run below the retry policy's per-request budget", () => {
    // A single rate-limit window (Retry-After ≤ 60 s) plus the run itself fits;
    // a second consecutive window does not and must fail with diagnostics.
    assert.ok(CONTROLLER_TIMEOUT_MS > 60_000 && CONTROLLER_TIMEOUT_MS < 180_000);
  });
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
