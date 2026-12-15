#!/usr/bin/env node
/**
 * Event → platform → suite → tag plan for Mobile E2E (AIVO-DR-0021-C §08,
 * Prompt 2 CI corrections #4–#8). Extracted from mobile-e2e.yml's inline shell
 * so the matrix and the include/exclude tag calculations are UNIT-TESTED
 * (src/__tests__/e2e-plan.test.ts) instead of proven on a device 25 minutes in.
 *
 * Tag taxonomy (one meaning per tag, no contradictions):
 *   deeplink            — the routing suite selector
 *   custom-scheme       — aivo:// transport (runs everywhere, iOS simulator included)
 *   universal-link      — https app links (verified domains → Android CI + device lab)
 *   real-device         — hardware-bound (AASA verification, notification taps, biometrics)
 *   clerk-live-network  — live Clerk Frontend-API round-trips (QUIC-dead on macOS runners)
 *   android/android-only— Android-only Maestro commands (hardware back, airplane mode)
 *
 * The old iOS deeplink plan simultaneously INCLUDED and EXCLUDED `deeplink`
 * (the exclusion won, so the suite silently resolved to zero flows). Retired:
 * iOS now runs the custom-scheme twins and excludes exactly the five tags
 * above — each with its re-enable condition documented in mobile-e2e.yml.
 *
 * Zero-flow honesty (#4): planning FAILS when an enabled platform's selection
 * resolves to zero flows — a suite that runs nothing must never report green.
 */
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { manifest } from "./maestro-fixture-manifest.mjs";
import { impactedFlowsForChangedFiles } from "./e2e-impacted-flows.mjs";
import {
  JOURNEY_GROUPS,
  buildUnits,
  leaseDomainsForFlows,
  packUnits,
  preflightAliasesForFlows,
  splitDeviceSegment,
  splitPhases,
} from "./e2e-journey-groups.mjs";
import { BASELINE_PATH, loadBaseline, overheadFor, planSeconds } from "./e2e-timing-baseline.mjs";
import { TEST_PLAN_SCHEMA, canonicalJson, sha256Hex, testPlanDigest } from "./e2e-test-plan.mjs";

/** Exactly what the unsigned iOS simulator lane cannot honestly run. */
export const IOS_EXCLUDED_TAGS = ["android", "android-only", "universal-link", "real-device", "clerk-live-network"];

/**
 * Features that are NOT in the first store release (packages/mobile-store-contract
 * MOBILE_RELEASE_PROFILES). Their flows exercise surfaces the shipping binary
 * deliberately does not expose — AIVO Focus has no nav entry, is not navigable
 * and sells no store product there — so running them against a release build
 * asserts on screens that cannot open.
 *
 * EXCLUDED, NOT DELETED: the flows stay in the tree and are excluded until a
 * Focus-enabled mobile build lane exists (no workflow builds
 * `production-focus-future` yet). Deleting them would mean rewriting the
 * coverage when Focus ships.
 */
export const POST_V1_EXCLUDED_TAGS = ["post-v1"];

/**
 * Flows for features that ship IN this release but dark, behind a build-time
 * flag (EXPO_PUBLIC_ACTIVATION_V2). A default build does not render their
 * surfaces, so the default lanes exclude them; the flagged lane includes them
 * by building with the flag and passing --include-tags flag-gated explicitly.
 */
export const FLAG_GATED_TAGS = ["flag-gated"];

/**
 * Flows that require a DEVICE-OWNER enrolled AIVO Pad (Lock Task Mode via
 * aivo.device enrollment + a tenant lessonLock policy). Neither the Android
 * emulator nor the iOS simulator can enroll a device owner or engage real
 * Lock Task Mode, so the lock never engages and the flow can only false-red
 * (learner-lesson-lock, every nightly since 2026-08-30 — the pill "Lesson
 * Lock on" never appears because there is no managed device to lock).
 * Dropped on BOTH platforms, exactly like the iOS-only real-device set is on
 * iOS: EXCLUDED, NOT DELETED — the flow stays in the tree and runs in the
 * physical device lab (its header documents the AIVO Pad configuration).
 * RE-ENABLE when an enrolled device-owner Pad is wired into this workflow.
 */
export const DEVICE_OWNER_EXCLUDED_TAGS = ["aivo-pad"];

/**
 * Flows that are written and in the tree but in NO planned lane yet: they
 * have never run on a device, and the lead has not yet decided where they
 * run. CC-1's two homework-open-session-start variants are the first: they
 * write learner alpha's homework session (learner-work's
 * learner.alpha.progress domain), and that unit has no room left in its
 * lease window (main-phase target 3300 s, lease window <= 7800 s), so
 * scheduling them needs a decision: split the learner-work domain or add a
 * shard. Dropped on BOTH platforms. EXCLUDED, NOT DELETED: the lead runs
 * them by file (`maestro test <flow>`) and removes the tag when they get a
 * lane and a measured baseline.
 */
export const UNSCHEDULED_TAGS = ["unscheduled"];

/** One --exclude-tags flag per platform: Maestro takes a single comma list,
 *  so the post-v1 / device-owner tags MERGE into each list rather than adding
 *  a second flag (a second flag silently overrides the first). */
const ANDROID_EXCLUDE_ARG = `--exclude-tags ${[...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS, ...UNSCHEDULED_TAGS].join(",")}`;
const IOS_EXCLUDE_ARG = `--exclude-tags ${[...IOS_EXCLUDED_TAGS, ...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS, ...UNSCHEDULED_TAGS].join(",")}`;

const SUITES = new Set(["full", "deeplink", "auth", "auth,deeplink", "smoke", "release-critical", "persona-acceptance"]);
export const PR_MAX_SHARDS = 2;

