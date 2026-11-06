import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeDestination,
  canGoBack,
  currentEntry,
  deserializeNav,
  goBack,
  initialNavState,
  navigate,
  pruneForRole,
  serializeNav,
  type NavState,
} from "../navigation/navState.ts";

/**
 * The navigation stack.
 *
 * Before it existed the shell held a single `screen` string, so there was no
 * history to pop: Android's hardware back closed the app from any depth
 * (mid-form included), iOS had no back affordance at all, and a push
 * notification that opened a learner three levels in was a one-way trip. These
 * tests pin the behaviours that replaced it — including the two that are
 * safety, not ergonomics: context travels with its history entry (so popping
 * can't leave another learner's id in scope), and a restored or role-switched
 * stack is validated against what the CURRENT role may reach.
 */

// Parent's declared destinations, as the nav registry supplies them.
const PARENT_TABS = new Set(["home", "progress", "iep-review", "messages", "learners", "sessions", "calendar", "reports", "notifications", "care-team", "privacy", "resources", "settings"]);
const PARENT_CONTEXTUAL = new Set(["learner-detail", "brain", "brain-clone-watch", "learner-work", "onboarding", "billing"]);

const learner = (id: string, title = id) => ({ kind: "learner" as const, id, title });

test("a fresh state is rooted at home with nowhere to go back to", () => {
  const s = initialNavState("home");
  assert.equal(currentEntry(s).screen, "home");
  assert.equal(activeDestination(s), "home");
  assert.equal(canGoBack(s), false);
});

test("a contextual screen pushes onto the active destination and pops back off", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  assert.equal(currentEntry(s).screen, "learner-detail");
  assert.equal(canGoBack(s), true);
  // The tab bar still highlights the destination the user is inside.
  assert.equal(activeDestination(s), "home");

  const back = goBack(s);
  assert.ok(back);
  assert.equal(currentEntry(back).screen, "home");
  assert.equal(canGoBack(back), false);
});

test("back at the root returns null so Android lets the OS close the app", () => {
  assert.equal(goBack(initialNavState("home")), null);
});

test("context travels with the entry — popping restores the previous learner", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1", "Ada") });
  s = navigate(s, "learner-work", PARENT_TABS, { detail: learner("l2", "Bo") });
  assert.equal(currentEntry(s).detail?.id, "l2");

  const back = goBack(s)!;
  // The regression this guards: a single global `detail` meant backing out of
  // Bo's work left Bo's id in scope while Ada's detail screen rendered.
  assert.equal(currentEntry(back).screen, "learner-detail");
  assert.equal(currentEntry(back).detail?.id, "l1");
});

test("switching destinations preserves each destination's own stack", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  s = navigate(s, "messages", PARENT_TABS);
  assert.equal(activeDestination(s), "messages");
  assert.equal(currentEntry(s).screen, "messages");

  // Back leaves Messages and returns to where we came from — the drilled-in
  // learner, not Home.
  const back = goBack(s)!;
  assert.equal(activeDestination(back), "home");
  assert.equal(currentEntry(back).screen, "learner-detail");
  assert.equal(currentEntry(back).detail?.id, "l1");
});

test("re-tapping the active destination pops it to its root", () => {
  let s = initialNavState("home");
  s = navigate(s, "messages", PARENT_TABS);
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  assert.equal(currentEntry(s).screen, "learner-detail");

  s = navigate(s, "messages", PARENT_TABS);
  assert.equal(currentEntry(s).screen, "messages");
  assert.equal(s.stacks.messages.length, 1);
});

test("returning to a destination re-roots it when a deep link names a learner", () => {
  let s = initialNavState("home");
  s = navigate(s, "progress", PARENT_TABS, { detail: learner("l1") });
  s = navigate(s, "messages", PARENT_TABS);
  // A link addressed at learner l2's progress must not render l1's.
  s = navigate(s, "progress", PARENT_TABS, { detail: learner("l2") });
  assert.equal(currentEntry(s).detail?.id, "l2");
  assert.equal(s.stacks.progress.length, 1);
});

test("navigating to the identical screen and context does not stack duplicates", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  const before = s.stacks.home.length;
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  assert.equal(s.stacks.home.length, before);
});

