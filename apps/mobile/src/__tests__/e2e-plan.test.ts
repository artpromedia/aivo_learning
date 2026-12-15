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
  plan, flowCounts, zeroFlowPlatforms, IOS_EXCLUDED_TAGS, POST_V1_EXCLUDED_TAGS, FLAG_GATED_TAGS, UNSCHEDULED_TAGS,
  DEVICE_OWNER_EXCLUDED_TAGS, shardMatrix, MAX_SHARDS, PR_MAX_SHARDS, TARGET_SHARD_BUDGET_SECONDS, DEFAULT_PER_FLOW_TIMEOUT_SECONDS,
  PREFLIGHT_LEASE_WAIT_SECONDS, RECOVERY_COMMAND_SECONDS, IOS_RECOVERY_TIMEOUT_SECONDS, GATE_SKEW_SECONDS, IOS_READER_QUEUE_SECONDS, LEASE_TTL_SECONDS,
  MAX_LEASE_WINDOW_SECONDS, PLACEHOLDER_SHARD, deviceLanes, DEVICE_PLACEHOLDER_FIELDS, GATE_TRANSITION_SECONDS,
  GATE_POLL_SECONDS, RUN_LEASE_TTL_MINUTES, PRE_ADOPTION_JOB_MINUTES, RUN_LEASE_QUEUE_MARGIN_MINUTES,
  manifestAdoptionChain, assertRunLeaseCoversAdoptions, testPlanRecord,
} from "../../scripts/e2e-plan.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { TEST_PLAN_SCHEMA, laneFlows, sha256Hex, testPlanDigest } from "../../scripts/e2e-test-plan.mjs";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { COMPOSED_FLOW_BOUNDS, loadBaseline, overheadFor, planBasis, planSeconds } from "../../scripts/e2e-timing-baseline.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { buildUnits, writesOf, LOCALE_DOMAIN, leaseDomainsForFlows, preflightAliasesForFlows } from "../../scripts/e2e-journey-groups.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import {
  flowTestIdReferencesIn,
  selectorsIn,
  selectorMatchesId,
  testIdsIn,
} from "../../scripts/e2e-impacted-flows.mjs";
import { spawnSync } from "node:child_process";

/** Every first-release selection drops post-v1, flag-gated and device-owner
 *  flows on BOTH platforms — the shipping emulator/simulator lanes cannot run
 *  surfaces the binary hides (post-v1), flag-dark features, or a device-owner
 *  AIVO Pad's Lock Task Mode (aivo-pad). */
const POST_V1_ARM = `--exclude-tags ${[...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS, ...UNSCHEDULED_TAGS].join(",")}`;
const MOBILE_ROOT = fileURLToPath(new URL("../../", import.meta.url));

function yamlFilesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return yamlFilesUnder(path);
    return /\.ya?ml$/i.test(entry.name) ? [path] : [];
  });
}

function flowsCallingHelper(helperPath) {
  const flowsDir = join(MOBILE_ROOT, ".maestro", "flows");
  const allFiles = [
    ...yamlFilesUnder(flowsDir),
    ...yamlFilesUnder(join(MOBILE_ROOT, ".maestro", "helpers")),
  ];
  const graph = new Map(
    allFiles.map((path) => [
      path,
      [...readFileSync(path, "utf8").matchAll(/^\s*file:\s*["']?([^"'#\s]+\.ya?ml)["']?/gm)]
        .map(([, target]) => resolve(dirname(path), target)),
    ]),
  );
  const reaches = (from, target, seen = new Set()) => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (graph.get(from) ?? []).some((next) => reaches(next, target, seen));
  };
  return yamlFilesUnder(flowsDir)
    .filter((flow) => reaches(flow, helperPath))
    .map((flow) => flow.split(/[\\/]/).at(-1));
}

function flowsDirectlyMatchingSource(sourcePath) {
  const sourceIds = testIdsIn(readFileSync(join(MOBILE_ROOT, sourcePath), "utf8"));
  return yamlFilesUnder(join(MOBILE_ROOT, ".maestro", "flows"))
    .filter((path) => flowTestIdReferencesIn(readFileSync(path, "utf8"))
      .some((selector) => sourceIds.some((id) => selectorMatchesId(selector, id))))
    .map((path) => path.split(/[\\/]/).at(-1));
}

function specificityScoreForSourceFlow(sourcePath, flowName, platform) {
  const sourceIds = testIdsIn(readFileSync(join(MOBILE_ROOT, sourcePath), "utf8"));
  const flowFiles = yamlFilesUnder(join(MOBILE_ROOT, ".maestro", "flows"));
  const flowPath = flowFiles.find((path) => path.split(/[\\/]/).at(-1) === flowName);
  assert.ok(flowPath, `flow file exists: ${flowName}`);
  const selectors = flowTestIdReferencesIn(readFileSync(flowPath, "utf8"));
  const eligible = new Set(Object.keys(manifest({ suite: "full", platform }).flows));
  const scores = sourceIds
    .filter((id) => selectors.some((selector) => selectorMatchesId(selector, id)))
    .map((id) => flowFiles.filter((path) => {
      const name = path.split(/[\\/]/).at(-1);
      return eligible.has(name) && flowTestIdReferencesIn(readFileSync(path, "utf8"))
        .some((selector) => selectorMatchesId(selector, id));
    }).length);
  return scores.length > 0 ? Math.min(...scores) : null;
}

test("persona acceptance schedules S8 on Android and S13 on both platforms", () => {
  const acceptance = plan({ event: "workflow_dispatch", inputSuite: "persona-acceptance" });
  assert.deepEqual(zeroFlowPlatforms(acceptance), []);
  for (const platform of ["android", "ios"]) {
    const planned = shardMatrix(acceptance, platform).flatMap((shard) => shard.flows.split(/\s+/)).sort();
    assert.deepEqual(planned, platform === "android"
      ? ["persona-s13-high-support.yaml", "persona-s8-reserve.yaml"]
      : ["persona-s13-high-support.yaml"]);
    assert.ok(!manifest({ suite: "full", platform }).flows["persona-s13-high-support.yaml"]);
  }
  const { required } = manifest({ suite: "persona-acceptance", platform: "android" });
  for (const name of ["MAESTRO_LEARNER_PIN_D1", "MAESTRO_S8_PROMPT_3", "MAESTRO_S13_TASK_ID"]) {
    assert.ok(required.includes(name), `missing fixture preflight for ${name}`);
  }
});

test("pull_request without eligible mobile changes → android-only PR smoke", () => {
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

test("docs-only and mobile-test-only PRs retain the Android smoke lane", () => {
  const p = plan({
    event: "pull_request",
    changedFiles: ["apps/mobile/.maestro/README.md", "apps/mobile/src/__tests__/screens/home.test.tsx"],
  });
  assert.equal(p.platform, "android");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, false);
  assert.deepEqual(
    new Set(p.selectedFlows.android),
    new Set(Object.keys(manifest({ suite: "smoke", platform: "android" }).flows)),
  );
  assert.deepEqual(p.selectedFlows.ios, []);
});

test("shared lesson API changes run the learner completion journey on both platforms", () => {
  for (const file of ["apps/web/src/lib/api/lesson-shell.ts", "apps/web/src/lib/api/profile-visibility.ts"]) {
    const p = plan({ event: "pull_request", changedFiles: [file] });
    assert.equal(p.platform, "both", file);
    for (const platform of ["android", "ios"] as const) {
      const smoke = Object.keys(manifest({ suite: "smoke", platform }).flows);
      assert.ok(p.selectedFlows[platform].includes("learner-lesson-complete.yaml"), platform);
      assert.deepEqual(new Set(p.selectedFlows[platform]), new Set(smoke), platform);
    }
  }
  const controls = plan({
    event: "pull_request",
    changedFiles: [
      "apps/web/src/lib/api/__tests__/lesson-shell-legacy-prepare.test.ts",
      "apps/web/src/lib/api/profile-visibility.test.ts",
      "apps/web/src/app/layout.tsx",
    ],
  });
  assert.equal(controls.platform, "android");
});

test("Login source changes select smoke and every directly matching source testID", () => {
  const p = plan({ event: "pull_request", changedFiles: ["apps/mobile/src/screens/Login.tsx"] });
  const directFlows = flowsDirectlyMatchingSource("src/screens/Login.tsx");
  assert.equal(p.platform, "both");
  for (const platform of ["android", "ios"] as const) {
    const eligible = new Set(Object.keys(manifest({ suite: "full", platform }).flows));
    // iOS: the lesson walk measured 1155 s on the simulator (run 43114038194),
    // so its unit no longer shares one of two shards with nine other flows.
    // Smoke is the lowest priority, so the planner drops it by name and keeps
    // every direct match; the post-deploy lane still runs it.
    const dropped = p.selection.droppedFlows[platform];
    assert.deepEqual(
      dropped.map((flow: { flow: string; priority: string }) => [flow.flow, flow.priority]),
      platform === "ios" ? [["learner-lesson-complete.yaml", "smoke"]] : [],
      `${platform}: only the smoke lesson may be dropped, and only on iOS`,
    );
    for (const flow of dropped) assert.match(flow.reason, /does not fit within 2 shards .*learner-work/);
    const droppedNames = new Set(dropped.map((flow: { flow: string }) => flow.flow));
    const expected = new Set(
      [
        ...Object.keys(manifest({ suite: "smoke", platform }).flows),
        ...directFlows.filter((flow) => eligible.has(flow)),
      ].filter((flow) => !droppedNames.has(flow)),
    );
    assert.deepEqual(new Set(p.selectedFlows[platform]), expected, `${platform}: only direct source IDs and smoke are selected`);
    for (const flow of directFlows) {
      if (!eligible.has(flow)) continue;
      const item = p.selection.flows[platform].find((entry) => entry.flow === flow);
      assert.ok(item, `${platform}: direct source-ID match ${flow}`);
      assert.equal(item.specificityScore, specificityScoreForSourceFlow("src/screens/Login.tsx", flow, platform));
    }
    assert.ok(shardsOf(p, platform).length <= PR_MAX_SHARDS);
    assert.equal(p.selection.shardCounts[platform], shardsOf(p, platform).length);
  }
});

test("template testID prefixes match regex selectors declared in the flow YAML", () => {
  const p = plan({ event: "pull_request", changedFiles: ["apps/mobile/App.tsx"] });
  for (const platform of ["android", "ios"] as const) {
    const match = p.selection.flows[platform].find((flow) => flow.flow === "login-teacher.yaml");
    assert.ok(match, `${platform}: shell-body selector is directly declared by login-teacher`);
    assert.ok(match.reasons.includes("testID prefix shell-body- in apps/mobile/App.tsx"));
  }
});

test("static expression testIDs and regex selectors remain recognizable", () => {
  const staticId = testIdsIn('<TextInput testID={"auth-email-input"} />')[0]!;
  const templateId = testIdsIn('<View testID={`shell-body-${role}`} />')[0]!;
  const regexSelector = selectorsIn('- assertVisible:\n    id: "shell-body-.*"')[0]!;
  assert.equal(selectorMatchesId("auth-email-input", staticId), true);
  assert.deepEqual(templateId, { value: "shell-body-", prefix: true });
  assert.equal(selectorMatchesId(regexSelector, templateId), true);
  assert.ok(flowTestIdReferencesIn('file: helper.yaml\n  with:\n    FIELD_ID: "onboarding-learner-name-input"')
    .includes("onboarding-learner-name-input"));
});

test("IepCreate source changes select smoke and iep-lifecycle on both platforms", () => {
  const p = plan({ event: "pull_request", changedFiles: ["apps/mobile/src/screens/IepCreate.tsx"] });
  assert.equal(p.platform, "both");
  assert.equal(p.runAndroid, true);
  assert.equal(p.runIos, true);
  for (const platform of ["android", "ios"] as const) {
    assert.ok(p.selectedFlows[platform].includes("iep-lifecycle.yaml"), `${platform} selects iep-lifecycle`);
    assert.ok(
      p.selection.flows[platform].find((flow) => flow.flow === "iep-lifecycle.yaml")?.reasons.some((reason) => reason.includes("iep-eligibility-primary")),
    );
    const sharded = shardsOf(p, platform).flatMap((shard) => list(shard.flows));
    assert.deepEqual([...sharded].sort(), [...p.selectedFlows[platform]].sort(), `${platform} shards all selected flows`);
    assert.deepEqual(
      new Set(p.selectedFlows[platform]),
      new Set([...Object.keys(manifest({ suite: "smoke", platform }).flows), "iep-lifecycle.yaml"]),
      `${platform}: only the direct IEP impact is added to smoke`,
    );
  }
  const record = testPlanRecord({ event: "pull_request", p });
  assert.deepEqual(record.selection, p.selection);
});

test("changed helper selects smoke callers, or its shortest eligible caller if none are smoke", () => {
  const p = plan({ event: "pull_request", changedFiles: ["apps/mobile/.maestro/helpers/type-verified.yaml"] });
  const callers = flowsCallingHelper(join(MOBILE_ROOT, ".maestro/helpers/type-verified.yaml"))
    .map((flow) => flow.replace(/\.yaml$/, ""));
  assert.ok(callers.length > 0, "type-verified helper has callers");
  const baseline = loadBaseline();
  for (const platform of ["android", "ios"] as const) {
    const eligible = new Set(Object.keys(manifest({ suite: "full", platform }).flows).map((flow) => flow.replace(/\.yaml$/, "")));
    const smoke = new Set(Object.keys(manifest({ suite: "smoke", platform }).flows));
    const smokeCallers = callers.filter((flow) => eligible.has(flow) && smoke.has(`${flow}.yaml`));
    const selectedCallers = smokeCallers.length
      ? smokeCallers
      : callers.filter((flow) => eligible.has(flow))
        .sort((a, b) => planSeconds(platform, a, baseline) - planSeconds(platform, b, baseline) || a.localeCompare(b))
        .slice(0, 1);
    const expected = new Set([...smoke, ...selectedCallers.map((flow) => `${flow}.yaml`)]);
    assert.deepEqual(new Set(p.selectedFlows[platform]), expected, `${platform}: only smoke callers (or one shortest caller) are selected`);
  }
});

test("changed flow YAML selects smoke and that flow on both platforms", () => {
  const p = plan({ event: "pull_request", changedFiles: ["apps/mobile/.maestro/flows/iep-lifecycle.yaml"] });
  assert.equal(p.runIos, true);
  for (const platform of ["android", "ios"] as const) {
    assert.deepEqual(
      new Set(p.selectedFlows[platform]),
      new Set([...Object.keys(manifest({ suite: "smoke", platform }).flows), "iep-lifecycle.yaml"]),
    );
  }
});

test("unlocalizable mobile changes select smoke only on both platforms", () => {
  const p = plan({ event: "pull_request", changedFiles: ["apps/mobile/package.json"] });
  assert.equal(p.platform, "both");
  assert.equal(p.selection.fallback, "smoke");
  for (const platform of ["android", "ios"] as const) {
    const expected = new Set(Object.keys(manifest({ suite: "smoke", platform }).flows));
    assert.deepEqual(new Set(p.selectedFlows[platform]), expected);
  }
});

test("PR overflow keeps priority order, caps each platform at two shards, and records dropped flows", () => {
  const flowFiles = yamlFilesUnder(join(MOBILE_ROOT, ".maestro", "flows"));
  const directFlows = flowsDirectlyMatchingSource("App.tsx");
  const directStems = new Set(directFlows.map((flow) => flow.replace(/\.yaml$/, "")));
  const allFlowStems = flowFiles.map((path) => path.split(/[\\/]/).at(-1)!.replace(/\.yaml$/, ""));
  const directUnitFlows = new Set(
    buildUnits(allFlowStems)
      .filter((unit) => unit.flows.some((flow) => directStems.has(flow)))
      .flatMap((unit) => unit.flows.map((flow) => `${flow}.yaml`)),
  );
  const changedFlows = flowFiles
    .map((path) => `apps/mobile/.maestro/flows/${path.split(/[\\/]/).at(-1)}`)
    .filter((path) => !directUnitFlows.has(path.split(/[\\/]/).at(-1)));
  const p = plan({
    event: "pull_request",
    changedFiles: [...changedFlows, "apps/mobile/App.tsx"],
  });
  const record = testPlanRecord({ event: "pull_request", p });
  assert.equal(p.platform, "both");
  const temporaryDirectory = mkdtempSync(join(tmpdir(), "e2e-plan-overflow-"));
  const changedFile = join(temporaryDirectory, "changed-files.txt");
  const recordFile = join(temporaryDirectory, "record.json");
  const summaryFile = join(temporaryDirectory, "summary.md");
  writeFileSync(changedFile, `${[...changedFlows, "apps/mobile/App.tsx"].join("\n")}\n`);
  const cli = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("../../scripts/e2e-plan.mjs", import.meta.url)),
      "--event",
      "pull_request",
      "--changed-files",
      changedFile,
      "--record-out",
      recordFile,
    ],
    { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: summaryFile } },
  );
  assert.equal(cli.status, 0, cli.stderr);
  const cliRecord = JSON.parse(readFileSync(recordFile, "utf8"));
  assert.deepEqual(cliRecord.selection.droppedFlows, p.selection.droppedFlows);
  const digestLine = cli.stdout.split("\n").find((line) => line.startsWith("plan_digest="));
  assert.ok(digestLine);
  assert.equal(digestLine.slice("plan_digest=".length), testPlanDigest(cliRecord));
  assert.match(cli.stdout, /android_dropped_flows=.*reason/);
  const summary = readFileSync(summaryFile, "utf8");
  assert.match(summary, /Dropped to respect the 2-shard cap/);
  assert.ok(summary.includes(p.selection.droppedFlows.android[0].flow));
  assert.ok(summary.includes(p.selection.droppedFlows.android[0].reason));
  assert.ok(summary.includes(`specificity ${p.selection.flows.android[0].specificityScore ?? "n/a"}`));

  for (const platform of ["android", "ios"] as const) {
    const shards = shardsOf(p, platform);
    assert.equal(shards.length, PR_MAX_SHARDS, `${platform}: selection uses the full capped shard budget`);
    assert.ok(p.selection.droppedFlows[platform].length > 0, `${platform}: overflow is recorded`);
    assert.ok(
      p.selection.flows[platform].some((flow) => flow.priority === "changed flow YAML"),
      `${platform}: changed flow YAMLs are retained ahead of lower tiers`,
    );
    assert.equal(p.selection.flows[platform][0]!.priority, "changed flow YAML", `${platform}: highest tier leads`);
    const directGroupScores = [
      ...p.selection.flows[platform],
      ...p.selection.droppedFlows[platform],
    ]
      .filter((flow) => flow.priority === "direct testID match")
      .map((flow) => flow.groupSpecificityScore);
    assert.deepEqual(directGroupScores, [...directGroupScores].sort((a, b) => a! - b!), `${platform}: direct groups rank by specificity`);
    assert.ok(p.selection.droppedFlows[platform].every((flow) => flow.reason.includes("2 shards")));
    assert.deepEqual(record.selection.droppedFlows[platform], p.selection.droppedFlows[platform]);
    assert.deepEqual(record.selection.flows[platform], p.selection.flows[platform]);
    const eligibleStems = Object.keys(manifest({ suite: "full", platform }).flows).map((flow) => flow.replace(/\.yaml$/, ""));
    const candidates = new Set([
      ...changedFlows.map((flow) => flow.split(/[\\/]/).at(-1)!.replace(/\.yaml$/, "")),
      ...directStems,
      ...Object.keys(manifest({ suite: "smoke", platform }).flows).map((flow) => flow.replace(/\.yaml$/, "")),
    ]);
    const selected = new Set(p.selectedFlows[platform].map((flow) => flow.replace(/\.yaml$/, "")));
    const dropped = new Set(p.selection.droppedFlows[platform].map((flow) => flow.flow.replace(/\.yaml$/, "")));
    for (const unit of buildUnits([...candidates].filter((flow) => eligibleStems.includes(flow)))) {
      assert.ok(
        !unit.flows.some((flow) => selected.has(flow)) || !unit.flows.some((flow) => dropped.has(flow)),
        `${platform}: journey/fixture unit is never split`,
      );
    }
  }
});

