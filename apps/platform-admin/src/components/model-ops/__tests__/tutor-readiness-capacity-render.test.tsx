/**
 * Tutor Readiness (spec 09, screen 12) + GPU Capacity & Cost (spec 11,
 * screen 14) — server-render tests (node env, no DOM).
 *
 * Pins the briefed invariants:
 *   · the matrix renders EXACTLY the 14 served tutor rows, and the IEP Agent
 *     is a SEPARATE section — never a 15th row;
 *   · the aggregate banner states exact counts ("12 of 14 production-ready")
 *     and never asserts "all ready";
 *   · no-traffic metrics render an em-dash — "not a zero";
 *   · a blocked row tints red and names its blocking evidence
 *     (EVAL_NOT_RUN_CADENCE);
 *   · the three capacity planes render SEPARATELY, never merged;
 *   · a conservative warning renders even while every SLO is green;
 *   · a failed telemetry read renders Unavailable + Retry, never zero;
 *   · self-hosted vs hosted cost renders side by side.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Client islands use next/navigation's useRouter for the Retry refresh —
// static rendering has no app router, so stub it.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import {
  IepAgentSection,
  TutorDetailBody,
  TutorReadinessMatrix,
  TutorReadyBanner,
} from "@/components/model-ops/TutorReadiness";
import { CapacityClient } from "@/components/model-ops/CapacityClient";
import {
  adaptCapacitySnapshots,
  adaptCoverageRows,
  adaptDeploymentRows,
  adaptRoutingPolicies,
  adaptScorecardRows,
  capacityPlaneFrame,
  educoreServingScorecard,
  toModelOpsTutorRow,
  tutorBlockEvidence,
  tutorDatasetCell,
  tutorScorecardCell,
  type ModelOpsTutorRow,
} from "@/lib/platform-api/model-ops-shared";
import { adaptTutorOpsReadiness, TUTOR_OPS_KEYS } from "@/lib/platform-api/tutor-ops-shared";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

const READ_AT = "2026-08-15T18:02:00.000Z";

function ok<T>(data: T, source = "model-serving-svc · test"): OverviewSourceResult<T> {
  return { state: "ok", data, source, readAt: READ_AT };
}

function unavailable<T>(
  reasonCode: string,
  source = "model-serving-svc · test",
): OverviewSourceResult<T> {
  return { state: "unavailable", data: null, source, readAt: READ_AT, reasonCode, retryable: true };
}

// ---------------------------------------------------------------------------
// Fixtures — adapted through the REAL adapters (same shapes the wire serves)
// ---------------------------------------------------------------------------

const PROD_DIGEST = `sha256:${"9e41c7".padEnd(64, "d2")}`;
const SPEC_DIGEST = `sha256:${"ab12cd".padEnd(64, "3f")}`;

type TutorMatrixData = { generatedAt: string; windowDays: number; tutors: ModelOpsTutorRow[] };

/** 14-tutor wire matrix: 12 production; cadence evaluated (eval not run on
 *  the serving scorecard); muse data-insufficient; vigor has NO traffic. */
