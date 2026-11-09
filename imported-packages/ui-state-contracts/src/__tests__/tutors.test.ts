import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TUTOR_IDS,
  entitlementOrLocked,
  ctaKindFor,
  type TutorActivity,
  type TutorEntitlement,
} from "../tutors.ts";

const unlocked: TutorEntitlement = { state: "unlocked", freshness: "live", refreshedAt: "2026-09-01T00:00:00Z" };
const locked: TutorEntitlement = { state: "locked", lockReason: "plan-excludes", freshness: "live", refreshedAt: "2026-09-01T00:00:00Z" };
const activity = (over: Partial<TutorActivity>): TutorActivity => ({
  activeSession: null,
  lastCompletedAt: null,
  lifetimeSessions: 0,
  madeForYou: false,
  ...over,
});

test("a missing or unresolved entitlement entry fails CLOSED", () => {
  const e = entitlementOrLocked(undefined);
  assert.equal(e.state, "locked");
  assert.equal(e.lockReason, "unknown");
  // …and a locked entitlement yields no CTA kind at all — the start node is absent.
  assert.equal(ctaKindFor(e, activity({ activeSession: { stepIndex: 3, lessonTitle: "x", savedAt: "now" } })), null);
});

test("CTA kind table (doc 03): continue > first-meeting > jump-back-in > meet", () => {
  const now = Date.parse("2026-09-01T00:00:00Z");
  // resumable session always wins
  assert.equal(
    ctaKindFor(unlocked, activity({ activeSession: { stepIndex: 1, lessonTitle: "t", savedAt: "s" }, lifetimeSessions: 9 }), now),
    "continue",
  );
  // never met: meet — or made-for-you when the brain flags it
  assert.equal(ctaKindFor(unlocked, activity({}), now), "meet");
  assert.equal(ctaKindFor(unlocked, activity({ madeForYou: true }), now), "made-for-you");
  // met recently (≤14 days): jump back in
  assert.equal(
    ctaKindFor(unlocked, activity({ lifetimeSessions: 4, lastCompletedAt: "2026-08-25T00:00:00Z" }), now),
    "jump-back-in",
  );
  // met long ago: back to meet/made-for-you
  assert.equal(
    ctaKindFor(unlocked, activity({ lifetimeSessions: 4, lastCompletedAt: "2026-07-01T00:00:00Z" }), now),
    "meet",
  );
  assert.equal(
    ctaKindFor(unlocked, activity({ lifetimeSessions: 4, lastCompletedAt: "2026-07-01T00:00:00Z", madeForYou: true }), now),
    "made-for-you",
  );
  assert.equal(ctaKindFor(locked, activity({}), now), null);
});

test("id grammar: registry-unavailable collapses to the doc-09 root name; card ids carry the slug", () => {
  assert.equal(TUTOR_IDS.rootFor("registry-unavailable"), "tutors-root-unavailable");
  assert.equal(TUTOR_IDS.rootFor("ready"), "tutors-root-ready");
  assert.equal(TUTOR_IDS.card("nova"), "tutors-card-nova");
  assert.equal(TUTOR_IDS.cardState("nova", true), "tutors-card-nova-unlocked");
  assert.equal(TUTOR_IDS.cardState("nova", false), "tutors-card-nova-locked");
  assert.equal(TUTOR_IDS.lockedAsk("spark"), "tutors-locked-ask-spark");
  assert.equal(TUTOR_IDS.previewFor("lock-race"), "tutor-preview-lock-race");
});