test("specific source IDs preserve both onboarding flows and IEP under the PR shard cap", () => {
  const p = plan({
    event: "pull_request",
    changedFiles: [
      "apps/mobile/src/screens/Login.tsx",
      "apps/mobile/src/screens/Onboarding.tsx",
      "apps/mobile/src/components/onboarding/SchoolStep.tsx",
      "apps/mobile/src/screens/IepCreate.tsx",
    ],
  });
  const required = [
    "onboarding-school-district-control.yaml",
    "onboarding-school-external-only.yaml",
    "iep-lifecycle.yaml",
  ];
  const selected = new Set(p.selectedFlows.ios);
  assert.equal(p.selection.shardCounts.ios, PR_MAX_SHARDS);
  for (const flow of required) assert.ok(selected.has(flow), `iOS keeps ${flow}`);

  const requiredScores = required.map((flow) => {
    const item = p.selection.flows.ios.find((entry) => entry.flow === flow);
    assert.ok(item);
    assert.ok(Number.isInteger(item.specificityScore));
    return item.specificityScore;
  });
  const directDrops = p.selection.droppedFlows.ios.filter((flow) => flow.priority === "direct testID match");
  assert.ok(directDrops.length > 0, "overflow drops some lower-specificity direct matches");
  assert.ok(
    directDrops.every((flow) => Number.isInteger(flow.specificityScore) && flow.specificityScore > Math.max(...requiredScores)),
    "every dropped direct match is less specific than the protected onboarding and IEP flows",
  );
  for (const flow of p.selection.droppedFlows.ios) {
    if (flow.specificityScore !== null) {
      assert.ok(flow.specificityScore > Math.max(...requiredScores), `${flow.flow} was matched only through widely shared IDs`);
    }
  }
});

test("explicit flow manifests preserve selection while applying platform exclusions", () => {
  const requested = ["android-back-navigation.yaml", "iep-lifecycle.yaml"];
  const android = manifest({ suite: "full", platform: "android", flowNames: requested });
  const ios = manifest({ suite: "full", platform: "ios", flowNames: requested });
  assert.deepEqual(Object.keys(android.flows), requested);
  assert.deepEqual(Object.keys(ios.flows), ["iep-lifecycle.yaml"]);
});

test("planner CLI reads changed-files and writes flow reasons to the step summary", () => {
  const dir = mkdtempSync(join(tmpdir(), "aivo-e2e-plan-"));
  const changedFile = join(dir, "changed-files.txt");
  const summary = join(dir, "summary.md");
  const script = fileURLToPath(new URL("../../scripts/e2e-plan.mjs", import.meta.url));
  writeFileSync(changedFile, "apps/mobile/src/screens/IepCreate.tsx\n");
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", script, "--event", "pull_request", "--changed-files", changedFile],
    { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: summary } },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /run_ios=true/);
  const summaryText = readFileSync(summary, "utf8");
  assert.match(summaryText, /Pull-request Mobile E2E flow selection/);
  assert.match(summaryText, /iep-lifecycle\.yaml.*testID/);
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
  assert.equal(p.selection, undefined);
  assert.equal(flowCounts(p).android, Object.keys(manifest({ suite: "release-critical", platform: "android" }).flows).length);
  assert.equal(flowCounts(p).ios, Object.keys(manifest({ suite: "release-critical", platform: "ios" }).flows).length);
  // The post-deploy lane must never silently fall into the full-suite
  // default reserved for unknown events.
  assert.deepEqual(plan({ event: "workflow_run" }), plan({ event: "push" }));
});

test("schedule → both platforms, full suite", () => {
  const p = plan({ event: "schedule" });
  assert.equal(p.suite, "full");
  assert.equal(p.androidTags, POST_V1_ARM);
  assert.equal(p.runAndroid && p.runIos, true);
  assert.equal(p.selection, undefined);
  assert.equal(flowCounts(p).android, Object.keys(manifest({ suite: "full", platform: "android" }).flows).length);
  assert.equal(flowCounts(p).ios, Object.keys(manifest({ suite: "full", platform: "ios" }).flows).length);
});