test("replace swaps the top entry instead of deepening history", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  s = navigate(s, "brain", PARENT_TABS, { detail: learner("l1"), mode: "replace" });
  assert.equal(currentEntry(s).screen, "brain");
  assert.equal(s.stacks.home.length, 2);
  assert.equal(currentEntry(goBack(s)!).screen, "home");
});

test("reset clears every destination — a session transition leaves nothing behind", () => {
  let s = initialNavState("home");
  s = navigate(s, "messages", PARENT_TABS);
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  s = navigate(s, "home", PARENT_TABS, { mode: "reset" });
  assert.deepEqual(s.trail, ["home"]);
  assert.equal(canGoBack(s), false);
  // The previous user's learner is not one back-press away.
  assert.equal(Object.keys(s.stacks).length, 1);
});

test("leaving a destination discards its stack rather than resurrecting it later", () => {
  let s = initialNavState("home");
  s = navigate(s, "messages", PARENT_TABS);
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1") });
  s = goBack(s)!; // back to messages root
  s = goBack(s)!; // leave messages
  assert.equal(activeDestination(s), "home");
  s = navigate(s, "messages", PARENT_TABS);
  assert.equal(currentEntry(s).screen, "messages");
});

test("pruneForRole drops destinations the current role cannot reach", () => {
  // A therapist's stack surviving a switch to the parent role would render
  // caseload screens inside a parent session.
  const therapistState: NavState = {
    trail: ["home", "notes"],
    stacks: {
      home: [{ screen: "home", detail: null, stageTutor: null }],
      notes: [{ screen: "notes", detail: null, stageTutor: null }],
    },
  };
  const pruned = pruneForRole(therapistState, PARENT_TABS, PARENT_CONTEXTUAL);
  assert.deepEqual(pruned.trail, ["home"]);
  assert.equal(pruned.stacks.notes, undefined);
});

test("pruneForRole strips unauthorized entries from a kept destination's stack", () => {
  const tampered: NavState = {
    trail: ["home"],
    stacks: {
      home: [
        { screen: "home", detail: null, stageTutor: null },
        { screen: "gradebook", detail: null, stageTutor: null }, // teacher-only
        { screen: "learner-detail", detail: learner("l1"), stageTutor: null },
      ],
    },
  };
  const pruned = pruneForRole(tampered, PARENT_TABS, PARENT_CONTEXTUAL);
  assert.deepEqual(pruned.stacks.home.map((e) => e.screen), ["home", "learner-detail"]);
});

test("pruneForRole falls back to home when nothing survives", () => {
  const foreign: NavState = {
    trail: ["gradebook"],
    stacks: { gradebook: [{ screen: "gradebook", detail: null, stageTutor: null }] },
  };
  assert.deepEqual(pruneForRole(foreign, PARENT_TABS, PARENT_CONTEXTUAL).trail, ["home"]);
});

test("persisted navigation round-trips, and anything unrecognised is refused", () => {
  let s = initialNavState("home");
  s = navigate(s, "messages", PARENT_TABS);
  s = navigate(s, "learner-detail", PARENT_TABS, { detail: learner("l1", "Ada") });

  const restored = deserializeNav(serializeNav(s));
  assert.ok(restored);
  assert.deepEqual(restored.trail, s.trail);
  assert.equal(currentEntry(restored).detail?.id, "l1");

  // A restore is a convenience, never a reason to render unvalidated state.
  assert.equal(deserializeNav(null), null);
  assert.equal(deserializeNav("not json"), null);
  assert.equal(deserializeNav(JSON.stringify({ v: 99, trail: ["home"], stacks: {} })), null);
  assert.equal(deserializeNav(JSON.stringify({ v: 1, trail: ["home"], stacks: {} })), null);
  assert.equal(
    deserializeNav(JSON.stringify({ v: 1, trail: ["home"], stacks: { home: [{ screen: "" }] } })),
    null,
  );
});

test("restored learner detail preserves the consent start intent", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, {
    detail: { ...learner("l1", "Ada"), startAt: "consent" },
  });

  const restored = deserializeNav(serializeNav(s));
  assert.equal(currentEntry(restored!).detail?.startAt, "consent");
});

