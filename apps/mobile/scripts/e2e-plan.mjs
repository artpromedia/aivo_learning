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
import { manifest } from "./maestro-fixture-manifest.mjs";
import { packShards } from "./e2e-journey-groups.mjs";

/** Exactly what the unsigned iOS simulator lane cannot honestly run. */
export const IOS_EXCLUDED_TAGS = ["android", "android-only", "universal-link", "real-device", "clerk-live-network"];

/**
 * Features that are NOT in the first store release (packages/mobile-store-contract
 * MOBILE_RELEASE_PROFILES). Their flows exercise surfaces the shipping binary
 * deliberately does not expose — AIVO Focus has no nav entry, is not navigable
 * and sells no store product there — so running them against a release build
 * asserts on screens that cannot open.
 *
 * EXCLUDED, NOT DELETED: the flows stay in the tree and run against the
 * `production-focus-future` profile, matching how the feature itself is
 * preserved. Deleting them would mean rewriting the coverage when Focus ships.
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

/** One --exclude-tags flag per platform: Maestro takes a single comma list,
 *  so the post-v1 / device-owner tags MERGE into each list rather than adding
 *  a second flag (a second flag silently overrides the first). */
const ANDROID_EXCLUDE_ARG = `--exclude-tags ${[...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS].join(",")}`;
const IOS_EXCLUDE_ARG = `--exclude-tags ${[...IOS_EXCLUDED_TAGS, ...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS].join(",")}`;

const SUITES = new Set(["full", "deeplink", "auth", "auth,deeplink", "smoke", "release-critical"]);

/**
 * The event matrix (directive Phase 7 + handoff §08.5 + mobile E2E delta
 * gap A + final delta gap D):
 *   pull_request  → android, deeplink subset (blocking, cheap — the PR lane
 *                   tests THIS PR's binary against CURRENT staging)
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
export function plan({ event, inputSuite = "", inputPlatform = "" } = {}) {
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
  if (!SUITES.has(suite)) throw new Error(`unknown suite: ${suite}`);
  if (!["both", "android", "ios"].includes(platform)) throw new Error(`unknown platform: ${platform}`);

  const androidTags =
    suite === "deeplink" ? `--include-tags deeplink ${ANDROID_EXCLUDE_ARG}`
    : suite === "auth" ? `--include-tags login,clerk ${ANDROID_EXCLUDE_ARG}`
    : suite === "auth,deeplink" ? `--include-tags login,clerk,deeplink ${ANDROID_EXCLUDE_ARG}`
    : suite === "smoke" ? `--include-tags smoke ${ANDROID_EXCLUDE_ARG}`
    : suite === "release-critical" ? `--include-tags release-critical ${ANDROID_EXCLUDE_ARG}`
    : ANDROID_EXCLUDE_ARG;
  const iosTags =
    suite === "deeplink" ? `--include-tags deeplink ${IOS_EXCLUDE_ARG}`
    : suite === "auth" ? `--include-tags login,clerk ${IOS_EXCLUDE_ARG}`
    : suite === "auth,deeplink" ? `--include-tags login,clerk,deeplink ${IOS_EXCLUDE_ARG}`
    : suite === "smoke" ? `--include-tags smoke ${IOS_EXCLUDE_ARG}`
    : suite === "release-critical" ? `--include-tags release-critical ${IOS_EXCLUDE_ARG}`
    : IOS_EXCLUDE_ARG;

  return {
    suite,
    platform,
    runAndroid: platform !== "ios",
    runIos: platform !== "android",
    androidTags,
    iosTags,
  };
}

/**
 * Flow counts for the plan's enabled platforms, derived from the SAME
 * manifest the seed preflight validates fixtures with — the plan and the
 * fixture requirements cannot drift apart.
 */
export function flowCounts(p) {
  const counts = {};
  if (p.runAndroid) counts.android = Object.keys(manifest({ suite: p.suite, platform: "android" }).flows).length;
  if (p.runIos) counts.ios = Object.keys(manifest({ suite: p.suite, platform: "ios" }).flows).length;
  return counts;
}

