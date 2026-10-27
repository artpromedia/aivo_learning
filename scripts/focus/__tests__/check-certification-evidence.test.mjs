/**
 * Self-test for the Focus physical-certification gate — the house
 * mutation-proof pattern: prove the gate fails closed on every gap class it
 * exists to catch, and passes ONLY a complete, real-hardware run. The gate
 * validating fabricated fixtures here is exactly the point: these runs never
 * touch the real ledger, they prove the validator cannot rot into "passes
 * because it stopped looking".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DISTRIBUTION_BUNDLES,
  FOCUS_APP_GROUP,
  TARGET_STEPS,
} from "../certification-contract.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const SCRIPT = path.join(
  ROOT,
  "scripts",
  "focus",
  "check-certification-evidence.mjs",
);
const LEDGER_REL = "docs/release/focus-certification-evidence.json";

const realLedger = JSON.parse(
  fs.readFileSync(path.join(ROOT, LEDGER_REL), "utf8"),
);

// Recent-by-construction so the freshness policy (audit F12) never turns
// these fixtures into calendar time-bombs.
const RUN_STARTED_AT = new Date(Date.now() - 2 * 3600_000).toISOString();
const RUN_COMPLETED_AT = new Date(Date.now() - 3600_000).toISOString();

function passingRun(capability) {
  return {
    buildId: "eas-build-01998877",
    gitSha: "a".repeat(40),
    deviceModel: "AIVO Pad P1",
    osVersion: "AivoOS 1.0.0-user",
    capability,
    result: "passed",
    startedAt: RUN_STARTED_AT,
    completedAt: RUN_COMPLETED_AT,
    evidenceRef: "https://ci.example/runs/12345",
    operator: "release-owner",
    reviewer: "independent-fixture-reviewer",
    reviewedAt: RUN_COMPLETED_AT,
    binarySha256: "b".repeat(64),
    configurationSha256: "c".repeat(64),
    manifestSha256: "d".repeat(64),
    evidenceSha256: "e".repeat(64),
    emergencySurfaceReachable: true,
    posture: {
      buildType: "user",
      selinux: "Enforcing",
      imageSha256: "f".repeat(64),
    },
    distributionSigning: {
      teamId: "TESTTEAM01",
      ipaSha256: "b".repeat(64),
      bundles: DISTRIBUTION_BUNDLES.map((bundleId) => ({
        bundleId,
        teamId: "TESTTEAM01",
        profileType: "distribution",
        familyControls: true,
        appGroups: [FOCUS_APP_GROUP],
        profileUuid: "00000000-0000-4000-8000-000000000008",
        profileSha256: "c".repeat(64),
        entitlementsSha256: "d".repeat(64),
        signerSha256: "e".repeat(64),
        evidenceRef: "fixture://signing",
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })),
    },
    steps: [],
  };
}

/** Run the gate against a COPY of the repo layout with a mutated ledger. */
function runGate(mutate, extraArgs = [], granted = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "focus-cert-"));
  fs.mkdirSync(path.join(dir, "docs", "release"), { recursive: true });
  fs.mkdirSync(path.join(dir, "docs", "focus"), { recursive: true });
  fs.mkdirSync(path.join(dir, "scripts", "focus"), { recursive: true });
  fs.copyFileSync(
    SCRIPT,
    path.join(dir, "scripts", "focus", "check-certification-evidence.mjs"),
  );
  fs.copyFileSync(
    path.join(ROOT, "scripts/focus/certification-contract.mjs"),
    path.join(dir, "scripts/focus/certification-contract.mjs"),
  );
  fs.writeFileSync(
    path.join(dir, "docs/release/focus-external-requirements.json"),
    JSON.stringify({
      appleFamilyControlsDistributionEntitlement: {
        granted,
        evidenceRef: "fixture://not-apple-approval",
        timestamp: RUN_COMPLETED_AT,
      },
    }),
  );
  fs.copyFileSync(
    path.join(ROOT, "docs", "focus", "certification.md"),
    path.join(dir, "docs", "focus", "certification.md"),
  );
  const ledger = structuredClone(realLedger);
  mutate(ledger);
  fs.writeFileSync(path.join(dir, LEDGER_REL), JSON.stringify(ledger, null, 2));
  try {
    execFileSync(
      process.execPath,
      [
        path.join(dir, "scripts", "focus", "check-certification-evidence.mjs"),
        "--quiet",
        ...extraArgs,
      ],
      {
        cwd: dir,
        encoding: "utf8",
        env: { ...process.env, AIVO_CANDIDATE_SHA: "" },
      },
    );
    return 0;
  } catch (error) {
    return error.status ?? 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function completeAll(ledger) {
  const capabilities = {
    aivoPadUserBuild: "aivoos_verified",
    managedAndroidDeviceOwner: "managed_android_lock_task",
    standardAndroidPinning: "android_screen_pinning",
    iosFamilyControlsDev: "ios_family_controls",
    iosTestFlightDistribution: "ios_family_controls",
  };
  for (const [name, target] of Object.entries(ledger.targets)) {
    const run = passingRun(capabilities[name]);
    run.steps = target.requiredSteps.map((id) => ({
      id,
      result: "passed",
      at: RUN_COMPLETED_AT,
    }));
    target.run = run;
    if (name === "iosTestFlightDistribution") {
      target.distributionEntitlementApproval = {
        granted: true,
        candidateSha: run.gitSha,
        manifestSha256: run.manifestSha256,
        bundleIds: DISTRIBUTION_BUNDLES,
        evidenceRef: "fixture://apple-distribution-approval",
        timestamp: RUN_COMPLETED_AT,
      };
    }
  }
}

test("the committed ledger fails closed (exit 3) — no run is recorded yet", () => {
  assert.equal(
    runGate(() => {}),
    3,
  );
});

test("canonical requirements match every documented procedure, including native death/deadline drills", () => {
  const doc = fs.readFileSync(
    path.join(ROOT, "docs/focus/certification.md"),
    "utf8",
  );
  for (const [name, ids] of Object.entries(TARGET_STEPS)) {
    assert.deepEqual(realLedger.targets[name].requiredSteps, ids);
    for (const id of ids) assert.ok(doc.includes(`| \`${id}\``), id);
  }
});

test("distribution bundle identities are locked to the canonical store contract and Focus plugin", () => {
  const contract = fs.readFileSync(
    path.join(ROOT, "packages/mobile-store-contract/src/index.ts"),
    "utf8",
  );
  const plugin = fs.readFileSync(
    path.join(ROOT, "apps/mobile/plugins/withAivoFocus.js"),
    "utf8",
  );
  assert.ok(contract.includes(`"${DISTRIBUTION_BUNDLES[0]}"`));
  assert.ok(plugin.includes(FOCUS_APP_GROUP));
  for (const id of DISTRIBUTION_BUNDLES.slice(1))
    assert.ok(plugin.includes(`bundleSuffix: "${id.split(".").at(-1)}"`));
});

test("a reduced ledger cannot choose its own easier pass criteria", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.aivoPadUserBuild.requiredSteps.pop();
      ledger.targets.aivoPadUserBuild.run.steps.pop();
    }),
    1,
  );
});

