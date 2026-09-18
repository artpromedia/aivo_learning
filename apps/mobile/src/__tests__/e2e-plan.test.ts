/**
 * Event → platform → suite matrix + include/exclude tag calculations
 * (Prompt 2 CI corrections #5–#8). The old inline shell simultaneously
 * included AND excluded `deeplink` on iOS — the exclusion won and the iOS
 * deeplink suite silently resolved to ZERO flows while reporting green.
 * These cases make that class of contradiction impossible to reintroduce.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import {
  plan, flowCounts, zeroFlowPlatforms, IOS_EXCLUDED_TAGS, POST_V1_EXCLUDED_TAGS, FLAG_GATED_TAGS,
  DEVICE_OWNER_EXCLUDED_TAGS,
} from "../../scripts/e2e-plan.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";

/** Every first-release selection drops post-v1, flag-gated and device-owner
 *  flows on BOTH platforms — the shipping emulator/simulator lanes cannot run
 *  surfaces the binary hides (post-v1), flag-dark features, or a device-owner
 *  AIVO Pad's Lock Task Mode (aivo-pad). */
const POST_V1_ARM = `--exclude-tags ${[...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS].join(",")}`;

test("pull_request → android-only PR smoke (Prompt 4 WS2 level A: blocking, cheap)", () => {
  const p = plan({ event: "pull_request" });
  assert.equal(p.suite, "smoke");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, false);
  assert.equal(p.androidTags, `--include-tags smoke ${POST_V1_ARM}`);
  // Level A floor: adult login, learner PIN login, one learner activity,
  // core navigation, logout — via the tagged flows.
  const flows = Object.keys(manifest({ suite: "smoke", platform: "android" }).flows);
  for (const required of [
    "login-parent.yaml", // adult login + sign-out
    "login-learner.yaml", // learner PIN login
    "learner-lesson-complete.yaml", // one learner activity
    "android-back-navigation.yaml", // core navigation
    "parent-learner-switch.yaml", // same-device learner handoff
  ]) {
    assert.ok(flows.includes(required), `PR smoke lost ${required}`);
  }
});

test("push → both platforms, release-critical (WS2 level B) — a STRICT SUPERSET of the old auth,deeplink lane", () => {
  const p = plan({ event: "push" });
  assert.equal(p.suite, "release-critical");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, true);
  assert.equal(p.androidTags, `--include-tags release-critical ${POST_V1_ARM}`);
  assert.match(p.iosTags, /^--include-tags release-critical --exclude-tags /);
  // Coverage never shrinks: everything the old post-deploy lane ran is
  // still selected, on both platforms.
  for (const platform of ["android", "ios"] as const) {
    const oldLane = Object.keys(manifest({ suite: "auth,deeplink", platform }).flows);
    const newLane = Object.keys(manifest({ suite: "release-critical", platform }).flows);
    for (const f of oldLane) assert.ok(newLane.includes(f), `${platform} release-critical lost ${f}`);
    assert.ok(newLane.length >= oldLane.length);
  }
});

test("workflow_run (post-deploy lane, mobile E2E delta gap A) plans exactly like the push lane", () => {
  const p = plan({ event: "workflow_run" });
  assert.equal(p.suite, "release-critical");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, true);
  // The post-deploy lane must never silently fall into the full-suite
  // default reserved for unknown events.
  assert.deepEqual(plan({ event: "workflow_run" }), plan({ event: "push" }));
});

test("schedule → both platforms, full suite", () => {
  const p = plan({ event: "schedule" });
  assert.equal(p.suite, "full");
  assert.equal(p.androidTags, POST_V1_ARM);
  assert.equal(p.runAndroid && p.runIos, true);
});

test("workflow_dispatch passes the operator's choice through (and defaults)", () => {
  const chosen = plan({ event: "workflow_dispatch", inputSuite: "deeplink", inputPlatform: "ios" });
  assert.equal(chosen.suite, "deeplink");
  assert.equal(chosen.runAndroid, false);
  assert.equal(chosen.runIos, true);
  const dflt = plan({ event: "workflow_dispatch" });
  assert.equal(dflt.suite, "full");
  assert.equal(dflt.platform, "both");
});

test("dispatched suite 'post-deploy' (exact-release lane, final delta gap D) plans exactly like the workflow_run lane", () => {
  // Deploy — Staging dispatches this suite with the resolved SHA after a
  // MANUAL deployment; the two post-deploy paths must never drift apart.
  const p = plan({ event: "workflow_dispatch", inputSuite: "post-deploy" });
  assert.deepEqual(p, plan({ event: "workflow_run" }));
  assert.equal(p.suite, "release-critical");
  assert.equal(p.runAndroid && p.runIos, true);
});

