import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptFailureState, compositeFailureState } from "../inviteResolution.ts";

const denial = {
  error: "Sign in with your verified account to accept this invitation.",
  code: "verified_invitation_required",
};

test("the access wire and composite result retain a denied invitation for verified sign-in", () => {
  const error = Object.assign(new Error(denial.error), { status: 403, code: denial.code });
  assert.equal(acceptFailureState(error), "sign_in_required");
  const result = { code: "SVC_403", ref: "AIVO-SVC-403", details: denial };
  assert.equal(compositeFailureState(result, 403), "sign_in_required");
});

test("untyped failures, expiry, wrong account and email verification stay distinct", () => {
  assert.equal(acceptFailureState({ status: 403, message: denial.error }), "failed");
  assert.equal(acceptFailureState({ status: 410, code: denial.code }), "failed");
  assert.equal(compositeFailureState({ details: denial }, 409), "consumed");
  assert.equal(compositeFailureState({ details: { code: "policy.denied_email_unverified" } }, 403), "verification_required");
  assert.equal(compositeFailureState({ details: { code: "policy.denied_recipient_mismatch" } }, 403), "wrong_account");
});
