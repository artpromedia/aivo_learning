/**
 * CC-33 — the versioned `aivo-policy` artifact in the EXISTING shadow seam.
 *
 * Pins, with a synthetic hand-specified export (tests/fixtures/
 * policy-shadow-export.json, generated and cross-checked by the Python
 * side): the kill switch; exact-bytes sha256 + operator pin verification;
 * tamper, unsupported-feature, stale-version, foreign-schema, cross-tenant
 * (identifier-bearing payload) and planner-version refusals (unsupported
 * AND unknown — fail closed); fail-safe to the heuristic on ANY error;
 * missing-propensity marking; the PII-free counterfactual log record and
 * its row shape; Python scoring parity; the retirement of the unsigned env
 * injection; the ARCHITECTURE invariant that the learned choice can never
 * reach the decision path; and the honest ZERO-CALLER state of the seam
 * (no production module ranks in shadow yet — a HOLD, not a PASS).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ARTIFACT_JSON_ENV,
  ARTIFACT_PATH_ENV,
  ARTIFACT_REFUSAL_REASONS,
  ARTIFACT_SHA256_ENV,
  FEATURE_ORDER,
  FEATURE_SCHEMA_VERSION,
  FORBIDDEN_KEYS,
  KILL_SWITCH_ENV,
  RETIRED_LEGACY_WEIGHTS_ENV,
  RANKER_VERSION,
  SHADOW_REASON_CODES,
  assertRedactedShadowRecord,
  artifactIsStale,
  inputWindowHash,
  loadShadowArtifact,
  rankInShadow,
  scoreVector,
  shadowEvaluationSummary,
  shadowModelEstimateInsert,
  shadowRankingLogRecord,
  trainedFeatureVector,
  verifyShadowExport,
  type RankableCandidate,
  type ShadowRankingFeatures,
} from "../src/services/shadow-ranker.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..", "..");
const FIXTURE = JSON.parse(
  readFileSync(path.join(HERE, "fixtures", "policy-shadow-export.json"), "utf8"),
) as {
  export: { kind: string; payload: string; payloadSha256: string };
  vectors: Record<string, Record<string, number>>;
  expectedScores: Record<string, number>;
  expectedOrder: string[];
  plannerVersions: string[];
  trainedAt: string;
  maxAgeDays: number;
  featureSchemaVersion: string;
};
const EXPORT_TEXT = JSON.stringify(FIXTURE.export);
const SHA = FIXTURE.export.payloadSha256;
const NOW = new Date("2026-09-01T00:00:00Z");
const PLANNER = FIXTURE.plannerVersions[0]!;

function cand(skillId: string, over: Partial<RankableCandidate> = {}): RankableCandidate {
  return {
    skillId,
    gradeBand: "3",
    eligible: true,
    viaFallback: false,
    reasonCodes: ["in-window"],
    ...over,
  };
}

/** Inputs that produce exactly the fixture's named feature vectors. */
const CANDIDATES: RankableCandidate[] = [
  cand("mid"),
  cand("known"),
  cand("blocked", { viaFallback: true }),
];
const FEATURES: ShadowRankingFeatures = {
  masteryBySkill: new Map([
    ["mid", 0.5],
    ["known", 0.9],
    ["blocked", 0.4],
  ]),
  recentSkillIds: new Set(["known"]),
  barrierCountBySkill: new Map([["blocked", 3]]),
};

function env(over: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return { [ARTIFACT_JSON_ENV]: EXPORT_TEXT, [ARTIFACT_SHA256_ENV]: SHA, ...over };
}

function withPayload(mutate: (payload: Record<string, unknown>) => void, resign = true) {
  const payload = JSON.parse(FIXTURE.export.payload) as Record<string, unknown>;
  mutate(payload);
  const text = JSON.stringify(payload);
  const sha = createHash("sha256").update(text, "utf8").digest("hex");
  return {
    doc: { kind: FIXTURE.export.kind, payload: text, payloadSha256: resign ? sha : SHA },
    sha,
  };
}