function pullRequestSelection(impact, enabledPlatform) {
  const fallback = impact.unlocalizableFiles.length > 0;
  const selectedFlows = {};
  const selectionFlows = {};
  const droppedFlows = {};
  const shardCounts = {};
  const priorities = ["changed flow YAML", "direct testID match", "smoke"];
  for (const platform of ["android", "ios"]) {
    if (enabledPlatform !== "both" && enabledPlatform !== platform) {
      selectedFlows[platform] = [];
      selectionFlows[platform] = [];
      droppedFlows[platform] = [];
      shardCounts[platform] = 0;
      continue;
    }
    const smoke = new Set(Object.keys(manifest({ suite: "smoke", platform }).flows));
    const eligible = new Set(
      Object.keys(manifest({ suite: "full", platform }).flows).map((name) => name.replace(/\.ya?ml$/, "")),
    );
    const flowsPerTestId = new Map();
    for (const [name, matches] of impact.directTestIdMatches) {
      if (!eligible.has(name)) continue;
      for (const key of matches.keys()) {
        flowsPerTestId.set(key, (flowsPerTestId.get(key) ?? 0) + 1);
      }
    }
    const specificityByFlow = new Map();
    for (const [name, matches] of impact.directTestIdMatches) {
      if (!eligible.has(name)) continue;
      const scores = [...matches.keys()].map((key) => flowsPerTestId.get(key));
      if (scores.length > 0) specificityByFlow.set(name, Math.min(...scores));
    }
    const candidates = new Map();
    const priorityLabel = (candidate) => {
      if (candidate.priority === 1) {
        return [...candidate.reasons].some((reason) => reason.startsWith("testID "))
          ? "direct testID match"
          : "changed helper caller";
      }
      return priorities[candidate.priority];
    };
    const add = (name, reason, priority, specificityScore = null) => {
      if (!eligible.has(name)) return;
      const candidate = candidates.get(name) ?? { reasons: new Set(), priority, specificityScore: null };
      candidate.reasons.add(reason);
      candidate.priority = Math.min(candidate.priority, priority);
      if (specificityScore !== null) {
        candidate.specificityScore = candidate.specificityScore === null
          ? specificityScore
          : Math.min(candidate.specificityScore, specificityScore);
      }
      candidates.set(name, candidate);
    };
    for (const name of smoke) add(name.replace(/\.ya?ml$/, ""), "PR smoke", 2);
    for (const [name, reasons] of impact.flowChanges) {
      for (const reason of reasons) add(name, reason, 0);
    }
    for (const [name, matches] of impact.directTestIdMatches) {
      for (const match of matches.values()) {
        for (const reason of match.reasons) add(name, reason, 1, specificityByFlow.get(name) ?? null);
      }
    }
    const baseline = loadBaseline();
    for (const [file, callers] of impact.helpers) {
      const smokeCallers = callers.filter((name) => smoke.has(`${name}.yaml`) && eligible.has(name));
      const chosen = smokeCallers.length
        ? smokeCallers
        : callers
          .filter((name) => eligible.has(name))
          .sort((a, b) => planSeconds(platform, a, baseline) - planSeconds(platform, b, baseline) || a.localeCompare(b))
          .slice(0, 1);
      const priority = smokeCallers.length ? 2 : 1;
      for (const name of chosen) {
        add(name, `changed helper caller: ${file}`, priority);
      }
    }
    if (fallback) {
      for (const flow of smoke) {
        add(
          flow.replace(/\.ya?ml$/, ""),
          `smoke fallback for unlocalizable change: ${impact.unlocalizableFiles.join(", ")}`,
          2,
        );
      }
    }

    const units = buildUnits([...candidates.keys()])
      .map((unit) => ({
        ...unit,
        priority: Math.min(...unit.flows.map((name) => candidates.get(name).priority)),
        specificityScore: unit.flows
          .map((name) => candidates.get(name).specificityScore)
          .filter((score) => score !== null)
          .reduce((best, score) => Math.min(best, score), Number.POSITIVE_INFINITY),
      }))
      .map((unit) => ({
        ...unit,
        specificityScore: Number.isFinite(unit.specificityScore) ? unit.specificityScore : null,
      }))
      .sort((a, b) =>
        a.priority - b.priority ||
        (a.priority === 1 ? (a.specificityScore ?? Number.POSITIVE_INFINITY) - (b.specificityScore ?? Number.POSITIVE_INFINITY) : 0) ||
        a.flows[0].localeCompare(b.flows[0]),
      );
    const acceptedUnits = [];
    const dropped = [];
    for (const unit of units) {
      const trialNames = [...acceptedUnits.flatMap((accepted) => accepted.flows), ...unit.flows].sort();
      try {
        shardMatrix(
          { suite: "smoke", selectedFlows: { [platform]: trialNames } },
          platform,
          { maxShards: PR_MAX_SHARDS },
        );
        acceptedUnits.push(unit);
      } catch {
        const reason = `does not fit within ${PR_MAX_SHARDS} shards without splitting journey group(s): ${unit.groups.join(", ")}`;
        for (const name of unit.flows) {
          const candidate = candidates.get(name);
          dropped.push({
            flow: `${name}.yaml`,
            priority: priorityLabel(candidate),
            specificityScore: candidate.specificityScore,
            groupSpecificityScore: unit.specificityScore,
            reasons: [...candidate.reasons].sort(),
            reason,
          });
        }
      }
    }
    const compareFlows = (a, b) => {
      const candidateA = candidates.get(a);
      const candidateB = candidates.get(b);
      return candidateA.priority - candidateB.priority ||
        (candidateA.priority === 1
          ? (candidateA.specificityScore ?? Number.POSITIVE_INFINITY) - (candidateB.specificityScore ?? Number.POSITIVE_INFINITY)
          : 0) ||
        a.localeCompare(b);
    };
    const names = acceptedUnits.flatMap((unit) => [...unit.flows].sort(compareFlows));
    const groupSpecificityByFlow = new Map(
      acceptedUnits.flatMap((unit) => unit.flows.map((name) => [name, unit.specificityScore])),
    );
    const finalShards = names.length
      ? shardMatrix({ suite: "smoke", selectedFlows: { [platform]: names } }, platform, { maxShards: PR_MAX_SHARDS })
      : [];
    selectedFlows[platform] = names.map((name) => `${name}.yaml`);
    selectionFlows[platform] = names.map((name) => ({
      flow: `${name}.yaml`,
      priority: priorityLabel(candidates.get(name)),
      specificityScore: candidates.get(name).specificityScore,
      groupSpecificityScore: groupSpecificityByFlow.get(name) ?? null,
      reasons: [...candidates.get(name).reasons].sort(),
    }));
    droppedFlows[platform] = dropped.sort((a, b) => {
      const aPriority = a.priority === "changed helper caller" ? 1 : priorities.indexOf(a.priority);
      const bPriority = b.priority === "changed helper caller" ? 1 : priorities.indexOf(b.priority);
      return aPriority - bPriority ||
        (aPriority === 1
          ? (a.groupSpecificityScore ?? Number.POSITIVE_INFINITY) - (b.groupSpecificityScore ?? Number.POSITIVE_INFINITY)
          : 0) ||
        a.flow.localeCompare(b.flow);
    });
    shardCounts[platform] = finalShards.length;
  }
  return {
    selectedFlows,
    selection: {
      changedFiles: impact.eligibleFiles,
      unlocalizableFiles: impact.unlocalizableFiles,
      fallback: fallback ? "smoke" : null,
      maxShardsPerPlatform: PR_MAX_SHARDS,
      shardCounts,
      flows: selectionFlows,
      droppedFlows,
    },
  };
}

/**
 * The event matrix (directive Phase 7 + handoff §08.5 + mobile E2E delta
 * gap A + final delta gap D):
 *   pull_request  → android smoke plus flows impacted by eligible mobile
 *                   changes; mobile changes also enable the iOS lane
 *   workflow_run  → both platforms, auth + deeplink. The post-merge lane no
 *                   longer races the deploy: it fires only after a
 *                   successful exact-SHA "Deploy — Staging" run, so the
 *                   binary and the fixtures target the release actually
 *                   serving (the old raw `push` trigger started seconds
 *                   after merge, while staging still served the previous
 *                   release — the run-32614559173 failure class).
 *   push          → same plan as workflow_run (mapping retained so a
 *                   deliberate future re-trigger cannot silently fall into
 *                   the full-suite default; the workflow itself no longer
 *                   subscribes to push).
 *   schedule      → both platforms, full suite
 *   dispatch      → operator's choice; suite "post-deploy" is the
 *                   exact-release lane Deploy — Staging dispatches after a
 *                   MANUAL deployment (with the resolved SHA in the
 *                   release_sha input) — it resolves to the SAME
 *                   auth+deeplink/both scope as the workflow_run lane, so
 *                   the two post-deploy paths can never drift apart.
 */
