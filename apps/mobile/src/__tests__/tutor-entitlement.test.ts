/**
 * tutor-entitlement.test.ts — the semantic entitlement-state contract on the
 * tutor cards (state-contract response WS2): the card's locked/unlocked id
 * derives from the SAME tut.unlocked flag the card renders, unknown stays
 * truthfully LOCKED (the client never fakes an unlocked tutor), and the
 * manifest-tutor verdict names each failure mode instead of surfacing as an
 * anonymous "(Jump back in|Meet .*)" scroll timeout (iOS run 33433327407).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  manifestTutorVerdict,
  tutorCardEntitlementState,
  tutorCardEntitlementTestId,
} from "../lib/tutorEntitlement.ts";

test("unlocked entitlement → tutors-card-<slug>-unlocked", () => {
  assert.equal(tutorCardEntitlementState({ unlocked: true }), "unlocked");
  assert.equal(tutorCardEntitlementTestId({ id: "nova", unlocked: true }), "tutors-card-nova-unlocked");
});

test("locked entitlement → tutors-card-<slug>-locked (truthful, never faked open)", () => {
  assert.equal(tutorCardEntitlementState({ unlocked: false }), "locked");
  assert.equal(tutorCardEntitlementTestId({ id: "spark", unlocked: false }), "tutors-card-spark-locked");
});

test("unknown/absent entitlement stays LOCKED — the truthful default", () => {
  assert.equal(tutorCardEntitlementState({}), "locked");
  assert.equal(tutorCardEntitlementState(null), "locked");
  assert.equal(tutorCardEntitlementState(undefined), "locked");
  // A non-boolean truthy value is NOT proof of entitlement.
  assert.equal(tutorCardEntitlementState({ unlocked: 1 as unknown as boolean }), "locked");
});

test("manifest tutor verdicts name every failure mode distinctly", () => {
  const catalog = [
    { id: "nova", unlocked: true },
    { id: "sage", unlocked: true },
    { id: "spark", unlocked: false },
  ];
  assert.equal(manifestTutorVerdict(catalog, "nova"), "ok");
  assert.equal(manifestTutorVerdict(catalog, "spark"), "locked");
  assert.equal(manifestTutorVerdict(catalog, "atlantis"), "missing");
  assert.equal(manifestTutorVerdict([], "nova"), "empty-catalog");
  assert.equal(manifestTutorVerdict(null, "nova"), "empty-catalog");
  assert.equal(manifestTutorVerdict(catalog, null), "no-selection");
  assert.equal(manifestTutorVerdict(catalog, ""), "no-selection");
});

test("the all-locked catalog (iOS 33433327407's screenshot) is a LOCKED verdict on the manifest tutor", () => {
  const allLocked = ["nova", "sage", "spark", "chrono"].map((id) => ({ id, unlocked: false }));
  assert.equal(manifestTutorVerdict(allLocked, "nova"), "locked");
  for (const tut of allLocked) {
    assert.match(tutorCardEntitlementTestId(tut), /-locked$/);
  }
});