test("a failed duplicated step cannot be overwritten by a later pass", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      const t = ledger.targets.aivoPadUserBuild;
      t.run.steps.unshift({ ...t.run.steps[0], result: "failed" });
    }),
    3,
  );
});

for (const patch of [
  { binarySha256: "" },
  { manifestSha256: "" },
  { reviewer: "release-owner" },
  { operator: "pending" },
  { emergencySurfaceReachable: false },
  { completedAt: "2099-01-01T00:00:00Z" },
  {
    posture: {
      buildType: "userdebug",
      selinux: "Permissive",
      imageSha256: "f".repeat(64),
    },
  },
]) {
  test(`hardware observation rejects ${JSON.stringify(patch)}`, () => {
    assert.equal(
      runGate((ledger) => {
        completeAll(ledger);
        Object.assign(ledger.targets.aivoPadUserBuild.run, patch);
      }),
      3,
    );
  });
}

test("step timestamps must belong to the actual run", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.aivoPadUserBuild.run.steps[0].at = "2000-01-01T00:00:00Z";
    }),
    3,
  );
});

test("all signed distribution targets, entitlements, profile types and digests are mandatory", () => {
  for (const change of [
    (s) => s.bundles.pop(),
    (s) => s.bundles.push(s.bundles[0]),
    (s) => (s.bundles[1].familyControls = false),
    (s) => (s.bundles[2].profileType = "development"),
    (s) => (s.bundles[3].expiresAt = "2000-01-01"),
    (s) => (s.bundles[0].appGroups = []),
    (s) => (s.ipaSha256 = "f".repeat(64)),
    (s) => (s.bundles[1].teamId = "OTHERTEAM1"),
    (s) => (s.bundles[2].signerSha256 = ""),
  ]) {
    assert.equal(
      runGate((ledger) => {
        completeAll(ledger);
        change(
          ledger.targets.iosTestFlightDistribution.run.distributionSigning,
        );
      }),
      3,
    );
  }
});