export function plan({ event, inputSuite = "", inputPlatform = "", changedFiles = [] } = {}) {
  let suite;
  let platform;
  switch (event) {
    case "pull_request":
      // Prompt 4 WS2 level A: launch, adult login, learner PIN login, one
      // learner activity, core navigation, logout — cheap and blocking.
      // The deeplink suite remains dispatchable for targeted re-runs.
      suite = "smoke";
      platform = "android";
      break;
    case "workflow_run":
    case "push":
      // Prompt 4 WS2 level B. The release-critical tag set is a STRICT
      // SUPERSET of the old auth,deeplink selection (asserted by
      // e2e-plan.test.ts) — the post-deploy lane lost no coverage.
      suite = "release-critical";
      platform = "both";
      break;
    case "schedule":
      suite = "full";
      platform = "both";
      break;
    case "workflow_dispatch":
      suite = inputSuite === "post-deploy" ? "release-critical" : inputSuite || "full";
      platform = inputPlatform || "both";
      break;
    default:
      suite = "full";
      platform = "both";
  }
  const prImpact = event === "pull_request" ? impactedFlowsForChangedFiles(changedFiles) : null;
  if (prImpact?.eligibleFiles.length) platform = "both";
  if (!SUITES.has(suite)) throw new Error(`unknown suite: ${suite}`);
  if (!["both", "android", "ios"].includes(platform)) throw new Error(`unknown platform: ${platform}`);

  const androidTags =
    suite === "deeplink" ? `--include-tags deeplink ${ANDROID_EXCLUDE_ARG}`
    : suite === "auth" ? `--include-tags login,clerk ${ANDROID_EXCLUDE_ARG}`
    : suite === "auth,deeplink" ? `--include-tags login,clerk,deeplink ${ANDROID_EXCLUDE_ARG}`
    : suite === "smoke" ? `--include-tags smoke ${ANDROID_EXCLUDE_ARG}`
    : suite === "release-critical" ? `--include-tags release-critical ${ANDROID_EXCLUDE_ARG}`
    : suite === "persona-acceptance" ? `--include-tags persona-acceptance ${ANDROID_EXCLUDE_ARG}`
    : ANDROID_EXCLUDE_ARG;
  const iosTags =
    suite === "deeplink" ? `--include-tags deeplink ${IOS_EXCLUDE_ARG}`
    : suite === "auth" ? `--include-tags login,clerk ${IOS_EXCLUDE_ARG}`
    : suite === "auth,deeplink" ? `--include-tags login,clerk,deeplink ${IOS_EXCLUDE_ARG}`
    : suite === "smoke" ? `--include-tags smoke ${IOS_EXCLUDE_ARG}`
    : suite === "release-critical" ? `--include-tags release-critical ${IOS_EXCLUDE_ARG}`
    : suite === "persona-acceptance" ? `--include-tags persona-acceptance ${IOS_EXCLUDE_ARG}`
    : IOS_EXCLUDE_ARG;

  const prSelection = prImpact ? pullRequestSelection(prImpact, platform) : null;
  return {
    suite,
    platform,
    runAndroid: platform !== "ios",
    runIos: platform !== "android",
    androidTags,
    iosTags,
    ...(prSelection ?? {}),
  };
}

/**
 * Flow counts for the plan's enabled platforms, derived from the SAME
 * manifest the seed preflight validates fixtures with — the plan and the
 * fixture requirements cannot drift apart.
 */
export function flowCounts(p) {
  const counts = {};
  if (p.runAndroid) counts.android = (p.selectedFlows?.android ?? Object.keys(manifest({ suite: p.suite, platform: "android" }).flows)).length;
  if (p.runIos) counts.ios = (p.selectedFlows?.ios ?? Object.keys(manifest({ suite: p.suite, platform: "ios" }).flows)).length;
  return counts;
}

/** Zero-flow guard (#4): the names of enabled platforms that select nothing. */
export function zeroFlowPlatforms(p) {
  return Object.entries(flowCounts(p))
    .filter(([, n]) => n === 0)
    .map(([name]) => name);
}

/**
 * Shard planning (Prompt 4 WS3, rebuilt on MEASURED timings in P06).
 *
 * WHY: the old plan asked "how many flows?" (`names.length * 150`) and capped
 * iOS at two shards (TARGET_SHARD_SECONDS 2100, MAX_SHARDS.ios 2). The iOS
 * simulator runs the same flows ~1.5–3x slower than the Android emulator,
 * so every scheduled iOS run since at least 35179413228 exhausted its
 * 3300 s runner budget with mandatory flows unexecuted (35815707186: 6 on
 * shard 1, 3 on shard 2) — a planning failure, reported honestly as
 * test_plan_failure, never a pass.
 *
 * The plan now:
 *   1. takes each flow's PLANNING seconds from e2e-timing-baseline.json
 *      (worst measured wall clock + margin; iOS flows never executed on the
 *      primary lane are derived from Android × the measured p90 ratio);
 *   2. merges groups sharing a mutation domain into units and gates units
 *      that write what others read into an EXCLUSIVE SEGMENT
 *      (e2e-journey-groups.mjs) — mutual-exclusion boundaries preserved;
 *   3. packs the main units into the fewest shards that meet the main-phase
 *      target and the fixture-lease TTL. An unsplittable unit can exceed the
 *      target. If the iOS runner limit prevents meeting the target, the
 *      planner can use longer main phases whose lease windows still fit;
 *   4. derives, per shard, the runner budget from the SAME guard the runner
 *      enforces (a flow starts only if its own timeout still fits), plus a
 *      recovery reserve (recover-cmd plus the longest flow's cap; a hung
 *      attempt burns its full cap), plus the measured-skew allowance for
 *      other lanes to drain when this shard carries the exclusive segment;
 *   5. derives the JOB timeout from the measured setup + the bounded lease
 *      wait + that budget + the runner's one legitimate overshoot (an
 *      infrastructure retry admitted at the budget edge) + the measured
 *      evidence teardown, so a shard that uses its whole budget can never be
 *      killed before its evidence uploads.
 * Not-executed flows are still FAILURES everywhere downstream
 * (run-maestro-flows, e2e-lane-result, the certification manifest); the plan
 * only stops scheduling them into shards that cannot run them.
 */
export const TARGET_SHARD_BUDGET_SECONDS = { android: 3300, ios: 3300 };
/** Android shard limit and default size of the hosted macOS runner pool. */
export const MAX_SHARDS = { android: 5, ios: 5 };
/** Runner defaults this plan must agree with (run-maestro-flows.mjs / mobile-e2e.yml). */
export const DEFAULT_PER_FLOW_TIMEOUT_SECONDS = 480;
/**
 * learner-lesson-complete walks the real staging lesson (runs 33506173643 / 33535154147 timed out at 480 s).
 * learner-lesson-complete-recovery (P04) needs no floor: 1.25 × its composed-from-measured bound
 * (e2e-timing-baseline.mjs COMPOSED_FLOW_BOUNDS) already caps it above the same walk plus its explicit
 * loss / relaunch / reconciliation waits (30 + 30 + 60 + 120 + 10 s).
 * push-deeplink-open measured 7m01s on iOS shard 3 in run 36488263781; its floor covers that flow.
 * rbac-learner-denied-parent-billing measured 7m43s on iOS shard 4 in run 36508590924 and was killed at the 480 s cap in run 36613820290 during its final deep link.
 */
export const FLOW_TIMEOUT_FLOORS = {
  "learner-lesson-complete": 1200,
  "push-deeplink-open": 720,
  // The switch flow allows four separate two-minute scans after sign-in.
  "persona-s13-high-support": 660,
  "rbac-learner-denied-parent-billing": 640,
};
/** A flow's hang guard is at least this factor over its planned (worst-measured) duration. */
export const PER_FLOW_TIMEOUT_FACTOR = 1.25;
/** Bounded wait of a lane preflight for another run's lease (mobile-e2e.yml --lease-wait-seconds). */
export const PREFLIGHT_LEASE_WAIT_SECONDS = 900;
/** Recovery estimate for packing the main phase against measured timings. */
export const RECOVERY_COMMAND_SECONDS = { android: 0, ios: 180 };
/** Hard cap for simulator reboot + driver warm-up in mobile-e2e.yml. */
export const IOS_RECOVERY_TIMEOUT_SECONDS = 720;
/** Allowance for the other shards to drain after the gate shard reaches its exclusive segment. */
export const GATE_SKEW_SECONDS = 600;
/** Extra runner budget to tolerate the 24-minute iOS shard start skew observed on run 47167137880. */
export const IOS_READER_QUEUE_SECONDS = 1800;
export const TIMEOUT_MARGIN_SECONDS = 300;
/**
 * The fixture-lease TTL (e2e/fixtures/required-state.yaml
 * mutableLeases.ttlMinutes — a unit test pins the two together). Leases are
 * not renewed, so every window a lane holds one for must end inside it with
 * LEASE_RELEASE_MARGIN_SECONDS to spare: a lease that expires under a live
 * flow invites a stale takeover by another run.
 */
export const LEASE_TTL_SECONDS = 135 * 60;
export const LEASE_RELEASE_MARGIN_SECONDS = 300;
export const MAX_LEASE_WINDOW_SECONDS = LEASE_TTL_SECONDS - LEASE_RELEASE_MARGIN_SECONDS;

const ceilTo = (n, step) => Math.ceil(n / step) * step;