/** Zero-flow guard (#4): the names of enabled platforms that select nothing. */
export function zeroFlowPlatforms(p) {
  return Object.entries(flowCounts(p))
    .filter(([, n]) => n === 0)
    .map(([name]) => name);
}

/**
 * Shard planning (Prompt 4 WS3). Flow time per shard targets ~35 minutes so
 * a shard job (boot ~4 m + flows + evidence) sits far inside its cap even
 * when failing assertions burn their full wait timeouts (the 2026-08-25
 * amplification — see docs/mobile-app/25-e2e-incident-2026-08-25.md).
 * Caps: Android emulators are cheap (3); iOS runs on macOS runners (2).
 */
export const TARGET_SHARD_SECONDS = 2100;
export const MAX_SHARDS = { android: 3, ios: 2 };

/**
 * Deterministic shard matrix for one platform of a plan:
 * [{ id, flows: "a.yaml b.yaml …", estimatedSeconds }, …]. Flow selection
 * comes from the SAME manifest as the fixture preflight; packing never
 * splits a journey group or a fixture-mutation domain (e2e-journey-groups).
 */
export function shardMatrix(p, platform) {
  const names = Object.keys(manifest({ suite: p.suite, platform }).flows).map((f) =>
    f.replace(/\.yaml$/, ""),
  );
  if (names.length === 0) return [];
  const estimated = names.length * 150; // refined inside packShards per flow
  const want = Math.max(1, Math.min(MAX_SHARDS[platform], Math.ceil(estimated / TARGET_SHARD_SECONDS)));
  return packShards(names, want).map((s) => ({
    id: s.id,
    flows: s.flows.map((f) => `${f}.yaml`).join(" "),
    estimatedSeconds: s.estimatedSeconds,
  }));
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

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const p = plan({
    event: arg("event") ?? process.env.GITHUB_EVENT_NAME ?? "",
    inputSuite: arg("suite") ?? "",
    inputPlatform: arg("platform") ?? "",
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
  const androidShards = p.runAndroid ? shardMatrix(p, "android") : [];
  const iosShards = p.runIos ? shardMatrix(p, "ios") : [];
  const devices = deviceMatrix(p, arg("event") ?? process.env.GITHUB_EVENT_NAME ?? "");
  const out = [
    `suite=${p.suite}`,
    `android_tags=${p.androidTags}`,
    `ios_tags=${p.iosTags}`,
    `run_android=${p.runAndroid}`,
    `run_ios=${p.runIos}`,
    `android_flows=${counts.android ?? 0}`,
    `ios_flows=${counts.ios ?? 0}`,
    // fromJSON() inputs for the shard/device matrices. NEVER empty arrays:
    // a matrix over [] fails the job at parse time, so disabled platforms
    // get a placeholder the job's `if:` gate keeps from running.
    `android_shards=${JSON.stringify(androidShards.length ? androidShards : [{ id: 1, flows: "", estimatedSeconds: 0 }])}`,
    `ios_shards=${JSON.stringify(iosShards.length ? iosShards : [{ id: 1, flows: "", estimatedSeconds: 0 }])}`,
    `android_shard_count=${androidShards.length}`,
    `ios_shard_count=${iosShards.length}`,
    `device_matrix=${devices.enabled}`,
    `android_devices=${JSON.stringify(devices.android.length ? devices.android : [{ profile: "", apiLevel: 0, label: "none", a11y: false }])}`,
    `ios_devices=${JSON.stringify(devices.ios.length ? devices.ios : [{ device: "", label: "none", a11y: false }])}`,
    // The device-matrix lanes run the SMOKE selection on every secondary
    // device — same manifest source as everything else, so the device lane
    // and the fixture preflight can never drift apart.
    `android_smoke_flows=${Object.keys(manifest({ suite: "smoke", platform: "android" }).flows).join(" ")}`,
    `ios_smoke_flows=${Object.keys(manifest({ suite: "smoke", platform: "ios" }).flows).join(" ")}`,
  ];
  console.log(out.join("\n"));
}
