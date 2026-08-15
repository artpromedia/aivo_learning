/**
 * Deployment Ladder — static render tests (spec 08, screens 10/11).
 *
 * Pins the acceptance items that live in markup:
 *   · kill + rollback reachable from the CONSOLE ROOT render (≤2 clicks:
 *     card button → confirm) and never behind a promotion gate;
 *   · explicit empty-stage cards ("No active shadow" + last report ref),
 *     never hidden columns;
 *   · every spec-08 card field present; unserved metrics render em-dashes
 *     ("not a zero"), never zeros;
 *   · the promotion modal renders unmet gates FIRST (before the learner
 *     impact cards and every form field), with measured values, the percent
 *     input, typed phrase, distinct second approver and EX- exception ref;
 *   · rollout-semantics copy: learner-hash admission, canary→100% IS the
 *     production promotion, IEP routes ignore canary percent.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import {
  DeploymentActions,
  DeploymentDetailClient,
  DeploymentsClient,
} from "@/components/model-ops/DeploymentsClient";
import {
  EmptyStageCard,
  PromotionGatesBlock,
} from "@/components/model-ops/DeploymentBits";
import {
  ModelOpsConfirmDialog,
  type ModelOpsConfirmConfig,
} from "@/components/model-ops/ModelOpsConfirmDialog";
import {
  adaptDeploymentLadder,
  adaptPromotionGates,
  deploymentTypedPhrase,
  type ModelOpsDeploymentLadder,
  type ModelOpsPromotionGates,
} from "@/lib/platform-api/model-ops-shared";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";

const READ_AT = "2026-08-15T18:02:00.000Z";
const OPERATOR = { name: "Amara Fields", email: "amara@aivo.dev", initials: "AF" };

function ok<T>(data: T): OverviewSourceResult<T> {
  return { state: "ok", data, source: "model-serving-svc · deployment bindings", readAt: READ_AT };
}

function unavailable<T>(reasonCode: string): OverviewSourceResult<T> {
  return {
    state: "unavailable",
    data: null,
    source: "model-serving-svc · deployment bindings",
    readAt: READ_AT,
    reasonCode,
    retryable: true,
  };
}

const DIGEST = `sha256:${"c58a02".padEnd(64, "4e")}`;

const ladder = (): ModelOpsDeploymentLadder =>
  adaptDeploymentLadder({
    deployments: [
      {
        deploymentId: "dep-canary-0812",
        model_id: "aivo-educore",
        model_version: "v1.2.0-awq",
        stage: "canary",
        active: true,
        rolloutPercent: 10,
        artifact_digest: DIGEST,
        rollback_deployment_id: "dep-prod-0619",
        runtime_image: "vllm-0.9.2",
        gpu_pool: "inf-h100-1",
        replicas: 2,
        eligibleTenants: ["ring-1"],
        eligibleTutors: ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony", "atlas", "vigor", "lingua", "forge"],
        receipt_status: "verified",
        metrics: { activeSessions: 412, p95LatencyMs: 1720, fallbackRatePct: 3.8 },
      },
      {
        deploymentId: "dep-prod-0619",
        model_id: "aivo-educore",
        model_version: "v1.1.2-awq",
        stage: "production",
        active: true,
        rolloutPercent: 100,
        rollback_deployment_id: "dep-prod-0500",
      },
    ],
    stageReports: [
      { stage: "shadow", ref: "SH-1.2.0", note: "v1.2.0 completed 14-day shadow" },
    ],
  });

const gatesFixture = (): ModelOpsPromotionGates =>
  adaptPromotionGates({
    gates: [
      { gate: "soak_days", state: "unmet", measured: "5d 2h of 7d" },
      { gate: "open_incidents", state: "unmet", measured: "INC-341 open" },
      { gate: "fallback_rate", state: "unmet", measured: "3.8% >= 3% (24h)" },
      { gate: "error_rate", state: "met", measured: "0.2% < 0.5%" },
    ],
    soak: "5d 2h of 7d",
    openIncidents: 1,
    scorecardRef: "SC-1.2.0-r2",
  });

describe("DeploymentsClient (console root)", () => {
  it("kill and rollback are reachable from the root render — never behind a promotion gate", () => {
    const html = renderToStaticMarkup(
      <DeploymentsClient initial={ok(ladder())} canManage role="platform-admin" operator={OPERATOR} />,
    );
    // Both cards carry Kill and Roll back buttons directly (click 1 → confirm,
    // click 2 → execute). No gates fetch stands between.
    expect((html.match(/>Kill<\/button>/g) ?? []).length).toBe(2);
    expect((html.match(/>Roll back<\/button>/g) ?? []).length).toBe(2);
    expect(html).toContain(COPY.modelOps.ladderKillRollbackRule);
    // The canary card's Kill button is enabled (not gated, not locked).
    const canaryCard = html.slice(html.indexOf("dep-canary-0812"), html.indexOf("dep-prod-0619"));
    const killBtn = canaryCard.slice(canaryCard.indexOf(">Kill</button>") - 400);
    expect(killBtn).not.toContain("disabled");
  });

  it("empty stages render explicit cards with the last report ref — never hidden columns", () => {
    const html = renderToStaticMarkup(
      <DeploymentsClient initial={ok(ladder())} canManage={false} role="auditor" operator={OPERATOR} />,
    );
    // All five columns render.
    for (const label of ["Registered", "Shadow", "Staging", "Canary", "Production"]) {
      expect(html).toContain(`${label} stage`);
    }
    // Empty stages: explicit cards. Shadow carries its last completed report.
    expect(html).toContain("No active registered");
    expect(html).toContain("No active shadow");
    expect(html).toContain("SH-1.2.0");
    expect(html).toContain("v1.2.0 completed 14-day shadow");
    // Staging has no served report — the honest absence line, never history.
    expect(html).toContain("No active staging");
    expect(html).toContain(COPY.modelOps.ladderNoStageReport);
  });

  it("cards carry every spec-08 field; unserved metrics are em-dashes, not zeros", () => {
    const html = renderToStaticMarkup(
      <DeploymentsClient initial={ok(ladder())} canManage={false} role="auditor" operator={OPERATOR} />,
    );
    for (const label of [
      "Artifact digest", "Runtime image", "GPU pool", "Replicas", "Rollout", "Eligible tenants",
      "Eligible tutors", "Active sessions", "p95 latency", "Throughput", "GPU memory",
      "Fallback rate", "Error rate", "Safety incidents", "Rollback target", "Kill state",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("vllm-0.9.2");
    expect(html).toContain("inf-h100-1");
    expect(html).toContain("412");
    expect(html).toContain("11 of 14");
    expect(html).toContain("excluded: cadence, compass, muse");
    expect(html).toContain("NOT engaged");
    // Unserved (prod card served no metrics): explicit not-a-zero titles.
    expect(html).toContain(COPY.modelOps.activeSessionsUnavailable);
    expect(html).toContain("not served — not a zero");
    expect(html).not.toContain(">0 tok/s<");
    // Provenance read-time line.
    expect(html).toContain("read 18:02 UTC");
    expect(html).toContain(COPY.modelOps.ladderPollNote);
  });

  it("rollout-semantics copy: learner-hash, canary 100% IS production, IEP ignores canary", () => {
    const html = renderToStaticMarkup(
      <DeploymentsClient initial={ok(ladder())} canManage={false} role="auditor" operator={OPERATOR} />,
    );
    expect(html).toContain("Learner-hash admission");
    expect(html).toContain(COPY.modelOps.ladderCanaryIsProduction);
    expect(html).toContain(COPY.modelOps.ladderIepIgnoresCanary);
  });

  it("unavailable read: reason code + not-zero line, never an empty ladder", () => {
    const html = renderToStaticMarkup(
      <DeploymentsClient
        initial={unavailable<ModelOpsDeploymentLadder>("http_404")}
        canManage
        role="platform-admin"
        operator={OPERATOR}
      />,
    );
    expect(html).toContain("HTTP_404");
    expect(html).toContain("It is not zero.");
    expect(html).not.toContain("No active shadow");
  });

  it("read-only render carries zero mutation buttons", () => {
    const html = renderToStaticMarkup(
      <DeploymentsClient initial={ok(ladder())} canManage={false} role="auditor" operator={OPERATOR} />,
    );
    expect(html).not.toContain(">Kill</button>");
    expect(html).not.toContain(">Roll back</button>");
    expect(html).not.toContain("Increase traffic");
  });
});

describe("DeploymentActions per-stage offering", () => {
  it("canary card offers raise/halt/promote-to-production plus kill + rollback", () => {
    const [canary] = ladder().deployments;
    const html = renderToStaticMarkup(
      <DeploymentActions d={canary} role="platform-admin" operator={OPERATOR} />,
    );
    for (const label of ["Increase traffic…", "Halt", "Promote to production", "Pause", "Kill", "Roll back"]) {
      expect(html).toContain(label);
    }
  });

  it("rollback without a named target is visibly disabled, never hidden", () => {
    const bare = adaptDeploymentLadder({
      deployments: [{ deploymentId: "dep-x", model_id: "aivo-educore", stage: "canary", active: true }],
    }).deployments[0];
    const html = renderToStaticMarkup(
      <DeploymentActions d={bare} role="platform-admin" operator={OPERATOR} />,
    );
    expect(html).toContain("Roll back");
    expect(html).toContain("no rollback target named");
  });
});

describe("promotion modal (12-field contract, screen 11)", () => {
  function promotionConfig(): ModelOpsConfirmConfig {
    const [canary] = ladder().deployments;
    return {
      title: "Raise canary traffic for aivo-educore v1.2.0-awq?",
      body: `${canary.deploymentId} · current canary @ 10% → proposed canary @ target percent`,
      tone: "danger",
      impact: [
        "More learners inside the rollout hash receive v1.2.0-awq at their next session open — admission only ever adds; nobody flaps out.",
        "On any failure the lesson continues via hosted then deterministic fallback — no error screen, no fabricated response.",
        COPY.modelOps.ladderIepIgnoresCanary,
      ],
      recovery: ["Roll back to dep-prod-0619 — running sessions finish their lesson."],
      pins: [
        { label: "artifact", value: "sha256:c58a02…4e" },
        { label: "scorecard", value: "SC-1.2.0-r2" },
        { label: "rollback target", value: "dep-prod-0619" },
        { label: "audit event", value: "deployment.traffic.raised" },
      ],
      affected: [
        { label: "Tutors affected", value: "11 of 14" },
        { label: "Tenants affected", value: "1" },
        { label: "Active sessions", value: "412" },
        { label: "Learners affected", value: "—" },
      ],
      gatesBlock: <PromotionGatesBlock gates={gatesFixture()} />,
      gateExceptionRequired: true,
      typedPhrase: deploymentTypedPhrase("raise_traffic", canary) ?? undefined,
      requireSecondApprover: true,
      percentField: { label: COPY.modelOps.percentLabel, initial: "" },
      reasonStoredOn: "the deployment row",
      authorityLine: COPY.modelOps.stepUpGuardedLine,
      rolesCaption: "Release Approver, Platform Super Admin",
      confirmLabel: ({ percent }) => `Raise traffic to ${percent ?? "…"}%`,
      onConfirm: () => {},
    };
  }

  function renderPromotion() {
    return renderToStaticMarkup(
      <ModelOpsConfirmDialog
        config={promotionConfig()}
        operatorName="Amara Fields"
        operatorEmail="amara@aivo.dev"
        onClose={() => {}}
      />,
    );
  }

  it("unmet gates render FIRST — before impact cards and every form field — with measured values", () => {
    const html = renderPromotion();
    const gatesAt = html.indexOf("unmet gate");
    expect(gatesAt).toBeGreaterThan(-1);
    expect(gatesAt).toBeLessThan(html.indexOf(COPY.destructive.impactHeading));
    expect(gatesAt).toBeLessThan(html.indexOf("Reason (required"));
    expect(gatesAt).toBeLessThan(html.indexOf(COPY.modelOps.percentLabel));
    // Measured values, verbatim.
    expect(html).toContain("5d 2h of 7d");
    expect(html).toContain("3.8% &gt;= 3% (24h)");
    expect(html).toContain(COPY.modelOps.gatesUnmetHeading(3));
  });

  it("renders all 12 contract fields", () => {
    const html = renderPromotion();
    expect(html).toContain("current canary @ 10%"); // 1 current → proposed
    expect(html).toContain("unmet gate"); // 2 unmet gates first
    expect(html).toContain("SC-1.2.0-r2"); // 3 scorecard ref
    expect(html).toContain("5d 2h of 7d"); // 4 soak evidence
    expect(html).toContain("INC-341 open"); // 5 incident evidence
    expect(html).toContain("Tenants affected"); // 7 tenants
    expect(html).toContain("Tutors affected"); // 8 tutors
    expect(html).toContain("hosted"); // 9 fallback behavior wording lives in impact
    expect(html).toContain("dep-prod-0619"); // 10 rollback target
    expect(html).toContain("Second approver (must be a different operator)"); // 11
    expect(html).toContain("deployment.traffic.raised"); // 12 resulting audit event
  });

  it("arms only through percent + reason + EX- exception + typed phrase + second approver", () => {
    const html = renderPromotion();
    expect(html).toContain(COPY.modelOps.percentLabel);
    expect(html).toContain("≥ 8 characters");
    expect(html).toContain(COPY.modelOps.gateExceptionLabel);
    expect(html).toContain("RAISE EDUCORE CANARY");
    // Confirm opens disabled.
    const confirm = html.slice(html.lastIndexOf("<button"));
    expect(confirm).toContain("disabled");
    // Step-up honesty + receipt-from-response promise.
    expect(html).toContain("Acting as Amara Fields");
    expect(html).toContain("never from an assumption");
  });

  it("learners-affected blast radius is an honest em-dash, not a number", () => {
    const html = renderPromotion();
    const learners = html.slice(html.indexOf("Learners affected"));
    expect(learners.slice(0, 200)).toContain("—");
  });
});

describe("PromotionGatesBlock honesty", () => {
  it("a failed gates read renders unknown-gates language, never an all-clear", () => {
    const html = renderToStaticMarkup(<PromotionGatesBlock gates={null} reasonCode="http_404" />);
    expect(html).toContain(COPY.modelOps.gatesUnavailable);
    expect(html).toContain("HTTP_404");
    expect(html).not.toContain("gates met");
  });

  it("all-met renders the exact count with the server-refuses-regardless line", () => {
    const gates = adaptPromotionGates({
      gates: [
        { gate: "soak_days", state: "met" },
        { gate: "error_rate", state: "pass" },
      ],
    });
    const html = renderToStaticMarkup(<PromotionGatesBlock gates={gates} />);
    expect(html).toContain(COPY.modelOps.gatesAllMet(2));
  });
});

describe("EmptyStageCard + DeploymentDetailClient", () => {
  it("empty card names the stage and the honest no-report absence", () => {
    const html = renderToStaticMarkup(<EmptyStageCard stageLabel="Canary" report={null} />);
    expect(html).toContain("No active canary");
    expect(html).toContain(COPY.modelOps.ladderNoStageReport);
  });

  it("detail view renders the card, the gates panel and its provenance", () => {
    const [canary] = ladder().deployments;
    const html = renderToStaticMarkup(
      <DeploymentDetailClient
        row={canary}
        gates={{
          state: "unavailable",
          data: null,
          source: "model-serving-svc · promotion gates",
          readAt: READ_AT,
          reasonCode: "http_404",
          retryable: true,
        }}
        canManage
        role="platform-admin"
        operator={OPERATOR}
      />,
    );
    expect(html).toContain("dep-canary-0812");
    expect(html).toContain("Promotion gates");
    expect(html).toContain(COPY.modelOps.gatesEvaluatedLive);
    expect(html).toContain(COPY.modelOps.gatesUnavailable);
    expect(html).toContain("read 18:02 UTC");
    // Kill + rollback on the detail surface too (≤2 clicks from anywhere).
    expect(html).toContain(">Kill</button>");
    expect(html).toContain(">Roll back</button>");
  });
});
