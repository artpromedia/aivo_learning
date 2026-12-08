import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CollaborationRecipientRefusal, assertRecipientExchange } from "./collab-recipient-exchange.ts";

const recipient = { email: "parent+e2e-collab+clerk_test@example.org", userId: "user-existing", clerkTestAddress: true };
const user = (id: string) => ({ id, email: null, name: null, role: "CAREGIVER", tenantId: "tenant" });
const refusal = (run: () => void): string => {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof CollaborationRecipientRefusal);
    return error.code;
  }
  return "accepted";
};

describe("collaboration recipient exchange", () => {
  it("accepts only a 200 that resolves to the existing account", () => {
    assert.equal(refusal(() => assertRecipientExchange(recipient, { status: 200, body: { user: user("user-existing") } })), "accepted");
  });
  it("names a tenant that refuses a Clerk sign-in", () => {
    assert.equal(
      refusal(() => assertRecipientExchange(recipient, { status: 403, body: { error: "tenant_legacy_only" } })),
      "collab-recipient-tenant-refuses-clerk",
    );
  });
  it("names an existing account that did not link (identity review, or any other refusal)", () => {
    for (const exchange of [{ status: 409, body: { error: "identity_review" } }, { status: 403, body: null }]) {
      assert.equal(refusal(() => assertRecipientExchange(recipient, exchange)), "collab-recipient-not-linked");
    }
  });
  it("names an exchange that resolved to a different or missing account", () => {
    for (const body of [{ user: user("user-shadow") }, {}]) {
      assert.equal(
        refusal(() => assertRecipientExchange(recipient, { status: 200, body })),
        "collab-recipient-linked-to-another-account",
      );
    }
  });
  it("never puts the address or an account id in the refusal message", () => {
    try {
      assertRecipientExchange(recipient, { status: 200, body: { user: user("user-shadow") } });
    } catch (error) {
      const message = (error as Error).message;
      assert.ok(!message.includes(recipient.email) && !message.includes("user-shadow") && !message.includes("user-existing"));
    }
  });
});