/** The per-flow wall-clock cap the runner enforces for `flow` on `platform`. */
export function flowTimeoutSeconds(platform, flow, secondsOf) {
  const name = String(flow).replace(/\.yaml$/, "");
  const floor = FLOW_TIMEOUT_FLOORS[name] ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
  return Math.max(floor, ceilTo(secondsOf(name) * PER_FLOW_TIMEOUT_FACTOR, 10));
}

/**
 * Execution order inside a shard: by guard slack (timeout − planned seconds),
 * largest first (Jackson's rule — it minimizes the runner-guard requirement
 * max(elapsed-before + own timeout)), name tie-break for determinism.
 */
export function orderFlows(flows, timeoutOf, secondsOf) {
  return [...flows].sort(
    (a, b) => timeoutOf(b) - secondsOf(b) - (timeoutOf(a) - secondsOf(a)) || a.localeCompare(b),
  );
}

/**
 * The runner budget a shard needs: the run-maestro-flows guard starts flow i
 * only when (budget − elapsed) ≥ timeout(i), so the need is
 * max_i(elapsed-before-i + timeout(i)) over the planned durations — with the
 * gate wait counted as elapsed before the exclusive segment — plus the
 * recovery reserve (the recover-cmd plus the longest flow's cap; a hung
 * attempt burns its whole cap).
 */
export function shardBudget({
  platform,
  mainFlows,
  exclusiveFlows = [],
  gateWaitSeconds = 0,
  secondsOf,
  timeoutOf,
  recoveryCommandSeconds = RECOVERY_COMMAND_SECONDS[platform],
}) {
  let elapsed = 0;
  let need = 0;
  for (const f of mainFlows) {
    need = Math.max(need, elapsed + timeoutOf(f));
    elapsed += secondsOf(f);
  }
  const mainElapsed = elapsed;
  if (exclusiveFlows.length > 0) elapsed += gateWaitSeconds;
  for (const f of exclusiveFlows) {
    need = Math.max(need, elapsed + timeoutOf(f));
    elapsed += secondsOf(f);
  }
  const all = [...mainFlows, ...exclusiveFlows];
  const recoverySeconds = all.length ? recoveryCommandSeconds + Math.max(...all.map(timeoutOf)) : 0;
  return {
    mainSeconds: mainElapsed,
    plannedSeconds: elapsed,
    guardSeconds: need,
    recoverySeconds,
    budgetSeconds: ceilTo(Math.max(need, elapsed) + recoverySeconds, 60),
  };
}

/**
 * How far past its budget the runner can legitimately run: the guard admits
 * a flow whose cap still fits, and an infrastructure-class first attempt may
 * then be retried once after the recover-cmd — one more cap.
 */
export function overshootSeconds(platform, flows, timeoutOf) {
  return flows.length ? RECOVERY_COMMAND_SECONDS[platform] + Math.max(...flows.map(timeoutOf)) : 0;
}

class ShardCapacityError extends Error {}

/**
 * Deterministic shard matrix for one platform of a plan:
 * [{ id, flows, exclusiveFlows, exclusiveResources, leaseResources,
 *    sharedLeaseResources, preflightAliases, flowTimeouts, estimatedSeconds,
 *    gateWaitSeconds, exclusiveSegmentBudgetSeconds, mainBudgetSeconds,
 *    budgetSeconds, leaseWindowSeconds, timeoutMinutes }, …]
 * The exclusive segment budget is emitted for iOS shards.
 * `flows` is EVERY flow the shard must execute, in execution order (main
 * phase, then the exclusive segment); `exclusiveFlows` is that trailing
 * segment, run only after the runner's gate acquires `exclusiveResources`.
 * The main phase is bounded by `mainBudgetSeconds` (the runner refuses to
 * start a main-phase flow past it), which is what keeps the lane's preflight
 * leases inside their TTL even on the shard that also waits at the gate.
 */
