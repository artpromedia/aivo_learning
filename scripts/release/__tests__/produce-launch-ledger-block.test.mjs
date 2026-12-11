import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  DISTRIBUTION_BUNDLES,
  FOCUS_APP_GROUP,
  TARGET_STEPS,
} from "../../focus/certification-contract.mjs";
import { produceLaunchLedgerBlock } from "../produce-launch-ledger-block.mjs";
import { focusScopeDecisionProblems } from "../production-certificate-core.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const REPOSITORY = "fixture/aivo";
const RUN_ID = "9001";
const RUN_ATTEMPT = 2;
const REVIEWER = "independent-reviewer";
const REVIEWED_AT = new Date(Date.now() - 30_000).toISOString();
const HEX64 = (letter) => letter.repeat(64);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function makeWorld({ files = {}, untracked = {} } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), "launch-ledger-block-"));
  const paths = ["docs/release", "scripts/focus", "observations"];
  for (const item of paths)
    mkdirSync(path.join(root, item), { recursive: true });
  for (const item of [
    "scripts/focus/check-certification-evidence.mjs",
    "scripts/focus/certification-contract.mjs",
    "docs/release/focus-certification-evidence.json",
  ]) {
    copyFileSync(path.join(ROOT, item), path.join(root, item));
  }
  const candidateRequirements = {
    requirements: {
      appleFamilyControlsDistributionEntitlement: {
        granted: true,
        evidenceRef: "candidate://self-asserted",
      },
      physicalDeviceCertification: {
        passed: true,
        evidenceRef: "candidate://self-asserted",
      },
    },
  };
  writeFileSync(
    path.join(root, "docs/release/focus-external-requirements.json"),
    `${JSON.stringify(candidateRequirements, null, 2)}\n`,
  );
  writeFileSync(path.join(root, "candidate.txt"), "frozen candidate fixture\n");
  for (const [file, bytes] of Object.entries({ ...files, ...untracked })) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), bytes);
  }
  execFileSync("git", ["-C", root, "init", "--quiet"]);
  execFileSync("git", [
    "-C",
    root,
    "add",
    "candidate.txt",
    "docs/release/focus-certification-evidence.json",
    "docs/release/focus-external-requirements.json",
    "scripts/focus/check-certification-evidence.mjs",
    "scripts/focus/certification-contract.mjs",
    ...Object.keys(files),
  ]);
  execFileSync("git", [
    "-C",
    root,
    "-c",
    "user.name=Launch Ledger Fixture",
    "-c",
    "user.email=launch-ledger-fixture@example.invalid",
    "commit",
    "--quiet",
    "-m",
    "fixture candidate",
  ]);
  const sha = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const manifest = {
    commit: sha,
    images: { api: { digest: `sha256:${HEX64("1")}` } },
    opsImages: { worker: { digest: `sha256:${HEX64("2")}` } },
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  const schemaJournals = {
    "api/db/migrations": { latestTag: "2026-10-01", sha256: HEX64("3") },
  };
  return {
    root,
    sha,
    manifest,
    manifestBytes,
    manifestSha256: sha256(manifestBytes),
    schemaJournals,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

function environment(world, block, overrides = {}) {
  return {
    GITHUB_REPOSITORY: REPOSITORY,
    GITHUB_RUN_ID: RUN_ID,
    GITHUB_RUN_ATTEMPT: String(RUN_ATTEMPT),
    GITHUB_TOKEN: "fixture-token",
    AIVO_RELEASE_MANIFEST: world.manifestBytes.toString("utf8"),
    AIVO_SCHEMA_JOURNALS: JSON.stringify(world.schemaJournals),
    PRODUCER_ARGS: [
      "--block",
      block,
      "--sha",
      world.sha,
      "--out",
      "observations/launch-ledger.json",
    ],
    ...overrides,
  };
}

function clientFor(
  world,
  block,
  { runPatch = {}, approvals = null, search } = {},
) {
  const reviewedAt = REVIEWED_AT;
  const run = {
    id: Number(RUN_ID),
    repository: { full_name: REPOSITORY },
    head_repository: { full_name: REPOSITORY },
    path: ".github/workflows/launch-ledger-blocks.yml",
    workflow_id: 123,
    head_branch: "main",
    event: "workflow_dispatch",
    run_attempt: RUN_ATTEMPT,
    status: "in_progress",
    display_title: `Launch ledger ${block} production candidate ${world.sha}`,
    head_sha: "f".repeat(40),
    triggering_actor: { login: "dispatcher" },
    ...runPatch,
  };
  const requests = [];
  return {
    requests,
    async getJson(apiPath) {
      requests.push(apiPath);
      if (apiPath === `/repos/${REPOSITORY}/actions/runs/${RUN_ID}`) return run;
      if (apiPath === `/repos/${REPOSITORY}/actions/runs/${RUN_ID}/approvals`) {
        return (
          approvals ?? [
            {
              state: "approved",
              user: { type: "User", login: REVIEWER },
              environments: [{ name: "launch-human-evidence" }],
              submitted_at: reviewedAt,
            },
          ]
        );
      }
      if (apiPath.startsWith(`/repos/${REPOSITORY}/labels/`))
        return { name: decodeURIComponent(apiPath.split("/").at(-1)) };
      if (apiPath.startsWith("/search/issues?")) {
        const url = new URL(apiPath, "https://api.github.com");
        const label = url.searchParams.get("q").match(/label:"([^"]+)"/)?.[1];
        const page = Number(url.searchParams.get("page"));
        return search
          ? search({ label, page })
          : { total_count: 0, incomplete_results: false, items: [] };
      }
      throw new Error(`unexpected API request ${apiPath}`);
    },
  };
}

async function produce(world, block, options = {}) {
  const client =
    options.client ?? clientFor(world, block, options.clientOptions);
  const record = await produceLaunchLedgerBlock({
    env: environment(world, block, options.env),
    client,
    root: world.root,
    now: () => new Date(Date.now() + 10_000),
    loadAccessibility: options.loadAccessibility,
  });
  return { record, client };
}

function makeFocusEvidence(world, { wrongSha = false } = {}) {
  const evidence = JSON.parse(
    readFileSync(
      path.join(world.root, "docs/release/focus-certification-evidence.json"),
      "utf8",
    ),
  );
  const startedAt = new Date(Date.now() - 300_000).toISOString();
  const completedAt = new Date(Date.now() - 200_000).toISOString();
  const reviewedAt = new Date(Date.now() - 100_000).toISOString();
  const binarySha256 = HEX64("b");
  for (const [name, target] of Object.entries(evidence.targets)) {
    const run = {
      buildId: `fixture-${name}`,
      gitSha: wrongSha ? "e".repeat(40) : world.sha,
      deviceModel: name.includes("ios") ? "iPhone 16" : "AIVO Pad P1",
      osVersion: "fixture-os-1",
      capability:
        name === "aivoPadUserBuild"
          ? "aivoos_verified"
          : name === "managedAndroidDeviceOwner"
            ? "managed_android_lock_task"
            : name === "standardAndroidPinning"
              ? "android_screen_pinning"
              : "ios_family_controls",
      result: "passed",
      startedAt,
      completedAt,
      evidenceRef: `fixture://physical/${name}`,
      operator: "fixture-operator",
      reviewer: "fixture-reviewer",
      reviewedAt,
      binarySha256,
      configurationSha256: HEX64("c"),
      manifestSha256: world.manifestSha256,
      evidenceSha256: HEX64("d"),
      emergencySurfaceReachable: true,
      steps: target.requiredSteps.map((id) => ({
        id,
        result: "passed",
        at: completedAt,
      })),
    };
    if (name === "aivoPadUserBuild") {
      run.posture = {
        buildType: "user",
        selinux: "Enforcing",
        imageSha256: HEX64("f"),
      };
    }
    if (name === "iosTestFlightDistribution") {
      run.distributionSigning = {
        teamId: "TESTTEAM01",
        ipaSha256: binarySha256,
        bundles: DISTRIBUTION_BUNDLES.map((bundleId) => ({
          bundleId,
          teamId: "TESTTEAM01",
          profileType: "distribution",
          familyControls: true,
          appGroups: [FOCUS_APP_GROUP],
          profileUuid: "00000000-0000-4000-8000-000000000008",
          profileSha256: HEX64("c"),
          entitlementsSha256: HEX64("d"),
          signerSha256: HEX64("e"),
          evidenceRef: `fixture://signing/${bundleId}`,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        })),
      };
      target.distributionEntitlementApproval = {
        granted: true,
        candidateSha: world.sha,
        manifestSha256: world.manifestSha256,
        bundleIds: [...DISTRIBUTION_BUNDLES],
        evidenceRef: "fixture://apple-family-controls-approval",
        timestamp: completedAt,
      };
    }
    target.run = run;
  }
  return evidence;
}

test("reviewer identity and review time come from the approvals API, not producer input", async () => {
  const world = makeWorld();
  try {
    const { record } = await produce(world, "analytics", {
      env: {
        AIVO_REVIEWER: "forged-reviewer",
        AIVO_REVIEWED_AT: "2000-01-01T00:00:00Z",
      },
    });
    assert.equal(record.analytics.reviewer, REVIEWER);
    assert.equal(record.analytics.reviewedAt, REVIEWED_AT);
    assert.notEqual(record.analytics.reviewer, "forged-reviewer");
    assert.notEqual(record.analytics.reviewedAt, "2000-01-01T00:00:00Z");
  } finally {
    world.cleanup();
  }
});

test("self-approval is rejected", async () => {
  const world = makeWorld();
  try {
    const client = clientFor(world, "analytics", {
      approvals: [
        {
          state: "approved",
          user: { type: "User", login: "dispatcher" },
          environments: [{ name: "launch-human-evidence" }],
          submitted_at: REVIEWED_AT,
        },
      ],
    });
    await assert.rejects(
      produce(world, "analytics", { client }),
      /approved human other than the triggering actor/,
    );
  } finally {
    world.cleanup();
  }
});

test("any Environment rejection in the complete approval history fails", async () => {
  const world = makeWorld();
  try {
    const client = clientFor(world, "analytics", {
      approvals: [
        {
          state: "approved",
          user: { type: "User", login: REVIEWER },
          environments: [{ name: "launch-human-evidence" }],
          submitted_at: REVIEWED_AT,
        },
        {
          state: "rejected",
          user: { type: "User", login: "another-reviewer" },
          environments: [{ name: "launch-human-evidence" }],
          submitted_at: REVIEWED_AT,
        },
      ],
    });
    await assert.rejects(
      produce(world, "analytics", { client }),
      /approval history contains a rejection/,
    );
  } finally {
    world.cleanup();
  }
});

for (const [description, runPatch] of [
  ["workflow path", { path: ".github/workflows/other.yml" }],
  [
    "workflow title",
    { display_title: "Launch ledger analytics production candidate other" },
  ],
  ["run attempt", { run_attempt: RUN_ATTEMPT - 1 }],
  ["branch", { head_branch: "feature" }],
]) {
  test(`workflow ${description} mismatch is rejected`, async () => {
    const world = makeWorld();
    try {
      await assert.rejects(
        produce(world, "analytics", { clientOptions: { runPatch } }),
        /workflow run identity\/title mismatch/,
      );
    } finally {
      world.cleanup();
    }
  });
}

test("learner P0 counts unique open issues across configured labels", async () => {
  const world = makeWorld();
  try {
    const search = ({ label }) => {
      const issues =
        label === "P0"
          ? [
              { number: 11, state: "open" },
              { number: 12, state: "open" },
            ]
          : [
              { number: 12, state: "open" },
              { number: 13, state: "open" },
            ];
      return {
        total_count: issues.length,
        incomplete_results: false,
        items: issues,
      };
    };
    const { record, client } = await produce(world, "learnerDefects", {
      clientOptions: { search },
      env: { AIVO_LEARNER_P0_LABELS: "P0, blocker, P0" },
    });
    assert.equal(record.learnerDefects.openP0, 3);
    assert.deepEqual(
      JSON.parse(record.learnerDefects.evidenceRef).queriedIssueNumbers,
      [11, 12, 13],
    );
    assert.ok(
      client.requests.some((request) => request.includes("/labels/blocker")),
    );
  } finally {
    world.cleanup();
  }
});

test("incomplete learner issue search results fail closed", async () => {
  const world = makeWorld();
  try {
    const search = () => ({
      total_count: 1,
      incomplete_results: true,
      items: [{ number: 11, state: "open" }],
    });
    await assert.rejects(
      produce(world, "learnerDefects", {
        clientOptions: { search },
        env: { AIVO_LEARNER_P0_LABELS: "P0" },
      }),
      /issue search is incomplete/,
    );
  } finally {
    world.cleanup();
  }
});

test("truncated learner issue pagination fails closed", async () => {
  const world = makeWorld();
  try {
    const search = ({ page }) =>
      page === 1
        ? {
            total_count: 2,
            incomplete_results: false,
            items: [{ number: 11, state: "open" }],
          }
        : { total_count: 2, incomplete_results: false, items: [] };
    await assert.rejects(
      produce(world, "learnerDefects", {
        clientOptions: { search },
        env: { AIVO_LEARNER_P0_LABELS: "P0" },
      }),
      /pagination is incomplete/,
    );
  } finally {
    world.cleanup();
  }
});

test("empty learner label configuration is rejected", async () => {
  const world = makeWorld();
  try {
    const client = clientFor(world, "learnerDefects");
    await assert.rejects(
      produce(world, "learnerDefects", {
        client,
        env: { AIVO_LEARNER_P0_LABELS: " , " },
      }),
      /AIVO_LEARNER_P0_LABELS is missing or empty/,
    );
    assert.equal(
      client.requests.some((request) => request.includes("/labels/")),
      false,
    );
  } finally {
    world.cleanup();
  }
});

test("incomplete accessibility coverage is rejected", async () => {
  const world = makeWorld();
  try {
    await assert.rejects(
      produce(world, "accessibilityMatrix", {
        env: {
          AIVO_A11Y_LAUNCH_OBSERVATIONS_JSON: JSON.stringify({
            observations: [],
            legacyRows: [],
            evidenceRef: "fixture://accessibility",
          }),
        },
        loadAccessibility: async () => ({
          launchMatrixCoverage: () => ({
            complete: false,
            unsatisfied: [{ requirement: "screen-reader" }],
          }),
          produceLaunchLedger: () =>
            assert.fail("incomplete coverage must not be produced"),
        }),
      }),
      /accessibility launch matrix incomplete/,
    );
  } finally {
    world.cleanup();
  }
});

test("Focus requirements and evidence are derived from imported external evidence", async () => {
  const world = makeWorld();
  try {
    const evidence = makeFocusEvidence(world);
    const { record } = await produce(world, "focus", {
      env: { AIVO_FOCUS_EVIDENCE_JSON: JSON.stringify(evidence) },
    });
    assert.equal(record.focus.externalRequirementsMet, true);
    assert.equal(
      record.focusRequirements.requirements
        .appleFamilyControlsDistributionEntitlement.granted,
      true,
    );
    assert.equal(
      record.focusRequirements.requirements.physicalDeviceCertification.passed,
      true,
    );
    assert.equal(
      record.focusRequirements.requirements
        .appleFamilyControlsDistributionEntitlement.evidenceRef,
      "fixture://apple-family-controls-approval",
    );
    assert.match(
      record.focus.evidenceRef,
      new RegExp(sha256(Buffer.from(JSON.stringify(evidence)))),
    );
    assert.equal(record.release.gitSha, world.sha);
  } finally {
    world.cleanup();
  }
});

test("tampered Focus entitlement bundle evidence is rejected", async () => {
  const world = makeWorld();
  try {
    const evidence = makeFocusEvidence(world);
    evidence.targets.iosTestFlightDistribution.distributionEntitlementApproval.bundleIds =
      ["com.aivolearning.aivo"];
    await assert.rejects(
      produce(world, "focus", {
        env: { AIVO_FOCUS_EVIDENCE_JSON: JSON.stringify(evidence) },
      }),
      /Focus evidence importer failed with exit code 3/,
    );
  } finally {
    world.cleanup();
  }
});

test("Focus evidence bound to a different candidate SHA is rejected", async () => {
  const world = makeWorld();
  try {
    const evidence = makeFocusEvidence(world, { wrongSha: true });
    await assert.rejects(
      produce(world, "focus", {
        env: { AIVO_FOCUS_EVIDENCE_JSON: JSON.stringify(evidence) },
      }),
      /Focus evidence importer failed with exit code 3/,
    );
  } finally {
    world.cleanup();
  }
});

test("candidate Focus requirement values alone cannot produce a passing block", async () => {
  const world = makeWorld();
  try {
    await assert.rejects(
      produce(world, "focus"),
      /AIVO_FOCUS_EVIDENCE_JSON missing/,
    );
  } finally {
    world.cleanup();
  }
});

test("analytics remains fail-closed when AIVO_ANALYTICS_OBSERVATION_JSON is absent", async () => {
  const world = makeWorld();
  try {
    const { record } = await produce(world, "analytics");
    const written = JSON.parse(
      readFileSync(
        path.join(world.root, "observations/launch-ledger.json"),
        "utf8",
      ),
    );
    assert.deepEqual(record.release, {
      gitSha: world.sha,
      manifestSha256: world.manifestSha256,
      images: world.manifest.images,
      opsImages: world.manifest.opsImages,
      schemaJournals: world.schemaJournals,
    });
    assert.equal(written.release.gitSha, world.sha);
    assert.equal(written.workflowRun.id, RUN_ID);
    assert.equal(written.workflowRun.attempt, RUN_ATTEMPT);
    assert.equal(
      written.workflowRun.path,
      ".github/workflows/launch-ledger-blocks.yml",
    );
    assert.ok(Number.isFinite(Date.parse(written.observedAt)));
    assert.equal(record.analytics.ingestionHealthy, false);
    assert.equal(record.analytics.schemaVersion, null);
    assert.match(record.analytics.evidenceRef, /^missing-input:/);
  } finally {
    world.cleanup();
  }
});

function makeAnalyticsObservation(world, overrides = {}) {
  const base = {
    schema: "aivo.protected-launch-observation/v1",
    kind: "analytics-health",
    candidateSha: world.sha,
    manifestSha256: world.manifestSha256,
    observedAt: new Date(Date.now() - 60_000).toISOString(),
    payload: {
      targetEnvironment: "staging",
      healthSha: world.sha,
      schemaVersion: 1,
      intakeReachable: true,
      validBatchAccepted: true,
      persistedCount: 1,
      distinctSchemaVersions: ["1"],
      wholeBatchRejectionVerified: true,
      rejectedStatus: 400,
      rejectedPartialPersistedCount: 0,
      dedupVerified: true,
      deduplicated: 1,
      persistedAfterReplay: 1,
      evidenceRef: "https://staging.aivo.local/api/learner-analytics#probe-analytics-test",
    },
  };
  return {
    ...base,
    ...overrides,
    payload: {
      ...base.payload,
      ...(overrides.payload ?? {}),
    },
  };
}

test("analytics produces a healthy verified block when a valid observation is supplied", async () => {
  const world = makeWorld();
  try {
    const obs = makeAnalyticsObservation(world);
    const raw = JSON.stringify(obs);
    const { record } = await produce(world, "analytics", {
      env: { AIVO_ANALYTICS_OBSERVATION_JSON: raw },
    });
    assert.equal(record.analytics.gitSha, world.sha);
    assert.equal(record.analytics.schemaVersion, 1);
    assert.equal(record.analytics.ingestionHealthy, true);
    const ref = JSON.parse(record.analytics.evidenceRef);
    assert.equal(ref.observationSchema, "aivo.protected-launch-observation/v1");
    assert.equal(ref.observationKind, "analytics-health");
    assert.equal(ref.observationSha256, sha256(Buffer.from(raw)));
    assert.equal(ref.rejectedPartialPersistedCount, 0);
    assert.equal(ref.deduplicated, 1);
  } finally {
    world.cleanup();
  }
});

test("analytics rejects wrong SHA, wrong manifest, stale/future timestamp, bad schemaVersion, partial batch persist, failed dedup, or malformed JSON", async () => {
  const world = makeWorld();
  try {
    const cases = [
      ["malformed json", "{not-json", /not valid JSON/],
      [
        "wrong sha",
        JSON.stringify(makeAnalyticsObservation(world, { candidateSha: "0".repeat(40) })),
        /candidateSha/,
      ],
      [
        "wrong manifest",
        JSON.stringify(makeAnalyticsObservation(world, { manifestSha256: "f".repeat(64) })),
        /manifestSha256/,
      ],
      [
        "stale observation",
        JSON.stringify(
          makeAnalyticsObservation(world, {
            observedAt: new Date(Date.now() - 48 * 3_600_000).toISOString(),
          }),
        ),
        /stale/,
      ],
      [
        "future observation",
        JSON.stringify(
          makeAnalyticsObservation(world, {
            observedAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          }),
        ),
        /future/,
      ],
      [
        "wrong schemaVersion",
        JSON.stringify(makeAnalyticsObservation(world, { payload: { schemaVersion: 2 } })),
        /schemaVersion must be 1/,
      ],
      [
        "partial batch persist",
        JSON.stringify(
          makeAnalyticsObservation(world, { payload: { rejectedPartialPersistedCount: 1 } }),
        ),
        /whole-batch atomic rejection/,
      ],
      [
        "dedup drift",
        JSON.stringify(makeAnalyticsObservation(world, { payload: { persistedAfterReplay: 2 } })),
        /deduplication/,
      ],
    ];
    for (const [label, raw, pattern] of cases) {
      await assert.rejects(
        produce(world, "analytics", {
          env: { AIVO_ANALYTICS_OBSERVATION_JSON: raw },
        }),
        pattern,
        `expected failure for ${label}`,
      );
    }
  } finally {
    world.cleanup();
  }
});

test("observe-learner-analytics CLI drives health, valid intake, atomic rejection, and dedup replay", async () => {
  const { observeLearnerAnalytics } = await import("../observe-learner-analytics.mjs");
  const world = makeWorld();
  try {
    const persistedKeys = new Set();
    const calls = [];
    const fetchStub = async (url, init = {}) => {
      const u = new URL(url);
      calls.push(`${init.method ?? "GET"} ${u.pathname}`);
      if (u.pathname === "/api/health") {
        return new Response(JSON.stringify({ status: "ok", data: { sha: world.sha } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (u.pathname === "/api/auth/login") {
        return new Response(JSON.stringify({ status: "success" }), {
          status: 200,
          headers: { "content-type": "application/json", "set-cookie": "aivo_session=parent-tok; Path=/" },
        });
      }
      if (u.pathname === "/api/__test__/analytics-probe" && init.method === "POST") {
        const body = JSON.parse(init.body);
        if (body.action === "learner_session") {
          return new Response(JSON.stringify({ ok: true, learnerId: "learner-1" }), {
            status: 200,
            headers: { "content-type": "application/json", "set-cookie": "aivo_session=learner-tok; Path=/" },
          });
        }
        if (body.action === "cleanup") {
          for (const k of [...persistedKeys]) {
            if (k.startsWith(body.keyPrefix)) persistedKeys.delete(k);
          }
          return new Response(JSON.stringify({ ok: true, deleted: 1 }), { status: 200 });
        }
      }
      if (u.pathname === "/api/learner-analytics") {
        const body = JSON.parse(init.body);
        const hasProhibited = body.events.some((e) => e.props && "studentName" in e.props);
        if (hasProhibited) {
          return new Response(
            JSON.stringify({ status: "error", error: { code: "BAD_BATCH", message: "prohibited" } }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        let accepted = 0;
        let deduplicated = 0;
        for (const e of body.events) {
          if (persistedKeys.has(e.idempotencyKey)) deduplicated += 1;
          else {
            persistedKeys.add(e.idempotencyKey);
            accepted += 1;
          }
        }
        return new Response(JSON.stringify({ status: "success", data: { accepted, deduplicated } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (u.pathname === "/api/__test__/analytics-probe") {
        const prefix = u.searchParams.get("keyPrefix");
        const matches = [...persistedKeys].filter((k) => k.startsWith(prefix));
        return new Response(
          JSON.stringify({
            ok: true,
            schemaVersion: 1,
            matchedRows: matches.length,
            distinctSchemaVersions: matches.length > 0 ? ["1"] : [],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    };

    const obs = await observeLearnerAnalytics({
      baseUrl: "https://staging.aivo.local",
      sha: world.sha,
      manifestSha256: world.manifestSha256,
      targetEnvironment: "staging",
      fixtureAuthToken: "fix-tok",
      email: "parent@aivo.local",
      password: "secret",
      learnerId: "learner-1",
      out: path.join(world.root, "observations/analytics.json"),
      fetchImpl: fetchStub,
      now: () => new Date(Date.now() - 60_000),
      runId: "test1234",
    });

    const { record } = await produce(world, "analytics", {
      env: { AIVO_ANALYTICS_OBSERVATION_JSON: JSON.stringify(obs) },
    });
    assert.equal(record.analytics.ingestionHealthy, true);
    assert.equal(record.analytics.schemaVersion, 1);
    assert.equal(persistedKeys.size, 0, "cleanup removed synthetic probe rows");
    assert.ok(calls.includes("POST /api/learner-analytics"));
  } finally {
    world.cleanup();
  }
});

const SCOPE_DECISION_PATH = "docs/release/focus-scope-decision.json";
const completeDecision = () => ({
  schema: "aivo.focus-scope-decision/v1",
  decision: "focus-out-of-scope",
  approvers: {
    product: "Product Owner",
    legal: "Legal Owner",
    accessibility: "Accessibility Owner",
  },
  approvalRef: "fixture://approvals/focus-scope",
  approvedAt: "2026-01-01",
});
const decisionBytes = (decision) =>
  Buffer.from(`${JSON.stringify(decision, null, 2)}\n`);

// The record is committed only after the product, legal and accessibility
// owners approve leaving Focus out. Whenever one is committed, it must be
// complete, and an approvalRef that names a repository file must name one
// that is committed too.
test("a committed Focus scope decision record is complete and its approval reference exists", () => {
  const tracked = execFileSync(
    "git",
    ["-C", ROOT, "ls-files", "--", SCOPE_DECISION_PATH],
    { encoding: "utf8" },
  ).trim();
  if (tracked === "") return;
  const record = JSON.parse(readFileSync(path.join(ROOT, SCOPE_DECISION_PATH), "utf8"));
  assert.deepEqual(focusScopeDecisionProblems(record), []);
  const ref = record.approvalRef.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(ref)) {
    const refTracked = execFileSync(
      "git",
      ["-C", ROOT, "ls-files", "--", ref],
      { encoding: "utf8" },
    ).trim();
    assert.equal(refTracked, ref, `approvalRef ${ref} must be a committed file`);
  }
});

test("a complete committed scope decision writes inclusive:false naming the decision, without Focus evidence", async () => {
  const bytes = decisionBytes(completeDecision());
  const world = makeWorld({ files: { [SCOPE_DECISION_PATH]: bytes } });
  try {
    const { record } = await produce(world, "focus");
    assert.equal(record.focus.inclusive, false);
    assert.equal(record.focus.gitSha, world.sha);
    assert.equal(record.focus.externalRequirementsMet, undefined);
    assert.equal(record.focusRequirements, undefined);
    assert.deepEqual(record.focus.scopeDecision, {
      path: SCOPE_DECISION_PATH,
      sha256: sha256(bytes),
      ...completeDecision(),
    });
    assert.deepEqual(JSON.parse(record.focus.evidenceRef), {
      scopeDecisionPath: SCOPE_DECISION_PATH,
      scopeDecisionSha256: sha256(bytes),
      approvalRef: "fixture://approvals/focus-scope",
    });
    assert.equal(record.focus.reviewer, REVIEWER);
    const written = JSON.parse(
      readFileSync(
        path.join(world.root, "observations/launch-ledger.json"),
        "utf8",
      ),
    );
    assert.deepEqual(written, record);
  } finally {
    world.cleanup();
  }
});

for (const [name, change] of [
  ["no legal approver", (d) => delete d.approvers.legal],
  ["no product approver", (d) => delete d.approvers.product],
  ["blank accessibility approver", (d) => (d.approvers.accessibility = "")],
  ["no approval reference", (d) => delete d.approvalRef],
  ["no approval date", (d) => delete d.approvedAt],
  ["unparseable approval date", (d) => (d.approvedAt = "last week")],
  ["approval dated in the future", (d) => (d.approvedAt = "2999-01-01")],
  ["another decision", (d) => (d.decision = "focus-in-scope")],
  ["another schema", (d) => (d.schema = "aivo.focus-scope-decision/v0")],
]) {
  test(`an incomplete scope decision fails closed and writes nothing: ${name}`, async () => {
    const decision = completeDecision();
    change(decision);
    const world = makeWorld({
      files: { [SCOPE_DECISION_PATH]: decisionBytes(decision) },
    });
    try {
      await assert.rejects(
        produce(world, "focus"),
        /focus-scope-decision\.json is incomplete/,
      );
      assert.throws(() =>
        readFileSync(path.join(world.root, "observations/launch-ledger.json")),
      );
    } finally {
      world.cleanup();
    }
  });
}

test("a scope decision that is not valid JSON fails closed", async () => {
  const world = makeWorld({
    files: { [SCOPE_DECISION_PATH]: Buffer.from("{ not json") },
  });
  try {
    await assert.rejects(
      produce(world, "focus"),
      /focus-scope-decision\.json is not valid JSON/,
    );
  } finally {
    world.cleanup();
  }
});

test("a scope decision supplied alongside Focus evidence is refused", async () => {
  const world = makeWorld({
    files: { [SCOPE_DECISION_PATH]: decisionBytes(completeDecision()) },
  });
  try {
    const evidence = makeFocusEvidence(world);
    await assert.rejects(
      produce(world, "focus", {
        env: { AIVO_FOCUS_EVIDENCE_JSON: JSON.stringify(evidence) },
      }),
      /takes Focus out of scope, but Focus evidence was also supplied/,
    );
  } finally {
    world.cleanup();
  }
});

test("an uncommitted scope decision file is ignored: the release stays Focus-inclusive", async () => {
  const world = makeWorld({
    untracked: { [SCOPE_DECISION_PATH]: decisionBytes(completeDecision()) },
  });
  try {
    await assert.rejects(
      produce(world, "focus"),
      /AIVO_FOCUS_EVIDENCE_JSON missing/,
    );
    const evidence = makeFocusEvidence(world);
    const { record } = await produce(world, "focus", {
      env: { AIVO_FOCUS_EVIDENCE_JSON: JSON.stringify(evidence) },
    });
    assert.equal(record.focus.inclusive, true);
    assert.equal(record.focus.scopeDecision, undefined);
  } finally {
    world.cleanup();
  }
});
