import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { selectSupersededRuns, RELEASE_LANE_TITLE } from "../select-superseded-mobile-e2e-runs.mjs";

const RELEASE_SHA = "a".repeat(40);

function run(overrides = {}) {
  return {
    databaseId: 42,
    event: "schedule",
    displayTitle: "Mobile E2E — schedule",
    status: "in_progress",
    ...overrides,
  };
}

test("keeps a completed scheduled run", () => {
  assert.deepEqual(selectSupersededRuns([run({ status: "completed" })], RELEASE_SHA), []);
});

test("cancels scheduled runs in every active status", () => {
  const statuses = ["queued", "in_progress", "waiting", "pending", "requested"];
  const selected = selectSupersededRuns(
    statuses.map((status, databaseId) => run({ databaseId, status })),
    RELEASE_SHA,
  );
  assert.deepEqual(selected, [0, 1, 2, 3, 4]);
});

test("cancels active exact-release runs for a different full or seven-character SHA", () => {
  const differentFullSha = "b".repeat(40);
  const selected = selectSupersededRuns(
    [
      run({
        databaseId: 10,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${differentFullSha}`,
      }),
      run({
        databaseId: 11,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${differentFullSha.slice(0, 7)}`,
      }),
    ],
    RELEASE_SHA,
  );
  assert.deepEqual(selected, [10, 11]);
});

test("keeps active exact-release runs for the same full or seven-character SHA", () => {
  const selected = selectSupersededRuns(
    [
      run({
        databaseId: 10,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${RELEASE_SHA}`,
      }),
      run({
        databaseId: 11,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${RELEASE_SHA.slice(0, 7)}`,
      }),
    ],
    RELEASE_SHA,
  );
  assert.deepEqual(selected, []);
});

