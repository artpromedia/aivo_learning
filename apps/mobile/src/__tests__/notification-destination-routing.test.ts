/**
 * A tapped notification opens the EXACT resource the server named — the same
 * parity router deep links use, fail-closed for foreign, unknown and
 * other-role destinations.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { resolveNotificationRouting } from "../notificationDestination.ts";
import type { NotificationDestination } from "@/lib/contracts/types";

const dest = (d: Partial<NotificationDestination>): NotificationDestination => ({
  v: 1,
  kind: "thread",
  path: "/parent/messages",
  learnerId: null,
  resourceId: null,
  ...d,
});

test("a thread destination carries the exact thread id into the intent", () => {
  const r = resolveNotificationRouting(
    "parent",
    dest({ kind: "thread", path: "/parent/messages?threadId=th_42", resourceId: "th_42" }),
  );
  assert.equal(r.status, "match");
  if (r.status !== "match") return;
  assert.equal(r.intent.query.threadId, "th_42");
  assert.equal(r.intent.canonicalPath, "/parent/messages");
});

test("a learner-scoped destination anchors the row's own learner, not the picker's", () => {
  const r = resolveNotificationRouting(
    "parent",
    dest({ kind: "learner", path: "/parent/learners/lrn_7", learnerId: "lrn_7", resourceId: "lrn_7" }),
  );
  assert.equal(r.status, "match");
  if (r.status !== "match") return;
  assert.equal(r.intent.learnerContext, "lrn_7");
});

test("a readiness destination opens the parent readiness screen for its learner", () => {
  const r = resolveNotificationRouting(
    "parent",
    dest({
      kind: "learner",
      path: "/parent/learners/L1/readiness",
      learnerId: "L1",
      resourceId: null,
    }),
  );
  assert.equal(r.status, "match");
  if (r.status !== "match") return;
  assert.equal(r.intent.screen, "readiness");
  assert.equal(r.intent.params.learnerId, "L1");
  assert.equal(r.intent.learnerContext, "L1");
});

test("a row the service marked non-navigable never routes", () => {
  for (const reason of ["no_link", "unresolved", "foreign", "learner_mismatch"] as const) {
    const r = resolveNotificationRouting("parent", dest({ kind: "none", path: null, reason }));
    assert.equal(r.status, "informational");
    if (r.status !== "informational") return;
    assert.equal(r.reason, reason);
  }
});

test("absolute and protocol-relative paths are refused at the client floor too", () => {
  for (const path of ["https://evil.example/parent/messages", "//evil.example/parent"]) {
    const r = resolveNotificationRouting("parent", dest({ path }));
    assert.equal(r.status, "malformed", path);
  }
});

test("a missing or future-versioned destination is malformed, never a guess", () => {
  assert.equal(resolveNotificationRouting("parent", null).status, "malformed");
  assert.equal(
    resolveNotificationRouting("parent", { ...dest({}), v: 2 as unknown as 1 }).status,
    "malformed",
  );
});

test("a destination addressed to another role fails closed into recovery", () => {
  const r = resolveNotificationRouting(
    "parent",
    dest({ kind: "session", path: "/teacher/sessions/s_1", resourceId: "s_1" }),
  );
  assert.equal(r.status, "wrong_role");
  if (r.status !== "wrong_role") return;
  assert.equal(r.intent.screen, "link-recovery");
});

test("two taps on the same row produce one identical intent key (duplicate-tap guard)", async () => {
  const { routeIntentKey } = await import("../routeParity.ts");
  const d = dest({ kind: "thread", path: "/parent/messages?threadId=th_42", resourceId: "th_42" });
  const a = resolveNotificationRouting("parent", d, "internal_link");
  const b = resolveNotificationRouting("parent", d, "internal_link");
  assert.equal(a.status, "match");
  assert.equal(b.status, "match");
  if (a.status !== "match" || b.status !== "match") return;
  assert.equal(routeIntentKey(a.intent), routeIntentKey(b.intent));
});