describe("feature contract parity with ml/src/aivo_ml/policy/features.py", () => {
  it("derives exactly the fixture's feature vectors (barriers BINARY, never a count)", () => {
    for (const c of CANDIDATES) {
      const named = trainedFeatureVector(c, FEATURES);
      const expected = FIXTURE.vectors[c.skillId]!;
      for (const name of FEATURE_ORDER) {
        assert.ok(Math.abs(named[name] - expected[name]!) < 1e-9, `${c.skillId}.${name}`);
      }
    }
    assert.equal(trainedFeatureVector(cand("blocked"), FEATURES).barriers, 1);
    assert.equal(FEATURE_SCHEMA_VERSION, FIXTURE.featureSchemaVersion);
  });

  it("scores the fixture model exactly as the Python side did", () => {
    const { artifact } = verifyShadowExport(FIXTURE.export, SHA, NOW);
    assert.ok(artifact);
    for (const [name, vec] of Object.entries(FIXTURE.vectors)) {
      const score = scoreVector(artifact.model, FEATURE_ORDER.map((n) => vec[n]!));
      assert.equal(Math.round(score * 10000) / 10000, FIXTURE.expectedScores[name]);
    }
  });

  it("reason-code and forbidden-key vocabularies are byte-identical to the Python replay", () => {
    const py = readFileSync(path.join(REPO, "ml/src/aivo_ml/policy/artifact.py"), "utf8");
    const codes = py.match(/REPLAY_REASON_CODES[^=]*=\s*\(([^)]*)\)/)![1]!;
    const pyCodes = [...codes.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
    assert.deepEqual(pyCodes, [...SHADOW_REASON_CODES]);
    const keys = py.match(/FORBIDDEN_PAYLOAD_KEYS[^=]*=\s*frozenset\(\s*\{([^}]*)\}/)![1]!;
    const pyKeys = [...keys.matchAll(/"([A-Za-z_]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(pyKeys, [...FORBIDDEN_KEYS].sort());
    const features = readFileSync(path.join(REPO, "ml/src/aivo_ml/policy/features.py"), "utf8");
    assert.ok(features.includes(`FEATURE_SCHEMA_VERSION = "${FEATURE_SCHEMA_VERSION}"`));
  });
});

describe("loading the versioned artifact (fail-safe on every ambiguity)", () => {
  it("loads a verified export and ranks with it in shadow only", () => {
    const result = rankInShadow(CANDIDATES, "known", FEATURES, {
      env: env(),
      now: NOW,
      plannerVersion: PLANNER,
    });
    assert.equal(result.rankerSource, "artifact");
    assert.equal(result.artifactSha256, SHA);
    assert.equal(result.artifactRefusal, null);
    assert.equal(result.rankerVersion, "aivo-policy-ranker/2.0.0+parityfixture");
    assert.deepEqual(
      result.scores.map((s) => s.skillId),
      FIXTURE.expectedOrder,
    );
    for (const s of result.scores) assert.equal(s.score, FIXTURE.expectedScores[s.skillId]);
    assert.equal(result.shadowSelected, "mid");
    assert.equal(result.agreesWithProduction, false);
    assert.equal(result.productionChoiceRank, 2);
    assert.ok(result.scoreGap! > 0);
  });

  it("kill switch AIVO_POLICY_RANKER=off stays on the heuristic even with a valid artifact", () => {
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, {
      env: env({ [KILL_SWITCH_ENV]: "off" }),
      now: NOW,
    });
    assert.equal(result.rankerSource, "heuristic");
    assert.equal(result.rankerVersion, RANKER_VERSION);
    assert.equal(result.artifactRefusal, "kill-switch-off");
    assert.equal(loadShadowArtifact({ env: env({ [KILL_SWITCH_ENV]: "OFF " }) }).refusal, "kill-switch-off");
  });

  it("refuses to load without the operator's sha256 pin, or with a wrong pin", () => {
    assert.equal(loadShadowArtifact({ env: env({ [ARTIFACT_SHA256_ENV]: undefined }), now: NOW }).refusal, "artifact-sha-pin-missing");
    assert.equal(loadShadowArtifact({ env: env({ [ARTIFACT_SHA256_ENV]: "f".repeat(64) }), now: NOW }).refusal, "artifact-sha-pin-mismatch");
    // A `sha256:` prefix on the pin is tolerated (the bundle manifest form).
    assert.equal(loadShadowArtifact({ env: env({ [ARTIFACT_SHA256_ENV]: `sha256:${SHA}` }), now: NOW }).refusal, null);
  });

  it("artifact tamper: a changed byte in the payload is refused (document sha, then pin)", () => {
    const tampered = { ...FIXTURE.export, payload: FIXTURE.export.payload.replace("1.25", "9.25") };
    assert.equal(verifyShadowExport(tampered, SHA, NOW).refusal, "artifact-sha256-mismatch");
    // Re-signed by the attacker: the pin still catches it.
    const { doc } = withPayload((p) => {
      (p.model as Record<string, unknown>).outputWeights = [9.25, -0.5];
    });
    assert.equal(verifyShadowExport(doc, SHA, NOW).refusal, "artifact-sha-pin-mismatch");
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, {
      env: env({ [ARTIFACT_JSON_ENV]: JSON.stringify(doc) }),
      now: NOW,
    });
    assert.equal(result.rankerSource, "heuristic");
    assert.equal(result.artifactRefusal, "artifact-sha-pin-mismatch");
  });

  it("unsupported feature: a foreign feature order or schema version is refused", () => {
    const order = withPayload((p) => {
      p.featureNames = ["barriers", "fallback", "informativeness", "mastery", "iep_status"];
    });
    assert.equal(verifyShadowExport(order.doc, order.sha, NOW).refusal, "artifact-feature-order-mismatch");
    const schema = withPayload((p) => {
      p.featureSchemaVersion = "aivo-policy-features/1.0.0";
    });
    assert.equal(verifyShadowExport(schema.doc, schema.sha, NOW).refusal, "artifact-feature-schema-stale");
    const dims = withPayload((p) => {
      (p.model as Record<string, unknown>).hiddenWeights = [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5]];
    });
    assert.equal(verifyShadowExport(dims.doc, dims.sha, NOW).refusal, "artifact-model-malformed");
    const type = withPayload((p) => {
      (p.model as Record<string, unknown>).type = "transformer";
    });
    assert.equal(verifyShadowExport(type.doc, type.sha, NOW).refusal, "artifact-model-type-unknown");
    const nan = withPayload((p) => {
      (p.model as Record<string, unknown>).outputBias = "NaN";
    });
    assert.equal(verifyShadowExport(nan.doc, nan.sha, NOW).refusal, "artifact-model-malformed");
  });

  it("stale-version: an artifact past trainedAt + maxAgeDays is refused", () => {
    const late = new Date(new Date(FIXTURE.trainedAt).getTime() + (FIXTURE.maxAgeDays + 1) * 86_400_000);
    assert.equal(verifyShadowExport(FIXTURE.export, SHA, late).refusal, "artifact-stale");
    assert.ok(artifactIsStale("not-a-date", 90, NOW));
    assert.ok(artifactIsStale(FIXTURE.trainedAt, 0, NOW));
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env(), now: late });
    assert.equal(result.rankerSource, "heuristic");
    assert.equal(result.artifactRefusal, "artifact-stale");
  });

  it("refuses a payload that does not declare shadow-only / non-executing, or another model id", () => {
    const executes = withPayload((p) => {
      p.executes = true;
    });
    assert.equal(verifyShadowExport(executes.doc, executes.sha, NOW).refusal, "artifact-not-shadow-only");
    const notShadow = withPayload((p) => {
      p.shadowOnly = false;
    });
    assert.equal(verifyShadowExport(notShadow.doc, notShadow.sha, NOW).refusal, "artifact-not-shadow-only");
    const model = withPayload((p) => {
      p.modelId = "aivo-kt";
    });
    assert.equal(verifyShadowExport(model.doc, model.sha, NOW).refusal, "artifact-model-id-mismatch");
    const planners = withPayload((p) => {
      p.plannerVersions = [];
    });
    assert.equal(verifyShadowExport(planners.doc, planners.sha, NOW).refusal, "artifact-planner-versions-empty");
  });

  it("cross-tenant: an artifact carrying tenant / learner keys is refused by name", () => {
    for (const key of ["tenantId", "learnerId", "tenantKey", "studentId", "sessionId"]) {
      const { doc, sha } = withPayload((p) => {
        p[key] = "anything";
      });
      assert.equal(verifyShadowExport(doc, sha, NOW).refusal, "artifact-forbidden-key", key);
    }
    const nested = withPayload((p) => {
      p.model = { ...(p.model as object), tenantWeights: { tenantId: "t1" } };
    });
    assert.equal(verifyShadowExport(nested.doc, nested.sha, NOW).refusal, "artifact-forbidden-key");
  });

  it("unreadable / malformed sources fall back safely", () => {
    assert.equal(loadShadowArtifact({ env: {}, now: NOW }).refusal, "artifact-not-configured");
    assert.equal(loadShadowArtifact({ env: { [ARTIFACT_JSON_ENV]: "not json", [ARTIFACT_SHA256_ENV]: SHA }, now: NOW }).refusal, "artifact-unreadable");
    assert.equal(
      loadShadowArtifact({
        env: { [ARTIFACT_PATH_ENV]: "/nonexistent/shadow-export.json", [ARTIFACT_SHA256_ENV]: SHA },
        now: NOW,
      }).refusal,
      "artifact-unreadable",
    );
    const read = (p: string) => {
      assert.equal(p, "/pinned/shadow-export.json");
      return EXPORT_TEXT;
    };
    assert.equal(
      loadShadowArtifact({
        env: { [ARTIFACT_PATH_ENV]: "/pinned/shadow-export.json", [ARTIFACT_SHA256_ENV]: SHA },
        now: NOW,
        readFile: read,
      }).refusal,
      null,
    );
    const throwing = () => {
      throw new Error("disk on fire");
    };
    assert.equal(
      loadShadowArtifact({
        env: { [ARTIFACT_PATH_ENV]: "/x", [ARTIFACT_SHA256_ENV]: SHA },
        now: NOW,
        readFile: throwing,
      }).refusal,
      "artifact-unreadable",
    );
    for (const doc of [null, 42, { kind: "other" }, { kind: FIXTURE.export.kind, payload: "" }]) {
      assert.ok(verifyShadowExport(doc, SHA, NOW).artifact === null);
    }
    const bad = { kind: FIXTURE.export.kind, payload: "[1,2]", payloadSha256: "" };
    bad.payloadSha256 = createHash("sha256").update(bad.payload, "utf8").digest("hex");
    assert.equal(verifyShadowExport(bad, bad.payloadSha256, NOW).refusal, "artifact-payload-unparseable");
    for (const r of ARTIFACT_REFUSAL_REASONS) assert.match(r, /^[a-z0-9-]+$/);
  });

  it("the retired env injection is ignored: with or without an artifact it never scores", () => {
    const legacy = JSON.stringify({
      kind: "aivo-policy-linear-ranker",
      version: "legacy/1",
      weights: { informativeness: 2 },
      featureNames: [],
    });
    const both = rankInShadow(CANDIDATES, "mid", FEATURES, {
      env: env({ [RETIRED_LEGACY_WEIGHTS_ENV]: legacy }),
      now: NOW,
      plannerVersion: PLANNER,
    });
    assert.equal(both.rankerSource, "artifact");
    assert.equal(both.artifactSha256, SHA);
    const alone = rankInShadow(CANDIDATES, "mid", FEATURES, {
      env: { [RETIRED_LEGACY_WEIGHTS_ENV]: legacy },
      now: NOW,
      plannerVersion: PLANNER,
    });
    assert.equal(alone.rankerSource, "heuristic");
    assert.equal(alone.rankerVersion, RANKER_VERSION);
    assert.equal(alone.artifactRefusal, "artifact-not-configured");
    const plain = rankInShadow(CANDIDATES, "mid", FEATURES, { env: {}, now: NOW, plannerVersion: PLANNER });
    assert.deepEqual(alone, plain);
  });
});

