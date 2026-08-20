/**
 * Route-intent lifecycle contract (AIVO-DR-0021-C handoff §09.1). Each case
 * pins a rule from §01 (precedence, identity, fail-closed resolution, hold
 * TTL) at the resolver layer — the integration seam (Shell/AppContext/
 * navState) is covered by nav-state and the audits; this suite is the
 * fast-failing unit floor beneath them.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveDeepRoute, routeIntentKey, isValidRouteIntent } from "../routeParity.ts";
import { HOLD_TTL_MS, isValidPendingLink, withinHoldTtl } from "../pendingLinkContract.ts";
import { navigate, initialNavState, activeDestination, currentEntry, goBack } from "../navigation/navState.ts";

const at = (iso: string) => ({ receivedAt: iso, source: "universal_link" as const });

test("quiz id reaches the take surface as params.id (P-03)", () => {
  const r = resolveDeepRoute("learner", ["quiz", "qz-9"], at("2026-08-20T00:00:00.000Z"));
  assert.equal(r?.status, "match");
  assert.equal(r!.intent.screen, "quizzes");
  assert.equal(r!.intent.params.id, "qz-9");
  assert.equal(r!.intent.parentDestination, "home");
});

test("assignment id reaches the homework session, not intake (P-01)", () => {
  const r = resolveDeepRoute("learner", ["learner", "homework", "as-4"], at("2026-08-20T00:00:00.000Z"));
  assert.equal(r?.status, "match");
  assert.equal(r!.intent.screen, "homework-session");
  assert.equal(r!.intent.params.assignmentId, "as-4");
});

test("two records are two history entries (Back correctness)", () => {
  const a = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:00:00.000Z"));
  const b = resolveDeepRoute("parent", ["parent", "learners", "l-2"], at("2026-08-20T00:00:01.000Z"));
  assert.equal(a?.status, "match");
  assert.equal(b?.status, "match");
  assert.notEqual(routeIntentKey(a!.intent), routeIntentKey(b!.intent));
  // …and re-delivery of the same link is identity-equal (idempotent, R2)
  const a2 = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:05:00.000Z"));
  assert.equal(routeIntentKey(a!.intent), routeIntentKey(a2!.intent));
});

test("subview and learnerContext survive to the homework tab (P-15 anchor)", () => {
  const r = resolveDeepRoute("parent", ["parent", "learners", "l-2", "homework"], at("2026-08-20T00:00:00.000Z"));
  assert.equal(r?.status, "match");
  assert.equal(r!.intent.subview, "homework");
  assert.equal(r!.intent.learnerContext, "l-2");
  // The nearest DECLARED ancestor of the homework subview is the learner
  // detail row itself ("learners/[learnerId]" → learner-detail). It is not a
  // top-level destination, so the shell's parent seeding never fires for a
  // subview link — the entry lands directly with its full context. (The
  // handoff snippet expected "learners"; the real table's nearest ancestor
  // is learner-detail, which is strictly safer: no top-level reselect at all.)
  assert.equal(r!.intent.parentDestination, "learner-detail");
  // The base learner link's parent IS the roster — that is where the R4
  // preserve-stack seed applies.
  const base = resolveDeepRoute("parent", ["parent", "learners", "l-2"], at("2026-08-20T00:00:00.000Z"));
  assert.equal(base!.intent.parentDestination, "learners");
});

test("billing query context is preserved verbatim", () => {
  const r = resolveDeepRoute("parent", ["parent", "billing", "upgrade"], {
    ...at("2026-08-20T00:00:00.000Z"),
    query: { learnerId: "l-1", plan: "premium" },
  });
  assert.equal(r?.status, "match");
  assert.equal(r!.intent.query.plan, "premium");
  assert.equal(r!.intent.learnerContext, "l-1");
});

test("wrong role fails closed, never lands another role's screen", () => {
  const r = resolveDeepRoute("parent", ["learner", "homework", "as-4"], at("2026-08-20T00:00:00.000Z"));
  assert.equal(r?.status, "wrong_role");
  assert.equal(r!.intent.screen, "link-recovery");
  assert.equal(r!.intent.role, "learner");
});

test("admin path is unsupported (web handoff), not a stub screen", () => {
  const r = resolveDeepRoute("parent", ["admin", "district", "invitations"], at("2026-08-20T00:00:00.000Z"));
  assert.equal(r?.status, "unsupported");
  assert.equal(r!.intent.canonicalPath, "/admin/district/invitations");
});

test("tampered persisted intent is rejected", () => {
  assert.equal(isValidRouteIntent({ v: 1, canonicalPath: "no-slash", role: null, screen: "home" }), false);
  assert.equal(isValidRouteIntent(null), false);
});

test("hold TTL is bounded and short (R6)", () => {
  assert.ok(HOLD_TTL_MS > 0 && HOLD_TTL_MS <= 30 * 60 * 1000);
  const now = Date.parse("2026-08-20T00:20:00.000Z");
  assert.equal(withinHoldTtl("2026-08-20T00:10:00.000Z", now), true);
  assert.equal(withinHoldTtl("2026-08-20T00:00:00.000Z", now), false); // 20 min > TTL
  assert.equal(withinHoldTtl("not-a-date", now), false);
});

test("persisted hold shape validation rejects tampered records", () => {
  assert.equal(isValidPendingLink(null), false);
  assert.equal(isValidPendingLink({ segments: "not-an-array", query: {}, fragment: null, source: "push", receivedAt: "x" }), false);
  assert.equal(
    isValidPendingLink({ segments: ["quiz", "qz-9"], query: {}, fragment: null, source: "universal_link", receivedAt: "2026-08-20T00:00:00.000Z" }),
    true,
  );
});

// ── §01.4 (R4) at the navState seam: a contextual deep link must ESTABLISH
// its parent without destroying the history the parent already holds — the
// run-#111 deeplink-back-restores-context defect in miniature.
test("preserve-stack seeding keeps the prior contextual entry (R4)", () => {
  const topLevel = new Set(["home", "learners"]);
  const iA = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:00:00.000Z"))!.intent;
  const iB = resolveDeepRoute("parent", ["parent", "learners", "l-2"], at("2026-08-20T00:00:01.000Z"))!.intent;

  let nav = initialNavState("home");
  // Link 1: seed the parent (fresh destination), push learner A.
  nav = navigate(nav, "learners", topLevel, { preserveStack: true });
  nav = navigate(nav, "learner-detail", topLevel, { intent: iA, detail: { kind: "learner", id: "l-1", title: "" } });
  // Link 2: the seed is a NO-OP on the active destination…
  nav = navigate(nav, "learners", topLevel, { preserveStack: true });
  assert.equal(currentEntry(nav).intent, iA, "preserve-stack seed must not pop the active destination to root");
  // …and learner B stacks ON TOP of learner A.
  nav = navigate(nav, "learner-detail", topLevel, { intent: iB, detail: { kind: "learner", id: "l-2", title: "" } });
  assert.equal(nav.stacks["learners"].length, 3, "roster root + learner A + learner B");
  assert.equal(currentEntry(nav).detail?.id, "l-2");
  // Hardware Back restores learner A's EXACT context (id + intent), never the roster.
  const popped = goBack(nav)!;
  assert.equal(currentEntry(popped).detail?.id, "l-1");
  assert.equal(routeIntentKey(currentEntry(popped).intent), routeIntentKey(iA));
  // Back again reaches the roster root.
  const popped2 = goBack(popped)!;
  assert.equal(activeDestination(popped2), "learners");
  assert.equal(currentEntry(popped2).screen, "learners");
});

test("re-tapping the active tab WITHOUT preserveStack still pops to root (the user gesture)", () => {
  const topLevel = new Set(["home", "learners"]);
  const iA = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:00:00.000Z"))!.intent;
  let nav = initialNavState("home");
  nav = navigate(nav, "learners", topLevel, {});
  nav = navigate(nav, "learner-detail", topLevel, { intent: iA });
  nav = navigate(nav, "learners", topLevel, {});
  assert.equal(nav.stacks["learners"].length, 1, "the tab gesture keeps its pop-to-root meaning");
});

test("opening the same exact route twice is idempotent (R2)", () => {
  const topLevel = new Set(["home", "learners"]);
  const iA = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:00:00.000Z"))!.intent;
  const iA2 = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:09:00.000Z"))!.intent;
  let nav = initialNavState("home");
  nav = navigate(nav, "learners", topLevel, { preserveStack: true });
  nav = navigate(nav, "learner-detail", topLevel, { intent: iA, detail: { kind: "learner", id: "l-1", title: "" } });
  const before = nav;
  nav = navigate(nav, "learner-detail", topLevel, { intent: iA2, detail: { kind: "learner", id: "l-1", title: "" } });
  assert.equal(nav, before, "identical screen+record re-delivery must not duplicate the entry");
});