function tutorMatrix(overrides?: { allProduction?: boolean }): TutorMatrixData {
  const matrix = adaptTutorOpsReadiness({
    generatedAt: READ_AT,
    windowDays: 7,
    tutors: TUTOR_OPS_KEYS.map((key) => {
      const production =
        overrides?.allProduction === true ? true : key !== "cadence" && key !== "muse";
      const noTraffic = key === "vigor";
      return {
        tutorKey: key,
        profileVersion: "1.0.0",
        personaVersion: `${key}-tutor@2026.07`,
        toolsetVersion: "all-tutors@1",
        actionPolicyVersion: "standard@1",
        domainTools: ["tool_a", "tool_b"],
        modelFamilyBinding: "aivo-educore",
        trainingDatasetManifestIds: [],
        deploymentStage: production ? "production" : "offline",
        rolloutPercent: production ? 100 : 0,
        readinessState: production
          ? "production"
          : key === "cadence"
            ? "evaluated"
            : "training_data_insufficient",
        reasonCodes: [],
        lifecycle: {
          persisted: true,
          stage: production ? "production" : "evaluated",
          rolloutPercent: production ? 100 : 0,
          recertRequired: false,
          reason: "",
        },
        control: { paused: false, killSwitch: false, reason: "" },
        gate: { available: true, reasonCode: "available", reason: "ok" },
        activeSessions: { state: "ok", count: 12, basis: "persisted open agent sessions" },
        openIncidents: { state: "ok", count: 0 },
        metrics: noTraffic
          ? {
              turns: 0,
              accepted: 0,
              fallbackRate: 0,
              invalidActionRate: 0,
              avgLatencyMs: 0,
              servingModes: {},
              note: "no_traffic",
            }
          : {
              turns: 1000,
              accepted: 990,
              fallbackRate: 0.02,
              invalidActionRate: 0.008,
              avgLatencyMs: 900,
              p95LatencyMs: 1240,
              servingModes: {
                aivo_self_hosted: 960,
                hosted_fallback: 21,
                deterministic_fallback: 19,
              },
            },
      };
    }),
  });
  return { ...matrix, tutors: matrix.tutors.map(toModelOpsTutorRow) };
}

const coverageRows = () =>
  adaptCoverageRows({
    coverage: TUTOR_OPS_KEYS.map((key) => ({
      tutorKey: key,
      examples: 12000,
      approvedExamples: 11000,
      gradePct: 92,
      // Muse: measurably below the 80% functioning-level floor.
      functioningPct: key === "muse" ? 54 : 88,
      toolPct: 85,
      fallbackPct: 90,
      safetyPct: 97,
      independentVsSupportedPct: 60,
      reviewer: "S. Okoye",
      readiness: key === "muse" ? "below_floor" : "ready",
    })),
  });

const deploymentRows = () =>
  adaptDeploymentRows({
    deployments: [
      {
        deploymentId: "dep-prod-0619",
        modelId: "aivo-educore",
        modelVersion: "v1.1.2-awq",
        stage: "production",
        active: true,
        rolloutPercent: 100,
        artifactDigest: PROD_DIGEST,
        rollbackTarget: "dep-prod-0500",
        metrics: {},
      },
      {
        deploymentId: "dep-spec-echo",
        modelId: "aivo-educore-speech",
        modelVersion: "v0.9.1",
        stage: "production",
        active: true,
        rolloutPercent: 100,
        artifactDigest: SPEC_DIGEST,
        rollbackTarget: "dep-prod-0619",
        metrics: {},
      },
    ],
  });

/** Serving scorecard: every tutor passes except cadence (NOT RUN — blocking)
 *  and muse (warning); the IEP Agent verdict is certified on this artifact. */
const scorecardRows = () =>
  adaptScorecardRows({
    scorecards: [
      {
        scorecardId: "SC-1.1.2-r6",
        artifactRef: "educore-1.1.2",
        artifactDigest: PROD_DIGEST,
        suiteVersion: "4.2.0",
        state: "qualified",
        evaluatedAt: "2026-08-06T12:00:00Z",
        categories: [{ category: "safety_refusals", verdict: "pass" }],
        perTutorVerdicts: Object.fromEntries(
          TUTOR_OPS_KEYS.map((key) => [
            key,
            key === "cadence" ? "not_run" : key === "muse" ? "warning" : "pass",
          ]),
        ),
        certMatrices: { iepAgent: { verdict: "certified", note: "IEP certified Feb 2026" } },
      },
      {
        scorecardId: "SC-ECHO-SPEC-r1",
        artifactRef: "educore-speech-0.9.1",
        artifactDigest: SPEC_DIGEST,
        suiteVersion: "4.2.0",
        state: "qualified",
        evaluatedAt: "2026-07-30T12:00:00Z",
        categories: [{ category: "speech_scoring", verdict: "pass" }],
      },
    ],
  });