export function shardMatrix(p, platform, {
  baseline = loadBaseline(),
  maxShards = MAX_SHARDS[platform],
  allowOverTarget = platform === "ios" && p.suite === "full",
} = {}) {
  const names = (p.selectedFlows?.[platform] ?? Object.keys(manifest({ suite: p.suite, platform }).flows))
    .map((f) => f.replace(/\.ya?ml$/, ""));
  if (names.length === 0) return [];
  const secondsOf = (f) => planSeconds(platform, f, baseline);
  const timeoutOf = (f) => flowTimeoutSeconds(platform, f, secondsOf);
  const { setupSeconds, teardownSeconds } = overheadFor(platform, baseline);

  const { main, exclusive } = splitPhases(buildUnits(names));
  const exclusiveFlowNames = exclusive.flatMap((u) => u.flows);
  const unitSeconds = (u) => u.flows.reduce((s, f) => s + secondsOf(f), 0);

  const evaluate = (count) => {
    const bins = packUnits(main, count, secondsOf).filter((b) => b.flows.length > 0);
    // The exclusive segment rides the shard whose main phase ends LAST: the
    // gate must wait for every reader anyway, so this adds no idle time.
    let gateIdx = -1;
    if (exclusiveFlowNames.length > 0) {
      if (bins.length === 0) bins.push({ flows: [], groups: [], seconds: 0, units: [] });
      gateIdx = 0;
      for (let i = 1; i < bins.length; i++) if (bins[i].seconds > bins[gateIdx].seconds) gateIdx = i;
    }
    const drafts = bins.map((b, i) => {
      const mainFlows = orderFlows(b.flows, timeoutOf, secondsOf);
      const exclusiveFlows = i === gateIdx ? orderFlows(exclusiveFlowNames, timeoutOf, secondsOf) : [];
      return { bin: b, mainFlows, exclusiveFlows };
    });
    // Gate wait: until the slowest OTHER shard's main phase can have ended
    // (its guard need + recovery), from this shard's own main end, plus skew.
    const mainNeed = drafts.map((d) => shardBudget({ platform, mainFlows: d.mainFlows, secondsOf, timeoutOf }));
    return drafts.map((d, i) => {
      let gateWaitSeconds = 0;
      if (d.exclusiveFlows.length > 0) {
        const others = mainNeed
          .filter((_, j) => j !== i)
          .map((m) => Math.max(m.guardSeconds, m.plannedSeconds) + m.recoverySeconds);
        gateWaitSeconds = Math.max(0, (others.length ? Math.max(...others) : 0) - mainNeed[i].plannedSeconds) + GATE_SKEW_SECONDS;
      }
      const b = shardBudget({ platform, mainFlows: d.mainFlows, exclusiveFlows: d.exclusiveFlows, gateWaitSeconds, secondsOf, timeoutOf });
      const mainBudgetSeconds = d.exclusiveFlows.length > 0 ? mainNeed[i].budgetSeconds : b.budgetSeconds;
      const timedIosGate = platform === "ios" && d.exclusiveFlows.length > 0;
      const segmentRecoverySeconds = timedIosGate ? IOS_RECOVERY_TIMEOUT_SECONDS : RECOVERY_COMMAND_SECONDS[platform];
      const exclusiveSegmentBudgetSeconds = timedIosGate
        ? shardBudget({
            platform, mainFlows: [], exclusiveFlows: d.exclusiveFlows, secondsOf, timeoutOf,
            recoveryCommandSeconds: segmentRecoverySeconds,
          }).budgetSeconds
        : 0;
      // Keep the original reader allowance after reserving the extra recovery
      // time. The final retry can also run past the main runner budget.
      const recoveryMargin = segmentRecoverySeconds - RECOVERY_COMMAND_SECONDS[platform];
      const budgetSeconds = b.budgetSeconds + (timedIosGate ? IOS_READER_QUEUE_SECONDS + recoveryMargin : 0);
      // Lease windows (leases are not renewed): the preflight's exclusive +
      // reader leases must outlive the main phase — its budget plus the one
      // legitimate overshoot; the gate's lease must outlive the segment,
      // bounded by its flows' caps (two attempts each + the recover-cmd).
      const mainWindow = d.mainFlows.length ? mainBudgetSeconds + overshootSeconds(platform, d.mainFlows, timeoutOf) : 0;
      const segmentWindow = d.exclusiveFlows.reduce(
        (s, f) => s + 2 * timeoutOf(f) + segmentRecoverySeconds,
        0,
      );
      return {
        ...d,
        gateWaitSeconds,
        ...b,
        budgetSeconds,
        exclusiveSegmentBudgetSeconds,
        mainBudgetSeconds,
        leaseWindowSeconds: Math.max(mainWindow, segmentWindow),
        overshootSeconds: overshootSeconds(platform, [...d.mainFlows, ...d.exclusiveFlows], timeoutOf) + recoveryMargin,
      };
    });
  };

  // The main-phase target chooses the preferred shard count. Under a fixed
  // iOS capacity, the last candidate can exceed the target while every
  // lease window still ends inside the TTL.
  const exceedsTarget = (s) => s.mainBudgetSeconds > TARGET_SHARD_BUDGET_SECONDS[platform] && s.bin.units.length > 1;
  const exceedsLease = (s) => s.leaseWindowSeconds > MAX_LEASE_WINDOW_SECONDS;
  if (!Number.isInteger(maxShards) || maxShards < 1) throw new Error(`maxShards must be a positive integer, got ${maxShards}`);
  const dedicatedCount = main.filter((u) => u.dedicatedShard).length;
  const minimumCount = Math.max(1, dedicatedCount + (main.length > dedicatedCount ? 1 : 0));
  const maxCount = Math.min(maxShards, main.length || 1);
  if (minimumCount > maxCount) {
    throw new ShardCapacityError(`${platform}: dedicated scheduling units require at least ${minimumCount} shards, got ${maxCount}`);
  }
  let chosen = null;
  let candidate;
  for (let count = minimumCount; count <= maxCount; count++) {
    candidate = evaluate(count);
    const requireTarget = !allowOverTarget || count < maxCount;
    if (!candidate.some((s) => exceedsLease(s) || (requireTarget && exceedsTarget(s)))) {
      chosen = candidate;
      break;
    }
  }
  if (!chosen) {
    const over = candidate.filter((s) => exceedsLease(s) || (!allowOverTarget && exceedsTarget(s)));
    throw new ShardCapacityError(
      `${platform}: ${main.length} scheduling unit(s) (${Math.round(main.reduce((s, u) => s + unitSeconds(u), 0))} s planned) do not fit ` +
        `${maxCount} shard(s) (main-phase target ${TARGET_SHARD_BUDGET_SECONDS[platform]} s, lease window ≤ ${MAX_LEASE_WINDOW_SECONDS} s): ` +
        over.map((s) => `[${s.bin.groups.join("+")}] main ${s.mainBudgetSeconds} s, lease window ${s.leaseWindowSeconds} s`).join("; ") +
        " — split a mutation domain or add shards; a longer timeout is not a plan",
    );
  }

  return chosen.map((s, i) => {
    const flows = [...s.mainFlows, ...s.exclusiveFlows];
    const mainDomains = s.mainFlows.length ? leaseDomainsForFlows(s.mainFlows) : { exclusive: [], shared: [] };
    const segmentDomains = s.exclusiveFlows.length ? leaseDomainsForFlows(s.exclusiveFlows) : { exclusive: [], shared: [] };
    // The main phase holds its own writes exclusively and its reads shared;
    // the segment's writes are taken only at the gate (never at preflight,
    // which would lock every reader lane out for the whole shard window).
    // Units never share a mutation domain across phases (they would have
    // merged), so the two exclusive sets are disjoint. A main-phase READ of
    // a domain the segment later writes stays a shared lease until the gate
    // (the gate's first step drops it before it takes the domain).
    const sharedLease = [...new Set([...mainDomains.shared, ...segmentDomains.shared])]
      .filter((d) => !mainDomains.exclusive.includes(d))
      .sort();
    const overrides = flows
      .filter((f) => timeoutOf(f) !== DEFAULT_PER_FLOW_TIMEOUT_SECONDS)
      .map((f) => `${f}=${timeoutOf(f)}`)
      .join(",");
    return {
      id: i + 1,
      flows: flows.map((f) => `${f}.yaml`).join(" "),
      exclusiveFlows: s.exclusiveFlows.map((f) => `${f}.yaml`).join(" "),
      exclusiveResources: segmentDomains.exclusive.join(","),
      leaseResources: mainDomains.exclusive.join(","),
      sharedLeaseResources: sharedLease.join(","),
      preflightAliases: preflightAliasesForFlows(s.mainFlows.length ? s.mainFlows : flows).join(","),
      flowTimeouts: overrides,
      estimatedSeconds: Math.round(s.plannedSeconds),
      gateWaitSeconds: s.gateWaitSeconds,
      ...(platform === "ios" ? { exclusiveSegmentBudgetSeconds: s.exclusiveSegmentBudgetSeconds } : {}),
      mainBudgetSeconds: s.mainBudgetSeconds,
      budgetSeconds: s.budgetSeconds,
      leaseWindowSeconds: s.leaseWindowSeconds,
      // Measured setup + the bounded preflight lease wait + the budget + the
      // one legitimate overshoot + the measured evidence teardown + margin:
      // a shard that uses its whole budget is never killed before its
      // evidence uploads.
      timeoutMinutes: Math.ceil(
        (setupSeconds + PREFLIGHT_LEASE_WAIT_SECONDS + s.budgetSeconds + s.overshootSeconds + teardownSeconds + TIMEOUT_MARGIN_SECONDS) / 60,
      ),
    };
  });
}

/**
 * The fromJSON() placeholder for a platform with no shards: never an empty
 * matrix (that fails the job at parse time); the job's `if:` gate keeps it
 * from running, and every field the job reads still resolves.
 */
export const PLACEHOLDER_SHARD = Object.freeze({
  id: 1,
  flows: "",
  exclusiveFlows: "",
  exclusiveResources: "",
  leaseResources: "",
  sharedLeaseResources: "",
  preflightAliases: "",
  flowTimeouts: "",
  estimatedSeconds: 0,
  gateWaitSeconds: 0,
  mainBudgetSeconds: 0,
  budgetSeconds: 0,
  leaseWindowSeconds: 0,
  timeoutMinutes: 10,
});

function iosShardPlan(p, runnerInput, overlappingDevices) {
  if (!p.runIos) return { shards: [], maxParallel: 1, devicesWaitForShards: false };
  const runnerCount = Number(runnerInput?.trim() || MAX_SHARDS.ios);
  if (!Number.isSafeInteger(runnerCount) || runnerCount < 1) {
    throw new Error("IOS_MAX_CONCURRENT_RUNNERS must be a positive integer");
  }
  const packWith = (capacity) => {
    const maxParallel = p.selection ? Math.min(PR_MAX_SHARDS, capacity) : capacity;
    return {
      shards: shardMatrix(p, "ios", {
        maxShards: maxParallel,
        allowOverTarget: !p.selection || maxParallel < PR_MAX_SHARDS,
      }),
      maxParallel,
    };
  };
  // Both device entries reserve a runner when device-turn permits overlap
  // on separate fixture families. ios-build finishes before either matrix;
  // ios-turn and device-turn themselves run on Linux.
  if (overlappingDevices > 0 && runnerCount > overlappingDevices) {
    try {
      return { ...packWith(runnerCount - overlappingDevices), devicesWaitForShards: false };
    } catch (err) {
      if (!(err instanceof ShardCapacityError)) throw err;
    }
  }
  // If sharing the pool would violate a lease window, device-turn runs
  // the device matrix after the shards, leaving the whole pool to this plan.
  return { ...packWith(runnerCount), devicesWaitForShards: overlappingDevices > 0 };
}

/**
 * Device matrix (Prompt 4 WS5) — certified per release SHA on the scheduled
 * full lane (and dispatchable with the full suite). Each secondary device
 * runs the SMOKE suite; `a11y: true` devices additionally run it with
 * reduced motion + large font (the per-release accessibility smoke).
 * The primary device (pixel_7/api36, current iPhone) runs the sharded main
 * suite and is certified by those jobs.
 */