describe("rankInShadow with an artifact: refusals and abstentions", () => {
  it("planner-version-unsupported: a candidate set from another planner is not ranked", () => {
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, {
      env: env(),
      now: NOW,
      plannerVersion: "adaptive-lesson-planner/9.9.9",
    });
    assert.equal(result.rankerSource, "artifact");
    assert.equal(result.shadowSelected, null);
    assert.equal(result.abstainReason, "planner-version-unsupported");
    assert.equal(result.agreesWithProduction, null);
  });

  it("planner-version-unknown: no planner version in the context is fail-CLOSED, never ranked (review F12)", () => {
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env(), now: NOW });
    assert.equal(result.rankerSource, "artifact");
    assert.equal(result.shadowSelected, null);
    assert.equal(result.abstainReason, "planner-version-unknown");
    assert.equal(result.agreesWithProduction, null);
    assert.deepEqual(result.scores, []);
    // The heuristic prior (no artifact) has no planner binding to enforce.
    const heuristic = rankInShadow(CANDIDATES, "mid", FEATURES, { env: {}, now: NOW });
    assert.equal(heuristic.rankerSource, "heuristic");
    assert.equal(heuristic.abstainReason, null);
    // The log record carries the abstention honestly.
    const record = shadowRankingLogRecord(result, "mid", { loggedPropensity: 0.5 });
    assert.equal(record.outcome, "abstained");
    assert.ok(record.reasonCodes.includes("planner-version-unknown"));
  });

  it("abstains on no eligible candidates and on an all-zero input, never inventing a ranking", () => {
    const none = rankInShadow([cand("a", { eligible: false })], "a", FEATURES, { env: env(), now: NOW });
    assert.equal(none.abstainReason, "no-eligible-candidates");
    const zero = rankInShadow([cand("a"), cand("b")], "a", {}, { env: env(), now: NOW, plannerVersion: PLANNER });
    assert.equal(zero.abstainReason, "no-usable-features");
    assert.equal(zero.shadowSelected, null);
    // The bias term alone produced numbers — they are recorded but not ranked.
    assert.equal(zero.scores.length, 2);
  });

  it("feature-refused: an out-of-range mastery value never reaches the model", () => {
    const result = rankInShadow([cand("a"), cand("b")], "a", {
      masteryBySkill: new Map([["a", 1.7], ["b", 0.5]]),
    }, { env: env(), now: NOW, plannerVersion: PLANNER });
    assert.equal(result.rankerSource, "artifact");
    assert.equal(result.abstainReason, "feature-refused");
    assert.equal(result.shadowSelected, null);
  });

  it("fail-safe: an exception inside the trained path yields the heuristic, never a throw", () => {
    const poisoned: ShadowRankingFeatures = {
      masteryBySkill: {
        get: () => {
          throw new Error("planted");
        },
      } as unknown as ReadonlyMap<string, number>,
    };
    const result = rankInShadow(CANDIDATES, "mid", poisoned, { env: env(), now: NOW, plannerVersion: PLANNER });
    assert.equal(result.rankerSource, "heuristic");
    // The heuristic path also touches the poisoned map → abstain, still no throw.
    assert.equal(result.abstainReason, "shadow-error");
    assert.equal(result.shadowSelected, null);
  });

  it("does not mutate its inputs", () => {
    const frozen = CANDIDATES.map((c) => Object.freeze({ ...c, reasonCodes: Object.freeze([...c.reasonCodes]) }));
    const before = JSON.stringify(frozen);
    rankInShadow(frozen as RankableCandidate[], "mid", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    assert.equal(JSON.stringify(frozen), before);
  });

  it("is stateless across tenants: identical inputs from different tenant contexts agree, nothing is cached per tenant", () => {
    const a = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    const other = rankInShadow([cand("x"), cand("y")], "x", { masteryBySkill: new Map([["x", 0.5], ["y", 0.1]]) }, { env: env(), now: NOW, plannerVersion: PLANNER });
    const b = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    assert.equal(a.rankerSource, "artifact");
    assert.ok(a.shadowSelected !== null);
    assert.deepEqual(a, b);
    assert.notEqual(other.shadowSelected, a.shadowSelected);
    assert.ok(!JSON.stringify(a).includes("tenant"));
  });
});