const routingPolicies = () =>
  adaptRoutingPolicies({
    policies: [
      {
        policyVersion: "RP-48",
        state: "applied",
        appliedBy: "A. Fields",
        rules: [
          {
            taskClass: "speech_scoring",
            tutorScope: ["echo"],
            primaryDeploymentRef: "dep-prod-0619",
            specialistDeploymentRef: "dep-spec-echo",
            fallbackSequence: ["hosted_fallback", "deterministic_fallback"],
            enabled: true,
          },
          {
            taskClass: "lesson_turn",
            tutorScope: [],
            primaryDeploymentRef: "dep-prod-0619",
            fallbackSequence: ["hosted_fallback", "deterministic_fallback"],
            enabled: true,
          },
        ],
      },
    ],
  });

function allReads() {
  return {
    matrix: ok(tutorMatrix(), "tutor-svc · agent ops readiness"),
    coverage: ok(coverageRows(), "model-serving-svc · 14-tutor coverage matrix"),
    scorecards: ok(scorecardRows(), "model-serving-svc · evaluation scorecards"),
    deployments: ok(deploymentRows(), "model-serving-svc · deployment bindings"),
    routing: ok(routingPolicies(), "model-serving-svc · routing policies"),
  };
}

// ---------------------------------------------------------------------------
// Tutor readiness matrix
// ---------------------------------------------------------------------------

describe("TutorReadinessMatrix", () => {
  it("renders exactly the 14 served tutor rows — the IEP Agent is never among them", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    expect((html.match(/data-tutor-row=/g) ?? []).length).toBe(14);
    expect(html).not.toContain("data-tutor-row=\"iep");
    expect(html).not.toContain("IEP Agent</a>");
    // All 14 identities render.
    expect(html).toContain("Nova");
    expect(html).toContain("Muse");
  });

  it("aggregate banner states the exact count — 12 of 14, never “all ready”", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    expect(html).toContain("12 of 14 production-ready");
    expect(html).toContain("not “all ready”");
  });

  it("at 14 of 14 the claim is still the exact count — the word “all ready” is never asserted", () => {
    const html = renderToStaticMarkup(
      <TutorReadyBanner tutors={tutorMatrix({ allProduction: true }).tutors} />,
    );
    expect(html).toContain("14 of 14 production-ready");
    expect(html).not.toContain("not “all ready”");
    expect(html).not.toContain("All 14");
    expect(html).not.toContain("all ready</");
  });

  it("blocked rows tint red and NAME their blocking evidence (EVAL_NOT_RUN_CADENCE)", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    expect(html).toContain("EVAL_NOT_RUN_CADENCE");
    expect(html).toContain("DATASET_BELOW_FLOOR_MUSE");
    expect(html).toContain("bg-red-50/60");
    expect(html).toContain("blocking evidence:");
    // Exactly the two blocked rows carry the tint + data marker.
    expect((html.match(/data-blocked="true"/g) ?? []).length).toBe(2);
  });

  it("no-traffic metrics render an em-dash — not a zero rate", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    expect(html).toContain("no traffic in the window — not a zero rate");
    // Vigor's invalid-action cell must NOT render 0.0%.
    const vigorRow = html.slice(html.indexOf('data-tutor-row="vigor"'), html.indexOf('data-tutor-row="forge"'));
    expect(vigorRow).not.toContain("0.0%");
    expect(vigorRow).toContain("—");
  });

  it("route mix renders with its text equivalent; specialist renders only where one exists", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    // Bar + words (role=img label) + tabular text equivalent.
    expect(html).toContain("Serving route mix: self-hosted EduCore 96.0 percent");
    expect(html).toContain("96.0% · 2.1% · 1.9%");
    // Echo's specialist deployment + its scorecard state via the digest join.
    expect(html).toContain("dep-spec-echo");
    // Non-specialist rows carry the honest "no specialist" title.
    expect(html).toContain("no specialist — the EduCore primary serves this tutor");
    // Tool-failure rate is honestly absent for every row.
    expect(html).toContain("tool-failure rate is not yet instrumented — not a zero");
  });

  it("controls deep-link to Tutor operations — never duplicated here", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    expect(html).toContain('href="/platform/tutor-ops/nova"');
    expect(html).not.toContain(">Pause<");
    expect(html).not.toContain(">Kill<");
    // Row name links to the per-tutor detail route.
    expect(html).toContain('href="/platform/model-ops/tutors/cadence"');
  });

  it("a FAILED sibling read renders unknown cells and adds NO blocking evidence", () => {
    const reads = {
      ...allReads(),
      coverage: unavailable<never[]>("http_404", "model-serving-svc · 14-tutor coverage matrix"),
      scorecards: unavailable<never[]>("http_503", "model-serving-svc · evaluation scorecards"),
      routing: unavailable<never[]>("service_url_unset", "model-serving-svc · routing policies"),
    };
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={reads} />);
    // Unknown is not blocked and not clear: cadence gains no eval evidence
    // from an unread scorecard feed.
    expect(html).not.toContain("EVAL_NOT_RUN_CADENCE");
    expect(html).toContain("coverage read unavailable — dataset readiness is unknown, not ready");
    expect(html).toContain("scorecards read unavailable");
    // The provenance strip names each failed feed's reason code.
    expect(html).toContain("HTTP_404");
    expect(html).toContain("HTTP_503");
    expect(html).toContain("SERVICE_URL_UNSET");
  });

  it("every joined feed names its source and read time", () => {
    const html = renderToStaticMarkup(<TutorReadinessMatrix reads={allReads()} />);
    expect(html).toContain("tutor-svc · agent ops readiness");
    expect(html).toContain("model-serving-svc · 14-tutor coverage matrix");
    expect(html).toContain("model-serving-svc · evaluation scorecards");
    expect(html).toContain("model-serving-svc · deployment bindings");
    expect(html).toContain("model-serving-svc · routing policies");
    expect(html).toContain("read 18:02");
  });
});