export function deviceMatrix(p, event) {
  const enabled = p.suite === "full" && (event === "schedule" || event === "workflow_dispatch");
  if (!enabled) return { enabled: false, android: [], ios: [] };
  return {
    enabled: true,
    android: [
      // Small phone + older OS floor in one probe (minSdk 24 « API 30).
      { profile: "pixel_2", apiLevel: 30, label: "small-phone-api30", a11y: true },
      // 10.95" tablet on the shipping target API.
      { profile: "pixel_tablet", apiLevel: 36, label: "tablet-api36", a11y: false },
    ],
    ios: [
      { device: "iPhone SE (3rd generation)", label: "small-iphone", a11y: true },
      // app.json ios.supportsTablet: true — the iPad is a listed form factor.
      { device: "iPad (10th generation)", label: "ipad", a11y: false },
    ],
  };
}

/**
 * Device-matrix LANE PLANS (P06 review: the device lanes' writes were
 * unleased and ran concurrently with the iOS shard that held the same
 * domains exclusively).
 *
 * Every device lane runs the SMOKE selection. Its flows are split by what
 * they WRITE (e2e-journey-groups.mjs splitDeviceSegment):
 *   main  — flows that write nothing; run first, in parallel with the other
 *           device lanes, under the lane's reader leases only;
 *   gated — flows that write a leased domain (learner-lesson-complete →
 *           learner.alpha.progress + tenant.entitlements); run as the lane's
 *           exclusive segment behind the same gate the shard lanes use, so
 *           they write — and read the entitlement projection — only while
 *           this lane holds those domains EXCLUSIVELY.
 * All device lanes of a run start together (both device jobs need the iOS
 * shards — mobile-e2e.yml), so a lane's gate may wait for every PEER lane
 * whose segment shares a domain to hold it once: each peer takes the gate at
 * most once, so the wait is bounded by the sum of the peers' LONGEST
 * LEGITIMATE holds plus one poll hand-off per peer. A peer's longest
 * legitimate hold is the window its gate lease is planned for
 * (segmentHoldCapSeconds): every gated flow run to its hang cap twice (the
 * runner's one retry) plus the recover-cmd, plus the gate transition. The
 * measured holds are not a bound: exact-release 43492141321 (tablet-api36)
 * waited the sum of the peers' measured holds (2735 s), and the refusal
 * landed 12 s before the iPhone lane — still inside its caps — released.
 * Budgets, lease windows and the job timeout use the SAME arithmetic as the
 * shards (shardBudget / overshootSeconds), with the device profile's
 * measured setup and teardown. FAIL-CLOSED: a smoke flow with no device
 * measurement, or a lease window past the TTL, throws.
 */
/** Controller gate preflight + cleanup round-trips against staging (each ~10–30 s), bounded. */
export const GATE_TRANSITION_SECONDS = 90;
/** The controller's lease poll interval (staging-fixture-controller-core acquireWithWait). */
export const GATE_POLL_SECONDS = 15;

export const DEVICE_PLACEHOLDER_FIELDS = Object.freeze({
  profileKey: "",
  flows: "",
  exclusiveFlows: "",
  exclusiveResources: "",
  sharedLeaseResources: "",
  flowTimeouts: "",
  estimatedSeconds: 0,
  gateWaitSeconds: 0,
  gatePeers: [],
  mainBudgetSeconds: 0,
  budgetSeconds: 0,
  leaseWindowSeconds: 0,
  timeoutMinutes: 10,
});

/**
 * The longest a device lane may legitimately hold its gate: each gated flow
 * run to its hang cap twice (one retry) plus the recover-cmd, plus the gate
 * transition. It is the window the gate's lease is planned for, and the
 * bound a peer lane's gate wait is built from.
 */
export function segmentHoldCapSeconds(platform, gatedFlows, timeoutOf) {
  return gatedFlows.length
    ? gatedFlows.reduce((s, f) => s + 2 * timeoutOf(f) + RECOVERY_COMMAND_SECONDS[platform], 0) + GATE_TRANSITION_SECONDS
    : 0;
}

export function deviceLanes(p, event, { baseline = loadBaseline() } = {}) {
  const matrix = deviceMatrix(p, event);
  if (!matrix.enabled) return { enabled: false, android: [], ios: [] };
  const drafts = [];
  for (const platform of ["android", "ios"]) {
    if (platform === "android" ? !p.runAndroid : !p.runIos) continue;
    const smoke = Object.keys(manifest({ suite: "smoke", platform }).flows).map((f) => f.replace(/\.yaml$/, ""));
    for (const device of matrix[platform]) {
      const profileKey = `${platform}-device:${device.label}`;
      const secondsOf = (f) => planSeconds(profileKey, f, baseline);
      const timeoutOf = (f) => flowTimeoutSeconds(platform, f, secondsOf);
      const { main, gated, gatedDomains } = splitDeviceSegment(smoke);
      drafts.push({
        platform,
        device,
        profileKey,
        smoke,
        secondsOf,
        timeoutOf,
        mainFlows: orderFlows(main, timeoutOf, secondsOf),
        gatedFlows: orderFlows(gated, timeoutOf, secondsOf),
        gatedDomains,
        overhead: overheadFor(profileKey, baseline),
      });
    }
  }
  const lanes = drafts.map((d) => {
    const peers = drafts.filter((o) => o !== d && o.gatedDomains.some((x) => d.gatedDomains.includes(x)));
    const gateWaitSeconds = d.gatedFlows.length
      ? peers.reduce((s, o) => s + segmentHoldCapSeconds(o.platform, o.gatedFlows, o.timeoutOf) + GATE_POLL_SECONDS, 0) + GATE_POLL_SECONDS
      : 0;
    const { platform, secondsOf, timeoutOf, mainFlows, gatedFlows } = d;
    const b = shardBudget({ platform, mainFlows, exclusiveFlows: gatedFlows, gateWaitSeconds, secondsOf, timeoutOf });
    const mainBudgetSeconds = gatedFlows.length
      ? shardBudget({ platform, mainFlows, secondsOf, timeoutOf }).budgetSeconds
      : b.budgetSeconds;
    const all = [...mainFlows, ...gatedFlows];
    const overshoot = overshootSeconds(platform, all, timeoutOf);
    // Leases are not renewed by time, only by re-acquisition, so each window
    // must end inside the TTL:
    //   preflight — the READER lease is taken before the device boots (the
    //               lease step precedes the runner) and must cover the
    //               measured setup and the main phase (its budget + the one
    //               overshoot) — every flow that reads under it;
    //   gate      — the gate takes the segment's writes EXCLUSIVELY and
    //               RE-ACQUIRES the lane's reader slots for the segment (a
    //               fresh expiry; a slot that lapsed during the wait is taken
    //               back only if no writer got in — otherwise the gate fails
    //               and the segment is NOT-EXECUTED, never run unguarded),
    //               bounded by its flows' caps (two attempts each + the
    //               recover-cmd) and the transition.
    // No flow runs during the gate wait, so no lease has to span it.
    const readerWindow = gatedFlows.length
      ? d.overhead.setupSeconds + mainBudgetSeconds + overshootSeconds(platform, mainFlows, timeoutOf)
      : d.overhead.setupSeconds + b.budgetSeconds + overshoot;
    const segmentWindow = segmentHoldCapSeconds(platform, gatedFlows, timeoutOf);
    const leaseWindowSeconds = Math.max(readerWindow, segmentWindow);
    if (leaseWindowSeconds > MAX_LEASE_WINDOW_SECONDS) {
      throw new Error(
        `${d.profileKey}: lease window ${leaseWindowSeconds} s exceeds ${MAX_LEASE_WINDOW_SECONDS} s (TTL ${LEASE_TTL_SECONDS} s − margin) — ` +
          `gate wait ${gateWaitSeconds} s for ${peers.length} peer lane(s); split the device lanes' domains, never stretch the TTL`,
      );
    }
    const domains = leaseDomainsForFlows(all);
    const overrides = all
      .filter((f) => timeoutOf(f) !== DEFAULT_PER_FLOW_TIMEOUT_SECONDS)
      .map((f) => `${f}=${timeoutOf(f)}`)
      .join(",");
    return {
      ...d.device,
      profileKey: d.profileKey,
      platform: d.platform,
      flows: all.map((f) => `${f}.yaml`).join(" "),
      exclusiveFlows: gatedFlows.map((f) => `${f}.yaml`).join(" "),
      exclusiveResources: d.gatedDomains.join(","),
      // The lane holds only READS at its preflight; its writes are taken at
      // the gate (never for the whole device window).
      sharedLeaseResources: domains.shared.join(","),
      flowTimeouts: overrides,
      estimatedSeconds: Math.round(b.plannedSeconds),
      gateWaitSeconds,
      gatePeers: peers.map((o) => o.profileKey),
      mainBudgetSeconds,
      budgetSeconds: b.budgetSeconds,
      leaseWindowSeconds,
      timeoutMinutes: Math.ceil(
        (d.overhead.setupSeconds + PREFLIGHT_LEASE_WAIT_SECONDS + b.budgetSeconds + overshoot + d.overhead.teardownSeconds + TIMEOUT_MARGIN_SECONDS) / 60,
      ),
    };
  });
  return {
    enabled: true,
    android: lanes.filter((l) => l.platform === "android").map(({ platform, ...rest }) => rest),
    ios: lanes.filter((l) => l.platform === "ios").map(({ platform, ...rest }) => rest),
  };
}

