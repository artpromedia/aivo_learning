import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDeepLink } from "../linking.ts";

test("parses the custom-scheme invite link", () => {
  assert.deepEqual(parseDeepLink("aivo://accept-invite?token=abc123"), { kind: "accept-invite", token: "abc123" });
});

test("parses the universal/app-link invite form", () => {
  assert.deepEqual(
    parseDeepLink("https://app.aivolearning.com/accept-invite?token=xyz789"),
    { kind: "accept-invite", token: "xyz789" },
  );
});

test("parses the /welcome/<token> path form", () => {
  assert.deepEqual(
    parseDeepLink("https://app.aivolearning.com/welcome/TOK-42"),
    { kind: "accept-invite", token: "TOK-42" },
  );
});

test("a non-invite path link returns a path result", () => {
  const r = parseDeepLink("https://app.aivolearning.com/parent/learners/123");
  assert.equal(r?.kind, "path");
});

test("empty / null / undefined links return null", () => {
  assert.equal(parseDeepLink(""), null);
  assert.equal(parseDeepLink(null), null);
  assert.equal(parseDeepLink(undefined), null);
});

test("an accept-invite link with no token is not treated as an invite", () => {
  // No ?token and no /welcome/<token> → falls through to a path result, never a
  // bogus accept-invite with an empty token.
  const r = parseDeepLink("aivo://accept-invite");
  assert.notEqual(r?.kind, "accept-invite");
});
