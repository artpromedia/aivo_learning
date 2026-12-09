import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isClerkFixtureAccountAddress } from "./clerk-fixture-users.ts";

describe("which addresses may be given a Clerk fixture account", () => {
  const domain = "example.test";

  it("accepts the stable journey fixtures and the collaboration recipient", () => {
    assert.ok(isClerkFixtureAccountAddress("e2e-clerk-staff+clerk_test@example.test", domain));
    assert.ok(isClerkFixtureAccountAddress("e2e.maestro.parent+e2e-collab+clerk_test@example.test", domain));
  });

  it("refuses bootstrap addresses, other domains and addresses without the test subaddress", () => {
    assert.ok(!isClerkFixtureAccountAddress("e2e-clerk-boot-1+clerk_test@example.test", domain));
    assert.ok(!isClerkFixtureAccountAddress("e2e.maestro.parent+e2e-collab+clerk_test@other.test", domain));
    assert.ok(!isClerkFixtureAccountAddress("e2e.maestro.parent+e2e-collab@example.test", domain));
    assert.ok(!isClerkFixtureAccountAddress("e2e.maestro.parent@example.test", domain));
    assert.ok(!isClerkFixtureAccountAddress("someone+clerk_test@example.test", domain));
    assert.ok(!isClerkFixtureAccountAddress("x e2e.maestro.parent+e2e-collab+clerk_test@example.test", domain));
  });
});
