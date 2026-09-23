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
  DEVICE_OWNER_EXCLUDED_TAGS, shardMatrix, MAX_SHARDS, TARGET_SHARD_BUDGET_SECONDS, DEFAULT_PER_FLOW_TIMEOUT_SECONDS,
  PREFLIGHT_LEASE_WAIT_SECONDS, RECOVERY_COMMAND_SECONDS, GATE_SKEW_SECONDS, LEASE_TTL_SECONDS,
  MAX_LEASE_WINDOW_SECONDS, PLACEHOLDER_SHARD,
} from "../../scripts/e2e-plan.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { loadBaseline, overheadFor, planSeconds } from "../../scripts/e2e-timing-baseline.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { buildUnits } from "../../scripts/e2e-journey-groups.mjs";
import { readFileSync } from "node:fs";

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

// ─────────────────────────────────────────────────────────────────────────────
// Shard planning on MEASURED timings (P06). Every scheduled iOS run since
// 35179413228 exhausted its 3300 s budget with mandatory flows unexecuted
// (35815707186: 6 on shard 1, 3 on shard 2) because the plan counted flows
// (`names.length * 150`) and capped iOS at two shards. These cases pin the
// replacement: plans come from e2e-timing-baseline.json, every shard's
// budget is the runner's own guard over those numbers, and a unit that
// cannot fit fails planning instead of silently shedding flows.
// ─────────────────────────────────────────────────────────────────────────────

type Shard = {
  id: number;
  flows: string;
  exclusiveFlows: string;
  exclusiveResources: string;
  leaseResources: string;
  sharedLeaseResources: string;
  preflightAliases: string;
  flowTimeouts: string;
  estimatedSeconds: number;
  gateWaitSeconds: number;
  mainBudgetSeconds: number;
  budgetSeconds: number;
  leaseWindowSeconds: number;
  timeoutMinutes: number;
};

const list = (s: string) => s.split(/[\s,]+/).filter(Boolean);
const stem = (f: string) => f.replace(/\.yaml$/, "");
const timeoutsOf = (s: Shard) =>
  new Map(list(s.flowTimeouts).map((kv) => [kv.split("=")[0], Number(kv.split("=")[1])] as [string, number]));

/**
 * Replays run-maestro-flows' guard over a shard at its PLANNED durations:
 * a flow starts only if (budget − elapsed) ≥ its cap — and, before the
 * segment, (mainBudget − elapsed) ≥ its cap; the gate waits
 * min(gateWait, budget − elapsed − first segment cap). `inflateSeconds` is
 * spent up front (the worst place for one infrastructure retry).
 * Returns how many flows would START.
 */
function simulateGuard(s: Shard, platform: string, inflateSeconds = 0): number {
  const timeouts = timeoutsOf(s);
  const segment = new Set(list(s.exclusiveFlows).map(stem));
  let elapsed = inflateSeconds;
  let started = 0;
  let gated = false;
  for (const f of list(s.flows).map(stem)) {
    const cap = timeouts.get(f) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
    if (segment.has(f) && !gated) {
      gated = true;
      elapsed += Math.max(0, Math.min(s.gateWaitSeconds, s.budgetSeconds - elapsed - cap));
    }
    if (s.budgetSeconds - elapsed < cap) break;
    if (!segment.has(f) && s.mainBudgetSeconds - elapsed < cap) break;
    started++;
    elapsed += planSeconds(platform, f);
  }
  return started;
}

const scheduled = plan({ event: "schedule" });
const shardsOf = (p: unknown, platform: string): Shard[] => shardMatrix(p, platform);

test("the nightly keeps its coverage: 53 Android / 32 iOS flows, each in exactly one shard", () => {
  for (const [platform, expected] of [["android", 53], ["ios", 32]] as const) {
    const selectedFlows = Object.keys(manifest({ suite: "full", platform }).flows).sort();
    assert.equal(selectedFlows.length, expected, `${platform} full-suite selection drifted`);
    const all = shardsOf(scheduled, platform).flatMap((s) => list(s.flows));
    assert.equal(new Set(all).size, all.length, `${platform}: a flow is scheduled twice`);
    assert.deepEqual([...all].sort(), selectedFlows, `${platform}: shards must cover the selection exactly`);
  }
});