/**
 * RUN-LEASE ADOPTION CHAIN (P06 review).
 *
 * The run lease (e2e/fixtures/required-state.yaml leases.ttlMinutes) is the
 * seed manifest's validity window. The seeding converge stamps
 * lease.createdAt when it STARTS, before its own lease wait. Every consuming
 * job adopts the manifest at ENTRY and refuses an expired one
 * (scripts/e2e/adopt-fixture-manifest.mts). Nightly 34434510318 shows the
 * result: both iOS device lanes were refused and ran zero flows.
 *
 * The latest adoption is bounded by the job caps in front of it
 * (mobile-e2e.yml `needs:`):
 *
 *   seed-preflight ─┬─ android-build ── android-e2e (longest shard) ─┐
 *                   └─ ios-build ─────────────────────────────────── ┴─ ios-e2e (longest shard)
 *                                                    ── android-device-e2e / ios-device-e2e adopt
 *
 * Shard and device caps are DERIVED by this plan, so they grow with the
 * measured baseline. The plan therefore FAILS CLOSED when the latest adoption
 * plus the runner-queueing allowance no longer fits the TTL. The alternative
 * is a run whose device lanes would refuse an expired manifest hours later.
 * Unit tests pin PRE_ADOPTION_JOB_MINUTES to mobile-e2e.yml and
 * RUN_LEASE_TTL_MINUTES to required-state.yaml.
 */
export const RUN_LEASE_TTL_MINUTES = 600;
/**
 * Caps of the fixed-size jobs in front of an adoption (mobile-e2e.yml
 * timeout-minutes). seed-preflight counts WHOLE: the converge stamps
 * createdAt before its lease wait (up to 1800 s) and before its own work.
 */
export const PRE_ADOPTION_JOB_MINUTES = Object.freeze({ seedPreflight: 65, androidBuild: 50, iosBuild: 60 });
/** Runner queueing across the chain's job boundaries (macOS runners queue); the pre-P06 300-minute TTL kept 45 over its 255-minute chain. */
export const RUN_LEASE_QUEUE_MARGIN_MINUTES = 45;

/**
 * Worst-case minutes after lease.createdAt at which each seed-manifest
 * consumer adopts it, from the plan's own matrices (a job with no lanes
 * adopts nothing). Returns { adoptions, latest, queueMarginMinutes,
 * requiredMinutes }.
 */
export function manifestAdoptionChain({ androidShards = [], iosShards = [], androidDevices = [], iosDevices = [] } = {}) {
  const J = PRE_ADOPTION_JOB_MINUTES;
  const longest = (lanes) => Math.max(0, ...lanes.map((l) => Number(l.timeoutMinutes) || 0));
  const adoptions = [];
  // `end` = when the latest job so far can have ended; `path` = how.
  let end = J.seedPreflight;
  let path = `seed-preflight ${J.seedPreflight}`;
  if (androidShards.length > 0) {
    end += J.androidBuild;
    path += ` + android-build ${J.androidBuild}`;
    adoptions.push({ job: "android-e2e", atMinutes: end, path });
    end += longest(androidShards);
    path += ` + android-e2e ${longest(androidShards)}`;
  }
  if (iosShards.length > 0) {
    // ios-e2e needs ios-build AND the ios-turn gate, which on a shared
    // fixture family ends only when every android shard has. With a separate
    // iOS family the gate ends at once and iOS adopts earlier, so this is the
    // worst case either way.
    const viaBuild = J.seedPreflight + J.iosBuild;
    if (viaBuild > end) {
      end = viaBuild;
      path = `seed-preflight ${J.seedPreflight} + ios-build ${J.iosBuild}`;
    }
    adoptions.push({ job: "ios-e2e", atMinutes: end, path });
    end += longest(iosShards);
    path += ` + ios-e2e ${longest(iosShards)}`;
  }
  // Both device jobs need every shard lane of the run (mobile-e2e.yml).
  if (androidDevices.length > 0) adoptions.push({ job: "android-device-e2e", atMinutes: end, path });
  if (iosDevices.length > 0) adoptions.push({ job: "ios-device-e2e", atMinutes: end, path });
  const latest = adoptions.reduce((a, b) => (a === null || b.atMinutes > a.atMinutes ? b : a), null);
  return {
    adoptions,
    latest,
    queueMarginMinutes: RUN_LEASE_QUEUE_MARGIN_MINUTES,
    requiredMinutes: (latest?.atMinutes ?? 0) + RUN_LEASE_QUEUE_MARGIN_MINUTES,
  };
}

/** FAIL CLOSED: the run lease must outlast the latest adoption plus queueing. */
export function assertRunLeaseCoversAdoptions(chain, ttlMinutes = RUN_LEASE_TTL_MINUTES) {
  if (chain.requiredMinutes > ttlMinutes) {
    const l = chain.latest;
    throw new Error(
      `run lease ${ttlMinutes} min (required-state.yaml leases.ttlMinutes) does not cover the latest manifest adoption: ` +
        `${l.job} adopts at up to ${l.atMinutes} min (${l.path}) + ${chain.queueMarginMinutes} min runner queueing = ` +
        `${chain.requiredMinutes} min. A lane handed an expired manifest runs zero flows (nightly 34434510318): ` +
        "shorten the chain (more shards, per-run identities) or raise leases.ttlMinutes together with RUN_LEASE_TTL_MINUTES",
    );
  }
  return chain;
}

/**
 * The EXECUTED TEST PLAN record (P06 "test-plan digest"; e2e-test-plan.mjs):
 * everything this module decided for the run — the release it plans for,
 * event/suite/platform, include/exclude tags, the shard matrices and the
 * device-lane plans exactly as the jobs receive them, and the smoke
 * selections — plus the digests of the two inputs those numbers are derived
 * from: the MEASURED timing baseline (the committed file's bytes) and the
 * journey-group / mutation-domain declarations. Its digest
 * (`testPlanDigest`) is the plan job's `plan_digest` output; every
 * certification manifest embeds the record and is refused by the P01
 * validator when the two disagree or the lane's certified flows are not the
 * plan's.
 */
