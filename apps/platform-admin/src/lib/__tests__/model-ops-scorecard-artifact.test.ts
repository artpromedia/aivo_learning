/**
 * Evaluations & Artifacts adapters (screens 08/09, spec 05 rows 12–13):
 * scorecard detail + certification matrices, the exact-count per-tutor
 * aggregate claim (never "all"), the artifact detail fields, the serving
 * tri-state join, and the 6-step lineage chain (base → data → campaign →
 * artifact → scorecard → deployment) with the deployment step's honesty.
 */
import { describe, expect, it } from "vitest";
import {
  adaptArtifactDetail,
  adaptDeploymentRows,
  adaptScorecardDetail,
  artifactLineageChain,
  artifactServingStage,
  scorecardVerdictLine,
  tutorCertSummary,
} from "@/lib/platform-api/model-ops-shared";
import { TUTOR_OPS_KEYS } from "@/lib/platform-api/tutor-ops-shared";

const DIGEST = `sha256:${"9e41c7".padEnd(64, "d2")}`;

function fullPerTutor(overrides: Record<string, string | undefined> = {}): Record<string, string> {
  const verdicts: Record<string, string> = {};
  for (const key of TUTOR_OPS_KEYS) {
    const v = key in overrides ? overrides[key] : "pass";
    if (v != null) verdicts[key] = v;
  }
  return verdicts;
}

describe("scorecard detail adapter (spec 05 row 12)", () => {
  it("throws on unrecognized documents — unknown ≠ empty", () => {
    for (const garbage of [null, 42, {}, { scorecard: { scorecardId: "SC-1" } }]) {
      expect(() => adaptScorecardDetail(garbage)).toThrow();
    }
  });

  it("adapts the { scorecard } envelope with base lineage and cert matrices", () => {
    const s = adaptScorecardDetail({
      scorecard: {
        scorecardId: "SC-1.2.0-r2",
        artifactRef: "educore-1.2.0",
        artifact_digest: DIGEST,
        base_lineage: { baseModelRef: "Qwen2.5-72B-Instruct", base_immutable_revision: "8f6f52a" },
        suiteVersion: "4.2.0",
        state: "qualified",
        categories: [
          { category: "curriculum_grounding", verdict: "pass" },
          { category: "readability", verdict: "warning" },
        ],
        certMatrices: {
          tutors: { nova: "pass", cadence: "not_run" },
          iepAgent: { verdict: "evaluation_pending", note: "Human review 240 transcripts at 62%." },
          parentFacing: "pass",
          teacher_facing: { verdict: "pass", note: "Standards citations verified." },
        },
      },
    });
    expect(s.scorecardId).toBe("SC-1.2.0-r2");
    expect(s.baseModelRef).toBe("Qwen2.5-72B-Instruct");
    expect(s.baseImmutableRevision).toBe("8f6f52a");
    expect(s.perTutorVerdicts).toEqual({ nova: "pass", cadence: "not_run" });
    expect(s.iepAgentVerdict).toBe("evaluation_pending");
    expect(s.iepAgentNote).toContain("62%");
    expect(s.certParentFacing).toEqual({ verdict: "pass", note: null });
    expect(s.certTeacherFacing?.note).toContain("Standards");
    // Not served ≠ passed: the absent matrix stays null, never assumed.
    expect(s.certHighRisk).toBeNull();
  });

  it("builds the truthful verdict count line, zeros included", () => {
    const line = scorecardVerdictLine([
      { verdict: "pass" },
      { verdict: "pass" },
      { verdict: "warning" },
    ]);
    expect(line).toBe("2 pass · 1 warning · 0 fail · 0 not run on this scorecard");
    expect(
      scorecardVerdictLine([{ verdict: "insufficient_evidence" }]),
    ).toContain("1 insufficient evidence");
  });
});

describe("per-tutor exact-count aggregate claim (spec 06 §10)", () => {
  it("12 of 14 renders as an exact count — the word 'all' never appears", () => {
    const summary = tutorCertSummary(fullPerTutor({ cadence: "not_run", muse: "warning" }));
    expect(summary.total).toBe(14);
    expect(summary.pass).toBe(12);
    expect(summary.claim).toContain("12 of 14 pass");
    expect(summary.claim).toContain("1 not run");
    expect(summary.claim).toContain("1 warning");
    expect(summary.claim.toLowerCase()).not.toContain("all");
    expect(summary.blocking).toEqual(["cadence"]);
  });

  it("even 14 of 14 stays an exact count, never 'all'", () => {
    const summary = tutorCertSummary(fullPerTutor());
    expect(summary.claim).toBe("14 of 14 pass");
    expect(summary.claim.toLowerCase()).not.toContain("all");
    expect(summary.blocking).toEqual([]);
  });

  it("a tutor with NO served verdict is missing AND blocking — never neutral", () => {
    const summary = tutorCertSummary(fullPerTutor({ echo: undefined }));
    expect(summary.missing).toEqual(["echo"]);
    expect(summary.blocking).toContain("echo");
    expect(summary.claim).toContain("13 of 14 pass");
    expect(summary.claim).toContain("1 no verdict");
  });
});