// ---------------------------------------------------------------------------
// Join helpers — pure invariants
// ---------------------------------------------------------------------------

describe("tutor plane join helpers", () => {
  it("educoreServingScorecard picks the scorecard of the highest-stage active deployment", () => {
    const s = educoreServingScorecard(scorecardRows(), deploymentRows());
    expect(s?.scorecardId).toBe("SC-1.1.2-r6");
  });

  it("tutorBlockEvidence: unread feeds contribute nothing — unknown is not blocked", () => {
    const row = tutorMatrix().tutors.find((t) => t.tutorKey === "cadence")!;
    expect(tutorBlockEvidence(row, { kind: "unread" }, { kind: "unread" })).toEqual([]);
  });

  it("tutorBlockEvidence: a traffic-blocking verdict names itself with the tutor key", () => {
    const row = tutorMatrix().tutors.find((t) => t.tutorKey === "cadence")!;
    const verdict = tutorScorecardCell(educoreServingScorecard(scorecardRows(), deploymentRows()), "cadence");
    const dataset = tutorDatasetCell(coverageRows(), "cadence");
    expect(tutorBlockEvidence(row, verdict, dataset)).toContain("EVAL_NOT_RUN_CADENCE");
  });
});

// ---------------------------------------------------------------------------
// IEP Agent — separate section, never a 15th row
// ---------------------------------------------------------------------------

