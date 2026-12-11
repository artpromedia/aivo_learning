import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AcceptInviteRefusalError, classifyAcceptInvite } from "./accept-invite-diagnosis.ts";
import {
  CollaborationRecipientRefusal,
  assertCollaborationRecipientExists,
  assertLinkedCollaborationRecipient,
  assertRecipientExchange,
  mapAcceptInviteError,
} from "./collab-recipient-exchange.ts";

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
  it("maps accept-invite 409 identity_review to collab-recipient-not-linked and leaves other accept-invite refusals intact", () => {
    const review = classifyAcceptInvite(409, { error: "identity_review" });
    if (review.kind === "accepted") assert.fail("expected non-accepted classification");
    const mapped = mapAcceptInviteError(new AcceptInviteRefusalError(review));
    assert.ok(mapped instanceof CollaborationRecipientRefusal);
    assert.equal(mapped.code, "collab-recipient-not-linked");

    const changed = classifyAcceptInvite(409, { error: "invitation_changed" });
    if (changed.kind === "accepted") assert.fail("expected non-accepted classification");
    const rawChanged = new AcceptInviteRefusalError(changed);
    assert.equal(mapAcceptInviteError(rawChanged), rawChanged);
  });
  it("verifies clerk-state link points at recipient.userId with role CAREGIVER", () => {
    assert.equal(
      refusal(() =>
        assertLinkedCollaborationRecipient(recipient, {
          links: [{ userId: "user-existing", status: "active", migrationSource: "migration" }],
          usersByEmail: [{ userId: "user-existing", role: "CAREGIVER", tenantId: "tenant", deactivated: false }],
        }),
      ),
      "accepted",
    );
    assert.equal(
      refusal(() =>
        assertLinkedCollaborationRecipient(recipient, {
          links: [],
          usersByEmail: [{ userId: "user-existing", role: "CAREGIVER", tenantId: "tenant", deactivated: false }],
        }),
      ),
      "collab-recipient-not-linked",
    );
    assert.equal(
      refusal(() =>
        assertLinkedCollaborationRecipient(recipient, {
          links: [{ userId: "user-shadow", status: "active", migrationSource: "migration" }],
          usersByEmail: [{ userId: "user-existing", role: "CAREGIVER", tenantId: "tenant", deactivated: false }],
        }),
      ),
      "collab-recipient-linked-to-another-account",
    );
    assert.equal(
      refusal(() =>
        assertLinkedCollaborationRecipient(recipient, {
          links: [{ userId: "user-existing", status: "active", migrationSource: "migration" }],
          usersByEmail: [{ userId: "user-existing", role: "PARENT", tenantId: "tenant", deactivated: false }],
        }),
      ),
      "collab-recipient-linked-to-another-account",
    );
  });

  it("checks the recipient account before any link is written", () => {
    const holder = (userId: string, role = "CAREGIVER", deactivated = false) => ({ userId, role, tenantId: "t", deactivated });
    assert.equal(refusal(() => assertCollaborationRecipientExists(recipient, { usersByEmail: [holder("user-existing")] })), "accepted");
    // The seed would create a shadow family for an email it cannot find.
    assert.equal(refusal(() => assertCollaborationRecipientExists(recipient, { usersByEmail: [] })), "collab-recipient-not-linked");
    assert.equal(refusal(() => assertCollaborationRecipientExists(recipient, {})), "collab-recipient-not-linked");
    assert.equal(refusal(() => assertCollaborationRecipientExists(recipient, { usersByEmail: [holder("someone-else")] })), "collab-recipient-not-linked");
    assert.equal(refusal(() => assertCollaborationRecipientExists(recipient, { usersByEmail: [holder("user-existing", "PARENT")] })), "collab-recipient-not-linked");
    assert.equal(
      refusal(() => assertCollaborationRecipientExists(recipient, { usersByEmail: [holder("user-existing"), holder("twin")] })),
      "collab-recipient-not-linked",
    );
    assert.equal(
      refusal(() => assertCollaborationRecipientExists(recipient, { usersByEmail: [holder("user-existing"), holder("old", "CAREGIVER", true)] })),
      "accepted",
      "a deactivated holder does not count",
    );
  });
});
