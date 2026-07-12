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

// ---------------------------------------------------------------------------
// resolveDeepRoute — general paths land on real screens via the parity table
// ---------------------------------------------------------------------------
import { resolveDeepRoute } from "../routeParity.ts";

test("routes a role-prefixed learner-detail link for the signed-in parent", () => {
  assert.deepEqual(resolveDeepRoute("parent", ["parent", "learners", "abc-123"]), {
    screen: "learner-detail",
    learnerId: "abc-123",
    stageTutor: null,
  });
});

test("routes the learner stage link and captures the tutor slug", () => {
  assert.deepEqual(resolveDeepRoute("learner", ["learner", "stage", "nova"]), {
    screen: "stage",
    learnerId: null,
    stageTutor: "nova",
  });
});

test("prefers the most specific pattern (literal over param)", () => {
  // parent has both "learners/[learnerId]" and "learners/[learnerId]/work".
  assert.equal(resolveDeepRoute("parent", ["learners", "abc", "work"])?.screen, "learner-work");
  // teacher's literal "learners/provision" beats a hypothetical param capture.
  assert.equal(resolveDeepRoute("teacher", ["learners", "provision"])?.screen, "provision");
});

test("parent gradebook/homework deep links land on the adult learner profile", () => {
  // The learner-only Gradebook/Homework screens are never routed for adult
  // roles, so these web routes map to the LearnerDetail surface (which carries
  // the same lesson-run rows) — with the learnerId captured for the detail.
  assert.deepEqual(resolveDeepRoute("parent", ["learners", "abc", "gradebook"]), {
    screen: "learner-detail",
    learnerId: "abc",
    stageTutor: null,
  });
  assert.equal(resolveDeepRoute("parent", ["learners", "abc", "homework"])?.screen, "learner-detail");
});

test("drops a link addressed to a different role (wrong-account handling)", () => {
  assert.equal(resolveDeepRoute("learner", ["parent", "learners", "abc-123"]), null);
  assert.equal(resolveDeepRoute("parent", ["therapist", "notes"]), null);
});

test("unprefixed paths resolve against the signed-in role's table", () => {
  assert.equal(resolveDeepRoute("therapist", ["notes"])?.screen, "notes");
  assert.equal(resolveDeepRoute("caregiver", ["calendar"])?.screen, "calendar");
});

test("unknown paths resolve to null (no generic fallthrough)", () => {
  assert.equal(resolveDeepRoute("parent", ["definitely", "not", "a", "route"]), null);
  assert.equal(resolveDeepRoute("bogus-role", ["home"]), null);
});

test("push payload bare paths parse (leading slash + fragment)", () => {
  const link = parseDeepLink("/parent/learners/l-9#recommendations");
  assert.equal(link?.kind, "path");
  assert.deepEqual((link as { segments: string[] }).segments, ["parent", "learners", "l-9"]);
});

test("https links do not leak the hostname into segments (reset-password regression)", () => {
  const r = parseDeepLink("https://app.aivolearning.com/reset-password?token=T1");
  assert.equal(r?.kind, "path");
  assert.deepEqual((r as { segments: string[] }).segments, ["reset-password"]);
  assert.equal((r as { query: Record<string, string> }).query.token, "T1");
  const p = parseDeepLink("https://app.aivolearning.com/parent/learners/123");
  assert.deepEqual((p as { segments: string[] }).segments, ["parent", "learners", "123"]);
});