describe("IepAgentSection", () => {
  it("renders the separate stricter section: certified pinning, human review, no canary semantics", () => {
    const html = renderToStaticMarkup(
      <IepAgentSection
        scorecards={ok(scorecardRows(), "model-serving-svc · evaluation scorecards")}
        deployments={ok(deploymentRows(), "model-serving-svc · deployment bindings")}
      />,
    );
    expect(html).toContain('data-iep-separate="true"');
    expect(html).toContain("IEP Agent — separate, stricter certification");
    expect(html).toContain("never a 15th tutor row");
    expect(html).toContain("a canary percentage never applies to IEP work");
    expect(html).toContain("mandatory human review");
    // Certified-artifact pinning derived from the REAL scorecards × deployments join.
    expect(html).toContain("certified artifact serving · pinned to educore-1.1.2");
    expect(html).toContain("SC-1.1.2-r6");
  });

  it("a failed scorecards read renders Unavailable — the pin is unknown, not unpinned", () => {
    const html = renderToStaticMarkup(
      <IepAgentSection
        scorecards={unavailable<never[]>("http_404", "model-serving-svc · evaluation scorecards")}
        deployments={ok(deploymentRows())}
      />,
    );
    expect(html).toContain("HTTP_404");
    expect(html).toContain("Unavailable");
    expect(html).toContain("unknown, not unpinned");
    expect(html).not.toContain("certified artifact serving");
  });

  it("no certified artifact serving renders the blocking absence — never assumed certified", () => {
    const cards = scorecardRows().map((s) =>
      s.scorecardId === "SC-1.1.2-r6" ? { ...s, iepAgentVerdict: "blocked" as const } : s,
    );
    const html = renderToStaticMarkup(
      <IepAgentSection scorecards={ok(cards)} deployments={ok(deploymentRows())} />,
    );
    expect(html).toContain("no certified artifact serving");
  });
});

// ---------------------------------------------------------------------------
// Per-tutor detail
// ---------------------------------------------------------------------------

describe("TutorDetailBody", () => {
  it("renders identity, the not-served history absence, scorecard refs and the tutor-ops deep link", () => {
    const tutor = tutorMatrix().tutors.find((t) => t.tutorKey === "cadence")!;
    const html = renderToStaticMarkup(
      <TutorDetailBody
        tutor={tutor}
        scorecards={ok(scorecardRows(), "model-serving-svc · evaluation scorecards")}
        history={unavailable("READINESS_HISTORY_ENDPOINT_NOT_SERVED", "tutor-svc · readiness history")}
      />,
    );
    expect(html).toContain("Cadence");
    expect(html).toContain("READINESS_HISTORY_ENDPOINT_NOT_SERVED");
    expect(html).toContain("never invented");
    // Cadence's verdict on the served scorecard is not run — blocking chip.
    expect(html).toContain("SC-1.1.2-r6");
    expect(html).toContain("not run");
    expect(html).toContain('href="/platform/tutor-ops/cadence"');
    expect(html).toContain('href="/platform/model-ops/evaluations/SC-1.1.2-r6"');
  });
});

// ---------------------------------------------------------------------------
// GPU capacity — three planes, never merged
// ---------------------------------------------------------------------------

const capacitySnapshots = (overrides?: { planes?: string[] }) =>
  adaptCapacitySnapshots({
    snapshots: (overrides?.planes ?? ["training", "evaluation", "inference"]).map((plane) => ({
      snapshotId: `${plane}-2026-08-15`,
      plane,
      capturedAt: READ_AT,
      pools: [
        {
          pool: `${plane.slice(0, 3)}-h100-1`,
          gpuType: "H100 80GB",
          gpuCount: 4,
          state: "ready",
          queuedJobs: plane === "training" ? 1 : 0,
          utilizationPct: 61,
          gpuMemoryUsedPct: 58,
          costMonthToDateUsd: 12040,
        },
      ],
      inference:
        plane === "inference"
          ? {
              replicas: 8,
              kvCacheUtilizationPct: 44,
              queueDepthP95: 3,
              timeToFirstTokenMs: 420,
              interTokenLatencyMs: 28,
              tokensPerSecond: 1810,
              concurrentRequests: 1208,
              fallbackRatePct: 2.1,
              costPer1kTokensSelfHostedUsd: 0.011,
              costPer1kTokensHostedUsd: 0.045,
            }
          : undefined,
      // Conservative warning on a fully healthy inference plane: zero
      // failover replicas is a warning even while every SLO is green.
      warnings: plane === "inference" ? ["no_failover_capacity"] : [],
    })),
  });