describe("artifact detail adapter + serving join (spec 05 row 13)", () => {
  const artifactWire = {
    artifactId: "educore-1.2.0-awq",
    artifactDigest: DIGEST,
    bundle_digest: `sha256:${"aa".repeat(32)}`,
    tokenizerDigest: `sha256:${"bb".repeat(32)}`,
    familyMember: "aivo-educore",
    modelVersion: "v1.2.0-awq",
    artifactKind: "quantized",
    scorecard_ref: "SC-1.2.0-r2",
    recipe_id: "quantization",
    lineage: {
      baseModelRef: "Qwen2.5-72B-Instruct",
      baseImmutableRevision: "8f6f52a",
      trainingCampaignId: "TC-2026-011",
      receiptDigest: `sha256:${"cc".repeat(32)}`,
      scorecardDigest: `sha256:${"dd".repeat(32)}`,
      datasetManifestDigests: [DIGEST],
    },
    retirement: { state: "retired", reason: "superseded by v1.2.1", at: "2026-08-01T00:00:00Z" },
  };

  it("throws on unrecognized documents and adapts { artifact } envelopes", () => {
    for (const garbage of [null, 42, {}, { artifact: { artifactId: "a" } }]) {
      expect(() => adaptArtifactDetail(garbage)).toThrow();
    }
    const a = adaptArtifactDetail({ artifact: artifactWire });
    expect(a.bundleDigest).toBe(`sha256:${"aa".repeat(32)}`);
    expect(a.scorecardRef).toBe("SC-1.2.0-r2");
    expect(a.recipeId).toBe("quantization");
    expect(a.retirementState).toBe("retired");
    expect(a.retirementReason).toBe("superseded by v1.2.1");
    expect(a.retirementAt).toBe("2026-08-01T00:00:00Z");
  });

  it("serving join: failed read → unread (unknown, NOT not_deployed)", () => {
    const a = adaptArtifactDetail(artifactWire);
    expect(artifactServingStage(a, null)).toEqual({ kind: "unread" });
  });

  it("serving join: successful read with no binding → a truthful not_deployed", () => {
    const a = adaptArtifactDetail(artifactWire);
    const deployments = adaptDeploymentRows({
      deployments: [
        { deploymentId: "dep-x", stage: "production", active: true, artifactDigest: "sha256:other" },
      ],
    });
    expect(artifactServingStage(a, deployments)).toEqual({ kind: "not_deployed" });
  });

  it("serving join: picks the highest active stage for the digest", () => {
    const a = adaptArtifactDetail(artifactWire);
    const deployments = adaptDeploymentRows({
      deployments: [
        { deploymentId: "dep-shadow", stage: "shadow", active: true, artifactDigest: DIGEST },
        { deploymentId: "dep-canary", stage: "canary", active: true, artifactDigest: DIGEST, rolloutPercent: 10 },
        { deploymentId: "dep-halted", stage: "production", active: false, artifactDigest: DIGEST },
      ],
    });
    expect(artifactServingStage(a, deployments)).toEqual({
      kind: "deployed",
      deploymentId: "dep-canary",
      stage: "canary",
      rolloutPercent: 10,
    });
  });

  it("lineage chain: 6 steps ending in the deployment tri-state", () => {
    const a = adaptArtifactDetail(artifactWire);
    const deployed = artifactLineageChain(a, {
      kind: "deployed",
      deploymentId: "dep-canary-0812",
      stage: "canary",
      rolloutPercent: 10,
    });
    expect(deployed.map((s) => s.step)).toEqual([
      "Foundation base",
      "Training data",
      "Training campaign",
      "Artifact",
      "Scorecard",
      "Deployment",
    ]);
    expect(deployed[0].value).toBe("Qwen2.5-72B-Instruct");
    expect(deployed[0].evidence).toBe("rev 8f6f52a");
    expect(deployed[1].value).toBe("1 manifest");
    expect(deployed[2].value).toBe("TC-2026-011");
    expect(deployed[3].evidence).toBe("signed receipt on record");
    expect(deployed[4].value).toBe("SC-1.2.0-r2");
    expect(deployed[5].value).toBe("dep-canary-0812");
    expect(deployed[5].evidence).toBe("canary @ 10%");

    // A failed serving read is UNKNOWN, never "not deployed".
    const unread = artifactLineageChain(a, { kind: "unread" });
    expect(unread[5].value).toBe("—");
    expect(unread[5].evidence).toContain("serving read unavailable");
    expect(unread[5].evidence).toContain("not “not deployed”");

    const absent = artifactLineageChain(a, { kind: "not_deployed" });
    expect(absent[5].value).toBe("not deployed");
    expect(absent[5].evidence).toContain("truthful absence");
  });

  it("lineage chain: missing references stay explicit em-dashes, never invented", () => {
    const bare = adaptArtifactDetail({ artifactId: "art-bare", artifactDigest: DIGEST });
    const steps = artifactLineageChain(bare, { kind: "unread" });
    expect(steps[0].value).toBe("—"); // no base ref
    expect(steps[1].value).toBe("—"); // no manifests
    expect(steps[2].value).toBe("—"); // no campaign
    expect(steps[3].evidence).toBe("receipt — absent, never implied");
    expect(steps[4].value).toBe("—"); // no scorecard
  });
});