test("the iOS nightly no longer fits the old 2 × 3300 s plan — and the new plan stays within MAX_SHARDS", () => {
  const selectedFlows = Object.keys(manifest({ suite: "full", platform: "ios" }).flows);
  const measured = selectedFlows.reduce((s: number, f: string) => s + planSeconds("ios", f), 0);
  assert.ok(measured > 2 * 3300, `measured iOS suite ${measured}s must exceed the old two-shard capacity`);
  const shards = shardsOf(scheduled, "ios");
  assert.ok(shards.length > 2 && shards.length <= MAX_SHARDS.ios, `iOS shards: ${shards.length}`);
});

test("at planned durations every scheduled flow STARTS — even after one worst-placed infrastructure retry", () => {
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    for (const platform of ["android", "ios"]) {
      if ((platform === "android" && !p.runAndroid) || (platform === "ios" && !p.runIos)) continue;
      for (const s of shardsOf(p, platform)) {
        const n = list(s.flows).length;
        assert.equal(simulateGuard(s, platform), n, `${event}/${platform} shard ${s.id}: flows would be budget-cut`);
        const mainFlows = list(s.flows).filter((f) => !list(s.exclusiveFlows).includes(f));
        const longestMain = Math.max(0, ...mainFlows.map((f) => planSeconds(platform, f)));
        const retry = RECOVERY_COMMAND_SECONDS[platform] + longestMain;
        assert.equal(simulateGuard(s, platform, retry), n, `${event}/${platform} shard ${s.id}: one retry would cut flows`);
      }
    }
  }
});

test("job timeouts outlast setup + lease wait + budget + one admitted retry + evidence teardown", () => {
  for (const platform of ["android", "ios"]) {
    const { setupSeconds, teardownSeconds } = overheadFor(platform);
    for (const s of shardsOf(scheduled, platform)) {
      const maxCap = Math.max(...list(s.flows).map((f) => timeoutsOf(s).get(stem(f)) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS));
      const need = setupSeconds + PREFLIGHT_LEASE_WAIT_SECONDS + s.budgetSeconds + RECOVERY_COMMAND_SECONDS[platform] + maxCap + teardownSeconds;
      assert.ok(s.timeoutMinutes * 60 >= need, `${platform} shard ${s.id}: ${s.timeoutMinutes}m < ${need}s`);
      assert.ok(s.timeoutMinutes <= 360, `${platform} shard ${s.id}: beyond the hosted-runner job cap`);
    }
  }
});

test("every lease window ends inside the fixture-lease TTL (pinned to required-state.yaml)", () => {
  const yaml = readFileSync(new URL("../../../../e2e/fixtures/required-state.yaml", import.meta.url), "utf8");
  const ttl = Number(/^mutableLeases:[\s\S]*?^ {2}ttlMinutes: (\d+)/m.exec(yaml)?.[1]);
  assert.equal(LEASE_TTL_SECONDS, ttl * 60, "e2e-plan.mjs LEASE_TTL_SECONDS must equal mutableLeases.ttlMinutes");
  for (const event of ["pull_request", "push", "schedule"]) {
    const p = plan({ event });
    for (const platform of ["android", "ios"]) {
      if ((platform === "android" && !p.runAndroid) || (platform === "ios" && !p.runIos)) continue;
      for (const s of shardsOf(p, platform)) {
        assert.ok(s.leaseWindowSeconds <= MAX_LEASE_WINDOW_SECONDS, `${event}/${platform} shard ${s.id}: window ${s.leaseWindowSeconds}s`);
        const mainFlows = list(s.flows).filter((f) => !list(s.exclusiveFlows).includes(f));
        const maxCap = Math.max(0, ...mainFlows.map((f) => timeoutsOf(s).get(stem(f)) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS));
        assert.ok(
          s.mainBudgetSeconds + RECOVERY_COMMAND_SECONDS[platform] + maxCap <= LEASE_TTL_SECONDS - 300,
          `${event}/${platform} shard ${s.id}: the preflight leases could expire under a main-phase flow`,
        );
      }
    }
  }
});