test("iOS excludes EXACTLY the five documented tags plus post-v1 — and never `deeplink` (#7/#8)", () => {
  assert.deepEqual(IOS_EXCLUDED_TAGS, ["android", "android-only", "universal-link", "real-device", "clerk-live-network"]);
  assert.deepEqual(POST_V1_EXCLUDED_TAGS, ["post-v1"]);
  assert.deepEqual(FLAG_GATED_TAGS, ["flag-gated"]);
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    const excludeArm = /--exclude-tags (\S+)/.exec(p.iosTags);
    assert.ok(excludeArm, `iOS tags must carry the exclusion list (${event})`);
    const excluded = excludeArm![1].split(",");
    // ONE --exclude-tags flag carrying BOTH lists: Maestro takes a single
    // comma list, so a second flag would silently override the first and
    // quietly restore whichever exclusion was written earlier.
    assert.deepEqual(
      excluded,
      [...IOS_EXCLUDED_TAGS, ...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS],
      `iOS exclusion drifted (${event})`,
    );
    assert.equal(
      (p.iosTags.match(/--exclude-tags/g) ?? []).length,
      1,
      `iOS plan must carry exactly one --exclude-tags flag (${event})`,
    );
    // THE run-#111 contradiction: a tag both included and excluded.
    const included = /--include-tags (\S+)/.exec(p.iosTags)?.[1]?.split(",") ?? [];
    for (const tag of included) {
      assert.ok(!excluded.includes(tag), `iOS plan includes AND excludes "${tag}" (${event}) — the exclusion would win and the suite would silently run nothing`);
    }
  }
});

test("Android also drops post-v1 flows on every first-release lane", () => {
  // The Focus flows are not iOS-specific: a first-release Android binary has
  // no Focus Center either, so an Android lane that kept them would fail on
  // screens the release deliberately does not ship.
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    const excludeArm = /--exclude-tags (\S+)/.exec(p.androidTags);
    assert.ok(excludeArm, `Android tags must carry the post-v1 exclusion (${event})`);
    for (const tag of POST_V1_EXCLUDED_TAGS) {
      assert.ok(
        excludeArm![1].split(",").includes(tag),
        `Android plan does not exclude "${tag}" (${event})`,
      );
    }
    const included = /--include-tags (\S+)/.exec(p.androidTags)?.[1]?.split(",") ?? [];
    for (const tag of included) {
      assert.ok(
        !excludeArm![1].split(",").includes(tag),
        `Android plan includes AND excludes "${tag}" (${event})`,
      );
    }
  }
});

test("device-owner (aivo-pad) flows drop on BOTH platforms — no emulator/simulator can enroll a device owner", () => {
  assert.deepEqual(DEVICE_OWNER_EXCLUDED_TAGS, ["aivo-pad"]);
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    for (const tags of [p.androidTags, p.iosTags]) {
      if (!tags) continue; // iOS not planned on the PR lane
      const excluded = /--exclude-tags (\S+)/.exec(tags)?.[1]?.split(",") ?? [];
      assert.ok(excluded.includes("aivo-pad"), `${event}: device-owner exclusion missing from "${tags}"`);
    }
  }
  // The lesson-lock flow is EXCLUDED, NOT DELETED: it stays in the tree
  // (for the device lab) but never enters an emulator/simulator lane's
  // fixture set on either platform.
  for (const platform of ["android", "ios"] as const) {
    const flows = Object.keys(manifest({ suite: "full", platform }).flows);
    assert.ok(
      !flows.includes("learner-lesson-lock.yaml"),
      `${platform} full suite must not run learner-lesson-lock (needs a device-owner AIVO Pad)`,
    );
  }
});

test("every event's plan resolves to a NONZERO flow selection on its required platforms (#4)", () => {
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    const zero = zeroFlowPlatforms(p);
    assert.deepEqual(zero, [], `${event} plan resolves to zero flows on: ${zero.join(", ")}`);
  }
});

test("the iOS deeplink suite runs the custom-scheme twins (nonzero, honest coverage)", () => {
  const p = plan({ event: "workflow_dispatch", inputSuite: "deeplink", inputPlatform: "ios" });
  const counts = flowCounts(p);
  assert.ok((counts.ios ?? 0) >= 3, `expected ≥3 iOS deeplink flows (custom-scheme twins + push routing), got ${counts.ios}`);
});

test("unknown suites and platforms fail planning loudly", () => {
  assert.throws(() => plan({ event: "workflow_dispatch", inputSuite: "everything" }), /unknown suite/);
  assert.throws(() => plan({ event: "workflow_dispatch", inputPlatform: "web" }), /unknown platform/);
});
