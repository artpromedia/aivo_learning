/**
 * Artifact registry render tests (screen 09 — node env, no DOM): the
 * registry table's tri-state Stage join (failed serving read is UNKNOWN,
 * never "not deployed"), digest anatomy, and the detail body's lineage
 * twin-render — the 6-step chain as an aria-hidden diagram PLUS a real
 * table, both from the same real steps.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ArtifactDetailBody,
  ArtifactStageCell,
  ArtifactTable,
} from "@/components/model-ops/ArtifactRegistry";
import {
  adaptArtifactDetail,
  adaptArtifactRows,
  artifactServingStage,
  adaptDeploymentRows,
} from "@/lib/platform-api/model-ops-shared";

const DIGEST = `sha256:${"c58a02".padEnd(64, "4e")}`;

const artifactWire = {
  artifactId: "educore-1.2.0-awq",
  artifactDigest: DIGEST,
  bundleDigest: `sha256:${"ab".repeat(32)}`,
  tokenizerDigest: `sha256:${"cd".repeat(32)}`,
  familyMember: "aivo-educore",
  modelVersion: "v1.2.0-awq",
  artifactKind: "quantized",
  quantization: { method: "awq_int4", bits: 4 },
  sizeBytes: 39e9,
  storageUri: "s3://aivo-models/educore/1.2.0-awq",
  scorecardRef: "SC-1.2.0-r2",
  recipeId: "quantization",
  lineage: {
    baseModelRef: "Qwen2.5-72B-Instruct",
    baseImmutableRevision: "8f6f52a",
    trainingCampaignId: "TC-2026-011",
    receiptDigest: `sha256:${"ef".repeat(32)}`,
    scorecardDigest: `sha256:${"12".repeat(32)}`,
    datasetManifestDigests: [`sha256:${"34".repeat(32)}`],
  },
  retirement: { state: "active" },
};

describe("ArtifactDetailBody — lineage twin render (acceptance: diagram aria-hidden + table)", () => {
  it("renders the 6-step chain twice: aria-hidden visual chain AND a real table", () => {
    const a = adaptArtifactDetail(artifactWire);
    const html = renderToStaticMarkup(
      <ArtifactDetailBody
        artifact={a}
        serving={{ kind: "deployed", deploymentId: "dep-canary-0812", stage: "canary", rolloutPercent: 10 }}
      />,
    );
    // Twin render: the visual chain is aria-hidden duplicate content.
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("<table");
    expect(html).toContain('scope="col"');
    expect(html).toContain('scope="row"');
    expect(html).toContain("rendered as sequence and table — both accessible as text");
    // All six steps present, in order — the chain content appears twice.
    for (const step of [
      "Foundation base",
      "Training data",
      "Training campaign",
      "Artifact",
      "Scorecard",
      "Deployment",
    ]) {
      expect((html.match(new RegExp(step, "g")) ?? []).length, step).toBeGreaterThanOrEqual(2);
    }
    expect(html).toContain("dep-canary-0812");
    expect(html).toContain("canary @ 10%");
    // Digest anatomy: truncated with the full value in the title.
    expect(html).toContain("sha256:c58a02…4e");
    expect(html).toContain(`title="${DIGEST}"`);
  });

  it("names every digest and renders absent ones as explicit absences", () => {
    const bare = adaptArtifactDetail({ artifactId: "art-bare", artifactDigest: DIGEST });
    const html = renderToStaticMarkup(<ArtifactDetailBody artifact={bare} serving={{ kind: "unread" }} />);
    for (const label of [
      "Artifact digest",
      "Bundle digest",
      "Tokenizer digest",
      "Model-card digest",
      "Receipt digest",
      "Scorecard digest",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("— absent");
    expect(html).toContain("receipt — absent, never implied");
    // A failed serving read stays UNKNOWN in the deployment step.
    expect(html).toContain("serving read unavailable");
  });

  it("a retired artifact renders its retirement record, dimmed never hidden", () => {
    const retired = adaptArtifactDetail({
      ...artifactWire,
      retirement: { state: "retired", reason: "superseded by v1.2.1", at: "2026-08-01T00:00:00Z" },
    });
    const html = renderToStaticMarkup(
      <ArtifactDetailBody artifact={retired} serving={{ kind: "not_deployed" }} />,
    );
    expect(html).toContain("retired");
    expect(html).toContain("superseded by v1.2.1");
    expect(html).toContain("2026-08-01");
  });
});

describe("ArtifactStageCell — the serving tri-state (a failed read is never an absence)", () => {
  it("unread renders 'stage unavailable' with the honesty title", () => {
    const html = renderToStaticMarkup(
      <ArtifactStageCell serving={{ kind: "unread" }} retirementState="active" />,
    );
    expect(html).toContain("stage unavailable");
    expect(html).toContain("not “not deployed”");
    expect(html).not.toContain("not deployed<");
  });

  it("not_deployed renders the honest registered treatment", () => {
    const html = renderToStaticMarkup(
      <ArtifactStageCell serving={{ kind: "not_deployed" }} retirementState="active" />,
    );
    expect(html).toContain("registered");
    expect(html).toContain("not deployed");
    expect(html).toContain("truthful absence");
  });

  it("deployed renders stage word + deployment id + percent", () => {
    const html = renderToStaticMarkup(
      <ArtifactStageCell
        serving={{ kind: "deployed", deploymentId: "dep-prod-0619", stage: "production", rolloutPercent: 100 }}
        retirementState="active"
      />,
    );
    expect(html).toContain("production");
    expect(html).toContain("dep-prod-0619");
    expect(html).toContain("@ 100%");
  });

  it("a non-active retirement state wins over the serving join", () => {
    const html = renderToStaticMarkup(
      <ArtifactStageCell
        serving={{ kind: "deployed", deploymentId: "dep-x", stage: "production", rolloutPercent: 100 }}
        retirementState="revoked"
      />,
    );
    expect(html).toContain("revoked");
    expect(html).not.toContain("dep-x");
  });
});

describe("ArtifactTable", () => {
  it("renders the screen-09 columns, row links, and the per-row serving join", () => {
    const rows = adaptArtifactRows({ artifacts: [artifactWire] });
    const deployments = adaptDeploymentRows({
      deployments: [
        { deploymentId: "dep-canary-0812", stage: "canary", active: true, artifactDigest: DIGEST, rolloutPercent: 10 },
      ],
    });
    const html = renderToStaticMarkup(
      <ArtifactTable artifacts={rows} serving={(a) => artifactServingStage(a, deployments)} />,
    );
    for (const col of ["Artifact", "Base lineage", "Campaign · recipe", "Artifact digest", "Quant · size", "Storage", "Stage"]) {
      expect(html).toContain(col);
    }
    expect(html).toContain('href="/platform/model-ops/artifacts/educore-1.2.0-awq"');
    expect(html).toContain("Qwen2.5-72B-Instruct @ 8f6f52a");
    expect(html).toContain("TC-2026-011");
    expect(html).toContain("39.0 GB");
    expect(html).toContain("s3://aivo-models/educore/1.2.0-awq");
    expect(html).toContain("dep-canary-0812");
    expect(html).toContain("scorecard SC-1.2.0-r2");
  });

  it("a failed deployments read renders stage unavailable on every row — never invented stages", () => {
    const rows = adaptArtifactRows({ artifacts: [artifactWire] });
    const html = renderToStaticMarkup(
      <ArtifactTable artifacts={rows} serving={(a) => artifactServingStage(a, null)} />,
    );
    expect(html).toContain("stage unavailable");
    expect(html).not.toContain("canary");
  });

  it("retired rows dim but stay fully visible", () => {
    const rows = adaptArtifactRows({
      artifacts: [{ ...artifactWire, retirement: { state: "retired" } }],
    });
    const html = renderToStaticMarkup(
      <ArtifactTable artifacts={rows} serving={() => ({ kind: "not_deployed" }) as const} />,
    );
    expect(html).toContain("opacity-55");
    expect(html).toContain("educore-1.2.0-awq");
  });
});
