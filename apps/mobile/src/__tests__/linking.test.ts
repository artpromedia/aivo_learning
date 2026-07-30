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
// Fragments are PRESERVED (ADR 0021) — every parse shape keeps them.
// ---------------------------------------------------------------------------

test("bare push-payload paths keep query AND fragment", () => {
  const link = parseDeepLink("/parent/learners/l-9?run=r-7#recommendations");
  assert.equal(link?.kind, "path");
  const p = link as { segments: string[]; query: Record<string, string>; fragment: string | null };
  assert.deepEqual(p.segments, ["parent", "learners", "l-9"]);
  assert.equal(p.query.run, "r-7");
  assert.equal(p.fragment, "recommendations");
});

test("https universal links keep the fragment", () => {
  const link = parseDeepLink("https://app.aivolearning.com/parent/learners/l-9#recommendations");
  assert.equal(link?.kind, "path");
  assert.equal((link as { fragment: string | null }).fragment, "recommendations");
});

test("custom-scheme links keep the fragment", () => {
  const link = parseDeepLink("aivo://parent/learners/l-9#gradebook");
  assert.equal(link?.kind, "path");
  assert.equal((link as { fragment: string | null }).fragment, "gradebook");
});

test("a query value containing '=' survives intact (returnTo-style values)", () => {
  const link = parseDeepLink("/reset-password?token=a=b=c");
  assert.equal(link?.kind, "path");
  assert.equal((link as { query: Record<string, string> }).query.token, "a=b=c");
});

// ---------------------------------------------------------------------------
// Foreign hosts NEVER enter the in-app router (ADR 0021).
// ---------------------------------------------------------------------------

test("foreign-host https links come back as kind=foreign for the OS browser", () => {
  const stripe = parseDeepLink("https://invoice.stripe.com/i/abc123");
  assert.equal(stripe?.kind, "foreign");
  assert.equal((stripe as { url: string }).url, "https://invoice.stripe.com/i/abc123");
  // A lookalike host is foreign too — exact-match allowlist, no suffix tricks.
  const phish = parseDeepLink("https://app.aivolearning.com.evil.example/parent/learners/1");
  assert.equal(phish?.kind, "foreign");
});

test("https links do not leak the hostname into segments (reset-password regression)", () => {
  const r = parseDeepLink("https://app.aivolearning.com/reset-password?token=T1");
  assert.equal(r?.kind, "path");
  assert.deepEqual((r as { segments: string[] }).segments, ["reset-password"]);
  assert.equal((r as { query: Record<string, string> }).query.token, "T1");
  const p = parseDeepLink("https://app.aivolearning.com/parent/learners/123");
  assert.deepEqual((p as { segments: string[] }).segments, ["parent", "learners", "123"]);
});

// ---------------------------------------------------------------------------
// resolveDeepRoute — general paths land on real screens via the parity table
// ---------------------------------------------------------------------------
import { resolveDeepRoute } from "../routeParity.ts";

test("routes a role-prefixed learner-detail link for the signed-in parent", () => {
  const r = resolveDeepRoute("parent", ["parent", "learners", "abc-123"]);
  assert.ok(r && r.status === "match");
  assert.equal(r.intent.screen, "learner-detail");
  assert.equal(r.intent.params.learnerId, "abc-123");
  assert.equal(r.intent.learnerContext, "abc-123");
  assert.equal(r.intent.canonicalPath, "/parent/learners/abc-123");
});

test("routes the learner stage link, captures the tutor slug AND ?mode", () => {
  const r = resolveDeepRoute("learner", ["learner", "stage", "nova"], { query: { mode: "homework" } });
  assert.ok(r && r.status === "match");
  assert.equal(r.intent.screen, "stage");
  assert.equal(r.intent.params.tutorId, "nova");
  assert.equal(r.intent.mode, "homework");
});

test("prefers the most specific pattern (literal over param)", () => {
  // parent has both "learners/[learnerId]" and "learners/[learnerId]/work".
  const work = resolveDeepRoute("parent", ["learners", "abc", "work"]);
  assert.ok(work?.status === "match");
  assert.equal(work.intent.screen, "learner-work");
  // teacher's literal "learners/provision" beats a hypothetical param capture.
  const prov = resolveDeepRoute("teacher", ["learners", "provision"]);
  assert.ok(prov?.status === "match");
  assert.equal(prov.intent.screen, "provision");
});

test("parent gradebook/homework deep links open the profile's OWN subview", () => {
  const gradebook = resolveDeepRoute("parent", ["learners", "abc", "gradebook"]);
  assert.ok(gradebook?.status === "match");
  assert.equal(gradebook.intent.screen, "learner-detail");
  assert.equal(gradebook.intent.subview, "gradebook");
  const homework = resolveDeepRoute("parent", ["learners", "abc", "homework"], { query: { run: "r-1" } });
  assert.ok(homework?.status === "match");
  assert.equal(homework.intent.subview, "homework");
  assert.equal(homework.intent.query.run, "r-1");
});

test("a fragment alias opens the aliased subview (#recommendations → brain)", () => {
  const r = resolveDeepRoute("parent", ["learners", "l-9"], { fragment: "recommendations" });
  assert.ok(r?.status === "match");
  assert.equal(r.intent.subview, "brain");
  assert.equal(r.intent.fragment, "recommendations");
});

test("wrong-role links end fail-closed on the recovery surface", () => {
  const r1 = resolveDeepRoute("learner", ["parent", "learners", "abc-123"]);
  assert.ok(r1 && r1.status === "wrong_role");
  assert.equal(r1.intent.screen, "link-recovery");
  const r2 = resolveDeepRoute("parent", ["therapist", "notes"]);
  assert.ok(r2 && r2.status === "wrong_role");
});

test("unprefixed paths resolve against the signed-in role's table", () => {
  const notes = resolveDeepRoute("therapist", ["notes"]);
  assert.ok(notes?.status === "match");
  assert.equal(notes.intent.screen, "notes");
  const cal = resolveDeepRoute("caregiver", ["calendar"]);
  assert.ok(cal?.status === "match");
  assert.equal(cal.intent.screen, "calendar");
});

test("unknown paths resolve to the unsupported recovery (no generic fallthrough)", () => {
  const r = resolveDeepRoute("parent", ["definitely", "not", "a", "route"]);
  assert.ok(r && r.status === "unsupported");
  assert.equal(r.intent.screen, "link-recovery");
  assert.equal(resolveDeepRoute("bogus-role", ["home"]), null);
});

test("the global /quiz/[id] route resolves per role (learner take, teacher workspace)", () => {
  const learner = resolveDeepRoute("learner", ["quiz", "q-1"]);
  assert.ok(learner?.status === "match");
  assert.equal(learner.intent.screen, "quizzes");
  assert.equal(learner.intent.params.id, "q-1");
  const teacher = resolveDeepRoute("teacher", ["quiz", "q-1"]);
  assert.ok(teacher?.status === "match");
  assert.equal(teacher.intent.params.id, "q-1");
  const parent = resolveDeepRoute("parent", ["quiz", "q-1"]);
  assert.ok(parent && parent.status === "wrong_role");
});