test("candidate readiness values do not override independently imported entitlement evidence", () => {
  assert.equal(runGate(completeAll, [], false), 0);
});

test("the candidate readiness ledger alone cannot supply Apple distribution approval", () => {
  assert.equal(
    runGate(
      (ledger) => {
        completeAll(ledger);
        delete ledger.targets.iosTestFlightDistribution
          .distributionEntitlementApproval;
      },
      [],
      true,
    ),
    3,
  );
});

for (const [name, change] of [
  [
    "wrong candidate",
    (approval) => {
      approval.candidateSha = "f".repeat(40);
    },
  ],
  [
    "wrong manifest",
    (approval) => {
      approval.manifestSha256 = "f".repeat(64);
    },
  ],
  [
    "wrong bundle identity",
    (approval) => {
      approval.bundleIds = ["com.aivolearning.aivo"];
    },
  ],
  [
    "missing evidence reference",
    (approval) => {
      approval.evidenceRef = "";
    },
  ],
]) {
  test(`external distribution entitlement approval rejects ${name}`, () => {
    assert.equal(
      runGate((ledger) => {
        completeAll(ledger);
        change(
          ledger.targets.iosTestFlightDistribution
            .distributionEntitlementApproval,
        );
      }),
      3,
    );
  });
}

test("external artifact manifest must equal the frozen manifest supplied by the verified producer", () => {
  assert.equal(
    runGate(completeAll, [
      "--sha",
      "a".repeat(40),
      "--manifest-sha256",
      "d".repeat(64),
    ]),
    0,
  );
  assert.equal(
    runGate(completeAll, [
      "--sha",
      "a".repeat(40),
      "--manifest-sha256",
      "c".repeat(64),
    ]),
    3,
  );
  assert.equal(runGate(completeAll, ["--manifest-sha256", "short"]), 1);
});

test("canonical requirements match every documented procedure, including native death/deadline drills", () => {
  const doc = fs.readFileSync(path.join(ROOT, "docs/focus/certification.md"), "utf8");
  for (const [name, ids] of Object.entries(TARGET_STEPS)) {
    assert.deepEqual(realLedger.targets[name].requiredSteps, ids);
    for (const id of ids) assert.ok(doc.includes(`| \`${id}\``), id);
  }
});