export function testPlanRecord({
  releaseSha = null,
  event = "",
  p,
  androidShards = [],
  iosShards = [],
  devices = { enabled: false, android: [], ios: [] },
  timingBaselineSha256 = sha256Hex(readFileSync(BASELINE_PATH)),
  journeyGroupsSha256 = sha256Hex(canonicalJson(JOURNEY_GROUPS)),
}) {
  return {
    schema: TEST_PLAN_SCHEMA,
    releaseSha: releaseSha ? String(releaseSha).toLowerCase() : null,
    event,
    suite: p.suite,
    platform: p.platform,
    runAndroid: p.runAndroid,
    runIos: p.runIos,
    tags: { android: p.runAndroid ? p.androidTags : null, ios: p.runIos ? p.iosTags : null },
    shards: { android: androidShards, ios: iosShards },
    deviceMatrix: { enabled: Boolean(devices.enabled), android: devices.android ?? [], ios: devices.ios ?? [] },
    ...(p.selection ? { selection: p.selection } : {}),
    smokeFlows: {
      android: p.runAndroid ? Object.keys(manifest({ suite: "smoke", platform: "android" }).flows) : [],
      ios: p.runIos ? Object.keys(manifest({ suite: "smoke", platform: "ios" }).flows) : [],
    },
    timingBaselineSha256,
    journeyGroupsSha256,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const releaseSha = arg("release-sha") ?? "";
  if (releaseSha && !/^[0-9a-f]{40}$/i.test(releaseSha)) {
    console.error(`::error title=e2e-plan::--release-sha '${releaseSha}' is not a full 40-hex commit SHA.`);
    process.exit(1);
  }
  const event = arg("event") ?? process.env.GITHUB_EVENT_NAME ?? "";
  const familyMode = process.env.FIXTURE_FAMILY_MODE || "shared";
  if (familyMode !== "shared" && familyMode !== "split") {
    console.error("::error title=Unknown fixture family mode::MOBILE_E2E_FIXTURE_FAMILIES / fixture_families must be shared or split (got a different value).");
    process.exit(1);
  }
  const p = plan({
    event,
    inputSuite: arg("suite") ?? "",
    inputPlatform: arg("platform") ?? "",
    changedFiles: arg("changed-files")
      ? readFileSync(arg("changed-files"), "utf8").split(/\r?\n/).filter(Boolean)
      : [],
  });
  const zero = zeroFlowPlatforms(p);
  if (zero.length > 0) {
    for (const platform of zero) {
      console.error(
        `::error title=Suite resolves to zero flows::suite=${p.suite} on ${platform} selects no Maestro flow — a plan that runs nothing must never report green. Check the tag taxonomy (scripts/e2e-plan.mjs) and the flows' tags.`,
      );
    }
    process.exit(1);
  }
  const counts = flowCounts(p);
  // KEY=VALUE lines, appended to $GITHUB_OUTPUT by the workflow step.
  const shardOptions = p.selection ? { maxShards: PR_MAX_SHARDS } : {};
  const androidShards = p.runAndroid ? shardMatrix(p, "android", shardOptions) : [];
  const devices = deviceLanes(p, event);
  const ios = iosShardPlan(p, process.env.IOS_MAX_CONCURRENT_RUNNERS, familyMode === "split" ? devices.ios.length : 0);
  const iosShards = ios.shards;
  if (p.selection) p.selection.shardCounts.ios = iosShards.length;
  // The seed manifest must still be valid when the LAST lane adopts it.
  const chain = manifestAdoptionChain({ androidShards, iosShards, androidDevices: devices.android, iosDevices: devices.ios });
  try {
    assertRunLeaseCoversAdoptions(chain);
  } catch (err) {
    console.error(`::error title=Run lease shorter than the adoption chain::${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
  if (chain.latest) {
    console.error(
      `Run-lease adoption chain: ${chain.adoptions.map((a) => `${a.job} ≤ ${a.atMinutes} min`).join(", ")}; ` +
        `latest + ${chain.queueMarginMinutes} min queueing = ${chain.requiredMinutes} min ≤ run lease ${RUN_LEASE_TTL_MINUTES} min.`,
    );
  }
  const out = [
    `suite=${p.suite}`,
    `android_tags=${p.androidTags}`,
    `ios_tags=${p.iosTags}`,
    `run_android=${p.runAndroid}`,
    `run_ios=${p.runIos}`,
    `android_flows=${counts.android ?? 0}`,
    `ios_flows=${counts.ios ?? 0}`,
    `android_selected_flows=${p.runAndroid ? (p.selectedFlows?.android ?? Object.keys(manifest({ suite: p.suite, platform: "android" }).flows)).join(" ") : ""}`,
    `ios_selected_flows=${p.runIos ? (p.selectedFlows?.ios ?? Object.keys(manifest({ suite: p.suite, platform: "ios" }).flows)).join(" ") : ""}`,
    // fromJSON() inputs for the shard/device matrices. NEVER empty arrays:
    // a matrix over [] fails the job at parse time, so disabled platforms
    // get a placeholder the job's `if:` gate keeps from running.
    `android_shards=${JSON.stringify(androidShards.length ? androidShards : [PLACEHOLDER_SHARD])}`,
    `ios_shards=${JSON.stringify(iosShards.length ? iosShards : [PLACEHOLDER_SHARD])}`,
    `android_shard_count=${androidShards.length}`,
    `ios_shard_count=${iosShards.length}`,
    `ios_max_parallel=${ios.maxParallel}`,
    `ios_devices_wait_for_shards=${ios.devicesWaitForShards}`,
    `device_matrix=${devices.enabled}`,
    `android_devices=${JSON.stringify(devices.android.length ? devices.android : [{ profile: "", apiLevel: 0, label: "none", a11y: false, ...DEVICE_PLACEHOLDER_FIELDS }])}`,
    `ios_devices=${JSON.stringify(devices.ios.length ? devices.ios : [{ device: "", label: "none", a11y: false, ...DEVICE_PLACEHOLDER_FIELDS }])}`,
    // The device-matrix lanes run the SMOKE selection on every secondary
    // device — same manifest source as everything else, so the device lane
    // and the fixture preflight can never drift apart.
    `android_smoke_flows=${Object.keys(manifest({ suite: "smoke", platform: "android" }).flows).join(" ")}`,
    `ios_smoke_flows=${Object.keys(manifest({ suite: "smoke", platform: "ios" }).flows).join(" ")}`,
  ];
  if (p.selection) {
    out.push(
      `android_dropped_flows=${JSON.stringify(p.selection.droppedFlows.android)}`,
      `ios_dropped_flows=${JSON.stringify(p.selection.droppedFlows.ios)}`,
    );
  }
  // The executed-plan record and its digest (P06): the record travels as the
  // plan job's artifact, the digest as its output; the certification
  // manifests bind to both.
  const record = testPlanRecord({
    releaseSha: releaseSha || null,
    event,
    p,
    androidShards,
    iosShards,
    devices,
  });
  const recordOut = arg("record-out");
  if (recordOut) writeFileSync(recordOut, `${JSON.stringify(record, null, 2)}\n`);
  out.push(`plan_digest=${testPlanDigest(record)}`);
  console.log(out.join("\n"));
  if (p.selection && process.env.GITHUB_STEP_SUMMARY) {
    const lines = ["## Pull-request Mobile E2E flow selection", ""];
    if (p.selection.fallback) {
      lines.push(
        `Unlocalized mobile changes (${p.selection.unlocalizableFiles.join(", ")}) selected the smoke baseline.`,
        "",
      );
    }
    for (const platform of ["android", "ios"]) {
      if (!p[`run${platform === "android" ? "Android" : "Ios"}`]) continue;
      lines.push(`### ${platform} (${p.selection.flows[platform].length} flows, ${p.selection.shardCounts[platform]} shards)`);
      for (const item of p.selection.flows[platform]) {
        lines.push(
          `- \`${item.flow}\` — specificity ${item.specificityScore ?? "n/a"} (group ${item.groupSpecificityScore ?? "n/a"}); ${item.reasons.join("; ")}`,
        );
      }
      if (p.selection.droppedFlows[platform].length) {
        lines.push("", `Dropped to respect the ${PR_MAX_SHARDS}-shard cap:`);
        for (const item of p.selection.droppedFlows[platform]) {
          lines.push(
            `- \`${item.flow}\` — ${item.priority}, specificity ${item.specificityScore ?? "n/a"} (group ${item.groupSpecificityScore ?? "n/a"}): ${item.reason}`,
          );
        }
      }
      lines.push("");
    }
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`, { flag: "a" });
  }
}
