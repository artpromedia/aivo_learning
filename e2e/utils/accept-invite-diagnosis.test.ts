import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AcceptInviteRefusalError,
  classifyAcceptInvite,
  readAcceptInviteErrorCode,
} from "./accept-invite-diagnosis.ts";

describe("classifyAcceptInvite", () => {
  it("classifies 2xx responses as accepted", () => {
    assert.deepEqual(classifyAcceptInvite(200, { ok: true, learnerId: "l-1", source: "family" }), {
      kind: "accepted",
      status: 200,
      error: null,
    });
    assert.deepEqual(classifyAcceptInvite(201, null), {
      kind: "accepted",
      status: 201,
      error: null,
    });
  });

  it("classifies 409 identity_review", () => {
    assert.deepEqual(classifyAcceptInvite(409, { error: "identity_review" }), {
      kind: "identity_review",
      status: 409,
      error: "identity_review",
    });
  });

  it("classifies 409 invitation_changed", () => {
    assert.deepEqual(classifyAcceptInvite(409, { error: "invitation_changed" }), {
      kind: "invitation_changed",
      status: 409,
      error: "invitation_changed",
    });
  });

  it("classifies 410 as expired with or without an error body", () => {
    assert.deepEqual(classifyAcceptInvite(410, { error: "invite_unavailable" }), {
      kind: "expired",
      status: 410,
      error: "invite_unavailable",
    });
    assert.deepEqual(classifyAcceptInvite(410, null), {
      kind: "expired",
      status: 410,
      error: null,
    });
  });

  it("classifies 403 mfa_required and 403 identity_mismatch / invite_email_mismatch", () => {
    assert.deepEqual(classifyAcceptInvite(403, { error: "mfa_required" }), {
      kind: "mfa_required",
      status: 403,
      error: "mfa_required",
    });
    assert.deepEqual(classifyAcceptInvite(403, { error: "identity_mismatch" }), {
      kind: "identity_mismatch",
      status: 403,
      error: "identity_mismatch",
    });
    assert.deepEqual(classifyAcceptInvite(403, { error: "invite_email_mismatch" }), {
      kind: "identity_mismatch",
      status: 403,
      error: "invite_email_mismatch",
    });
  });

  it("classifies 5xx responses as transient", () => {
    for (const status of [500, 502, 503, 504]) {
      assert.deepEqual(classifyAcceptInvite(status, { error: "invitation_service_unavailable" }), {
        kind: "transient",
        status,
        error: "invitation_service_unavailable",
      });
    }
  });

  it("classifies other 4xx refusals and unread bodies honestly", () => {
    assert.deepEqual(classifyAcceptInvite(409, { error: "account_role_mismatch" }), {
      kind: "refused",
      status: 409,
      error: "account_role_mismatch",
    });
    assert.deepEqual(classifyAcceptInvite(400, { error: "invite_invalid" }), {
      kind: "refused",
      status: 400,
      error: "invite_invalid",
    });
    assert.deepEqual(classifyAcceptInvite(401, "not json"), {
      kind: "refused",
      status: 401,
      error: null,
    });
  });

  it("reads trimmed error codes and builds refusal errors naming status and error code", () => {
    assert.equal(readAcceptInviteErrorCode({ error: "  identity_review  " }), "identity_review");
    assert.equal(readAcceptInviteErrorCode({ error: "   " }), null);
    assert.equal(readAcceptInviteErrorCode(null), null);

    const review = classifyAcceptInvite(409, { error: "identity_review" });
    if (review.kind === "accepted") assert.fail("expected non-accepted classification");
    const err = new AcceptInviteRefusalError(review);
    assert.equal(err.status, 409);
    assert.equal(err.errorCode, "identity_review");
    assert.equal(err.kind, "identity_review");
    assert.match(err.message, /HTTP 409 \(identity_review\)/);

    const unread = classifyAcceptInvite(503, null);
    if (unread.kind === "accepted") assert.fail("expected non-accepted classification");
    const unreadErr = new AcceptInviteRefusalError(unread);
    assert.match(unreadErr.message, /HTTP 503 \(error code not read\)/);
  });
});
