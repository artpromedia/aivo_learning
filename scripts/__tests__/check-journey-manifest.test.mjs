// =============================================================================
// check-journey-manifest.test.mjs
// -----------------------------------------------------------------------------
// Offline regression tests for scripts/ci/check-journey-manifest.mjs (the
// executable journey-contract gate, AIVO-DR-0021-C Prompt 4). Each case builds
// a throwaway repo tree (fixture schema.ts + evidence files + manifest YAML)
// and asserts the validator FAILS with the right finding — so the gate can
// never rot into "passes because it stopped looking".
//
// Proves red for: unknown fixture alias, required platform with neither
// evidence nor debt, evidence path missing on disk, expired debt, duplicate
// journey ids, P0 product debt on a required platform, zero journeys for a
// required role. Proves green for: the pristine fixture manifest, valid
// (unexpired) debt, P0 environment-bound ("device-lab:") debt — and, as a
// meta-test, the REAL checked-in manifest against the REAL repo.
//
// Run: node --test scripts/__tests__/check-journey-manifest.test.mjs
// =============================================================================

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const VALIDATOR = path.join(REPO_ROOT, "scripts", "ci", "check-journey-manifest.mjs");

const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "journey-manifest-"));
after(() => {
  try {
    fs.rmSync(SCRATCH, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

// ---------------------------------------------------------------------------
// Fixture repo builder
// ---------------------------------------------------------------------------

let caseNo = 0;

/** Minimal fixture-alias contract the validator extracts aliases from. */
const SCHEMA_TS = `
export const FIXTURE_ALIASES = [
  "parent.primary",
  "learner.alpha",
  "learner.pin",
  "teacher.primary",
  "therapist.primary",
  "caregiver.primary",
] as const;
`;

const MAESTRO_LOGIN_FLOW = `appId: com.aivo.mobile
name: login-parent
tags:
  - login
---
- launchApp
`;

const MAESTRO_NIGHTLY_FLOW = `appId: com.aivo.mobile
name: parent-journey
tags:
  - parent
  - journey
---
- launchApp
`;

/**
 * One journey entry in the manifest YAML subset. `evidenceLines` are the
 * (pre-indented at 6/8 columns) lines under `evidence:`.
 */
function journeyYaml({ id, role, criticality = "P1", platforms = "[web]", aliases = "[parent.primary]", evidenceLines }) {
  return `  - id: ${id}
    role: ${role}
    feature: testing
    criticality: ${criticality}
    requiredEntitlement: null
    webRoute: /x/${id}
    mobileScreen: Stub
    entrySource: direct-url
    requiredPlatforms: ${platforms}
    fixtureAliases: ${aliases}
    backendReads: []
    backendWrites: []
    expectedStates:
      success: s
      empty: s
      wrongRole: s
      forbidden: s
      notFound: s
      offlineOrServerError: s
    backCancelBehavior: back returns
    requiredAuditEvent: null
    requiredTestIds: []
    evidence:
${evidenceLines}
`;
}

const GOOD_WEB_EVIDENCE = "      webPlaywrightSpec: e2e/tests/stub.spec.ts";

/** The five-role floor the validator enforces even when requiredRoles forgets a role. */
function baseJourneys(overrides = {}) {
  const mk = (id, role, extra = {}) =>
    journeyYaml({ id, role, evidenceLines: GOOD_WEB_EVIDENCE, ...extra });
  return {
    parent: overrides.parent ?? mk("parent-base", "parent"),
    learner: overrides.learner ?? mk("learner-base", "learner"),
    teacher: overrides.teacher ?? mk("teacher-base", "teacher"),
    therapist: overrides.therapist ?? mk("therapist-base", "therapist"),
    caregiver: overrides.caregiver ?? mk("caregiver-base", "caregiver"),
  };
}

/** The fixture contract revision the throwaway repo declares. */
const REQUIRED_STATE_REVISION = "r2026-08-20.1";

function manifestYaml(journeyBlocks, { extraJourneys = "", fixtureRevision = REQUIRED_STATE_REVISION } = {}) {
  return `manifestVersion: 1
revision: r2026-08-20.1
fixtureRevision: ${fixtureRevision}
requiredRoles: [parent, learner, teacher, therapist, caregiver]
journeys:
${Object.values(journeyBlocks).join("")}${extraJourneys}`;
}

/** Materialize a fixture repo tree and run the validator against it. */
function runValidator(manifestText, { dropJourney } = {}) {
  const root = path.join(SCRATCH, `case-${caseNo++}`);
  fs.mkdirSync(path.join(root, "e2e", "fixtures"), { recursive: true });
  fs.mkdirSync(path.join(root, "e2e", "journeys"), { recursive: true });
  fs.mkdirSync(path.join(root, "e2e", "tests"), { recursive: true });
  fs.mkdirSync(path.join(root, "apps", "mobile", ".maestro", "flows"), { recursive: true });
  fs.writeFileSync(path.join(root, "e2e", "fixtures", "schema.ts"), SCHEMA_TS);
  fs.writeFileSync(
    path.join(root, "e2e", "fixtures", "required-state.yaml"),
    `revision: ${REQUIRED_STATE_REVISION}\n`,
  );
  fs.writeFileSync(path.join(root, "e2e", "tests", "stub.spec.ts"), "// evidence stub\n");
  fs.writeFileSync(path.join(root, "apps", "mobile", ".maestro", "flows", "login-parent.yaml"), MAESTRO_LOGIN_FLOW);
  fs.writeFileSync(path.join(root, "apps", "mobile", ".maestro", "flows", "parent-journey.yaml"), MAESTRO_NIGHTLY_FLOW);
  const manifestPath = path.join(root, "e2e", "journeys", "journey-manifest.yaml");
  fs.writeFileSync(manifestPath, manifestText);
  void dropJourney;
  const res = spawnSync(
    "node",
    [VALIDATOR, "--repo-root", root, "--manifest", manifestPath, "--today", "2026-08-20"],
    { encoding: "utf8" },
  );
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

// ---------------------------------------------------------------------------
// Green baselines
// ---------------------------------------------------------------------------

test("pristine fixture manifest passes (exit 0)", () => {
  const { code, out } = runValidator(manifestYaml(baseJourneys()));
  assert.equal(code, 0, out);
  assert.match(out, /OK: 5 journeys validated/);
});

test("valid (unexpired) debt on a required platform passes", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      platforms: "[web, android]",
      evidenceLines: `${GOOD_WEB_EVIDENCE}
      androidMaestroFlow:
        debt: "no Maestro flow exercises this surface yet"
        expires: "2099-01-01"
        owner: e2e-platform`,
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 0, out);
  assert.match(out, /accepted coverage debt: 1 total/);
});

test("P0 with environment-bound (device-lab:) debt passes", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      criticality: "P0",
      platforms: "[web, ios]",
      evidenceLines: `${GOOD_WEB_EVIDENCE}
      iosMaestroFlow:
        debt: "device-lab: no iOS simulator lane runs this tag"
        expires: "2099-01-01"
        owner: e2e-platform`,
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 0, out);
});

// ---------------------------------------------------------------------------
// Planted defects → red, with the right finding
// ---------------------------------------------------------------------------

test("unknown fixture alias fails naming the alias", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      aliases: "[parent.primary, learner.zzz]",
      evidenceLines: GOOD_WEB_EVIDENCE,
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /unknown fixture alias learner\.zzz/);
});