test("workflow_dispatch passes the operator's choice through (and defaults)", () => {
  const chosen = plan({ event: "workflow_dispatch", inputSuite: "deeplink", inputPlatform: "ios" });
  assert.equal(chosen.suite, "deeplink");
  assert.equal(chosen.runAndroid, false);
  assert.equal(chosen.runIos, true);
  assert.equal(chosen.selection, undefined);
  const dflt = plan({ event: "workflow_dispatch" });
  assert.equal(dflt.suite, "full");
  assert.equal(dflt.platform, "both");
  assert.equal(dflt.selection, undefined);
  assert.equal(flowCounts(dflt).android, Object.keys(manifest({ suite: "full", platform: "android" }).flows).length);
  assert.equal(flowCounts(dflt).ios, Object.keys(manifest({ suite: "full", platform: "ios" }).flows).length);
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
      [...IOS_EXCLUDED_TAGS, ...POST_V1_EXCLUDED_TAGS, ...FLAG_GATED_TAGS, ...DEVICE_OWNER_EXCLUDED_TAGS, ...UNSCHEDULED_TAGS],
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

test("unscheduled flows drop on BOTH platforms and from every suite until the lead gives them a lane", () => {
  assert.deepEqual(UNSCHEDULED_TAGS, ["unscheduled"]);
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    for (const tags of [p.androidTags, p.iosTags]) {
      if (!tags) continue;
      const excluded = /--exclude-tags (\S+)/.exec(tags)?.[1]?.split(",") ?? [];
      assert.ok(excluded.includes("unscheduled"), `${event}: unscheduled exclusion missing from "${tags}"`);
    }
  }
  // CC-1's homework-open-session-start variants and the RT-13 / RT-04 learner
  // flows (written, not run) are in the tree but in no planned selection on
  // either platform.
  for (const platform of ["android", "ios"] as const) {
    for (const suite of ["full", "deeplink", "smoke", "release-critical", "auth"]) {
      const flows = Object.keys(manifest({ suite, platform }).flows);
      for (const flow of [
        "homework-typed-entry-guided.yaml",
        "homework-photo-unavailable-typed-entry.yaml",
        "learner-quiz-take-submit.yaml",
        "learner-special-needs-feelings.yaml",
      ]) {
        assert.ok(!flows.includes(flow), `${platform}/${suite} must not schedule ${flow}`);
      }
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
  exclusiveSegmentBudgetSeconds?: number;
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
 * segment, (mainBudget − elapsed) ≥ its cap. The planned gate wait leaves
 * enough budget for the reserved iOS segment or the first segment flow
 * on Android. `inflateSeconds` is spent up front (the worst place for one
 * infrastructure retry).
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
      const reserved = s.exclusiveSegmentBudgetSeconds ?? cap;
      elapsed += Math.max(0, Math.min(s.gateWaitSeconds, s.budgetSeconds - elapsed - reserved));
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

// The teacher-curriculum flows run in whatever order orderFlows (guard slack)
// produces, on BOTH platforms, under one shared manifest. They are
// order-independent only because each reads its own adopted draft, per
// platform (curriculum.version_publishable) — never a pinned order.
test("teacher-curriculum: in the order the nightly plan runs them, on each platform, every flow opens a draft no earlier flow touched", () => {
  const curriculumEnv = (flow: string) => {
    const text = readFileSync(join(MOBILE_ROOT, ".maestro", "flows", flow), "utf8");
    return [...new Set([...text.matchAll(/\$\{(MAESTRO_CURRICULUM_[A-Z_]+)\}/g)].map((m) => m[1]))];
  };
  const platformsRunning: string[] = [];
  for (const platform of ["android", "ios"] as const) {
    const shards = shardsOf(scheduled, platform).filter((s) => list(s.flows).some((f) => f.startsWith("teacher-curriculum-")));
    assert.equal(shards.length, 1, `${platform}: the dedicated curriculum group keeps one shard`);
    const ordered = list(shards[0].flows).filter((f) => f.startsWith("teacher-curriculum-"));
    assert.ok(ordered.includes("teacher-curriculum-revision-publish.yaml"), `${platform} runs the publishing flow`);
    assert.ok(list(shards[0].preflightAliases).includes("curriculum.version_publishable"), `${platform}: the preflight proves the adopted drafts`);
    const seen = new Set<string>();
    for (const flow of ordered) {
      const names = curriculumEnv(flow);
      assert.equal(names.length, 1, `${flow} opens exactly one adopted draft`);
      assert.ok(!seen.has(names[0]), `${platform}: ${flow} would open a draft an earlier flow (${[...seen].join(", ")}) already consumed`);
      seen.add(names[0]);
    }
    platformsRunning.push(platform);
  }
  // Both platforms run the publishing flow: its draft must differ per
  // platform, which the bridge declares and manifest adoption enforces.
  assert.deepEqual(platformsRunning, ["android", "ios"]);
});

// C5: seven Android journeys are included in the full suite.
// C9: parent-curriculum-sources-plans joins the Android nightly (69); its
// verified-link entry keeps it off the iOS simulator lane.
test("the nightly keeps its coverage: 69 Android / 38 iOS flows, each in exactly one shard", () => {
  for (const [platform, expected] of [["android", 69], ["ios", 38]] as const) {
    const selectedFlows = Object.keys(manifest({ suite: "full", platform }).flows).sort();
    assert.equal(selectedFlows.length, expected, `${platform} full-suite selection drifted`);
    assert.ok(selectedFlows.includes("iep-lifecycle.yaml"), `${platform} full suite must include IEP lifecycle`);
    assert.equal(
      selectedFlows.includes("parent-curriculum-sources-plans.yaml"),
      platform === "android",
      `${platform}: the parent curriculum panels flow runs on the Android nightly only`,
    );
    const all = shardsOf(scheduled, platform).flatMap((s) => list(s.flows));
    assert.equal(new Set(all).size, all.length, `${platform}: a flow is scheduled twice`);
    assert.deepEqual([...all].sort(), selectedFlows, `${platform}: shards must cover the selection exactly`);
  }
});

test("IEP lifecycle timing is composed from measured flows until the flow itself is measured", () => {
  const composed = (platform: "android" | "ios") =>
    planSeconds(platform, "teacher-journey") + planSeconds(platform, "login-parent");
  assert.equal(planSeconds("android", "iep-lifecycle"), composed("android"));
  assert.equal(planBasis("android", "iep-lifecycle"), "composed-from-measured");
  // iOS shard 5 of run 43282471920 executed it (278 s): a measurement
  // replaces the bound, and the bound was an upper one.
  assert.equal(planBasis("ios", "iep-lifecycle"), "measured");
  assert.ok(planSeconds("ios", "iep-lifecycle") <= composed("ios"));
});

test("the iOS nightly no longer fits the old 2 × 3300 s plan — and the new plan stays within MAX_SHARDS", () => {
  const selectedFlows = Object.keys(manifest({ suite: "full", platform: "ios" }).flows);
  const measured = selectedFlows.reduce((s: number, f: string) => s + planSeconds("ios", f), 0);
  assert.ok(measured > 2 * 3300, `measured iOS suite ${measured}s must exceed the old two-shard capacity`);
  const shards = shardsOf(scheduled, "ios");
  assert.ok(shards.length > 2 && shards.length <= MAX_SHARDS.ios, `iOS shards: ${shards.length}`);
});

test("at planned durations every scheduled flow STARTS — even after one worst-placed hung infrastructure attempt", () => {
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    for (const platform of ["android", "ios"]) {
      if ((platform === "android" && !p.runAndroid) || (platform === "ios" && !p.runIos)) continue;
      for (const s of shardsOf(p, platform)) {
        const n = list(s.flows).length;
        assert.equal(simulateGuard(s, platform), n, `${event}/${platform} shard ${s.id}: flows would be budget-cut`);
        const mainFlows = list(s.flows).filter((f) => !list(s.exclusiveFlows).includes(f));
        const caps = timeoutsOf(s);
        const cap = (f: string) => caps.get(stem(f)) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
        const retry = RECOVERY_COMMAND_SECONDS[platform] + Math.max(0, ...mainFlows.map(cap));
        assert.equal(simulateGuard(s, platform, retry), n, `${event}/${platform} shard ${s.id}: one hung attempt would cut flows`);
      }
    }
  }
});

test("the scheduled full Android shard with messages-notification-destinations survives one default-cap hang", () => {
  const flow = "messages-notification-destinations.yaml";
  const shard = shardsOf(scheduled, "android").find((s) => list(s.flows).includes(flow));
  assert.ok(shard, `scheduled Android plan must include ${flow}`);
  assert.equal(
    simulateGuard(shard, "android", DEFAULT_PER_FLOW_TIMEOUT_SECONDS),
    list(shard.flows).length,
    "one hung attempt at the default cap must not budget-cut the remaining shard flows",
  );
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

test("shard plans are deterministic and use the main-phase target when capacity permits", () => {
  for (const [platform, maxShards] of [["android", MAX_SHARDS.android], ["ios", 6]] as const) {
    const shards: Shard[] = shardMatrix(scheduled, platform, { maxShards, allowOverTarget: false });
    assert.deepEqual(shards, shardMatrix(scheduled, platform, { maxShards, allowOverTarget: false }));
    for (const s of shards) {
      if (s.mainBudgetSeconds <= TARGET_SHARD_BUDGET_SECONDS[platform]) continue;
      const mainFlows = list(s.flows).filter((f) => !list(s.exclusiveFlows).includes(f));
      const units = buildUnits(mainFlows);
      assert.equal(units.length, 1, `${platform} shard ${s.id} is over target with ${units.length} splittable units`);
    }
  }
});

test("the iOS shard budget allows for late readers and still reserves the whole exclusive segment", () => {
  const gated = shardsOf(scheduled, "ios").find((s) => s.exclusiveFlows)!;
  const caps = timeoutsOf(gated);
  const segment = list(gated.exclusiveFlows).map(stem);
  const main = list(gated.flows).filter((flow) => !list(gated.exclusiveFlows).includes(flow)).map(stem);
  const plannedMain = main.reduce((seconds, flow) => seconds + planSeconds("ios", flow), 0);
  const segmentBudget = gated.exclusiveSegmentBudgetSeconds;
  assert.ok(segmentBudget);
  const admittedWait = gated.budgetSeconds - plannedMain - segmentBudget;
  assert.ok(admittedWait >= gated.gateWaitSeconds + IOS_READER_QUEUE_SECONDS - 59, "allow for separate minute rounding");
  let elapsed = 0;
  for (const flow of segment) {
    const cap = caps.get(flow) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
    assert.ok(elapsed + cap <= segmentBudget, `${flow} fits the reserved segment`);
    elapsed += planSeconds("ios", flow);
  }
});

test("the iOS gate leaves time for a full simulator recovery and its retried flow", () => {
  const iosJob = workflowJobs().get("ios-e2e")!.text;
  const workflowRecoveryTimeout = Number(/--recover-timeout-seconds (\d+)/.exec(iosJob)?.[1]);
  assert.equal(IOS_RECOVERY_TIMEOUT_SECONDS, workflowRecoveryTimeout);

  const gated = shardsOf(scheduled, "ios").find((s) => s.exclusiveFlows)!;
  const caps = timeoutsOf(gated);
  const capOf = (name: string) => caps.get(name) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
  const segment = list(gated.exclusiveFlows).map(stem);
  const retryReserve = workflowRecoveryTimeout + Math.max(...segment.map(capOf));
  let elapsed = 0;
  let guard = 0;
  for (const flow of segment) {
    guard = Math.max(guard, elapsed + capOf(flow));
    elapsed += planSeconds("ios", flow);
  }
  const plannedNeed = Math.max(guard, elapsed) + retryReserve;
  assert.equal(gated.exclusiveSegmentBudgetSeconds, Math.ceil(plannedNeed / 60) * 60);

  const leaseHold = segment.reduce((seconds, flow) => seconds + 2 * capOf(flow) + workflowRecoveryTimeout, 0);
  assert.ok(gated.leaseWindowSeconds >= leaseHold);
  const { setupSeconds, teardownSeconds } = overheadFor("ios");
  const longestCap = Math.max(...list(gated.flows).map(stem).map(capOf));
  assert.ok(gated.timeoutMinutes * 60 >= setupSeconds + PREFLIGHT_LEASE_WAIT_SECONDS + gated.budgetSeconds + workflowRecoveryTimeout + longestCap + teardownSeconds);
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

test("a not-yet-measured flow plans ONLY as a declared composition of measured flows (P04), and its own measurement wins", () => {
  const baseline = loadBaseline();
  const flow = "learner-lesson-complete-recovery";
  assert.equal(baseline.flows.android[flow], undefined, "the recovery flow has no device measurement yet");
  assert.deepEqual(COMPOSED_FLOW_BOUNDS[flow].of, ["learner-lesson-complete", "offline-resume"]);
  assert.equal(
    planSeconds("android", flow),
    planSeconds("android", "learner-lesson-complete") + planSeconds("android", "offline-resume"),
  );
  assert.equal(planBasis("android", flow), "composed-from-measured");
  // Every scheduled Android shard carrying it caps it at ≥ 1.25 × that bound.
  const shard = shardsOf(scheduled, "android").find((s) => list(s.flows).includes(`${flow}.yaml`));
  assert.ok(shard, "the nightly schedules the recovery flow");
  assert.ok((timeoutsOf(shard!).get(flow) ?? 0) >= Math.ceil(planSeconds("android", flow) * 1.25));
  // Fail-closed: a component without a measurement still refuses to plan.
  const missing = JSON.parse(JSON.stringify(baseline));
  delete missing.flows.android["offline-resume"];
  assert.throws(() => planSeconds("android", flow, missing), /no timing baseline for offline-resume on android/);
  // The flow's own samples replace the bound the moment a run records them.
  const measured = JSON.parse(JSON.stringify(baseline));
  measured.flows.android[flow] = { planSeconds: 700, maxObservedSeconds: 630, basis: "measured", samples: [] };
  assert.equal(planSeconds("android", flow, measured), 700);
  assert.equal(planBasis("android", flow, measured), "measured");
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

// ─────────────────────────────────────────────────────────────────────────────
// Device-matrix lanes (P06 review). The smoke lanes wrote learner alpha's
// progress (learner-lesson-complete) and read the tenant entitlements its
// tutor cards render from with NO lease, while the iOS shard that holds those
// domains exclusively ran beside them (35815707186: android-device-e2e
// 05:02–05:40, ios-e2e 05:02–06:16). Now every device write is gated and no
// device lane overlaps a shard lane.
// ─────────────────────────────────────────────────────────────────────────────

type DeviceLane = Shard & { label: string; profileKey: string; gatePeers: string[] };
const lanesOf = (p: unknown, event: string): DeviceLane[] => {
  const d = deviceLanes(p, event);
  return [...d.android, ...d.ios];
};
const nightlyLanes = lanesOf(scheduled, "schedule");

test("device lanes are planned only for the full scheduled/dispatched lanes, all four of them", () => {
  assert.deepEqual(nightlyLanes.map((l) => l.profileKey).sort(), [
    "android-device:small-phone-api30",
    "android-device:tablet-api36",
    "ios-device:ipad",
    "ios-device:small-iphone",
  ]);
  for (const event of ["pull_request", "push", "workflow_run"]) {
    assert.equal(deviceLanes(plan({ event }), event).enabled, false, `${event}: no device matrix`);
  }
  const androidOnly = plan({ event: "workflow_dispatch", inputSuite: "full", inputPlatform: "android" });
  const d = deviceLanes(androidOnly, "workflow_dispatch");
  assert.equal(d.ios.length, 0, "a platform that does not run contributes no lane (and no gate peer)");
  for (const l of d.android) assert.ok(l.gatePeers.every((p: string) => p.startsWith("android-device:")));
});

test("every device-lane WRITE runs behind the gate, which takes exactly the domains those flows write", () => {
  for (const l of nightlyLanes) {
    const platform = l.profileKey.split("-")[0];
    const smoke = Object.keys(manifest({ suite: "smoke", platform }).flows).sort();
    assert.deepEqual([...list(l.flows)].sort(), smoke, `${l.label}: every smoke flow exactly once`);
    const gated = list(l.exclusiveFlows).map(stem);
    const main = list(l.flows).map(stem).filter((f) => !gated.includes(f));
    for (const f of main) assert.deepEqual(writesOf(f), [], `${l.label}: main-phase ${f} would write unleased`);
    const written = [...new Set(gated.flatMap((f) => writesOf(f) as string[]))].sort();
    assert.deepEqual(list(l.exclusiveResources), written, `${l.label}: the gate must take every gated write`);
    // No smoke flow engages a lock, so no device lane takes learner.alpha.focus (FC-7).
    assert.deepEqual(written, ["learner.alpha.progress", "tenant.entitlements"]);
    assert.deepEqual(list(l.flows).slice(-gated.length).map(stem), gated, `${l.label}: the gated segment is trailing`);
    assert.deepEqual(list(l.sharedLeaseResources), [LOCALE_DOMAIN], `${l.label}: readers hold the account language`);
    assert.ok(l.mainBudgetSeconds < l.budgetSeconds);
  }
});

test("no planned shard or device lane requests learner.alpha.focus: its one lock flow is in no lane (FC-7)", () => {
  const FOCUS = "learner.alpha.focus";
  let rows = 0;
  let learnerWorkRows = 0;
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    const lanes: Array<Partial<Shard> & { flows: string }> = [
      ...(p.runAndroid ? shardsOf(p, "android") : []),
      ...(p.runIos ? shardsOf(p, "ios") : []),
      ...lanesOf(p, event),
    ];
    for (const lane of lanes) {
      rows++;
      const flows = list(lane.flows).map(stem);
      assert.ok(!flows.includes("learner-lesson-lock"), `${event}: the lock flow needs an enrolled Pad`);
      if (flows.includes("learner-lesson-complete")) learnerWorkRows++;
      // The three lists mobile-e2e.yml hands to the lease steps (--lease-resources, --lease-shared-resources, the gate).
      for (const field of ["leaseResources", "sharedLeaseResources", "exclusiveResources"] as const) {
        assert.ok(!list(lane[field] ?? "").includes(FOCUS), `${event}: a lane requests ${FOCUS} (${field}) with no Focus flow selected`);
      }
      for (const f of flows) assert.ok(!(writesOf(f) as string[]).includes(FOCUS), `${event}: ${f} claims to write ${FOCUS}`);
    }
  }
  assert.ok(rows > 0 && learnerWorkRows > 0, "the lanes that carry learner alpha's lesson walk were planned");
  // Selected, the lock flow brings the lease with it.
  assert.ok((leaseDomainsForFlows(["learner-lesson-lock"]).exclusive as string[]).includes(FOCUS));
});

test("a device lane's gate wait outlasts every peer lane's LONGEST LEGITIMATE segment hold (each peer holds once, to its caps)", () => {
  const byKey = new Map(nightlyLanes.map((l) => [l.profileKey, l]));
  for (const l of nightlyLanes) {
    assert.deepEqual([...l.gatePeers].sort(), nightlyLanes.filter((o) => o !== l).map((o) => o.profileKey).sort(), `${l.label}: all device lanes share learner alpha`);
    const measured = l.gatePeers.reduce((s: number, key: string) => {
      const peer = byKey.get(key)!;
      const hold = list(peer.exclusiveFlows).reduce((h: number, f: string) => h + planSeconds(key, stem(f)), 0) + GATE_TRANSITION_SECONDS;
      return s + hold + GATE_POLL_SECONDS;
    }, 0);
    // A peer may hold the gate for its whole planned gate lease: every gated
    // flow to its hang cap, twice (the runner's one retry), plus the
    // recover-cmd and the transition. Derived from the peer's own caps.
    const capped = l.gatePeers.reduce((s: number, key: string) => {
      const peer = byKey.get(key)!;
      const platform = key.split("-")[0];
      const caps = timeoutsOf(peer);
      const cap = (f: string) => caps.get(stem(f)) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
      const hold = list(peer.exclusiveFlows).reduce((h: number, f: string) => h + 2 * cap(f) + RECOVERY_COMMAND_SECONDS[platform], 0) + GATE_TRANSITION_SECONDS;
      return s + hold + GATE_POLL_SECONDS;
    }, 0);
    assert.ok(capped > measured, `${l.label}: the capped bound must exceed the measured holds`);
    assert.ok(l.gateWaitSeconds > capped, `${l.label}: gate wait ${l.gateWaitSeconds}s does not outlast peers' capped holds ${capped}s`);
    // Exact-release 43492141321 (tablet-api36): 2735 s expired 12 s before the holder released.
    assert.ok(l.gateWaitSeconds > 2735 + 12, `${l.label}: gate wait ${l.gateWaitSeconds}s is no longer than the wait that expired`);
  }
});

test("device lanes: every flow STARTS at planned durations (and after one worst-placed hung infrastructure attempt); timeouts and lease windows hold", () => {
  for (const l of nightlyLanes) {
    const platform = l.profileKey.split("-")[0];
    const n = list(l.flows).length;
    assert.equal(simulateGuard(l, l.profileKey), n, `${l.label}: flows would be budget-cut`);
    const mainFlows = list(l.flows).filter((f) => !list(l.exclusiveFlows).includes(f));
    const caps = timeoutsOf(l);
    const cap = (f: string) => caps.get(stem(f)) ?? DEFAULT_PER_FLOW_TIMEOUT_SECONDS;
    const retry = RECOVERY_COMMAND_SECONDS[platform] + Math.max(...mainFlows.map(cap));
    assert.equal(simulateGuard(l, l.profileKey, retry), n, `${l.label}: one hung attempt would cut flows`);

    const { setupSeconds, teardownSeconds } = overheadFor(l.profileKey);
    const maxCap = Math.max(...list(l.flows).map(cap));
    const need = setupSeconds + PREFLIGHT_LEASE_WAIT_SECONDS + l.budgetSeconds + RECOVERY_COMMAND_SECONDS[platform] + maxCap + teardownSeconds;
    assert.ok(l.timeoutMinutes * 60 >= need, `${l.label}: ${l.timeoutMinutes}m < ${need}s`);
    assert.ok(l.timeoutMinutes <= 360, `${l.label}: beyond the hosted-runner job cap`);

    // Reader lease (taken before the device boots) spans setup + the main
    // phase; the gate re-acquires it and takes the writes for the segment.
    const mainMaxCap = Math.max(...mainFlows.map(cap));
    assert.ok(setupSeconds + l.mainBudgetSeconds + RECOVERY_COMMAND_SECONDS[platform] + mainMaxCap <= MAX_LEASE_WINDOW_SECONDS, `${l.label}: reader lease could expire under a main-phase flow`);
    const segment = list(l.exclusiveFlows).reduce((s, f) => s + 2 * cap(f) + RECOVERY_COMMAND_SECONDS[platform], 0) + GATE_TRANSITION_SECONDS;
    assert.ok(segment <= MAX_LEASE_WINDOW_SECONDS, `${l.label}: the gate's lease could expire under the segment`);
    assert.ok(l.leaseWindowSeconds <= MAX_LEASE_WINDOW_SECONDS);
  }
});

test("device-lane planning FAILS CLOSED on a smoke flow with no device measurement", () => {
  const missing = JSON.parse(JSON.stringify(loadBaseline()));
  delete missing.flows["ios-device:ipad"]["learner-lesson-complete"];
  assert.throws(() => deviceLanes(scheduled, "schedule", { baseline: missing }), /no timing baseline for learner-lesson-complete on ios-device:ipad/);
});

test("the disabled device-matrix placeholder carries every plan field the device jobs read", () => {
  const real = nightlyLanes[0] as unknown as Record<string, unknown>;
  const planKeys = Object.keys(real).filter((k) => !["profile", "apiLevel", "label", "a11y", "device"].includes(k)).sort();
  assert.deepEqual(Object.keys(DEVICE_PLACEHOLDER_FIELDS).sort(), planKeys);
});

/** mobile-e2e.yml `needs:` per job (inline list, block list or scalar). */
function workflowJobs(): Map<string, { needs: string[]; text: string }> {
  const wf = readFileSync(new URL("../../../../.github/workflows/mobile-e2e.yml", import.meta.url), "utf8");
  const body = wf.slice(wf.indexOf("\njobs:\n"));
  const heads = [...body.matchAll(/^ {2}([a-z0-9-]+):\s*$/gm)];
  const jobs = new Map<string, { needs: string[]; text: string }>();
  heads.forEach((h, i) => {
    const text = body.slice(h.index, i + 1 < heads.length ? heads[i + 1].index : undefined);
    const inline = /^ {4}needs:\s*\[([^\]]*)\]/m.exec(text);
    const block = /^ {4}needs:\s*\n((?: {6}- .*\n)+)/m.exec(text);
    const scalar = /^ {4}needs:\s*([a-z0-9-]+)\s*$/m.exec(text);
    const needs = inline
      ? inline[1].split(",").map((x) => x.trim()).filter(Boolean)
      : block
        ? [...block[1].matchAll(/- ([a-z0-9-]+)/g)].map((m) => m[1])
        : scalar
          ? [scalar[1]]
          : [];
    jobs.set(h[1], { needs, text });
  });
  return jobs;
}
function ancestorsOf(jobs: Map<string, { needs: string[] }>, job: string): Set<string> {
  const out = new Set<string>();
  const stack = [...(jobs.get(job)?.needs ?? [])];
  while (stack.length) {
    const j = stack.pop()!;
    if (out.has(j)) continue;
    out.add(j);
    stack.push(...(jobs.get(j)?.needs ?? []));
  }
  return out;
}

test("PR changed-file planning wires selected flows through iOS build, shard, certification, and verdict jobs", () => {
  const jobs = workflowJobs();
  const planJob = jobs.get("plan")!.text;
  assert.match(planJob, /fetch-depth:\s*0/);
  assert.match(planJob, /git diff --name-only "\$BASE_SHA\.\.\.\$HEAD_SHA"/);
  assert.match(planJob, /--changed-files "\$CHANGED_FILES"/);
  assert.match(planJob, /android_selected_flows:/);
  assert.match(planJob, /ios_selected_flows:/);
  const preflight = jobs.get("seed-preflight")!.text;
  assert.match(preflight, /maestro-fixture-manifest\.mjs .*--flows "\$selected_flows"/);
  assert.match(preflight, /e2e-fixture-aliases\.mts .*--android-flows "\$ANDROID_SELECTED_FLOWS"/);
  for (const [name, platform] of [["android-e2e", "android"], ["ios-e2e", "ios"]] as const) {
    const text = jobs.get(name)!.text;
    assert.match(text, new RegExp(`SELECTED_FLOWS: \\$\\{\\{ needs\\.plan\\.outputs\\.${platform}_selected_flows \\}\\}`));
    assert.match(text, /adopt-fixture-manifest\.mts[\s\S]*?--flows "\$SELECTED_FLOWS"/);
  }

  for (const name of ["ios-build", "ios-e2e", "ios-e2e-cert"]) {
    const text = jobs.get(name)!.text;
    const condition = /^    if: >-\n([\s\S]*?)(?=^    runs-on:)/m.exec(text)?.[1] ?? "";
    assert.ok(condition.length > 0, `${name} has a condition`);
    assert.doesNotMatch(condition, /github\.event_name\s*!=\s*'pull_request'/, `${name} follows run_ios for PRs`);
  }
  assert.match(jobs.get("seed-preflight")!.text, /echo "run_android=false"/, "fork Android override is preserved");
  assert.match(jobs.get("seed-preflight")!.text, /echo "run_ios=false"/, "fork iOS override is preserved");
  const verdict = jobs.get("mobile-e2e-verdict")!.text;
  const verdictSteps = verdict.split(/(?=^\s{6}- name:)/m)
    .filter((step) => /Compute the honest terminal status|Verify certification/.test(step));
  assert.equal(verdictSteps.length, 2);
  for (const step of verdictSteps) {
    assert.match(step, /PLANNED_ANDROID: \$\{\{ needs\.plan\.outputs\.run_android \}\}/);
    assert.match(step, /PLANNED_IOS: \$\{\{ needs\.plan\.outputs\.run_ios \}\}/);
    assert.match(
      step,
      /IS_FORK_PR: \$\{\{ github\.event_name == 'pull_request' && github\.event\.pull_request\.head\.repo\.full_name != github\.repository \}\}/,
    );
    assert.match(step, /Planning metadata comes from the SECRETLESS plan job \(gap B\)/);
    assert.match(
      step,
      /if \[ "\$IS_FORK_PR" = "true" \]; then[\s\S]*?android_planned=false[\s\S]*?ios_planned=false[\s\S]*?fi/,
      "only fork PRs explicitly override planned lanes",
    );
    assert.doesNotMatch(step, /needs\.seed-preflight\.outputs\.run_ios|EVENT: \$\{\{ github\.event_name \}\}/);
  }
  assert.doesNotMatch(verdict, /\[\s*"\$EVENT"\s*=\s*"pull_request"\s*\]\s*&&\s*ios_planned=false/);
});

test("fixture owner validation uses the attempt output through env, not shell interpolation", () => {
  const jobs = workflowJobs();
  assert.match(jobs.get("seed-preflight")!.text, /fixture_attempt: \$\{\{ github\.run_attempt \}\}/);
  for (const job of ["android-e2e", "android-device-e2e", "ios-e2e", "ios-device-e2e"]) {
    const details = jobs.get(job)!;
    assert.ok(details.needs.includes("seed-preflight"), `${job}: fixture attempt output is available`);
    assert.match(
      details.text,
      /FIXTURE_ATTEMPT: \$\{\{ needs\.seed-preflight\.outputs\.fixture_attempt \|\| github\.run_attempt \}\}/,
      `${job}: fixture attempt is passed via step env`,
    );
    const ownerLines = details.text.split("\n").filter((line) => line.includes("--expect-owner"));
    assert.equal(ownerLines.length, 1, `${job}: one manifest owner is verified`);
    assert.ok(
      ownerLines[0]!.includes('--expect-owner "${GITHUB_REPOSITORY}/${GITHUB_RUN_ID}/${FIXTURE_ATTEMPT}"'),
      `${job}: shell reads owner fields from environment`,
    );
    assert.doesNotMatch(ownerLines[0]!, /\$\{\{/, `${job}: owner line has no GitHub context interpolation`);
  }
});

test("no job that writes a leased domain runs beside a job that holds it: shard lanes and device lanes are ordered", () => {
  const jobs = workflowJobs();
  const SHARD_JOBS = ["android-e2e", "ios-e2e"];
  const DEVICE_JOBS = ["android-device-e2e", "ios-device-e2e"];
  for (const j of [...SHARD_JOBS, ...DEVICE_JOBS]) assert.ok(jobs.has(j), `job ${j} parsed`);
  // Lanes that sign in as ONE fixture family must take turns: the shard
  // lanes of both platforms hold the same learner-work/billing domains
  // exclusively, and every device lane writes learner.alpha.progress. `needs:`
  // is static, so the order is carried by two gate jobs. A lane job runs only
  // after its gate SUCCEEDED, and a gate ends only when the phases before it
  // are over — unless the plan put the lanes behind it on families of their
  // own, which share no leased domain with anyone.
  const GATES: Record<string, { lanes: string[]; families: string; waitFor: string; needs: string[] }> = {
    "ios-turn": { lanes: ["ios-e2e"], families: "${{ needs.plan.outputs.ios_family }}", waitFor: "android", needs: ["plan", "seed-preflight"] },
    "device-turn": {
      lanes: DEVICE_JOBS,
      families: "${{ needs.plan.outputs.ios_devices_wait_for_shards == 'true' && 'shared' || format('{0} {1}', needs.plan.outputs.android_device_family, needs.plan.outputs.ios_device_family) }}",
      waitFor: "${{ needs.plan.outputs.ios_devices_wait_for_shards == 'true' && 'ios' || 'android ios' }}",
      needs: ["plan", "seed-preflight", "ios-turn"],
    },
  };
  for (const [gate, { lanes, families, waitFor, needs }] of Object.entries(GATES)) {
    const text = jobs.get(gate)!.text;
    for (const lane of lanes) {
      const job = jobs.get(lane)!;
      assert.ok(job.needs.includes(gate), `${lane} must wait for the ${gate} gate`);
      assert.ok(job.text.includes(`needs.${gate}.result == 'success'`), `a ${gate} that did not establish the turn must skip ${lane}`);
      for (const shard of SHARD_JOBS) {
        if (shard !== lane) assert.ok(!job.needs.includes(shard), `the gate, not a static need, orders ${lane} against ${shard}`);
      }
    }
    assert.match(text, /run: node scripts\/ci\/wait-for-platform-turn\.mjs/);
    assert.ok(text.includes(`LANE_FAMILIES: ${families}\n`), `${gate} decides from the plan's families of exactly the lanes behind it`);
    assert.ok(text.includes(`WAIT_FOR: ${waitFor}\n`), `${gate} waits for ${waitFor}`);
    assert.match(text, /RUN_ANDROID: \$\{\{ needs\.seed-preflight\.outputs\.run_android \}\}/);
    assert.match(text, /RUN_IOS: \$\{\{ needs\.seed-preflight\.outputs\.run_ios \}\}/);
    assert.match(text, /ANDROID_SHARDS: \$\{\{ needs\.plan\.outputs\.android_shards \}\}/, `${gate} waits for exactly the shards the plan scheduled`);
    assert.match(text, /IOS_SHARDS: \$\{\{ needs\.plan\.outputs\.ios_shards \}\}/);
    assert.match(text, /actions: read/, `${gate} reads this run's jobs`);
    assert.doesNotMatch(text, /continue-on-error/, `${gate} fails closed`);
    assert.doesNotMatch(text, /secrets\./, `${gate} receives no secret`);
    assert.match(text, /runs-on: ubuntu-latest/, "the wait is never spent on a macOS runner");
    // The script's own limit ends inside the job's, so a timeout is the
    // script's error (lanes skipped), never a cancelled job.
    const cap = Number(/timeout-minutes: (\d+)/.exec(text)![1]);
    const limit = Number(/MAX_WAIT_MINUTES: "(\d+)"/.exec(text)![1]);
    assert.ok(limit + 5 <= cap && cap <= 360, `${gate}: script limit ${limit} must end inside the job cap ${cap}, inside GitHub's 360`);
    assert.deepEqual(jobs.get(gate)!.needs, needs);
  }
  const deviceWait = Number(/MAX_WAIT_MINUTES: "(\d+)"/.exec(jobs.get("device-turn")!.text)![1]);
  const iosPhase = PRE_ADOPTION_JOB_MINUTES.iosBuild + Math.max(...shardsOf(scheduled, "ios").map((s) => s.timeoutMinutes));
  assert.ok(deviceWait >= iosPhase, `device-turn has ${deviceWait} min to wait for up to ${iosPhase} min of iOS work`);
  // The iOS shards are one of the phases the device gate waits for, and the
  // iOS gate is how that phase reports it will never run.
  assert.ok(!jobs.get("ios-e2e")!.needs.includes("android-e2e"));

  // A family is named only by the plan, only in the split mode, and only for
  // a lane group that has something to overlap with.
  const plan = jobs.get("plan")!;
  for (const output of ["android_family", "ios_family", "android_device_family", "ios_device_family", "separate_families"]) {
    assert.ok(plan.text.includes(`${output}: \${{ steps.families.outputs.${output} }}`), `the plan publishes ${output}`);
  }
  assert.ok(plan.text.includes("FIXTURE_FAMILY_MODE: ${{ inputs.fixture_families != '' && inputs.fixture_families != 'default' && inputs.fixture_families || vars.MOBILE_E2E_FIXTURE_FAMILIES || 'shared' }}"));
  assert.match(plan.text, /shared\|split\) ;;\s*\n\s*\*\) echo "::error title=Unknown fixture family mode::[^\n]*exit 1 ;;/, "an unknown mode is an error, never a silent overlap");
  assert.match(plan.text, /- name: Decide the fixture families for this run[\s\S]*?\n\s+EVENT: \$\{\{ github\.event_name \}\}\n/, "the decision reads the event");
  const decide = /- name: Decide the fixture families for this run[\s\S]*?run: \|\n([\s\S]*?)\n\n/.exec(plan.text)![1];
  const runDecide = (env: Record<string, string>) => {
    const out = join(mkdtempSync(join(tmpdir(), "families-")), "github-output");
    writeFileSync(out, "");
    const r = spawnSync("bash", ["-c", decide], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: "/dev/null", ...env } });
    return { r, outputs: readFileSync(out, "utf8") };
  };
  const decideFamilies = (env: Record<string, string>) => {
    const { r, outputs } = runDecide(env);
    if (r.status !== 0) return { error: r.stdout };
    return Object.fromEntries(outputs.trim().split("\n").map((line) => line.split("=")));
  };
  // Every event but a pull request decides exactly as before this rule: the
  // Android shards stay on the family a deployment already has.
  const NON_PR_EVENTS = ["schedule", "workflow_dispatch", "workflow_run"];
  for (const event of NON_PR_EVENTS) {
    const families = (mode: string, android: string, ios: string, devices: string) =>
      decideFamilies({ EVENT: event, FIXTURE_FAMILY_MODE: mode, RUN_ANDROID: android, RUN_IOS: ios, DEVICE_MATRIX: devices });
    const SHARED_ALL = { android_family: "shared", ios_family: "shared", android_device_family: "shared", ios_device_family: "shared", separate_families: "false" };
    assert.deepEqual(families("shared", "true", "true", "true"), SHARED_ALL);
    assert.deepEqual(families("split", "true", "true", "true"), { android_family: "shared", ios_family: "ios", android_device_family: "android-dev", ios_device_family: "ios-dev", separate_families: "true" });
    assert.deepEqual(families("split", "true", "true", "false"), { android_family: "shared", ios_family: "ios", android_device_family: "none", ios_device_family: "none", separate_families: "true" });
    // One platform alone: its shards keep the family they always used; its device lanes still get their own.
    assert.deepEqual(families("split", "false", "true", "true"), { android_family: "shared", ios_family: "shared", android_device_family: "none", ios_device_family: "ios-dev", separate_families: "true" });
    assert.deepEqual(families("split", "true", "false", "true"), { android_family: "shared", ios_family: "shared", android_device_family: "android-dev", ios_device_family: "none", separate_families: "true" });
    assert.deepEqual(families("split", "true", "false", "false"), { android_family: "shared", ios_family: "shared", android_device_family: "none", ios_device_family: "none", separate_families: "false" });
    assert.deepEqual(families("shared", "true", "true", "false"), { android_family: "shared", ios_family: "shared", android_device_family: "none", ios_device_family: "none", separate_families: "false" });
    assert.match(families("parallel", "true", "true", "true").error, /Unknown fixture family mode/);
    // `pr` is the event's to choose, never the variable's or the input's.
    assert.match(families("pr", "true", "true", "true").error, /Unknown fixture family mode/, `${event}: pr cannot be configured`);
    assert.doesNotMatch(runDecide({ EVENT: event, FIXTURE_FAMILY_MODE: "shared", RUN_ANDROID: "true", RUN_IOS: "true", DEVICE_MATRIX: "true" }).r.stdout, /pr fixture family/);
  }
  // A lane of a separate family is that family everywhere: its accounts, its
  // lease key space and its manifest. Every lane job that can be on one
  // resolves it before any controller call, and no account chain skips it.
  // The Android shards are on one only on a pull request (`pr`).
  const FAMILY_LANES: Record<string, { output: string; platform: string }> = {
    "android-e2e": { output: "android_family", platform: "ANDROID" },
    "ios-e2e": { output: "ios_family", platform: "IOS" },
    "ios-device-e2e": { output: "ios_device_family", platform: "IOS" },
    "android-device-e2e": { output: "android_device_family", platform: "ANDROID" },
  };
  for (const [name, { output, platform }] of Object.entries(FAMILY_LANES)) {
    const text = jobs.get(name)!.text;
    const resolve = text.indexOf('run: node scripts/ci/fixture-family.mjs --family "$FAMILY" --mode export');
    assert.ok(resolve > 0, `${name} resolves its family`);
    const step = text.slice(text.lastIndexOf("      - name:", resolve), resolve);
    assert.ok(step.includes(`if: needs.plan.outputs.${output} != 'shared'`), `${name} resolves a family exactly when the plan names one`);
    assert.ok(step.includes(`FAMILY: \${{ needs.plan.outputs.${output} }}`), `${name} resolves the family the plan named for it`);
    assert.ok(resolve < text.indexOf("staging-fixture-controller.mts"), `${name} resolves the family before its first controller call`);
    assert.ok(resolve < text.indexOf("scripts/e2e/adopt-fixture-manifest.mts"), `${name} resolves the family before adopting a manifest`);
    let chains = 0;
    for (const m of text.matchAll(/secrets\.MAESTRO_(?:ANDROID_|IOS_)?(PARENT|CAREGIVER|TEACHER|THERAPIST)_(EMAIL|PASSWORD) \|\|/g)) {
      const lead = `env.FAMILY_${m[1]}_${m[2]} || secrets.MAESTRO_${platform}_${m[1]}_${m[2]} || secrets.MAESTRO_${m[1]}_${m[2]}`;
      const at = text.lastIndexOf("env.FAMILY_", m.index!);
      assert.ok(at >= 0 && text.slice(at).startsWith(lead), `${name}: an account chain does not lead with the family's ${m[1]}_${m[2]}`);
      chains += 1;
    }
    assert.ok(chains >= 10, `${name}: ${chains} account chains checked`);
    assert.ok(
      text.includes(`name: journey-fixture-manifest-\${{ needs.plan.outputs.${output} != 'shared' && format('{0}-', needs.plan.outputs.${output}) || '' }}\${{ github.run_id }}`),
      `${name} adopts its own family's manifest`,
    );
    assert.doesNotMatch(text, /name: journey-fixture-manifest-\$\{\{ github\.run_id \}\}/, `${name} never downloads the shared family's manifest unconditionally`);
  }
  assert.ok(
    jobs.get("ios-e2e-cert")!.text.includes("name: journey-fixture-manifest-${{ needs.plan.outputs.ios_family != 'shared' && format('{0}-', needs.plan.outputs.ios_family) || '' }}${{ github.run_id }}"),
    "the iOS certificate embeds the manifest its shards ran against",
  );
  // The build and the Android certificate never touch a family. The Android
  // shards are on the family a deployment already has on every event but a
  // pull request, and on `pr` there; they read no other lane group's family.
  for (const name of ["android-build", "android-e2e-cert"]) {
    assert.doesNotMatch(jobs.get(name)!.text, /FAMILY_|FIXTURE_FAMILY|fixture-family\.mjs|_family\b/, `${name} must not touch a separate family`);
  }
  assert.doesNotMatch(jobs.get("android-e2e")!.text, /\b(?:ios_family|android_device_family|ios_device_family|separate_families)\b/, "the Android shards read only their own family");
  // The certificate takes the unnamed family's manifest, so it must never read
  // one on a pull request, where the shards ran against the pr family's.
  assert.match(
    jobs.get("android-e2e-cert")!.text,
    /- name: Download the journey-fixture manifest \(fixture version evidence\)\n\s+if: github\.event_name != 'pull_request'\n/,
    "the Android certificate never embeds the unnamed family's manifest on a pull request",
  );
  // The Android shards' recipient on `pr` is derived from the pr parent: no
  // configured collaboration pair applies to a family of its own.
  const androidShard = jobs.get("android-e2e")!.text;
  const iosShard = jobs.get("ios-e2e")!.text;
  for (const key of ["MAESTRO_ANDROID_COLLAB", "MAESTRO_COLLAB", "E2E_STAGING_COLLAB"]) {
    for (const f of ["EMAIL", "PASSWORD"]) {
      assert.ok(androidShard.includes(`${key}_${f}: \${{ needs.plan.outputs.android_family == 'shared' && secrets.${key}_${f} || '' }}\n`), `android-e2e: ${key}_${f} applies only to the unnamed family`);
    }
  }
  for (const f of ["EMAIL", "PASSWORD"]) {
    assert.ok(
      iosShard.includes(`MAESTRO_IOS_COLLAB_${f}: \${{ (needs.plan.outputs.ios_family == 'shared' || needs.plan.outputs.ios_family == 'ios') && secrets.MAESTRO_IOS_COLLAB_${f} || '' }}\n`),
      `ios-e2e: MAESTRO_IOS_COLLAB_${f} applies only to the families that take secrets`,
    );
  }
  // On a pull request the seed job converges the pr family as its own: it
  // resolves the family before the recipient, the converge and every account
  // chain, and publishes the manifest under the family's name.
  const seedJob = jobs.get("seed-preflight")!.text;
  const seedResolve = seedJob.indexOf('run: node scripts/ci/fixture-family.mjs --family "$FAMILY" --mode export');
  assert.ok(seedResolve > 0, "seed-preflight resolves the run's family");
  const seedResolveStep = seedJob.slice(seedJob.lastIndexOf("      - name:", seedResolve), seedResolve);
  assert.match(
    seedResolveStep,
    /\n\s+if: >-\n\s+needs\.plan\.outputs\.android_family != 'shared' &&\n\s+\(github\.event_name != 'pull_request' \|\|\n\s+github\.event\.pull_request\.head\.repo\.full_name == github\.repository\)\n/,
    "seed-preflight resolves a family exactly when the plan names one, and never on a fork pull request",
  );
  assert.ok(seedResolveStep.includes("FAMILY: ${{ needs.plan.outputs.android_family }}"), "seed-preflight resolves the family the plan named for the run");
  assert.ok(seedResolve < seedJob.indexOf("staging-fixture-controller.mts"), "seed-preflight resolves the family before its first controller call");
  assert.ok(seedResolve < seedJob.indexOf("- name: Resolve the collaboration recipient (masked)"), "seed-preflight resolves the family before the recipient");
  // Every account chain from the family step to the separate-families section
  // (the recipient, the converge, the lease release, the health check) leads
  // with the family. Before the step only presence is detected; the separate
  // families are resolved by seed-fixture-families.mjs itself.
  const separateAt = seedJob.indexOf("Separate fixture families");
  assert.ok(separateAt > seedResolve, "the run's family is resolved before the separate-families section");
  const seedScope = seedJob.slice(seedResolve, separateAt);
  const recipientStart = seedScope.indexOf("- name: Resolve the collaboration recipient (masked)");
  const recipientEnd = seedScope.indexOf("      - name:", recipientStart + 1);
  assert.ok(recipientStart > 0 && recipientEnd > recipientStart, "the recipient step is inside the family's scope");
  let seedChains = 0;
  for (const m of seedScope.matchAll(/secrets\.(?:MAESTRO|E2E_STAGING)_(?:ANDROID_|IOS_)?(PARENT|CAREGIVER|TEACHER|THERAPIST)_(EMAIL|PASSWORD)\b/g)) {
    const line = seedScope.slice(seedScope.lastIndexOf("\n", m.index!) + 1, seedScope.indexOf("\n", m.index!));
    // The recipient step keeps the shared parent sources as lower-priority
    // derivation sources, behind the family's MAESTRO_ANDROID_PARENT_*.
    const inRecipient = m.index! > recipientStart && m.index! < recipientEnd;
    if (inRecipient && /^\s+(?:MAESTRO_PARENT|E2E_STAGING_PARENT)_(?:EMAIL|PASSWORD): \$\{\{ secrets\.\w+ \}\}$/.test(line)) continue;
    assert.match(line, new RegExp(`\\$\\{\\{ env\\.FAMILY_${m[1]}_${m[2]} \\|\\| `), `seed-preflight: an account chain does not lead with the family's ${m[1]}_${m[2]}: ${line.trim()}`);
    seedChains += 1;
  }
  assert.ok(seedChains >= 20, `seed-preflight: ${seedChains} account chains checked`);
  for (const key of ["MAESTRO_ANDROID_COLLAB", "MAESTRO_IOS_COLLAB", "MAESTRO_COLLAB", "E2E_STAGING_COLLAB"]) {
    for (const f of ["EMAIL", "PASSWORD"]) {
      assert.ok(seedJob.includes(`${key}_${f}: \${{ needs.plan.outputs.android_family == 'shared' && secrets.${key}_${f} || '' }}\n`), `seed-preflight: ${key}_${f} applies only to the unnamed family`);
    }
  }
  const seedRelease = seedJob.slice(seedJob.indexOf("- name: Release preflight leases (cancelled/failed converge)"));
  assert.ok(seedRelease.includes("RUN_FAMILY: ${{ needs.plan.outputs.android_family }}"), "the preflight lease release knows the run's family");
  const notResolved = seedRelease.indexOf('if [ "$RUN_FAMILY" != "shared" ] && [ "${FIXTURE_FAMILY:-}" != "$RUN_FAMILY" ]; then');
  assert.ok(notResolved > 0 && notResolved < seedRelease.indexOf("staging-fixture-controller.mts"), "the release never acts on the unnamed key space for a family it did not resolve");
  assert.ok(
    seedJob.includes("name: journey-fixture-manifest-${{ needs.plan.outputs.android_family != 'shared' && format('{0}-', needs.plan.outputs.android_family) || '' }}${{ github.run_id }}-${{ github.run_attempt }}"),
    "seed-preflight publishes its converge's manifest under the run's family",
  );
  assert.doesNotMatch(seedJob, /name: journey-fixture-manifest-\$\{\{ github\.run_id \}\}/, "seed-preflight never publishes the pr family's manifest under the unnamed family's name");
  // The seed job converges every family the plan named, through the tested
  // script, and publishes each family's manifest under its own name.
  const seed = jobs.get("seed-preflight")!.text;
  assert.match(seed, /if: >-\s*\n\s*needs\.plan\.outputs\.separate_families == 'true' &&[\s\S]*?run: node scripts\/ci\/seed-fixture-families\.mjs converge/);
  // The cleanup first stops what a cancelled converge left running: a
  // controller still waiting for a lease would take it after this step.
  assert.match(
    seed,
    /if: \(cancelled\(\) \|\| failure\(\)\) && needs\.plan\.outputs\.separate_families == 'true'[\s\S]*?run: \|\n(?: +#[^\n]*\n)* +if \[ -f scripts\/ci\/stop-lease-processes\.mjs \]; then\n +node scripts\/ci\/stop-lease-processes\.mjs \|\| true\n +fi\n +node scripts\/ci\/seed-fixture-families\.mjs cleanup\n/,
  );
  for (const [family, output] of [["ios", "ios_family"], ["android-dev", "android_device_family"], ["ios-dev", "ios_device_family"]]) {
    assert.ok(seed.includes(`needs.plan.outputs.${output} == '${family}'`), `the ${family} manifest is uploaded when the plan names the family`);
    assert.ok(seed.includes(`name: journey-fixture-manifest-${family}-\${{ github.run_id }}-\${{ github.run_attempt }}`));
    assert.ok(seed.includes(`path: \${{ runner.temp }}/fixture-family-${family}/`));
  }
  assert.doesNotMatch(seed.slice(seed.indexOf("Separate fixture families")), /GITHUB_ENV"/, "a separate family's credentials never reach GITHUB_ENV in the seed job");
  // The device lanes DO run beside each other — so each must lease its writes
  // through the plan's gate, its reader scope and its derived timeout.
  for (const d of DEVICE_JOBS) {
    const t = jobs.get(d)!.text;
    for (const needle of [
      "timeout-minutes: ${{ matrix.device.timeoutMinutes }}",
      "DEVICE_FLOWS: ${{ matrix.device.flows }}",
      "DEVICE_EXCLUSIVE_FLOWS: ${{ matrix.device.exclusiveFlows }}",
      "GATE_RESOURCES: ${{ matrix.device.exclusiveResources }}",
      "GATE_SHARED_RESOURCES: ${{ matrix.device.sharedLeaseResources }}",
      '--exclusive-flows "$DEVICE_EXCLUSIVE_FLOWS"',
      "--gate-cmd \"node ",
      "e2e-exclusive-gate.mjs",
      '--gate-wait-seconds "$DEVICE_GATE_WAIT_SECONDS"',
      '--main-budget-seconds "$DEVICE_MAIN_BUDGET_SECONDS"',
      "SHARED: ${{ matrix.device.sharedLeaseResources }}",
      "GATED: ${{ matrix.device.exclusiveResources }}",
      'SCOPE+=(--lease-resources "$GATED")',
    ]) {
      assert.ok(t.includes(needle), `${d}: missing ${needle}`);
    }
    assert.doesNotMatch(t, /--budget-seconds (2100|2400)\b/, `${d}: a fixed budget would ignore the plan`);
  }
});


test("a pull request puts every lane group on the pr fixture family in either mode, and says so once", () => {
  const plan = workflowJobs().get("plan")!;
  const decide = /- name: Decide the fixture families for this run[\s\S]*?run: \|\n([\s\S]*?)\n\n/.exec(plan.text)![1];
  const runDecide = (env: Record<string, string>) => {
    const out = join(mkdtempSync(join(tmpdir(), "families-")), "github-output");
    writeFileSync(out, "");
    const r = spawnSync("bash", ["-c", decide], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: "/dev/null", ...env } });
    return { r, outputs: readFileSync(out, "utf8") };
  };
  const decideFamilies = (env: Record<string, string>) => {
    const { r, outputs } = runDecide(env);
    if (r.status !== 0) return { error: r.stdout };
    return Object.fromEntries(outputs.trim().split("\n").map((line) => line.split("=")));
  };
  // A pull request puts every lane group on `pr`, in either mode and for any
  // set of lane groups, and says so in one plain log line.
  for (const mode of ["shared", "split"]) {
    for (const [android, ios, devices] of [["true", "true", "true"], ["true", "true", "false"], ["true", "false", "false"], ["false", "true", "true"], ["true", "false", "true"]]) {
      const { r, outputs } = runDecide({ EVENT: "pull_request", FIXTURE_FAMILY_MODE: mode, RUN_ANDROID: android, RUN_IOS: ios, DEVICE_MATRIX: devices });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const got = Object.fromEntries(outputs.trim().split("\n").map((line) => line.split("=")));
      assert.deepEqual(got, {
        android_family: "pr",
        ios_family: "pr",
        android_device_family: devices === "true" && android === "true" ? "pr" : "none",
        ios_device_family: devices === "true" && ios === "true" ? "pr" : "none",
        separate_families: "false",
      }, `pull_request, ${mode} mode, android=${android} ios=${ios} devices=${devices}`);
      const said = r.stdout.split("\n").filter((line) => line.includes("pr fixture family"));
      assert.equal(said.length, 1, "one line says the run is on the pr family");
      assert.ok(!said[0]!.startsWith("::"), "a plain log line, not an annotation");
    }
  }
  // An unknown mode is an error on a pull request too (the planner refuses it first).
  assert.match(decideFamilies({ EVENT: "pull_request", FIXTURE_FAMILY_MODE: "parallel", RUN_ANDROID: "true", RUN_IOS: "true", DEVICE_MATRIX: "false" }).error, /Unknown fixture family mode/);
});

// ─────────────────────────────────────────────────────────────────────────────
// RUN-LEASE ADOPTION CHAIN (P06 review). The seed manifest's validity window
// (required-state.yaml leases.ttlMinutes) must outlast the LAST job that
// adopts it at entry. P06 made both device jobs wait for every shard lane and
// derived the shard caps from measured timings, so the device lanes adopt at
// up to seed-preflight 65 + android-build 50 + android-e2e 176 + ios-e2e
// 213 = 504 min (+45 queueing = 549 ≤ 600). The android-e2e number moved
// when the entry-check group declared parent.billing and merged into the
// billing unit (run 39059475167: a shard without the subjects lease lost
// the [music] selection mid-run to a converging lane). The ios-e2e number
// moved from 193 when the iOS timing baseline was refreshed from run
// 43282471920 (the lesson walk's cap went from 1200 s to 1600 s), and the
// lease went from 540 to 600 with it.
// ─────────────────────────────────────────────────────────────────────────────

const SEED_MANIFEST_ADOPTERS = ["android-e2e", "ios-e2e", "android-device-e2e", "ios-device-e2e"];
type Adoption = { job: string; atMinutes: number; path: string };
const runLeaseTtlInYaml = (): number => {
  const yaml = readFileSync(new URL("../../../../e2e/fixtures/required-state.yaml", import.meta.url), "utf8");
  return Number(/^leases:[\s\S]*?^ {2}ttlMinutes: (\d+)/m.exec(yaml)?.[1]);
};
const jobTimeout = (jobs: Map<string, { text: string }>, job: string): number =>
  Number(/^ {4}timeout-minutes: (\d+)\s*$/m.exec(jobs.get(job)?.text ?? "")?.[1]);
const chainOf = (p: ReturnType<typeof plan>, event: string) => {
  const d = deviceLanes(p, event);
  return manifestAdoptionChain({
    androidShards: p.runAndroid ? shardsOf(p, "android") : [],
    iosShards: p.runIos ? shardsOf(p, "ios") : [],
    androidDevices: d.android,
    iosDevices: d.ios,
  });
};

test("the run lease outlasts the latest seed-manifest adoption of the nightly (pinned to required-state.yaml and mobile-e2e.yml)", () => {
  const ttl = runLeaseTtlInYaml();
  assert.equal(RUN_LEASE_TTL_MINUTES, ttl, "e2e-plan.mjs RUN_LEASE_TTL_MINUTES must equal required-state.yaml leases.ttlMinutes");
  const jobs = workflowJobs();
  const seed = jobTimeout(jobs, "seed-preflight");
  const androidBuild = jobTimeout(jobs, "android-build");
  const iosBuild = jobTimeout(jobs, "ios-build");
  assert.deepEqual(
    { seedPreflight: seed, androidBuild, iosBuild },
    { ...PRE_ADOPTION_JOB_MINUTES },
    "PRE_ADOPTION_JOB_MINUTES must equal the workflow's job caps",
  );
  // Independent arithmetic over the scheduled plan (not the planner's own
  // chain function): the device lanes adopt when the slowest iOS shard can
  // have ended, which starts when the slowest Android shard (or ios-build)
  // can have ended.
  const maxCap = (shards: Shard[]) => Math.max(...shards.map((s) => s.timeoutMinutes));
  const deviceAdoption =
    seed + Math.max(androidBuild + maxCap(shardsOf(scheduled, "android")), iosBuild) + maxCap(shardsOf(scheduled, "ios"));
  assert.ok(
    deviceAdoption + RUN_LEASE_QUEUE_MARGIN_MINUTES <= ttl,
    `device lanes adopt at up to ${deviceAdoption} min (+${RUN_LEASE_QUEUE_MARGIN_MINUTES} queueing) but the run lease is ${ttl} min`,
  );
  const chain = chainOf(scheduled, "schedule");
  assert.equal(chain.latest.atMinutes, deviceAdoption, "the planner's chain must agree with the workflow arithmetic");
  assert.deepEqual(chain.adoptions.map((a: Adoption) => a.job), SEED_MANIFEST_ADOPTERS);
  assert.equal(chain.requiredMinutes, deviceAdoption + RUN_LEASE_QUEUE_MARGIN_MINUTES);
});

test("every planned event and platform fits the run lease; the pre-review 300-minute lease is refused", () => {
  const cases: Array<[string, string, string]> = [
    ["pull_request", "", ""],
    ["workflow_run", "", ""],
    ["push", "", ""],
    ["schedule", "", ""],
    ["workflow_dispatch", "full", "both"],
    ["workflow_dispatch", "full", "ios"],
    ["workflow_dispatch", "full", "android"],
    ["workflow_dispatch", "post-deploy", "both"],
    ["workflow_dispatch", "smoke", "both"],
  ];
  for (const [event, inputSuite, inputPlatform] of cases) {
    const p = plan({ event, inputSuite, inputPlatform });
    assert.doesNotThrow(() => assertRunLeaseCoversAdoptions(chainOf(p, event)), `${event}/${inputSuite}/${inputPlatform}`);
  }
  // The TTL this finding caught: the nightly chain no longer fits it, and the
  // planner names the lane that would have been refused.
  assert.throws(
    () => assertRunLeaseCoversAdoptions(chainOf(scheduled, "schedule"), 300),
    /run lease 300 min .*device-e2e adopts at up to \d+ min .*= \d+ min.*34434510318/,
  );
  // An iOS-only full dispatch outgrew 300 too (ios-build → iOS shard → device lanes).
  const iosOnly = plan({ event: "workflow_dispatch", inputSuite: "full", inputPlatform: "ios" });
  assert.throws(() => assertRunLeaseCoversAdoptions(chainOf(iosOnly, "workflow_dispatch"), 300), /ios-device-e2e adopts/);
});

test("manifestAdoptionChain: each adopter's worst-case entry follows the needs graph", () => {
  const shards = (...caps: number[]) => caps.map((timeoutMinutes) => ({ timeoutMinutes }));
  const lane = [{ timeoutMinutes: 999 }]; // a device lane's own cap never delays its adoption
  const both = manifestAdoptionChain({
    androidShards: shards(100, 140),
    iosShards: shards(120, 170),
    androidDevices: lane,
    iosDevices: lane,
  });
  assert.deepEqual(
    both.adoptions.map((a: Adoption) => [a.job, a.atMinutes]),
    [["android-e2e", 115], ["ios-e2e", 255], ["android-device-e2e", 425], ["ios-device-e2e", 425]],
  );
  assert.equal(both.latest.path, "seed-preflight 65 + android-build 50 + android-e2e 140 + ios-e2e 170");
  // ios-build (60) dominates a short Android pipeline.
  const buildBound = manifestAdoptionChain({ androidShards: shards(5), iosShards: shards(50), iosDevices: lane });
  assert.equal(buildBound.adoptions.find((a: Adoption) => a.job === "ios-e2e").atMinutes, 125);
  assert.deepEqual(buildBound.latest, { job: "ios-device-e2e", atMinutes: 175, path: "seed-preflight 65 + ios-build 60 + ios-e2e 50" });
  // Android-only: the device lane adopts after the android shards.
  const androidOnly = manifestAdoptionChain({ androidShards: shards(60), androidDevices: lane });
  assert.deepEqual(androidOnly.latest, { job: "android-device-e2e", atMinutes: 175, path: "seed-preflight 65 + android-build 50 + android-e2e 60" });
  assert.throws(
    () => assertRunLeaseCoversAdoptions(androidOnly, 175 + RUN_LEASE_QUEUE_MARGIN_MINUTES - 1),
    /android-device-e2e adopts at up to 175 min/,
  );
  assert.doesNotThrow(() => assertRunLeaseCoversAdoptions(androidOnly, 175 + RUN_LEASE_QUEUE_MARGIN_MINUTES));
  // No adopter: nothing to cover.
  const none = manifestAdoptionChain({});
  assert.equal(none.latest, null);
  assert.doesNotThrow(() => assertRunLeaseCoversAdoptions(none, RUN_LEASE_QUEUE_MARGIN_MINUTES));
});

test("the chain models the workflow: exactly these jobs adopt the seed manifest, behind exactly these jobs", () => {
  const jobs = workflowJobs();
  const adopters = [...jobs].filter(([, j]) => j.text.includes("scripts/e2e/adopt-fixture-manifest.mts")).map(([name]) => name);
  assert.deepEqual(adopters.sort(), [...SEED_MANIFEST_ADOPTERS].sort(), "a new adopter must join manifestAdoptionChain");
  assert.match(jobs.get("seed-preflight")!.text, /staging-fixture-controller\.mts converge[\s\S]*--manifest-out/, "seed-preflight mints the manifest");
  // The edges the chain assumes…
  const needs = (j: string) => jobs.get(j)!.needs;
  for (const [job, before] of [
    ["android-build", ["seed-preflight"]],
    ["ios-build", ["seed-preflight"]],
    ["android-e2e", ["seed-preflight", "android-build"]],
    // The gates stand for the shard jobs: on a shared family ios-turn ends
    // only when every Android shard has, and device-turn only when every
    // shard of both platforms has, which is the worst case the chain counts.
    ["ios-e2e", ["ios-build", "ios-turn"]],
    ["android-device-e2e", ["android-build", "device-turn"]],
    ["ios-device-e2e", ["ios-build", "device-turn"]],
  ] as const) {
    for (const b of before) assert.ok(needs(job).includes(b), `${job} must need ${b}`);
  }
  // …and no job the chain does not count: an unmodeled predecessor (a cert
  // job, a second build) would make the real chain longer than the plan's.
  const modeled = new Set(["plan", "seed-preflight", "android-build", "ios-build", "android-e2e", "ios-turn", "ios-e2e", "device-turn"]);
  for (const a of SEED_MANIFEST_ADOPTERS) {
    for (const anc of ancestorsOf(jobs, a)) assert.ok(modeled.has(anc), `${a} waits for ${anc}, which manifestAdoptionChain does not count`);
  }
  // The lane caps the chain sums are the plan's own.
  for (const a of SEED_MANIFEST_ADOPTERS) {
    const m = a.includes("device") ? "matrix.device.timeoutMinutes" : "matrix.shard.timeoutMinutes";
    assert.ok(jobs.get(a)!.text.includes(`timeout-minutes: \${{ ${m} }}`), `${a}: its cap must be the plan's`);
  }
  // The planner's refusal must fail the plan step: under the default
  // `bash -e` shell, `| tee` would report tee's status instead.
  assert.match(jobs.get("plan")!.text, /set -euo pipefail\s*\n\s*node scripts\/e2e-plan\.mjs [^\n]*\| tee -a "\$GITHUB_OUTPUT"/);
});

test("the planner CLI reports the adoption chain on stderr and exits 0 for the nightly", () => {
  const r = spawnSync(process.execPath, ["scripts/e2e-plan.mjs", "--event", "schedule", "--suite", "", "--platform", ""], {
    cwd: new URL("../..", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  const chain = chainOf(scheduled, "schedule");
  assert.match(
    r.stderr,
    new RegExp(`Run-lease adoption chain: android-e2e ≤ 115 min, ios-e2e ≤ \\d+ min, android-device-e2e ≤ ${chain.latest.atMinutes} min, ios-device-e2e ≤ ${chain.latest.atMinutes} min; latest \\+ 45 min queueing = ${chain.requiredMinutes} min ≤ run lease 600 min\\.`),
  );
  assert.doesNotMatch(r.stdout, /Run-lease/, "the chain report never reaches $GITHUB_OUTPUT");
});

test("the planner and iOS strategy share the macOS capacity for each matrix", () => {
  const jobs = workflowJobs();
  assert.ok(jobs.get("plan")!.text.includes("IOS_MAX_CONCURRENT_RUNNERS: ${{ vars.IOS_MAX_CONCURRENT_RUNNERS }}"));
  for (const output of ["ios_max_parallel", "ios_devices_wait_for_shards"]) {
    assert.ok(jobs.get("plan")!.text.includes(`${output}: \${{ steps.plan.outputs.${output} }}`));
  }
  assert.ok(jobs.get("ios-e2e")!.text.includes("max-parallel: ${{ fromJSON(needs.plan.outputs.ios_max_parallel || '5') }}"));

  let androidShards = "";
  for (const { runners, mode, cap, wait } of [
    { runners: "", mode: "shared", cap: 5, wait: false },
    { runners: "7", mode: "split", cap: 5, wait: false },
    { runners: "5", mode: "split", cap: 5, wait: true },
  ]) {
    const r = spawnSync(process.execPath, ["scripts/e2e-plan.mjs", "--event", "schedule"], {
      cwd: MOBILE_ROOT,
      encoding: "utf8",
      env: { ...process.env, IOS_MAX_CONCURRENT_RUNNERS: runners, FIXTURE_FAMILY_MODE: mode },
    });
    assert.equal(r.status, 0, r.stderr);
    const outputs: Record<string, string> = Object.fromEntries(
      r.stdout.trim().split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    );
    const shards: Shard[] = JSON.parse(outputs.ios_shards);
    assert.equal(Number(outputs.ios_max_parallel), cap);
    assert.ok(shards.length <= cap);
    assert.equal(outputs.ios_devices_wait_for_shards, String(wait));
    if (mode === "split" && !wait) {
      assert.equal(cap + JSON.parse(outputs.ios_devices).length, Number(runners));
    }
    assert.deepEqual(
      shards.flatMap((shard) => list(shard.flows)).sort(),
      Object.keys(manifest({ suite: "full", platform: "ios" }).flows).sort(),
    );
    if (!androidShards) androidShards = outputs.android_shards;
    assert.equal(outputs.android_shards, androidShards);
  }
});

test("iOS releases its account-language reader slot immediately after Maestro", () => {
  const ios = workflowJobs().get("ios-e2e")!.text;
  const maestroStart = ios.indexOf("- name: Run this shard's flows");
  const releaseStart = ios.indexOf("- name: Release the shard's account-language reader lease");
  const ledgerStart = ios.indexOf("- name: Verify the lesson completion ledger");
  assert.ok(maestroStart >= 0 && maestroStart < releaseStart && releaseStart < ledgerStart);
  const release = ios.slice(releaseStart, ledgerStart);
  const preflight = /- name: Reconverge mutable fixture state \(ios preflight, blocking\)([\s\S]*?)(?=\n      - name:)/.exec(ios)?.[1] ?? "";
  assert.match(release, /if: always\(\) && .*matrix\.shard\.sharedLeaseResources.*parent\.language-preferences/);
  assert.match(release, /staging-fixture-controller\.mts cleanup/);
  assert.match(release, /--lease-shared-resources parent\.language-preferences --only parent\.primary/);
  assert.doesNotMatch(release, /--lease-resources\b/);
  for (const flag of ["namespace", "lane"]) {
    const owner = new RegExp(`--${flag} "([^"\n]+)"`).exec(preflight)?.[1];
    assert.ok(owner, `preflight defines the shard's ${flag}`);
    assert.ok(release.includes(`--${flag} "${owner}"`), `cleanup uses the preflight ${flag}`);
  }
});

test("a one-runner PR fits the selected iOS smoke coverage in one lease-safe shard", () => {
  const changedFiles = join(mkdtempSync(join(tmpdir(), "plan-cap-")), "changed-files.txt");
  writeFileSync(changedFiles, "apps/mobile/src/unknown.tsx\n");
  const r = spawnSync(process.execPath, ["scripts/e2e-plan.mjs", "--event", "pull_request", "--changed-files", changedFiles], {
    cwd: MOBILE_ROOT,
    encoding: "utf8",
    env: { ...process.env, IOS_MAX_CONCURRENT_RUNNERS: "1", FIXTURE_FAMILY_MODE: "shared" },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ios_max_parallel=1$/m);
  const shards: Shard[] = JSON.parse(/^ios_shards=(.+)$/m.exec(r.stdout)![1]);
  assert.equal(shards.length, 1);
  assert.ok(shards[0].leaseWindowSeconds <= MAX_LEASE_WINDOW_SECONDS);
  assert.deepEqual(list(shards[0].flows).sort(), Object.keys(manifest({ suite: "smoke", platform: "ios" }).flows).sort());
});

// ── The executed test plan and its digest (P06 "report the test-plan digest"; g4) ──

test("the planner CLI emits plan_digest = sha256 of the executed-plan record it writes, bound to the release", () => {
  const out = join(mkdtempSync(join(tmpdir(), "plan-")), "e2e-test-plan.json");
  const sha = "ab".repeat(20);
  const r = spawnSync(process.execPath, ["scripts/e2e-plan.mjs", "--event", "schedule", "--suite", "", "--platform", "", "--release-sha", sha, "--record-out", out], {
    cwd: new URL("../..", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  const line = r.stdout.split("\n").find((l) => l.startsWith("plan_digest="));
  assert.ok(line, "plan_digest is a job output");
  const record = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(record.schema, TEST_PLAN_SCHEMA);
  assert.equal(line.slice("plan_digest=".length), testPlanDigest(record));
  assert.equal(record.releaseSha, sha);
  assert.match(record.timingBaselineSha256, /^[0-9a-f]{64}$/);
  assert.match(record.journeyGroupsSha256, /^[0-9a-f]{64}$/);
  // The record carries the SAME matrices the jobs receive as outputs.
  const outputs: Record<string, string> = Object.fromEntries(
    r.stdout.split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
  assert.deepEqual(record.shards.android, JSON.parse(outputs.android_shards));
  assert.deepEqual(record.shards.ios, JSON.parse(outputs.ios_shards));
  assert.deepEqual(record.deviceMatrix.android, JSON.parse(outputs.android_devices));
  assert.deepEqual(record.deviceMatrix.ios, JSON.parse(outputs.ios_devices));
  assert.equal(record.tags.ios, outputs.ios_tags);
  // Each certified lane's flows come from the record.
  assert.equal(laneFlows(record, "ios").join(" "), JSON.parse(outputs.ios_shards).map((s: { flows: string }) => s.flows).join(" "));
  assert.deepEqual([...laneFlows(record, "ios-device:ipad")].sort(), outputs.ios_smoke_flows.split(" ").sort());
  // A malformed release is refused rather than recorded.
  const bad = spawnSync(process.execPath, ["scripts/e2e-plan.mjs", "--event", "schedule", "--release-sha", "main"], {
    cwd: new URL("../..", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(bad.status, 1);
});

test("the timing baseline and the journey groups are inputs of the plan digest", () => {
  const p = plan({ event: "pull_request" });
  const build = () => testPlanRecord({ releaseSha: "ab".repeat(20), event: "pull_request", p, androidShards: shardMatrix(p, "android") });
  const base = build();
  const d = testPlanDigest(base);
  assert.equal(testPlanDigest(build()), d, "deterministic");
  assert.notEqual(testPlanDigest({ ...base, timingBaselineSha256: "0".repeat(64) }), d);
  assert.notEqual(testPlanDigest({ ...base, journeyGroupsSha256: "0".repeat(64) }), d);
  assert.equal(base.timingBaselineSha256, sha256Hex(readFileSync(new URL("../../scripts/e2e-timing-baseline.json", import.meta.url))));
});

test("mobile-e2e.yml binds every certification manifest to the plan digest and the served-release record", () => {
  const jobs = workflowJobs();
  const planJob = jobs.get("plan")!.text;
  assert.match(planJob, /plan_digest: \$\{\{ steps\.plan\.outputs\.plan_digest \}\}/);
  assert.match(planJob, /plan_attempt: \$\{\{ github\.run_attempt \}\}/);
  assert.match(planJob, /--release-sha "\$RELEASE_SHA" --changed-files "\$CHANGED_FILES" --record-out "\$RUNNER_TEMP\/e2e-test-plan\.json"/);
  assert.match(planJob, /name: e2e-test-plan-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/);
  const preflight = jobs.get("seed-preflight")!.text;
  assert.match(preflight, /RELEASE_VERIFY_OUT: \$\{\{ runner\.temp \}\}\/served-release\.json\n(?:\s+#.*\n)+\s+GITHUB_TOKEN: \$\{\{ github\.token \}\}\n\s+DEPLOY_WAIT_MAX_S: "1800"\n\s+run: node scripts\/e2e\/staging-release-verify\.mjs/);
  assert.match(preflight, /name: served-release-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/);
  for (const [job, lane] of [
    ["android-e2e-cert", "android"],
    ["ios-e2e-cert", "ios"],
    ["android-device-e2e", '"android-device:$DEVICE_LABEL"'],
    ["ios-device-e2e", '"ios-device:$DEVICE_LABEL"'],
  ]) {
    const text = jobs.get(job)!.text;
    assert.ok(text.includes("PLAN_DIGEST: ${{ needs.plan.outputs.plan_digest }}"), `${job}: the plan job's digest`);
    assert.ok(text.includes(`--plan-digest "$PLAN_DIGEST" --plan-lane ${lane}`), `${job}: binds lane ${lane}`);
    assert.ok(text.includes('${SERVED:+--served-release "$SERVED"}'), `${job}: embeds the served-release record`);
    assert.ok(
      text.includes(
        "pattern: e2e-test-plan-${{ github.run_id }}-${{ needs.plan.outputs.plan_attempt || github.run_attempt }}",
      ),
      `${job}: downloads the plan record from the attempt that produced it`,
    );
    assert.ok(
      text.includes("pattern: served-release-${{ github.run_id }}-${{ needs.seed-preflight.outputs.fixture_attempt || github.run_attempt }}"),
      `${job}: downloads the served record from the attempt that produced it`,
    );
  }
});

test("mobile-e2e reruns use the fixture-producing attempt and certify the latest shard attempt", () => {
  const jobs = workflowJobs();
  let fixtureArtifactConsumers = 0;
  let ownerChecks = 0;
  for (const [job, details] of jobs) {
    const evidenceLines = job === "seed-preflight" ? [] : details.text
      .split("\n")
      .filter((line) => /^\s*(?:name|pattern):\s*(?:journey-fixture-manifest|served-release|device-evidence-classification)-/.test(line));
    for (const line of evidenceLines) {
      fixtureArtifactConsumers += 1;
      assert.ok(details.needs.includes("seed-preflight"), `${job}: fixture evidence consumer needs seed-preflight`);
      assert.ok(
        line.includes("needs.seed-preflight.outputs.fixture_attempt || github.run_attempt"),
        `${job}: fixture artifact uses the attempt that produced it: ${line.trim()}`,
      );
      assert.doesNotMatch(
        line,
        /-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/,
        `${job}: fixture artifact must not be pinned to the rerun attempt`,
      );
    }

    const ownerLines = details.text.split("\n").filter((line) => line.includes("--expect-owner"));
    for (const line of ownerLines) {
      ownerChecks += 1;
      assert.ok(details.needs.includes("seed-preflight"), `${job}: owner check needs seed-preflight`);
      assert.ok(
        line.includes('--expect-owner "${GITHUB_REPOSITORY}/${GITHUB_RUN_ID}/${FIXTURE_ATTEMPT}"'),
        `${job}: expected owner uses the fixture-attempt environment value`,
      );
      assert.doesNotMatch(line, /\$\{\{/, `${job}: owner must not interpolate GitHub context in the run block`);
      assert.match(
        details.text,
        /FIXTURE_ATTEMPT: \$\{\{ needs\.seed-preflight\.outputs\.fixture_attempt \|\| github\.run_attempt \}\}/,
        `${job}: owner uses the seed-preflight attempt with a current-attempt fallback`,
      );
    }
  }
  assert.ok(fixtureArtifactConsumers > 0);
  assert.ok(ownerChecks > 0);

  const workflow = readFileSync(new URL("../../../../.github/workflows/mobile-e2e.yml", import.meta.url), "utf8");
  const artifactNames = [...workflow.matchAll(/^\s*name:\s+(maestro-(?:android|ios)-[^\s]+)/gm)].map((match) => match[1]);
  for (const platform of ["android", "ios"]) {
    const cert = jobs.get(`${platform}-e2e-cert`)!.text;
    assert.ok(cert.includes(`pattern: maestro-${platform}-shard*`), `${platform}: downloads shard artifacts from all attempts`);
    assert.ok(
      cert.includes(`^maestro-${platform}-shard([1-9][0-9]*)-([1-9][0-9]*)$`),
      `${platform}: strictly parses shard and attempt suffixes`,
    );
    assert.ok(cert.includes("if (( attempt > current_attempt )); then"), `${platform}: selects the greatest attempt per shard`);
    assert.ok(cert.includes('latest_dir[$sid]="$d"'), `${platform}: retains the selected journal directory`);
    assert.match(
      cert,
      new RegExp(`name: e2e-certification-${platform}[\\s\\S]*?overwrite: true`),
      `${platform}: replaces the certification artifact with the latest attempt`,
    );
    assert.match(
      jobs.get(`${platform}-device-e2e`)!.text,
      new RegExp(`name: e2e-certification-${platform}-device-[\\s\\S]*?overwrite: true`),
      `${platform} device lane: replaces same-name certification artifacts`,
    );

    const diagnostics = artifactNames.filter((name) => name.startsWith(`maestro-${platform}-`) && !name.startsWith(`maestro-${platform}-shard`));
    assert.ok(diagnostics.length > 0, `${platform}: diagnostic artifact names are present`);
    for (const name of diagnostics) {
      assert.equal(name.startsWith(`maestro-${platform}-shard`), false, `${name} must not match the shard artifact prefix`);
    }
  }
});

test("a lane selecting notification.destination_rows also converges its declared dependsOn", async () => {
  // Run 39059817414 attempt 2's seed-preflight picked
  // notification.destination_rows without session.completed_alpha and the
  // controller refused: "blocked: session.completed_alpha must verify before
  // notification destinations". The alias selection now closes transitively
  // over every dependsOn required-state.yaml declares, so the --only list can
  // never starve a selected alias of the dependency the controller requires.
  // @ts-expect-error — plain .mts module, resolved at runtime by the node runner
  const { selectedAliases } = await import("../../scripts/e2e-fixture-aliases.mts");
  const aliases = selectedAliases({
    suite: "smoke",
    platforms: ["android"],
    flowsByPlatform: { android: ["messages-notification-destinations.yaml"] },
  });
  assert.ok(aliases.includes("notification.destination_rows"), "the flow's own alias is selected");
  assert.ok(
    aliases.includes("session.completed_alpha"),
    `its declared dependsOn must ride along (got ${aliases.join(",")})`,
  );
  // Transitivity: session.completed_alpha depends on learner.alpha, which the
  // structural table already pulls — the leaf's whole chain is converged.
  assert.ok(aliases.includes("learner.alpha"));
});

test("the entry-check lane leases subjects:learner.alpha exclusively and re-arms the selection", () => {
  // entry-check-rhythm only reaches the cadence offer while the canonical
  // [music] selection stands — run 39059475167 attempt 2: the shard held
  // learner.alpha.entry_check but not subjects:learner.alpha, so #240's
  // converge reset the selection to [] under the lane and all 9 flows died.
  // Declaring the domain in mutates puts the lane under the exclusive
  // subjects lease for its whole run and pulls billing.pro_upgrade_subject
  // into its preflight aliases, so its converge re-arms [music] itself.
  const domains = leaseDomainsForFlows(["entry-check-rhythm"]);
  assert.ok(
    domains.exclusive.includes("subjects:learner.alpha"),
    `entry-check-rhythm must lease subjects:learner.alpha exclusively (got ${domains.exclusive})`,
  );
  assert.ok(domains.exclusive.includes("learner.alpha.entry_check"));
  assert.ok(
    preflightAliasesForFlows(["entry-check-rhythm"]).includes("billing.pro_upgrade_subject"),
    "the subjects lease must pull the subject-selection alias into the lane preflight",
  );
  // …and the planner can never run the Pro subject-selection writer in a
  // parallel shard under it: shared domains merge both groups into one unit.
  const unit = buildUnits(["entry-check-rhythm", "parent-pro-subject-selection"]);
  assert.equal(unit.length, 1, "entry-check and the billing group share one scheduling unit");
});