test("a deserialized entry keeps only a well-formed learner detail", () => {
  const raw = JSON.stringify({
    v: 1,
    trail: ["home"],
    stacks: { home: [{ screen: "home", detail: { kind: "learner", id: 42 }, stageTutor: 7 }] },
  });
  const restored = deserializeNav(raw)!;
  const entry = currentEntry(restored);
  assert.equal(entry.detail, null); // numeric id is not a learner ref
  assert.equal(entry.stageTutor, null);
});

// ─────────────────────────────────────────────────────────────────────────────
// RouteIntent carriage (ADR 0015 — nav persistence v2)
// ─────────────────────────────────────────────────────────────────────────────
import { navIntent, routeIntentKey } from "../routeParity.ts";

const quizIntent = (id: string) =>
  navIntent({ canonicalPath: `/quiz/${id}`, role: null, screen: "quizzes", params: { id }, parentDestination: "home" });

test("distinct records (quiz A vs quiz B) create distinct history entries", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { intent: quizIntent("A") });
  const depthAfterA = s.stacks[activeDestination(s)].length;
  s = navigate(s, "learner-detail", PARENT_TABS, { intent: quizIntent("A") });
  assert.equal(s.stacks[activeDestination(s)].length, depthAfterA, "identical intent must dedupe");
  s = navigate(s, "learner-detail", PARENT_TABS, { intent: quizIntent("B") });
  assert.equal(s.stacks[activeDestination(s)].length, depthAfterA + 1, "a different record must push");
  assert.notEqual(routeIntentKey(quizIntent("A")), routeIntentKey(quizIntent("B")));
});

test("Back restores the prior entry's COMPLETE RouteIntent", () => {
  let s = initialNavState("home");
  const first = navIntent({
    canonicalPath: "/parent/learners/l-1/homework",
    role: "parent",
    screen: "learner-detail",
    params: { learnerId: "l-1" },
    query: { run: "r-9" },
    subview: "homework",
    parentDestination: "learners",
  });
  s = navigate(s, "learner-detail", PARENT_TABS, { intent: first, detail: learner("l-1") });
  s = navigate(s, "care-team", PARENT_TABS, { detail: learner("l-2") });
  const popped = goBack(s)!;
  const entry = currentEntry(popped);
  assert.equal(entry.intent?.subview, "homework");
  assert.equal(entry.intent?.query.run, "r-9");
  assert.equal(entry.intent?.params.learnerId, "l-1");
  assert.equal(entry.detail?.id, "l-1");
});

test("v2 persistence round-trips the intent; v1 payloads migrate with intent null", () => {
  let s = initialNavState("home");
  s = navigate(s, "learner-detail", PARENT_TABS, { intent: quizIntent("A"), detail: learner("l1") });
  const restored = deserializeNav(serializeNav(s))!;
  assert.equal(currentEntry(restored).intent?.params.id, "A");
  assert.equal(currentEntry(restored).intent?.canonicalPath, "/quiz/A");

  // Legacy v1 payload (pre-intent): migrates safely, intent restores as null.
  const v1 = JSON.stringify({
    v: 1,
    trail: ["home"],
    stacks: { home: [{ screen: "home", detail: null, stageTutor: null }] },
  });
  const migrated = deserializeNav(v1)!;
  assert.ok(migrated);
  assert.equal(currentEntry(migrated).intent, null);
});

test("a tampered persisted intent collapses the whole restore to null (→ role home)", () => {
  const tampered = JSON.stringify({
    v: 2,
    trail: ["home"],
    stacks: {
      home: [
        {
          screen: "home",
          detail: null,
          stageTutor: null,
          intent: { v: 1, canonicalPath: "javascript:alert(1)", role: "parent", screen: "home", params: {}, query: {}, fragment: null, subview: null, mode: null, learnerContext: null, parentDestination: "home", source: "push", receivedAt: "now" },
        },
      ],
    },
  });
  assert.equal(deserializeNav(tampered), null, "non-path canonicalPath must reject the restore");

  const wrongTypes = JSON.stringify({
    v: 2,
    trail: ["home"],
    stacks: { home: [{ screen: "home", detail: null, stageTutor: null, intent: { v: 1, canonicalPath: "/x", role: "parent", screen: "home", params: { a: 1 }, query: {}, fragment: null, subview: null, mode: null, learnerContext: null, parentDestination: "home", source: "push", receivedAt: "t" } }] },
  });
  assert.equal(deserializeNav(wrongTypes), null, "non-string param values must reject the restore");
});
