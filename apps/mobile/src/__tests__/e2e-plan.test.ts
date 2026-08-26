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
} from "../../scripts/e2e-plan.mjs";

/** Every first-release selection drops post-v1 flows on BOTH platforms —
 *  they exercise surfaces the shipping binary deliberately does not expose. */
const POST_V1_ARM = `--exclude-tags ${[...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS].join(",")}`;

test("pull_request → android-only deeplink subset (blocking, cheap)", () => {
  const p = plan({ event: "pull_request" });
  assert.equal(p.suite, "deeplink");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, false);
  assert.equal(p.androidTags, `--include-tags deeplink ${POST_V1_ARM}`);
});

test("push → both platforms, auth + deeplink (§08.5 post-merge re-proof)", () => {
  const p = plan({ event: "push" });
  assert.equal(p.suite, "auth,deeplink");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, true);
  assert.equal(p.androidTags, `--include-tags login,clerk,deeplink ${POST_V1_ARM}`);
  assert.match(p.iosTags, /^--include-tags login,clerk,deeplink --exclude-tags /);
});

test("workflow_run (post-deploy lane, mobile E2E delta gap A) plans exactly like the old push lane", () => {
  const p = plan({ event: "workflow_run" });
  assert.equal(p.suite, "auth,deeplink");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, true);
  assert.equal(p.androidTags, `--include-tags login,clerk,deeplink ${POST_V1_ARM}`);
  assert.match(p.iosTags, /^--include-tags login,clerk,deeplink --exclude-tags /);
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
  assert.equal(p.suite, "auth,deeplink");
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
      [...IOS_EXCLUDED_TAGS, ...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS],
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
  assert.throws(() => plan({ event: "workflow_dispatch", inputSuite: "smoke" }), /unknown suite/);
  assert.throws(() => plan({ event: "workflow_dispatch", inputPlatform: "web" }), /unknown platform/);
});