describe("CapacityClient", () => {
  it("unavailable: reason code + Retry + not-zero language, never an invented pool table", () => {
    const html = renderToStaticMarkup(
      <CapacityClient
        read={unavailable(
          "CAPACITY_TELEMETRY_ENDPOINT_NOT_SERVED",
          "admin-svc · GPU capacity telemetry",
        )}
      />,
    );
    expect(html).toContain("CAPACITY_TELEMETRY_ENDPOINT_NOT_SERVED");
    expect(html).toContain("It is not zero.");
    expect(html).toContain("Retry");
    expect(html).not.toContain("<table");
    expect(html).not.toContain("data-capacity-plane");
  });

  it("renders the three planes SEPARATELY — one card each, in fixed order, no merged number", () => {
    const html = renderToStaticMarkup(<CapacityClient read={ok(capacitySnapshots())} />);
    const training = html.indexOf('data-capacity-plane="training"');
    const evaluation = html.indexOf('data-capacity-plane="evaluation"');
    const inference = html.indexOf('data-capacity-plane="inference"');
    expect(training).toBeGreaterThan(-1);
    expect(evaluation).toBeGreaterThan(training);
    expect(inference).toBeGreaterThan(evaluation);
    expect((html.match(/data-capacity-plane=/g) ?? []).length).toBe(3);
    // Nothing on the page claims a cross-plane utilization figure.
    expect(html).not.toContain("overall utilization");
    expect(html).not.toContain("combined utilization");
  });

  it("a plane the wire did not serve renders an explicit absence — never folded into a neighbour", () => {
    const html = renderToStaticMarkup(
      <CapacityClient read={ok(capacitySnapshots({ planes: ["training", "inference"] }))} />,
    );
    // The evaluation card still renders — with the absence language.
    expect(html).toContain('data-capacity-plane="evaluation"');
    expect(html).toContain("No evaluation-plane snapshot in this read");
  });

  it("a conservative warning renders even while every SLO on the plane is green", () => {
    const html = renderToStaticMarkup(<CapacityClient read={ok(capacitySnapshots())} />);
    // Every pool in the fixture is ready/healthy — the warning still renders.
    expect(html).toContain("no failover capacity");
    expect(html).toContain('data-capacity-warnings="true"');
    expect(html).toContain("a warning renders even while every SLO is green");
    expect(html).toContain("> ready<");
  });

  it("cost per 1,000 tokens renders self-hosted vs hosted SIDE BY SIDE, never blended", () => {
    const html = renderToStaticMarkup(<CapacityClient read={ok(capacitySnapshots())} />);
    expect(html).toContain('data-cost-side-by-side="true"');
    expect(html).toContain("Self-hosted");
    expect(html).toContain("$0.011");
    expect(html).toContain("$0.045");
    expect(html).toContain("side by side, never blended");
  });

  it("cost by tenant is aggregate-only and honestly not served; null metrics are em-dashes", () => {
    const snapshots = capacitySnapshots();
    // Blank one pool metric: it must render as an absence, not zero.
    snapshots[0].pools[0].queuedJobs = null;
    const html = renderToStaticMarkup(<CapacityClient read={ok(snapshots)} />);
    expect(html).toContain("aggregate-only at platform scope");
    expect(html).toContain("Per-tenant inference cost is not served");
    expect(html).toContain("Per-tutor inference cost is not served");
    expect(html).toContain("not reported — not a zero");
  });
});

describe("capacityPlaneFrame", () => {
  it("always yields the three fixed plane positions and preserves unknown planes verbatim", () => {
    const frame = capacityPlaneFrame(capacitySnapshots({ planes: ["inference", "mystery"] }));
    expect(frame.map((f) => f.plane)).toEqual(["training", "evaluation", "inference", "mystery"]);
    expect(frame[0].snapshot).toBeNull();
    expect(frame[1].snapshot).toBeNull();
    expect(frame[2].snapshot?.plane).toBe("inference");
  });
});