describe("counterfactual log record", () => {
  it("carries ranked candidates, the planner comparison and the propensity — no identifiers", () => {
    const result = rankInShadow(CANDIDATES, "known", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    const record = shadowRankingLogRecord(result, "known", { plannerVersion: PLANNER, loggedPropensity: 0.8 });
    assert.equal(record.outcome, "ranked");
    assert.deepEqual(record.reasonCodes, ["disagrees-with-planner"]);
    assert.deepEqual(record.ranked.map((r) => r.skillId), FIXTURE.expectedOrder);
    assert.deepEqual(record.ranked.map((r) => r.rank), [0, 1, 2]);
    const mass = record.ranked.reduce((sum, r) => sum + r.probability, 0);
    assert.ok(Math.abs(mass - 1) < 1e-5 && record.ranked[0]!.probability > record.ranked[2]!.probability);
    assert.equal(record.plannerSelected, "known");
    assert.equal(record.shadowSelected, "mid");
    assert.equal(record.plannerChoiceRank, 2);
    assert.equal(record.loggedPropensity, 0.8);
    assert.equal(record.servedBy, "deterministic");
    assert.equal(record.executes, false);
    assertRedactedShadowRecord(record);
    const summary = shadowEvaluationSummary(result);
    assert.equal(summary.agreesWithProduction, false);
    assert.ok(!/learner|tenant|student/i.test(JSON.stringify(record)));
  });

  it("missing-propensity: a decision without a valid logged propensity is marked descriptive-only", () => {
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env(), now: NOW });
    for (const bad of [undefined, 0, 1.2, Number.NaN, -0.1]) {
      const record = shadowRankingLogRecord(result, "mid", { loggedPropensity: bad });
      assert.ok(record.reasonCodes.includes("propensity-missing"));
      assert.equal(record.loggedPropensity, null);
    }
    const ok = shadowRankingLogRecord(result, "mid", { loggedPropensity: 1 });
    assert.ok(!ok.reasonCodes.includes("propensity-missing"));
  });

  it("records abstentions, errors and the kill switch honestly", () => {
    const off = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env({ [KILL_SWITCH_ENV]: "off" }), now: NOW });
    const offRecord = shadowRankingLogRecord(off, "mid", { loggedPropensity: 1 });
    assert.equal(offRecord.rankerSource, "heuristic");
    assert.equal(offRecord.artifactRefusal, "kill-switch-off");
    assert.equal(offRecord.outcome, "ranked");
    const abstained = rankInShadow([cand("a")], "a", {}, { env: env(), now: NOW });
    assert.equal(shadowRankingLogRecord(abstained, "a").outcome, "abstained");
    assert.deepEqual(shadowRankingLogRecord(abstained, "a").ranked, []);
  });

  it("refuses a record that identifies anyone or claims to serve", () => {
    const result = rankInShadow(CANDIDATES, "mid", FEATURES, { env: env(), now: NOW });
    const record = shadowRankingLogRecord(result, "mid", { loggedPropensity: 1 });
    assert.throws(() => assertRedactedShadowRecord({ ...record, learnerId: "u-1" }), /forbidden-key/);
    assert.throws(() => assertRedactedShadowRecord({ ...record, executes: true }), /not-shadow-only/);
    assert.throws(() => assertRedactedShadowRecord({ ...record, servedBy: "aivo-policy" }), /not-shadow-only/);
    assert.throws(() => assertRedactedShadowRecord({ ...record, reasonCodes: ["served"] }), /reason-unknown/);
    assert.throws(() => assertRedactedShadowRecord({ ...record, outcome: "delivered" }), /outcome-unknown/);
  });

  it("maps to a shadow_model_estimates row: ids as columns, redacted JSON, never a served stage", () => {
    const result = rankInShadow(CANDIDATES, "known", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    const record = shadowRankingLogRecord(result, "known", { plannerVersion: PLANNER, loggedPropensity: 0.8 });
    const hash = inputWindowHash(CANDIDATES, FEATURES);
    assert.match(hash, /^sha256:[0-9a-f]{64}$/);
    assert.equal(hash, inputWindowHash([...CANDIDATES].reverse(), FEATURES));
    const row = shadowModelEstimateInsert(record, {
      tenantId: "00000000-0000-0000-0000-000000000001",
      learnerId: "00000000-0000-0000-0000-000000000002",
      skillGraphVersion: "sha256:" + "a".repeat(64),
      inputWindowHash: hash,
      windowUntil: NOW,
    });
    assert.equal(row.modelId, "aivo-policy");
    assert.equal(row.estimateKind, "action_ranking");
    assert.equal(row.stage, "shadow");
    assert.equal(row.servedBy, "deterministic");
    assert.equal(row.outcome, "estimated");
    // CC-32's estimated_ck: an estimated row carries estimate_p in [0, 1].
    assert.ok(row.estimateP !== null && row.estimateP > 0 && row.estimateP <= 1);
    assert.equal(row.estimateP, record.ranked[0]!.probability);
    assert.equal(row.artifactDigest, `sha256:${SHA}`);
    assert.equal(row.featureSchemaVersion, FEATURE_SCHEMA_VERSION);
    assert.equal(row.skillId, "known");
    for (const json of [row.estimate, row.comparison, row.provenance, row.reasonCodes]) {
      assert.ok(!/learner|tenant|student|session/i.test(JSON.stringify(json)));
    }
    assert.throws(
      () => shadowModelEstimateInsert(record, { ...{ tenantId: "t", learnerId: "l", skillGraphVersion: "v", windowUntil: NOW }, inputWindowHash: "nope" }),
      /input-window-hash-invalid/,
    );
    const heuristic = shadowRankingLogRecord(rankInShadow(CANDIDATES, "mid", FEATURES, { env: {}, now: NOW }), "mid");
    assert.throws(
      () => shadowModelEstimateInsert(heuristic, { tenantId: "t", learnerId: "l", skillGraphVersion: "v", inputWindowHash: hash, windowUntil: NOW }),
      /has-no-artifact/,
    );
  });

  it("the row shape names exactly the columns of the shared 0257 table", () => {
    const sql = readFileSync(path.join(REPO, "packages/db/drizzle/0257_shadow_model_estimates.sql"), "utf8");
    const result = rankInShadow(CANDIDATES, "known", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    const record = shadowRankingLogRecord(result, "known", { loggedPropensity: 0.8 });
    const row = shadowModelEstimateInsert(record, {
      tenantId: "t",
      learnerId: "l",
      skillGraphVersion: "v",
      inputWindowHash: inputWindowHash(CANDIDATES, FEATURES),
      windowUntil: NOW,
    });
    const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    for (const key of Object.keys(row)) {
      assert.ok(sql.includes(`"${snake(key)}"`), `column ${snake(key)} missing from 0257`);
    }
    assert.ok(sql.includes("'aivo-policy'") && sql.includes("'action_ranking'"));
  });
});

