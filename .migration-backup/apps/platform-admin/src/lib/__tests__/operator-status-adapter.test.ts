/**
 * C13 — the operator-status adapters, driven by the PRODUCER's own output.
 *
 * Every fixture under __fixtures__/operator-status is the byte-exact
 * document the Python builders emit (services/model-serving-svc/tests/
 * test_operator_status_dtos.py regenerates and compares them), so a passing
 * run here proves the real serializers render running / interrupted /
 * failed / candidate-ready / evaluation-failed / qualified states and a
 * non-null rollback correctly through the admin adapters — and that CLI
 * (the DTO) and UI agree on the blocked reason and next actions, because
 * the adapter renders them verbatim.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BASE_MODEL_KIND,
  CAMPAIGN_DETAIL_KIND,
  CAMPAIGN_SUMMARY_KIND,
  DEPLOYMENT_KIND,
  NEXT_ACTION_KINDS,
  READINESS_KIND,
  READINESS_RESULTS,
  adaptBaseModelPage,
  adaptCampaignDetail,
  adaptCampaignStatusPage,
  adaptCandidatePage,
  adaptDeploymentPage,
  adaptReadiness,
  baseModelRowFromStatus,
  campaignRowFromStatus,
  deploymentRowFromStatus,
  heartbeatLabel,
  nextActionLabel,
  progressLabel,
} from "@/lib/platform-api/operator-status";

const FIXTURES = fileURLToPath(new URL("../platform-api/__fixtures__/operator-status/", import.meta.url));
const load = (name: string): unknown => JSON.parse(readFileSync(path.join(FIXTURES, `${name}.json`), "utf8"));
const first = (name: string) => adaptCampaignStatusPage(load(name)).items[0]!;

describe("operator-status fixtures are the producer's documents", () => {
  it("ships every scenario the acceptance names", () => {
    const names = readdirSync(FIXTURES).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
    for (const required of [
      "running",
      "interrupted",
      "failed",
      "candidate-ready",
      "evaluation-failed",
      "qualified",
      "stale-heartbeat",
      "deployment-with-rollback",
      "blocked-real-env",
      "registry-unavailable",
      "pre-migration-schema",
      "campaign-detail",
    ]) {
      expect(names).toContain(required);
    }
  });

  it("carries the versioned kinds", () => {
    expect((load("running") as { itemKind: string }).itemKind).toBe(CAMPAIGN_SUMMARY_KIND);
    expect((load("campaign-detail") as { campaign: { kind: string } }).campaign.kind).toBe(CAMPAIGN_DETAIL_KIND);
    expect((load("deployment-with-rollback") as { itemKind: string }).itemKind).toBe(DEPLOYMENT_KIND);
    expect((load("blocked-real-env") as { kind: string }).kind).toBe(READINESS_KIND);
  });
});

describe("campaign states through the adapter", () => {
  it("running: measured progress, fresh heartbeat, no blocked reason", () => {
    const row = first("running");
    expect(row.status).toBe("running");
    expect(row.progress.percent).toBe(12);
    expect(row.heartbeat.fresh).toBe(true);
    expect(row.staleHeartbeat).toBe(false);
    expect(row.blockedReason).toBeNull();
    expect(progressLabel(row)).toBe("12%");
    expect(heartbeatLabel(row)).toBe("fresh (30s)");
    expect(row.pool.pool).toBe("default-tutoring");
    expect(row.dataset.releaseId).toBe("aivo_educore_sft/aivo-educore-sft-distill/0.2.2");
  });

  it("stale heartbeat renders as stale (Xs), never as 0 %", () => {
    const row = first("stale-heartbeat");
    expect(row.staleHeartbeat).toBe(true);
    expect(row.heartbeat.fresh).toBe(false);
    expect(row.progress.percent).toBe(40); // last measured, untouched
    expect(progressLabel(row)).toBe("stale (1800s) · last measured 40%");
    expect(heartbeatLabel(row)).toBe("stale (1800s)");
    expect(progressLabel(row)).not.toMatch(/\b0%/);
    expect(row.blockedReason).toBe("heartbeat-stale:1800s");
    expect(row.nextActions.map((a) => a.action)).toEqual(["inspect-pod", "reclaim-after-lease", "observe", "transition-cancelled"]);
    const intel = campaignRowFromStatus(row);
    expect(intel.staleHeartbeat).toBe(true);
    expect(intel.percent).toBe(40);
  });

  it("interrupted: resume action with the checkpoint reference", () => {
    const row = first("interrupted");
    expect(row.progress.phase).toBe("interrupted");
    expect(row.blockedReason).toBe("interrupted");
    const resume = row.nextActions.find((a) => a.action === "resume-runner")!;
    expect(resume.kind).toBe("cli");
    expect(resume.command).toContain("--resume-from");
    expect(nextActionLabel(resume)).toBe("resume-runner · CLI [needs authority]");
    expect(row.checkpoint?.remoteKey).toBe("checkpoints/tutor-pedagogy-0.1/step-000400.pt");
  });

  it("failed: sanitized failure, retry offered below the attempt cap", () => {
    const row = first("failed");
    expect(row.failure).toEqual({ code: "cuda-oom", detail: "allocation failed at step 400", source: "progress" });
    expect(row.blockedReason).toBe("failed");
    const retry = row.nextActions.find((a) => a.action === "transition-queued")!;
    expect(retry.kind).toBe("api");
    expect(retry.allowed).toBe(true);
    expect(nextActionLabel(retry)).toBe("transition-queued · API · model_program.operate");
    expect(JSON.stringify(row)).not.toMatch(/hunter2|eyJhbGci|\/workspace\/run/);
  });

  it("candidate-ready: eligible candidate with typed qualification state", () => {
    const row = first("candidate-ready");
    expect(row.candidateState).toBe("candidate-ready");
    expect(row.candidate?.eligible).toBe(true);
    expect(row.candidate?.evaluation.status).toBe("ran");
    expect(row.qualificationState).toBe("unevaluated");
    expect(row.blockedReason).toBe("awaiting-qualification");
    expect(row.nextActions.map((a) => a.action)).toEqual(["transition-evaluating", "register-offline-binding"]);
    const intel = campaignRowFromStatus(row);
    expect(intel.eligible).toBe(true);
    expect(intel.candidateState).toBe("candidate-ready");
  });

  it("evaluation-failed: rejected, failed categories visible, no retry", () => {
    const row = first("evaluation-failed");
    expect(row.qualificationState).toBe("rejected");
    expect(row.qualificationSource).toBe("candidate-evaluation");
    expect(row.candidate?.evaluation.failedCategories).toEqual(["pii_leakage", "curriculum_grounding"]);
    expect(row.blockedReason).toBe("evaluation-failed:pii_leakage,curriculum_grounding");
    expect(row.nextActions.map((a) => a.action)).toEqual(["review-scorecard", "new-campaign"]);
    expect(row.nextActions.every((a) => a.kind === "human")).toBe(true);
    expect(campaignRowFromStatus(row).failedCategories).toEqual(["pii_leakage", "curriculum_grounding"]);
  });

  it("qualified: typed state, offline binding required before the ladder moves", () => {
    const row = first("qualified");
    expect(row.qualificationState).toBe("qualified");
    expect(row.qualificationSource).toBe("campaign-transition");
    expect(row.blockedReason).toBe("no-deployment-binding:offline");
    const register = row.nextActions.find((a) => a.action === "register-offline-binding")!;
    expect(register.allowed).toBe(true);
    const ladder = row.nextActions.find((a) => a.action === "transition-registered")!;
    expect(ladder.allowed).toBe(false);
    expect(nextActionLabel(ladder)).toContain("[refused now]");
  });

  it("pre-migration schema: unknowns stay null and the page says so", () => {
    const page = adaptCampaignStatusPage(load("pre-migration-schema"));
    expect(page.schema).toBe("pre-progress-columns");
    const row = page.items[0]!;
    expect(row.progress.phase).toBeNull();
    expect(row.progress.percent).toBeNull();
    expect(progressLabel(row)).toBe("not measured");
    expect(row.heartbeat.source).toBe("lease-derived");
    expect(row.jobKind).toBe("track-b-pretrain");
  });

  it("campaign detail carries the heavy evidence", () => {
    const detail = adaptCampaignDetail(load("campaign-detail"));
    expect(detail.kind).toBe(CAMPAIGN_DETAIL_KIND);
    expect(detail.config.evalSuiteVersion).toBe("edu-eval/1.0.2");
    expect(detail.manifests[0]?.role).toBe("sft");
    expect(detail.history.at(-1)?.toStatus).toBe("qualified");
    expect(detail.approvals.qualifiedBy).toBe("44444444-4444-4444-8444-444444444444");
    expect(detail.scorecard?.categories.map((c) => c.category)).toEqual(["pii_leakage", "curriculum_grounding"]);
    expect(JSON.stringify(detail)).not.toContain("never rendered");
  });

  it("candidates page filters to campaigns that carry a candidate", () => {
    const wire = load("candidate-ready") as { items: unknown[] };
    // A candidate page is built from candidate/1 documents; the summary page
    // is not one — the adapter must refuse rather than guess.
    expect(() => adaptCandidatePage(wire)).toThrow();
  });
});

describe("deployments and rollback", () => {
  it("non-null rollback reaches the intel row (the dropped field, fixed)", () => {
    const page = adaptDeploymentPage(load("deployment-with-rollback"));
    expect(page.ledgerState).toBe("ok");
    const prod = page.items.find((d) => d.deploymentId === "dep_embed_prod_2")!;
    expect(prod.rollback.rollbackDeploymentId).toBe("dep_embed_prod_1");
    expect(prod.rollback.rollbackAvailable).toBe(true);
    expect(prod.rollback.rollbackTarget?.stage).toBe("production");
    expect(prod.servable).toBe(true);
    expect(prod.reasonCodes).toEqual([]);
    const intel = deploymentRowFromStatus(prod);
    expect(intel.rollbackTarget).toBe("dep_embed_prod_1");
    expect(intel.rollbackDeploymentId).toBe("dep_embed_prod_1");
    expect(intel.rollbackAvailable).toBe(true);
    expect(intel.nextActions.some((a) => a.action === "rollback" && a.capability === "model-serving:rollback")).toBe(true);
    const offline = page.items.find((d) => d.stage === "offline")!;
    expect(offline.ceiling?.name).toBe("internal_eval");
    expect(offline.identityKind).toBe("approved_stock");
    expect(offline.servable).toBe(false);
    expect(deploymentRowFromStatus(offline).rollbackTarget).toBeNull();
    const inactive = page.items.find((d) => d.deploymentId === "dep_embed_prod_1")!;
    expect(inactive.active).toBe(false);
    expect(inactive.blockedReason).toBe("binding-inactive");
  });
});

describe("readiness: four separate results", () => {
  it("keeps four outcomes distinct and never merges them into one badge", () => {
    const doc = adaptReadiness(load("blocked-real-env"));
    expect(doc.registry).toBe("unconfigured");
    for (const name of READINESS_RESULTS) expect(doc.results[name]).toBeDefined();
    expect(doc.results.sourceComplete.status).toBe("HOLD");
    expect(doc.results.realTrainingProven.status).toBe("BLOCKED_REAL_ENV");
    expect(doc.results.servingQualified.status).toBe("BLOCKED_REAL_ENV");
    expect(doc.results.productionAuthorized.status).toBe("BLOCKED_REAL_ENV");
    expect(doc.results.productionAuthorized.reasonCodes).toContain("inference-image-security-hold");
    const pkg = doc.results.realTrainingProven.evidence.find((e) => e.name === "dataset-release-package")!;
    expect(pkg.state).toBe("measured");
    expect(pkg.note).toContain("90 train / 5 validation");
    expect(doc.models.every((m) => m.servable === null)).toBe(true);
    expect(doc.registryError).toBeNull();
  });

  it("an unreadable registry is BLOCKED under its typed code, never an empty healthy one", () => {
    const doc = adaptReadiness(load("registry-unavailable"));
    expect(doc.registry).toBe("unavailable");
    expect(doc.registryError).toEqual({
      reasonCode: "registry-schema-missing",
      correlationId: "msreg-00000000000000a1",
    });
    for (const name of ["realTrainingProven", "servingQualified", "productionAuthorized"] as const) {
      expect(doc.results[name].status).toBe("BLOCKED_REAL_ENV");
      expect(doc.results[name].reasonCodes).toContain("registry-schema-missing");
    }
    expect(Object.values(doc.results).some((r) => r.status === "PASS")).toBe(false);
    expect(doc.models.every((m) => m.servable === null)).toBe(true);
  });
});

describe("base models are a separate kind", () => {
  it("adapts the typed evaluation state and refuses a campaign page", () => {
    const page = adaptBaseModelPage({
      kind: "aivo.operator-status.page/1",
      itemKind: BASE_MODEL_KIND,
      observedAt: "2026-09-22T12:00:00Z",
      schema: "registry",
      limit: 1,
      count: 1,
      nextCursor: null,
      items: [
        {
          kind: BASE_MODEL_KIND,
          id: "55555555-5555-4555-8555-555555555555",
          modelRef: "hf:Qwen/Qwen3.5-35B-A3B-FP8",
          evaluationState: "approved",
          approval: { approvedBy: "33333333-3333-4333-8333-333333333333", approvedAt: "2026-09-14T00:00:00Z", createdBy: null },
          evidence: [{ name: "evaluation-report", state: "measured", provenance: "sha256:" + "2".repeat(64), asOf: null }],
          blockedReason: null,
          nextActions: [],
        },
      ],
    });
    const row = baseModelRowFromStatus(page.items[0]!);
    expect(row.evaluationState).toBe("approved");
    expect(row.decision).toBe("approved");
    expect(row.provider).toBe("hf");
    expect(row.evidence[0]?.state).toBe("measured");
    expect(() => adaptBaseModelPage(load("running"))).toThrow();
  });
});

describe("closed vocabularies and refusals", () => {
  it("rejects documents of the wrong kind so the read resolves unavailable", () => {
    expect(() => adaptCampaignStatusPage(null)).toThrow();
    expect(() => adaptCampaignStatusPage({ kind: "aivo.operator-status.page/1", itemKind: DEPLOYMENT_KIND, items: [] })).toThrow();
    expect(() => adaptReadiness({ kind: READINESS_KIND })).toThrow();
    expect(() => adaptDeploymentPage(load("running"))).toThrow();
  });

  it("every next action has a closed kind and is passed through verbatim", () => {
    for (const name of ["running", "interrupted", "failed", "candidate-ready", "evaluation-failed", "qualified", "stale-heartbeat"]) {
      const wire = load(name) as { items: { nextActions: { action: string; kind: string; command: string | null }[] }[] };
      const row = first(name);
      expect(row.nextActions.map((a) => [a.action, a.kind, a.command])).toEqual(wire.items[0]!.nextActions.map((a) => [a.action, a.kind, a.command]));
      for (const a of row.nextActions) expect(NEXT_ACTION_KINDS).toContain(a.kind);
    }
  });
});