test("distribution bundle identities are locked to the canonical store contract and Focus plugin", () => {
  const contract = fs.readFileSync(path.join(ROOT, "packages/mobile-store-contract/src/index.ts"), "utf8");
  const plugin = fs.readFileSync(path.join(ROOT, "apps/mobile/plugins/withAivoFocus.js"), "utf8");
  assert.ok(contract.includes(`"${DISTRIBUTION_BUNDLES[0]}"`));
  assert.ok(plugin.includes(FOCUS_APP_GROUP));
  for (const id of DISTRIBUTION_BUNDLES.slice(1)) assert.ok(plugin.includes(`bundleSuffix: "${id.split(".").at(-1)}"`));
});

test("a reduced ledger cannot choose its own easier pass criteria", () => {
  assert.equal(runGate((ledger) => { completeAll(ledger); ledger.targets.aivoPadUserBuild.requiredSteps.pop(); ledger.targets.aivoPadUserBuild.run.steps.pop(); }), 1);
});

test("a failed duplicated step cannot be overwritten by a later pass", () => {
  assert.equal(runGate((ledger) => { completeAll(ledger); const t = ledger.targets.aivoPadUserBuild; t.run.steps.unshift({ ...t.run.steps[0], result: "failed" }); }), 3);
});

for (const patch of [{ binarySha256: "" }, { manifestSha256: "" }, { reviewer: "release-owner" }, { operator: "pending" }, { emergencySurfaceReachable: false }, { completedAt: "2099-01-01T00:00:00Z" }, { posture: { buildType: "userdebug", selinux: "Permissive", imageSha256: "f".repeat(64) } }]) {
  test(`hardware observation rejects ${JSON.stringify(patch)}`, () => {
    assert.equal(runGate((ledger) => { completeAll(ledger); Object.assign(ledger.targets.aivoPadUserBuild.run, patch); }), 3);
  });
}

test("step timestamps must belong to the actual run", () => {
  assert.equal(runGate((ledger) => { completeAll(ledger); ledger.targets.aivoPadUserBuild.run.steps[0].at = "2000-01-01T00:00:00Z"; }), 3);
});

test("all signed distribution targets, entitlements, profile types and digests are mandatory", () => {
  for (const change of [(s) => s.bundles.pop(), (s) => s.bundles.push(s.bundles[0]), (s) => s.bundles[1].familyControls = false, (s) => s.bundles[2].profileType = "development", (s) => s.bundles[3].expiresAt = "2000-01-01", (s) => s.bundles[0].appGroups = [], (s) => s.ipaSha256 = "f".repeat(64), (s) => s.bundles[1].teamId = "OTHERTEAM1", (s) => s.bundles[2].signerSha256 = ""]) {
    assert.equal(runGate((ledger) => { completeAll(ledger); change(ledger.targets.iosTestFlightDistribution.run.distributionSigning); }), 3);
  }
});

test("even a complete signed fixture cannot substitute for missing Apple distribution approval", () => {
  assert.equal(runGate(completeAll, [], false), 3);
});

test("external artifact manifest must equal the frozen manifest supplied by the verified producer", () => {
  assert.equal(runGate(completeAll, ["--sha", "a".repeat(40), "--manifest-sha256", "d".repeat(64)]), 0);
  assert.equal(runGate(completeAll, ["--sha", "a".repeat(40), "--manifest-sha256", "c".repeat(64)]), 3);
  assert.equal(runGate(completeAll, ["--manifest-sha256", "short"]), 1);
});

test("a COMPLETE run on every target passes (exit 0)", () => {
  assert.equal(runGate(completeAll), 0);
});

test("a skipped step fails the target — certification cannot pass with a skipped step", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.managedAndroidDeviceOwner.run.steps.pop();
    }),
    3,
  );
});

test("a failed step fails even when the overall result claims passed", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.aivoPadUserBuild.run.steps[0].result = "failed";
    }),
    3,
  );
});

test("an emulator deviceModel is refused — physical certification means hardware", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.standardAndroidPinning.run.deviceModel =
        "Android Emulator (Pixel 7 API 34)";
    }),
    3,
  );
});

test("a missing evidenceRef is refused — unverifiable claims are not evidence", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.iosFamilyControlsDev.run.evidenceRef = "";
    }),
    3,
  );
});

