/**
 * C2 — the notification destination contract (design handoff 01 §2).
 *
 * The inbox used to hand clients a bare `link` string; web hardcoded
 * kind "message" and Android navigated to a generic screen with the resource
 * id dropped. These are the rules the server now owns, so neither client ever
 * parses a link or guesses a kind: an exact resource or an honest "none".
 *
 * Pure — no database, no HTTP.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveNotificationDestination } from "../src/lib/notification-destination.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const OTHER_LEARNER = "22222222-2222-4222-8222-222222222222";

test("a thread link resolves to the exact threadId", () => {
  const d = resolveNotificationDestination({ link: "/parent/messages/th_42", learnerId: LEARNER });
  assert.deepEqual(d, {
    v: 1,
    kind: "thread",
    path: "/parent/messages/th_42",
    learnerId: LEARNER,
    resourceId: "th_42",
  });
});

test("a query-addressed thread resolves its threadId from ?thread=", () => {
  const d = resolveNotificationDestination({ link: "/parent/messages?thread=th_7", learnerId: null });
  assert.equal(d.kind, "thread");
  assert.equal(d.resourceId, "th_7");
  assert.equal(d.path, "/parent/messages?thread=th_7");
});

test("the message inbox with no thread named is not a thread destination", () => {
  const d = resolveNotificationDestination({ link: "/parent/messages", learnerId: null });
  assert.equal(d.kind, "none");
  assert.equal(d.reason, "unresolved");
});

test("a session link resolves to the exact sessionId", () => {
  const d = resolveNotificationDestination({
    link: `/parent/learners/${LEARNER}/sessions/sess_9`,
    learnerId: LEARNER,
  });
  assert.equal(d.kind, "session");
  assert.equal(d.resourceId, "sess_9");
});

test("a readiness link resolves to its learner and strips the event marker", () => {
  assert.deepEqual(
    resolveNotificationDestination({
      link: "/parent/learners/L1/readiness?evt=x",
      learnerId: "L1",
    }),
    {
      v: 1,
      kind: "learner",
      path: "/parent/learners/L1/readiness",
      learnerId: "L1",
      resourceId: null,
    },
  );
});

test("a readiness link for another learner is not navigable", () => {
  const d = resolveNotificationDestination({
    link: "/parent/learners/L1/readiness?evt=x",
    learnerId: "L2",
  });
  assert.equal(d.kind, "none");
  assert.equal(d.reason, "learner_mismatch");
});

test("an absolute readiness URL remains foreign", () => {
  const d = resolveNotificationDestination({
    link: "https://app.example.com/parent/learners/L1/readiness",
    learnerId: "L1",
  });
  assert.equal(d.kind, "none");
  assert.equal(d.reason, "foreign");
});

test("the recommendations fragment is honored and preserved", () => {
  const d = resolveNotificationDestination({
    link: `/parent/learners/${LEARNER}#recommendations`,
    learnerId: LEARNER,
  });
  assert.equal(d.kind, "recommendation");
  assert.equal(d.path, `/parent/learners/${LEARNER}#recommendations`);
});

test("the evt= dedupe marker is stripped; other params survive", () => {
  const d = resolveNotificationDestination({
    link: `/parent/learners/${LEARNER}/sessions/sess_9?run=3&evt=payment_failed-in_123`,
    learnerId: LEARNER,
  });
  assert.equal(d.path, `/parent/learners/${LEARNER}/sessions/sess_9?run=3`);
});

test("legacy dialects (/dashboard/…, singular learner/) normalize before matching", () => {
  const d = resolveNotificationDestination({
    link: `/dashboard/parent/learner/${LEARNER}/iep`,
    learnerId: LEARNER,
  });
  assert.equal(d.kind, "iep");
  assert.equal(d.path, `/parent/learners/${LEARNER}/iep`);
});

test("a row addressed to another learner than the path names resolves to nothing", () => {
  const d = resolveNotificationDestination({
    link: `/parent/learners/${OTHER_LEARNER}/iep`,
    learnerId: LEARNER,
  });
  assert.equal(d.kind, "none");
  assert.equal(d.reason, "learner_mismatch");
  assert.equal(d.path, null);
  assert.equal(d.learnerId, LEARNER, "the row's learner is reported, never the path's");
});

test("a legacy row with no link is informational", () => {
  for (const link of [null, undefined, "", "   "]) {
    const d = resolveNotificationDestination({ link, learnerId: LEARNER });
    assert.equal(d.kind, "none");
    assert.equal(d.reason, "no_link");
  }
});

test("off-allowlist first-party paths are unresolved, never guessed", () => {
  for (const link of ["/parent/mystery", "/admin/tenants", "/parent"]) {
    const d = resolveNotificationDestination({ link, learnerId: null });
    assert.equal(d.kind, "none", link);
    assert.equal(d.reason, "unresolved", link);
  }
});

test("foreign and hostile links never become a destination", () => {
  const hostile = [
    "https://evil.example/parent/messages/th_1",
    "//evil.example/parent/messages/th_1",
    "javascript:alert(1)",
    "/\\evil.example/parent/messages/th_1",
    "\\\\evil.example\\parent",
    "data:text/html,<script>",
    "parent/messages/th_1",
    "/  javascript:alert(1)",
  ];
  for (const link of hostile) {
    const d = resolveNotificationDestination({ link, learnerId: null });
    assert.equal(d.kind, "none", link);
    assert.equal(d.path, null, link);
    assert.equal(d.reason, "foreign", link);
  }
});

test("snake_case rows (raw SQL reads) carry their learner id through", () => {
  const d = resolveNotificationDestination({
    link: "/parent/billing",
    learner_id: LEARNER,
  });
  assert.equal(d.kind, "billing");
  assert.equal(d.learnerId, LEARNER);
});