test("mutual exclusion survives packing: exclusive leases never overlap, and the locale writers ride ONE gated segment", () => {
  for (const platform of ["android", "ios"]) {
    const shards = shardsOf(scheduled, platform);
    const owner = new Map<string, number>();
    for (const s of shards) {
      for (const r of list(s.leaseResources)) {
        assert.equal(owner.has(r), false, `${platform}: ${r} leased exclusively by shards ${owner.get(r)} and ${s.id}`);
        owner.set(r, s.id);
      }
    }
    for (const s of shards) {
      for (const r of list(s.sharedLeaseResources)) {
        assert.equal(owner.has(r), false, `${platform}: shard ${s.id} reads ${r} while shard ${owner.get(r)} writes it`);
      }
    }
    const gated = shards.filter((s) => s.exclusiveFlows);
    assert.equal(gated.length, 1, `${platform}: exactly one shard carries the exclusive segment`);
    const g = gated[0];
    assert.deepEqual(list(g.exclusiveFlows).map(stem).sort(), [
      "language-settings-change",
      "language-settings-restart-later",
      "language-signin-reconciliation",
    ]);
    assert.deepEqual(list(g.flows).slice(-list(g.exclusiveFlows).length), list(g.exclusiveFlows), "the segment is trailing");
    assert.equal(g.exclusiveResources, "parent.language-preferences");
    assert.equal(list(g.leaseResources).includes("parent.language-preferences"), false, "never taken at preflight");
    assert.ok(g.gateWaitSeconds >= GATE_SKEW_SECONDS);
    assert.ok(g.mainBudgetSeconds < g.budgetSeconds);
    for (const s of shards) {
      if (s === g) continue;
      assert.equal(s.exclusiveFlows, "");
      assert.equal(s.mainBudgetSeconds, s.budgetSeconds);
    }
  }
});

test("shard plans are deterministic and never exceed the main-phase target except for ONE unsplittable unit", () => {
  for (const platform of ["android", "ios"]) {
    assert.deepEqual(shardsOf(scheduled, platform), shardsOf(scheduled, platform));
    for (const s of shardsOf(scheduled, platform)) {
      if (s.mainBudgetSeconds <= TARGET_SHARD_BUDGET_SECONDS[platform]) continue;
      const mainFlows = list(s.flows).filter((f) => !list(s.exclusiveFlows).includes(f));
      const units = buildUnits(mainFlows);
      assert.equal(units.length, 1, `${platform} shard ${s.id} is over target with ${units.length} splittable units`);
    }
  }
});

test("planning FAILS CLOSED: an unmeasured flow, or a unit no shard can hold, never becomes a silent budget cut", () => {
  const baseline = loadBaseline();
  const missing = JSON.parse(JSON.stringify(baseline));
  delete missing.flows.android["login-parent"];
  assert.throws(() => shardMatrix(scheduled, "android", { baseline: missing }), /no timing baseline for login-parent on android/);
  const slow = JSON.parse(JSON.stringify(baseline));
  slow.flows.android["learner-lesson-complete"].planSeconds = 9000;
  slow.flows.android["learner-lesson-complete"].maxObservedSeconds = 9000;
  assert.throws(() => shardMatrix(scheduled, "android", { baseline: slow }), /do not fit/);
});

test("the PR smoke lane is a single shard with no gate", () => {
  const shards = shardsOf(plan({ event: "pull_request" }), "android");
  assert.equal(shards.length, 1);
  assert.equal(shards[0].exclusiveFlows, "");
  assert.ok(shards[0].budgetSeconds <= TARGET_SHARD_BUDGET_SECONDS.android);
});

test("the disabled-platform placeholder carries every field the shard jobs read", () => {
  const real = shardsOf(scheduled, "android")[0];
  assert.deepEqual(Object.keys(PLACEHOLDER_SHARD).sort(), Object.keys(real).sort());
  assert.ok(PLACEHOLDER_SHARD.timeoutMinutes > 0, "timeout-minutes must still resolve");
});