test("the wrong capability for a target is refused", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.aivoPadUserBuild.run.capability = "in_app_focus_only";
    }),
    3,
  );
});

test("buildId 'latest' is refused — the run must pin the exact build", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.iosTestFlightDistribution.run.buildId = "latest";
    }),
    3,
  );
});

test("a short git sha is refused", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.aivoPadUserBuild.run.gitSha = "abc123";
    }),
    3,
  );
});

test("a step id outside the procedure is refused — run and procedure must not drift", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      ledger.targets.aivoPadUserBuild.run.steps.push({
        id: "improvised_extra",
        result: "passed",
        at: "2026-08-30T10:30:00Z",
      });
    }),
    3,
  );
});

test("a deleted target is a broken input (exit 1), not a pass", () => {
  assert.equal(
    runGate((ledger) => {
      completeAll(ledger);
      delete ledger.targets.iosTestFlightDistribution;
    }),
    1,
  );
});

test("an unparseable ledger is a broken input (exit 1) — absence is never success", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "focus-cert-"));
  fs.mkdirSync(path.join(dir, "docs", "release"), { recursive: true });
  fs.mkdirSync(path.join(dir, "scripts", "focus"), { recursive: true });
  fs.copyFileSync(
    SCRIPT,
    path.join(dir, "scripts", "focus", "check-certification-evidence.mjs"),
  );
  fs.writeFileSync(path.join(dir, LEDGER_REL), "{not json");
  fs.copyFileSync(
    path.join(ROOT, "scripts/focus/certification-contract.mjs"),
    path.join(dir, "scripts/focus/certification-contract.mjs"),
  );
  let code = 0;
  try {
    execFileSync(
      process.execPath,
      [
        path.join(dir, "scripts", "focus", "check-certification-evidence.mjs"),
        "--quiet",
      ],
      { cwd: dir, encoding: "utf8" },
    );
  } catch (error) {
    code = error.status ?? 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(code, 1);
});

test("every runbook target prints from the committed procedure doc", () => {
  for (const target of Object.keys(realLedger.targets)) {
    const out = execFileSync(process.execPath, [SCRIPT, "--runbook", target], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.ok(
      out.includes("| step id |"),
      `runbook for ${target} must include its step table`,
    );
    // Every required step id appears in the printed procedure.
    for (const id of realLedger.targets[target].requiredSteps) {
      assert.ok(
        out.includes(`\`${id}\``),
        `runbook for ${target} is missing step ${id}`,
      );
    }
  }
});

/* --------------- candidate binding + freshness (audit F12) --------------- */

test("a complete ledger passes when bound to the SHA it certifies", () => {
  assert.equal(runGate(completeAll, ["--sha", "a".repeat(40)]), 0);
});

test("a run for ANOTHER commit is rejected as mismatched proof when a candidate is named", () => {
  assert.equal(runGate(completeAll, ["--sha", "b".repeat(40)]), 3);
});

test("a malformed candidate sha is a broken invocation, not a pass", () => {
  assert.equal(runGate(completeAll, ["--sha", "not-a-sha"]), 1);
});

test("evidence older than the freshness policy is rejected; a wider explicit policy admits it", () => {
  const stale = (ledger) => {
    completeAll(ledger);
    const past = new Date(Date.now() - 60 * 86_400_000).toISOString();
    for (const target of Object.values(ledger.targets)) {
      target.run.startedAt = past;
      target.run.completedAt = past;
      for (const step of target.run.steps) step.at = past;
    }
  };
  assert.equal(
    runGate(stale),
    3,
    "60-day-old proof fails the default 30-day policy",
  );
  assert.equal(
    runGate(stale, ["--max-age-days", "90"]),
    0,
    "an explicit wider policy admits it",
  );
  assert.equal(
    runGate(completeAll, ["--max-age-days", "0"]),
    1,
    "a nonsensical policy is refused",
  );
});