describe("architecture: the learned choice cannot alter learner delivery", () => {
  const src = readFileSync(path.join(HERE, "..", "src", "services", "shadow-ranker.ts"), "utf8");

  it("the seam imports nothing from the planner, the sequencer, routes or the database", () => {
    const imports = [...src.matchAll(/^import .* from "([^"]+)";/gm)].map((m) => m[1]!);
    assert.deepEqual(imports.sort(), ["node:crypto", "node:fs"]);
  });

  it("no module on the decision path imports the shadow seam", () => {
    const decisionPath = [
      "src/services/adaptive-lesson-planner.ts",
      "src/services/skill-sequencer.ts",
      "src/routes/lesson-shell.ts",
    ];
    for (const rel of decisionPath) {
      const file = path.join(HERE, "..", rel);
      assert.ok(existsSync(file), rel);
      assert.ok(!readFileSync(file, "utf8").includes("shadow-ranker"), `${rel} must not consult the shadow`);
    }
    // The planner's decision row is hard-pinned to the deterministic scorer.
    const planner = readFileSync(path.join(HERE, "..", "src/services/adaptive-lesson-planner.ts"), "utf8");
    assert.ok(planner.includes('selectionMethod: "deterministic-scorer"'));
  });

  it("no production module calls the shadow seam yet (CC-33 review F10 — recorded HOLD, not PASS)", () => {
    // Honesty pin: `rankInShadow`, `shadowRankingLogRecord`,
    // `shadowModelEstimateInsert` and `inputWindowHash` have NO caller under
    // src/ today, so nothing ranks in shadow, logs counterfactuals or writes
    // an aivo-policy row into shadow_model_estimates in production. Wiring
    // is an additive, non-decision-path hook that needs its own approval.
    // When that hook lands this test must be REPLACED by one that pins the
    // caller's location off the decision path — not deleted.
    const srcRoot = path.join(HERE, "..", "src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && /\.(ts|mts|cts|js|mjs)$/.test(entry.name)) files.push(full);
      }
    };
    walk(srcRoot);
    const seamFile = path.join(srcRoot, "services", "shadow-ranker.ts");
    const importers = files.filter((f) => f !== seamFile && readFileSync(f, "utf8").includes("shadow-ranker"));
    assert.deepEqual(importers, []);
    const callers = files.filter(
      (f) =>
        f !== seamFile &&
        /\b(rankInShadow|shadowRankingLogRecord|shadowModelEstimateInsert|inputWindowHash)\b/.test(
          readFileSync(f, "utf8"),
        ),
    );
    assert.deepEqual(callers, []);
    assert.ok(files.length > 20, "the walk must have seen the service's sources");
  });

  it("every exported result declares servedBy deterministic / executes false and no export names a delivery", () => {
    assert.ok(!/learned-ranker-active/.test(src));
    assert.ok(!/db\.(insert|update|delete)\(/.test(src));
    assert.ok(!/loadTrainedRanker|legacy-linear-env|scoreCandidateTrained/.test(src));
    const result = rankInShadow(CANDIDATES, "known", FEATURES, { env: env(), now: NOW, plannerVersion: PLANNER });
    const record = shadowRankingLogRecord(result, "known", { loggedPropensity: 0.5 });
    assert.equal(record.executes, false);
    assert.equal(record.servedBy, "deterministic");
  });
});
