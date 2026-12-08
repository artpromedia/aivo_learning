import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyCodeSend,
  describeCodeSendRefusal,
  describeMissingStartField,
  isClerkSignInCreate,
} from "./clerk-entry-diagnosis.ts";

const FAPI = "https://rare-beagle-802.clerk.accounts.dev";

describe("which Clerk request is the sign-in create", () => {
  it("matches the create, with or without a query string", () => {
    assert.equal(isClerkSignInCreate("POST", `${FAPI}/v1/client/sign_ins`), true);
    assert.equal(isClerkSignInCreate("post", `${FAPI}/v1/client/sign_ins?__clerk_api_version=2025-11-10`), true);
    assert.equal(isClerkSignInCreate("POST", `${FAPI}/v1/client/sign_ins/`), true);
  });

  it("does not match the follow-ups, other methods, sign-ups or an unparseable URL", () => {
    assert.equal(isClerkSignInCreate("POST", `${FAPI}/v1/client/sign_ins/sia_123/prepare_first_factor`), false);
    assert.equal(isClerkSignInCreate("POST", `${FAPI}/v1/client/sign_ins/sia_123/attempt_first_factor`), false);
    assert.equal(isClerkSignInCreate("GET", `${FAPI}/v1/client/sign_ins`), false);
    assert.equal(isClerkSignInCreate("POST", `${FAPI}/v1/client/sign_ups`), false);
    assert.equal(isClerkSignInCreate("POST", "not a url"), false);
  });
});

describe("what a failed code send means", () => {
  it("a 429 or too_many_requests is the shared instance's quota", () => {
    assert.equal(classifyCodeSend({ status: 429, code: null }), "rate_limited");
    assert.equal(classifyCodeSend({ status: 429, code: "too_many_requests" }), "rate_limited");
    assert.equal(classifyCodeSend({ status: 400, code: "too_many_requests" }), "rate_limited");
  });

  it("the staging J13 retry: a 403 is a refusal of this identifier, not a rate limit", () => {
    assert.equal(classifyCodeSend({ status: 403, code: "user_locked" }), "refused");
    // The body could not be read in that run's trace; the status alone is enough.
    assert.equal(classifyCodeSend({ status: 403, code: null }), "refused");
    assert.equal(classifyCodeSend({ status: 422, code: "form_identifier_not_found" }), "refused");
  });

  it("nothing observed, a success or a Clerk 5xx leaves the caller's own reading in place", () => {
    assert.equal(classifyCodeSend(null), "unknown");
    assert.equal(classifyCodeSend({ status: 200, code: null }), "unknown");
    assert.equal(classifyCodeSend({ status: 503, code: null }), "unknown");
  });

  it("names a locked user and says the driver did not wait", () => {
    const message = describeCodeSendRefusal({ status: 403, code: "user_locked" });
    assert.match(message, /^clerk-sign-in-refused: /);
    assert.match(message, /HTTP 403 \(user_locked\)/);
    assert.match(message, /The Clerk user is locked/);
    assert.match(message, /not the shared instance's rate limit/);
    assert.doesNotMatch(message, /rate limit: the code send was refused/);
  });

  it("reports an unread error code honestly and adds no lock explanation it cannot support", () => {
    const message = describeCodeSendRefusal({ status: 403, code: null });
    assert.match(message, /HTTP 403 \(error code not read\)/);
    assert.doesNotMatch(message, /The Clerk user is locked/);
    assert.doesNotMatch(message, /Clerk has no account/);
  });

  it("names a missing Clerk account, which account entry v2 never creates from sign-in", () => {
    const message = describeCodeSendRefusal({ status: 422, code: "form_identifier_not_found" });
    assert.match(message, /HTTP 422 \(form_identifier_not_found\)/);
    assert.match(message, /Clerk has no account for this address/);
    assert.match(message, /family sign-up/);
    assert.doesNotMatch(message, /The Clerk user is locked/);
  });
});

describe("what a missing address field means", () => {
  it("the staging J13 first attempt: a lifecycle card means a Clerk session is still live", () => {
    const message = describeMissingStartField(
      { url: "https://staging.aivolearning.com/signin", lifecycleCard: true },
      10_000,
    );
    assert.match(message, /^clerk-session-still-live: /);
    assert.match(message, /within 10000ms/);
    assert.match(message, /\/signin had already resolved a session/);
    assert.match(message, /about:blank/);
  });

  it("without the card it claims nothing about sessions", () => {
    const message = describeMissingStartField(
      { url: "https://staging.aivolearning.com/signin", lifecycleCard: false },
      10_000,
    );
    assert.match(message, /^clerk-start-not-rendered: /);
    assert.doesNotMatch(message, /session/);
  });

  it("never copies a query string or fragment into the message", () => {
    const message = describeMissingStartField(
      { url: "https://staging.aivolearning.com/signin?__clerk_db_jwt=dvb_not_a_real_value#frag", lifecycleCard: false },
      10_000,
    );
    assert.doesNotMatch(message, /dvb_not_a_real_value|__clerk_db_jwt|frag/);
    assert.match(message, / at \/signin,/);
  });

  it("survives a URL it cannot parse", () => {
    assert.match(describeMissingStartField({ url: "", lifecycleCard: false }, 10_000), /an unreadable URL/);
  });
});