test("accepts a 40-character hexadecimal release SHA case-insensitively", () => {
  const selected = selectSupersededRuns(
    [
      run({
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${RELEASE_SHA.slice(0, 7)}`,
      }),
    ],
    RELEASE_SHA.toUpperCase(),
  );
  assert.deepEqual(selected, []);
});

test("keeps active PR lanes, manual dispatches, and unparseable dispatch titles", () => {
  const selected = selectSupersededRuns(
    [
      run({ databaseId: 1, event: "pull_request", displayTitle: "Mobile E2E — PR lane: #12" }),
      run({ databaseId: 2, event: "workflow_dispatch", displayTitle: "Mobile E2E — workflow_dispatch" }),
      run({ databaseId: 3, event: "workflow_dispatch", displayTitle: "Mobile E2E — exact-release lane: not-a-sha" }),
    ],
    RELEASE_SHA,
  );
  assert.deepEqual(selected, []);
});

test("rejects a release SHA that is not exactly 40 hexadecimal characters", () => {
  assert.throws(() => selectSupersededRuns([], "not-a-sha"), /40-character hexadecimal SHA/);
  assert.throws(() => selectSupersededRuns([], "a".repeat(39)), /40-character hexadecimal SHA/);
});

// Deploy — Staging can dispatch a smaller suite after a deployment
// (MOBILE_E2E_POST_DEPLOY_SUITE). Such a lane is titled "post-deploy lane
// (<suite>)" and a newer deployment supersedes it exactly like an
// exact-release lane.
test("a post-deploy lane for a different SHA is superseded; one for the same SHA is kept", () => {
  const other = "b".repeat(40);
  const release = "a".repeat(40);
  const runs = [
    { databaseId: 11, event: "workflow_dispatch", status: "in_progress", displayTitle: `Mobile E2E — post-deploy lane (release-critical): ${other}` },
    { databaseId: 12, event: "workflow_dispatch", status: "queued", displayTitle: `Mobile E2E — post-deploy lane (release-critical): ${release}` },
    { databaseId: 13, event: "workflow_dispatch", status: "in_progress", displayTitle: `Mobile E2E — exact-release lane: ${other}` },
    { databaseId: 14, event: "workflow_dispatch", status: "in_progress", displayTitle: "Mobile E2E — workflow_dispatch" },
    { databaseId: 15, event: "workflow_dispatch", status: "completed", displayTitle: `Mobile E2E — post-deploy lane (release-critical): ${other}` },
    { databaseId: 16, event: "workflow_dispatch", status: "in_progress", displayTitle: `Mobile E2E — post-deploy lane (Release Critical): ${other}` },
  ];
  assert.deepEqual(selectSupersededRuns(runs, release), [11, 13]);
  assert.match(`Mobile E2E — post-deploy lane (release-critical): ${other}`, RELEASE_LANE_TITLE);
  assert.match(`Mobile E2E — exact-release lane: ${other}`, RELEASE_LANE_TITLE);
  assert.doesNotMatch("Mobile E2E — schedule", RELEASE_LANE_TITLE);
});

test("only a full-suite release run is titled an exact-release lane, and the deploy dispatches full unless told otherwise", () => {
  const root = new URL("../../../", import.meta.url);
  const e2e = readFileSync(new URL(".github/workflows/mobile-e2e.yml", root), "utf8");
  // The title other workflows act on needs BOTH a release SHA and the full suite.
  assert.match(e2e, /\|\| inputs\.release_sha && inputs\.suite == 'full'\s+&& format\('Mobile E2E — exact-release lane: \{0\}', inputs\.release_sha\)/);
  assert.match(e2e, /\|\| inputs\.release_sha\s+&& format\('Mobile E2E — post-deploy lane \(\{0\}\): \{1\}', inputs\.suite, inputs\.release_sha\)/);
  assert.equal((e2e.match(/exact-release lane: \{0\}/g) ?? []).length, 1, "one place builds the exact-release title");

  const deploy = readFileSync(new URL(".github/workflows/deploy-staging.yml", root), "utf8");
  const job = deploy.slice(deploy.indexOf("\n  dispatch-mobile-e2e:\n"));
  // Unset variable = full = certification of every deployment, as before.
  assert.match(job, /SUITE: \$\{\{ vars\.MOBILE_E2E_POST_DEPLOY_SUITE \|\| 'full' \}\}/);
  assert.match(job, /-f suite="\$\{SUITE\}"/);
  assert.doesNotMatch(job, /-f suite=full\b/, "the suite is never hard-coded past the switch");
  // Anything but the two known suites stops the dispatch.
  assert.match(job, /full\) lane="exact-release lane"/);
  assert.match(job, /release-critical\) lane="post-deploy lane \(release-critical\)"/);
  assert.match(job, /\*\)\s+echo "::error title=MOBILE_E2E_POST_DEPLOY_SUITE invalid::[^\n]+\n\s+exit 1/);
  // The inline supersession reason parses the same two titles the selector does.
  assert.ok(deploy.includes(String.raw`/^Mobile E2E — (?:exact-release lane|post-deploy lane \([a-z,-]+\)): ([0-9a-f]{7,40})$/`));

  // Consumers of the certification title still name the exact-release lane only.
  const carry = readFileSync(new URL(".github/workflows/mobile-release-carry-forward.yml", root), "utf8");
  assert.match(carry, /startsWith\(github\.event\.workflow_run\.display_title, 'Mobile E2E — exact-release lane: '\)/);
  const policy = JSON.parse(readFileSync(new URL("scripts/ci/candidate-evidence-policy.json", root), "utf8"));
  const cert = JSON.stringify(policy).match(/"id":"mobile-device-certification".*?"suites":\["full"\].*?"suites":\["full"\]/);
  assert.ok(cert, "device certification still requires the full suite on both platforms");
});

test("a cancelled Mobile E2E run starts no lease-holding job: those jobs gate on !cancelled(), not always()", () => {
  // GitHub keeps running an always() job after its run is cancelled, and still
  // starts one whose needs finish later. Deploy — Staging 49214606556
  // cancelled scheduled run 49207841560; its iOS shards started a minute
  // later and held learner.alpha.focus past the deploy's wait.
  const root = new URL("../../../", import.meta.url);
  const e2e = readFileSync(new URL(".github/workflows/mobile-e2e.yml", root), "utf8");
  const jobsAt = e2e.indexOf("\njobs:\n");
  assert.ok(jobsAt > 0, "the workflow has a jobs block");
  const headers = [...e2e.slice(jobsAt).matchAll(/\n  ([a-z0-9-]+):\n/g)].map((m) => ({ name: m[1], at: jobsAt + m.index }));
  const jobIf = (name) => {
    const i = headers.findIndex((h) => h.name === name);
    assert.ok(i >= 0, `job ${name} exists`);
    const body = e2e.slice(headers[i].at, headers[i + 1]?.at ?? e2e.length);
    const folded = /\n    if: >-\n((?: {6}.*\n)+)/.exec(body);
    if (folded) return folded[1].replace(/\s+/g, " ").trim();
    return /\n    if: (.*)\n/.exec(body)?.[1].trim() ?? "";
  };
  for (const name of ["ios-turn", "device-turn", "ios-e2e", "android-device-e2e", "ios-device-e2e"]) {
    assert.match(jobIf(name), /^!cancelled\(\) && /, `${name} must not outlive a cancelled run`);
  }
  // Only fan-ins that hold no fixture lease may stay always().
  const alwaysJobs = headers.map((h) => h.name).filter((name) => /^always\(\)/.test(jobIf(name)));
  assert.deepEqual(alwaysJobs.sort(), ["android-e2e-cert", "ios-e2e-cert", "mobile-e2e-verdict"]);
});
