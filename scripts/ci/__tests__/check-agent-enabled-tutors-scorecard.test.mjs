// =============================================================================
// check-agent-enabled-tutors-scorecard.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for scripts/ci/check-agent-enabled-tutors-scorecard.mjs.
// Covers the real committed Helm + ConfigMap state plus planted defects:
// failing tutor, hardFail tutor, missing tutor, tutor-svc vs ai-svc drift,
// uncertified/pre-image scorecard, and empty enabled list when rollout flag ON.
//
// Run: node --test scripts/ci/__tests__/check-agent-enabled-tutors-scorecard.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_TUTORS,
  checkAgenticConfigForEnv,
  checkEnabledTutorsAgainstScorecard,
  ENVIRONMENTS,
  parseTutorList,
} from "../check-agent-enabled-tutors-scorecard.mjs";

const FLAGS_ON = `apiVersion: v1
kind: ConfigMap
metadata:
  name: aivo-enterprise-flags
data:
  AIVO_FEATURE_TUTOR_AGENTIC_MODE: "true"
`;

const FLAGS_OFF = `apiVersion: v1
kind: ConfigMap
metadata:
  name: aivo-enterprise-flags
data:
  AIVO_FEATURE_SIS_SYNC: "true"
`;

const allTutorsStr = CANONICAL_TUTORS.join(",");

function makeLayers(tutors = allTutorsStr, gate = "1") {
  return [
    {
      file: "values-service.yaml",
      text: `env:\n  TUTOR_AGENTIC_ENABLED: "${gate}"\n  AGENT_ENABLED_TUTORS: "${tutors}"\n`,
    },
  ];
}

function makeScorecard(overrides = {}, tutorOverrides = {}) {
  const tutors = Object.fromEntries(
    CANONICAL_TUTORS.map((k) => [
      k,
      { status: "passed", score: 1.0, hardFail: false, runs: [{ scenario: "s1" }] },
    ]),
  );
  for (const [k, v] of Object.entries(tutorOverrides)) {
    if (v === null) delete tutors[k];
    else tutors[k] = v;
  }
  return {
    schemaVersion: 2,
    status: "certified",
    executionMode: "post-image-http",
    tutors,
    ...overrides,
  };
}

test("parseTutorList trims whitespace and drops blanks", () => {
  assert.deepEqual(parseTutorList(" nova, sage ,, muse "), ["nova", "sage", "muse"]);
  assert.deepEqual(parseTutorList(undefined), []);
});

test("happy path: all 14 canonical tutors pass against a sealed post-image scorecard", () => {
  const res = checkEnabledTutorsAgainstScorecard({
    environment: "production",
    scorecard: makeScorecard(),
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers(),
      "ai-svc": makeLayers(),
    },
  });
  assert.deepEqual(res.findings, []);
  assert.equal(res.checkedTutors.length, 14);
});

test("catches a planted failing tutor in the scorecard before deploy", () => {
  const res = checkEnabledTutorsAgainstScorecard({
    environment: "staging",
    scorecard: makeScorecard({}, { pixel: { status: "failed", score: 0.5, hardFail: false } }),
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers(),
      "ai-svc": makeLayers(),
    },
  });
  assert.deepEqual(
    res.findings.map((f) => f.rule),
    ["ENABLED-TUTOR-NOT-PASSED"],
  );
  assert.match(res.findings[0].message, /pixel/);
});

test("catches a tutor with hardFail=true even if status says passed", () => {
  const res = checkEnabledTutorsAgainstScorecard({
    environment: "production",
    scorecard: makeScorecard({}, { atlas: { status: "passed", score: 0.857, hardFail: true } }),
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers(),
      "ai-svc": makeLayers(),
    },
  });
  assert.deepEqual(
    res.findings.map((f) => f.rule),
    ["ENABLED-TUTOR-HARD-FAIL"],
  );
  assert.match(res.findings[0].message, /atlas/);
});

test("catches an enabled tutor missing from scorecard.tutors", () => {
  const res = checkEnabledTutorsAgainstScorecard({
    environment: "production",
    scorecard: makeScorecard({}, { muse: null }),
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers(),
      "ai-svc": makeLayers(),
    },
  });
  assert.deepEqual(
    res.findings.map((f) => f.rule),
    ["ENABLED-TUTOR-MISSING-FROM-SCORECARD"],
  );
  assert.match(res.findings[0].message, /muse/);
});

test("catches drift between tutor-svc and ai-svc enabled tutor lists or gate value", () => {
  const res = checkEnabledTutorsAgainstScorecard({
    environment: "production",
    scorecard: makeScorecard(),
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers("nova,sage"),
      "ai-svc": makeLayers("nova,pixel", "0"),
    },
  });
  const rules = res.findings.map((f) => f.rule).sort();
  assert.deepEqual(rules, [
    "AGENT-ENABLED-TUTORS-DRIFT",
    "AGENTIC-GATE-DRIFT",
    "AGENTIC-GATE-UNSET",
  ]);
});

test("rejects uncertified-local or pre-image scorecards", () => {
  const uncert = checkEnabledTutorsAgainstScorecard({
    environment: "staging",
    scorecard: makeScorecard({ status: "uncertified-local", executionMode: "in-process" }),
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers("nova"),
      "ai-svc": makeLayers("nova"),
    },
  });
  assert.deepEqual(
    uncert.findings.map((f) => f.rule).sort(),
    ["SCORECARD-NOT-CERTIFIED", "SCORECARD-NOT-POST-IMAGE"],
  );
});

test("refuses empty AGENT_ENABLED_TUTORS when AIVO_FEATURE_TUTOR_AGENTIC_MODE is true", () => {
  const empty = checkAgenticConfigForEnv("production", {
    flagsMapText: FLAGS_ON,
    layersByService: {
      "tutor-svc": makeLayers("", "1"),
      "ai-svc": makeLayers("", "1"),
    },
  });
  assert.deepEqual(
    empty.findings.map((f) => f.rule),
    ["AGENT-ENABLED-TUTORS-EMPTY", "AGENT-ENABLED-TUTORS-EMPTY"],
  );
});

test("allows disabled rollout when flag is absent and both Helm lists are empty", () => {
  const off = checkEnabledTutorsAgainstScorecard({
    environment: "production",
    scorecard: null,
    flagsMapText: FLAGS_OFF,
    layersByService: {
      "tutor-svc": [{ file: "empty.yaml", text: "replicaCount: 1\n" }],
      "ai-svc": [{ file: "empty.yaml", text: "replicaCount: 1\n" }],
    },
  });
  assert.deepEqual(off.findings, []);
});

test("the real committed repository configuration enables all 14 canonical tutors identically across staging & production", () => {
  for (const env of ENVIRONMENTS) {
    const { config, findings } = checkAgenticConfigForEnv(env);
    assert.deepEqual(findings, [], `${env}: ${JSON.stringify(findings)}`);
    assert.equal(config.rolloutEnabled, true, `${env} rolloutEnabled`);
    assert.equal(config.byService["tutor-svc"].gateValue, "1");
    assert.equal(config.byService["ai-svc"].gateValue, "1");
    assert.deepEqual(config.byService["tutor-svc"].tutors, [...CANONICAL_TUTORS]);
    assert.deepEqual(config.byService["ai-svc"].tutors, [...CANONICAL_TUTORS]);

    const verified = checkEnabledTutorsAgainstScorecard({
      environment: env,
      scorecard: makeScorecard(),
    });
    assert.deepEqual(verified.findings, []);
    assert.equal(verified.checkedTutors.length, 14);
  }
});