test("required platform with neither evidence nor debt fails", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      platforms: "[web, android]",
      evidenceLines: GOOD_WEB_EVIDENCE, // android entirely absent
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /required platform android has neither an evidence file nor a debt object/);
});

test("evidence path that does not exist on disk fails", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      evidenceLines: "      webPlaywrightSpec: e2e/tests/i-do-not-exist.spec.ts",
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /path does not exist on disk: e2e\/tests\/i-do-not-exist\.spec\.ts/);
});

test("debt past its expiry fails", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      platforms: "[web, android]",
      evidenceLines: `${GOOD_WEB_EVIDENCE}
      androidMaestroFlow:
        debt: "stale accepted gap"
        expires: "2020-01-01"
        owner: e2e-platform`,
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /debt expired 2020-01-01/);
});

test("duplicate journey ids fail", () => {
  const journeys = baseJourneys();
  const dup = journeyYaml({ id: "parent-base", role: "parent", evidenceLines: GOOD_WEB_EVIDENCE });
  const { code, out } = runValidator(manifestYaml(journeys, { extraJourneys: dup }));
  assert.equal(code, 1, out);
  assert.match(out, /duplicate journey id parent-base/);
});

test("criticality P0 with PRODUCT debt on a required platform fails", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({
      id: "parent-base",
      role: "parent",
      criticality: "P0",
      platforms: "[web, android]",
      evidenceLines: `${GOOD_WEB_EVIDENCE}
      androidMaestroFlow:
        debt: "no Maestro flow exercises this surface yet"
        expires: "2099-01-01"
        owner: e2e-platform`,
    }),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /criticality P0 with product debt on required platform android/);
});

test("zero journeys for a required role fails (role floor)", () => {
  const journeys = baseJourneys();
  delete journeys.learner; // requiredRoles still lists learner — and the floor would catch it regardless
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /zero journeys for required role learner/);
});

test("null mobileScreen without approvedSurfaceDifference fails", () => {
  const journeys = baseJourneys({
    parent: journeyYaml({ id: "parent-base", role: "parent", evidenceLines: GOOD_WEB_EVIDENCE }).replace(
      "mobileScreen: Stub",
      "mobileScreen: null",
    ),
  });
  const { code, out } = runValidator(manifestYaml(journeys));
  assert.equal(code, 1, out);
  assert.match(out, /mobileScreen is null without an approvedSurfaceDifference/);
});

// ---------------------------------------------------------------------------
// Meta-test: the REAL checked-in manifest is internally honest
// ---------------------------------------------------------------------------

test("a fixtureRevision behind required-state.yaml fails (stale fixture identity)", () => {
  const { code, out } = runValidator(
    manifestYaml(baseJourneys(), { fixtureRevision: "r2026-08-19.1" }),
  );
  assert.equal(code, 1, out);
  assert.match(out, /fixtureRevision r2026-08-19\.1 ≠ e2e\/fixtures\/required-state\.yaml revision r2026-08-20\.1/);
});

test("a malformed fixtureRevision fails", () => {
  const { code, out } = runValidator(manifestYaml(baseJourneys(), { fixtureRevision: "latest" }));
  assert.equal(code, 1, out);
  assert.match(out, /fixtureRevision must look like/);
});

test("the real e2e/journeys/journey-manifest.yaml passes against the real repo", () => {
  const res = spawnSync("node", [VALIDATOR, "--quiet"], { cwd: REPO_ROOT, encoding: "utf8" });
  assert.equal(res.status, 0, `${res.stdout}${res.stderr}`);
});
