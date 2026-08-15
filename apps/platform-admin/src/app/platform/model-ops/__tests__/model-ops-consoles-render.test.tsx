/**
 * Model Operations consoles — server-render tests (node env, no DOM;
 * platform-admin's dashboard-render pattern) for the Overview /
 * Incidents / Audit surfaces.
 *
 * Pins the honest screen states per console: loading (skeleton, no
 * fabricated numbers), unavailable (reason code + Retry, never an
 * empty-but-plausible table), empty (truthful zero) and data — plus the
 * spec-12 record anatomy (timeline system vs operator, receipt refs, PIR
 * rule, tri-state rollback) and the audit chain chip that never assumes
 * "verified".
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Client islands use next/navigation's useRouter for the Retry refresh —
// static rendering has no app router, so stub it.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import { PrimaryModelPanel } from "@/components/model-ops/PrimaryModelPanel";
import { IncidentsClient } from "@/components/model-ops/IncidentsClient";
import { IncidentRecord } from "@/components/model-ops/IncidentRecord";
import { AuditClient } from "@/components/model-ops/AuditClient";
import {
  ActorKindMark,
  ChainStatusChip,
  ConsoleSkeleton,
  IncidentStateChip,
  IncidentTypeWord,
  SeverityChip,
  SignatureStateCell,
} from "@/components/model-ops/ModelOpsBits";
import OverviewLoading from "@/app/platform/model-ops/loading";
import IncidentsLoading from "@/app/platform/model-ops/incidents/loading";
import AuditLoading from "@/app/platform/model-ops/audit/loading";
import {
  adaptArtifactRows,
  adaptAuditFeed,
  adaptCandidateRows,
  adaptDeploymentRows,
  adaptIncidentRows,
  toModelOpsTutorRow,
  type ModelOpsAuditFeed,
  type ModelOpsIncidentRow,
  type ModelOpsTutorRow,
} from "@/lib/platform-api/model-ops-shared";
import { adaptTutorOpsReadiness } from "@/lib/platform-api/tutor-ops-shared";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

const READ_AT = "2026-08-15T18:02:00.000Z";

function ok<T>(data: T, source = "model-serving-svc · test"): OverviewSourceResult<T> {
  return { state: "ok", data, source, readAt: READ_AT };
}

function unavailable<T>(reasonCode: string, source = "model-serving-svc · test"): OverviewSourceResult<T> {
  return { state: "unavailable", data: null, source, readAt: READ_AT, reasonCode, retryable: true };
}

function empty<T>(data: T, source = "model-serving-svc · test"): OverviewSourceResult<T> {
  return { state: "empty", data, source, readAt: READ_AT };
}

// ---------------------------------------------------------------------------
// Fixtures — adapted through the REAL adapters (same shapes the wire serves)
// ---------------------------------------------------------------------------

const PROD_DIGEST = `sha256:${"9e41c7".padEnd(64, "d2")}`;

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
        deploymentId: "dep-canary-0812",
        modelId: "aivo-educore",
        modelVersion: "v1.2.0-awq",
        stage: "canary",
        active: true,
        rolloutPercent: 10,
        rollbackTarget: "dep-prod-0619",
        metrics: {},
      },
    ],
  });

const artifactRows = () =>
  adaptArtifactRows({
    artifacts: [
      {
        artifactId: "educore-1.1.2-awq",
        familyMember: "aivo-educore",
        modelVersion: "v1.1.2",
        artifactKind: "awq_int4",
        artifactDigest: PROD_DIGEST,
        modelCardDigest: `sha256:${"aa".repeat(32)}`,
        lineage: {
          baseModelRef: "Qwen2.5-72B-Instruct",
          baseImmutableRevision: "8f6f52a",
          trainingCampaignId: "TC-2026-011",
          receiptDigest: `sha256:${"bb".repeat(32)}`,
          datasetManifestDigests: [`sha256:${"cc".repeat(32)}`],
        },
      },
    ],
  });

const candidateRows = () =>
  adaptCandidateRows({
    candidates: [
      {
        candidateId: "cand-qwen-72b",
        displayName: "Qwen2.5-72B-Instruct",
        provider: "huggingface",
        licenseIdentifier: "Apache-2.0",
        approvalState: "approved_base",
        metadataVerified: true,
      },
      {
        candidateId: "cand-mistral-large-2",
        displayName: "Mistral-Large-2 (2407)",
        provider: "huggingface",
        licenseIdentifier: "Research license",
        approvalState: "commercially_blocked",
        metadataVerified: true,
      },
    ],
  });

function tutorMatrix(): { generatedAt: string; windowDays: number; tutors: ModelOpsTutorRow[] } {
  const matrix = adaptTutorOpsReadiness({
    generatedAt: READ_AT,
    windowDays: 7,
    tutors: [
      {
        tutorKey: "nova",
        profileVersion: "1.0.0",
        personaVersion: "nova-tutor@2026.07",
        toolsetVersion: "all-tutors@1",
        actionPolicyVersion: "standard@1",
        domainTools: [],
        modelFamilyBinding: "aivo-educore",
        trainingDatasetManifestIds: [],
        deploymentStage: "production",
        rolloutPercent: 100,
        readinessState: "production",
        reasonCodes: [],
        control: { paused: false, killSwitch: false, reason: "" },
        gate: { available: true, reasonCode: "available", reason: "ok" },
        metrics: {
          turns: 1000,
          accepted: 990,
          fallbackRate: 0.02,
          invalidActionRate: 0.001,
          avgLatencyMs: 900,
          servingModes: { aivo_self_hosted: 960, hosted_fallback: 21, deterministic_fallback: 19 },
        },
      },
    ],
  });
  return { ...matrix, tutors: matrix.tutors.map(toModelOpsTutorRow) };
}

const incidentRows = (): ModelOpsIncidentRow[] =>
  adaptIncidentRows({
    incidents: [
      {
        incidentId: "INC-341",
        severity: "SEV-2",
        state: "open",
        title: "Canary fallback rate 3.8% > 3% SLO (Echo-heavy)",
        incidentType: "fallback_spike",
        modelVersion: "educore-1.2.0-awq",
        artifactDigest: `sha256:${"c58a02".padEnd(64, "4e")}`,
        tutorKey: "echo",
        tenantCount: 12,
        sessionImpact: 412,
        killSwitchEngaged: false,
        rollbackTarget: "dep-prod-0619",
        rollbackTaken: false,
        openedAt: "2026-08-13T22:00:00Z",
        timeline: [
          { at: "2026-08-13T22:00Z", text: "fallback rate crossed 3% SLO", actorKind: "system" },
          { at: "2026-08-13T22:14Z", text: "traffic lowered 25% → 10%", actorKind: "operator" },
        ],
        operatorActions: [
          { at: "2026-08-13T22:14Z", action: "deployment.traffic.lowered", actor: "a.fields", receiptRef: "rcpt-3411" },
        ],
        evidence: ["traces c341-*"],
        learnerImpact:
          "lessons continued on hosted + deterministic fallback — no error screens, no fabricated tool results",
        mitigation: "traffic 25% → 10% (receipt rcpt-3411)",
        resolution: "pending — post-incident review required before canary may resume raising traffic",
        pirRef: null,
      },
      {
        incidentId: "INC-329",
        severity: "SEV-1",
        state: "resolved",
        title: "Staging pull digest mismatch — deploy refused (integrity gate)",
        incidentType: "digest_mismatch",
        // sessionImpact deliberately absent — must render an em-dash.
      },
    ],
  });

const auditFeed = (): ModelOpsAuditFeed =>
  adaptAuditFeed({
    events: [
      {
        id: "evt-1",
        at: "2026-08-13T22:31:00Z",
        actor: "A. Fields",
        role: "Platform Admin",
        actorKind: "human",
        action: "deployment.traffic.lowered",
        target: "dep-canary-0812",
        before: "25%",
        after: "10%",
        reason: "INC-341 mitigation",
        correlation_id: "corr-341-9",
        receipt_ref: "rcpt-3411",
        signature_state: "signed",
      },
      {
        id: "evt-2",
        at: "2026-08-14T17:41:00Z",
        actor: "ml-train-orchestrator",
        actor_kind: "service",
        action: "campaign.checkpoint.created",
        target: "TC-2026-014 · ckpt-8000",
      },
    ],
    chain: { state: "verified", deliveryFailures30d: 0 },
    total: 1204,
  });

// ---------------------------------------------------------------------------
// Overview — primary model vs candidates panel
// ---------------------------------------------------------------------------

describe("PrimaryModelPanel", () => {
  it("data: renders serving chips, real lineage and the not-EduCore candidate rail", () => {
    const html = renderToStaticMarkup(
      <PrimaryModelPanel
        deployments={ok(deploymentRows())}
        artifacts={ok(artifactRows())}
        candidates={ok(candidateRows())}
        tutors={ok(tutorMatrix())}
      />,
    );
    // Primary identity + per-stage chips with version · stage · percent.
    expect(html).toContain("Current primary model");
    expect(html).toContain("aivo-educore");
    expect(html).toContain("v1.1.2-awq · production · 100%");
    expect(html).toContain("v1.2.0-awq · canary · 10%");
    // Lineage rendered from the REAL matching registry artifact.
    expect(html).toContain("Qwen2.5-72B-Instruct");
    expect(html).toContain("8f6f52a");
    expect(html).toContain("TC-2026-011");
    expect(html).toContain("signed receipt ✓");
    // Route mix derived from the real servingModes aggregate.
    expect(html).toContain("96.0%");
    expect(html).toContain("2.1%");
    expect(html).toContain("1.9%");
    // IEP pinning is not served — an explicit em-dash, never an invented pin.
    expect(html).toContain("IEP-agent pinning is not served");
    // Candidate rail is explicitly NOT AIVO EduCore, with its own registry link.
    expect(html).toContain("Candidate models — not AIVO EduCore");
    expect(html).toContain("Mistral-Large-2 (2407)");
    expect(html).toContain("commercially blocked");
    expect(html).toContain('href="/platform/model-ops/candidates"');
    // Per-plane provenance (read time) on the panel.
    expect(html).toContain("read 18:02");
  });

  it("unavailable: names the reason code and says the primary is unknown, not absent", () => {
    const html = renderToStaticMarkup(
      <PrimaryModelPanel
        deployments={unavailable("http_404")}
        artifacts={unavailable("http_404")}
        candidates={unavailable("service_url_unset")}
        tutors={unavailable("http_503")}
      />,
    );
    expect(html).toContain("Unavailable");
    expect(html).toContain("HTTP_404");
    expect(html).toContain("SERVICE_URL_UNSET");
    expect(html).toContain("unknown, not absent");
    // Never a fabricated model identity on a failed read.
    expect(html).not.toContain("v1.1.2");
  });

  it("empty serving plane: a truthful absence, not an outage signal", () => {
    const html = renderToStaticMarkup(
      <PrimaryModelPanel
        deployments={empty([] as never[])}
        artifacts={empty([] as never[])}
        candidates={empty([] as never[])}
        tutors={unavailable("http_404", "tutor-svc · agent ops readiness")}
      />,
    );
    expect(html).toContain("No active production deployment");
    expect(html).toContain("truthful absence");
    expect(html).toContain("No candidates registered");
  });
});

// ---------------------------------------------------------------------------
// Incidents console
// ---------------------------------------------------------------------------

describe("IncidentsClient", () => {
  it("unavailable: reason code + Retry, never an empty-but-plausible table", () => {
    const html = renderToStaticMarkup(
      <IncidentsClient read={unavailable("INCIDENT_FEED_ENDPOINT_NOT_SERVED", "incident service · model-ops incidents")} />,
    );
    expect(html).toContain("INCIDENT_FEED_ENDPOINT_NOT_SERVED");
    expect(html).toContain("It is not zero.");
    expect(html).toContain("Retry");
    expect(html).not.toContain("<table");
  });

  it("empty: a truthful zero from the incident service", () => {
    const html = renderToStaticMarkup(<IncidentsClient read={empty([] as ModelOpsIncidentRow[])} />);
    expect(html).toContain("truthful zero from the incident service");
    expect(html).not.toContain("<table");
  });

  it("data: severity/state/type as words, live session impact or an explicit em-dash", () => {
    const html = renderToStaticMarkup(<IncidentsClient read={ok(incidentRows())} />);
    expect(html).toContain("SEV-2");
    expect(html).toContain("SEV-1");
    expect(html).toContain("INC-341");
    expect(html).toContain("fallback spike");
    expect(html).toContain("digest mismatch");
    expect(html).toContain("> open<");
    expect(html).toContain("> resolved<");
    // Live aggregate renders; the absent one is an em-dash titled "not zero".
    expect(html).toContain("412");
    expect(html).toContain("Active-session impact could not be read");
    // PIR rule rides the console footer.
    expect(html).toContain("Post-incident review is required");
    // Drawer stays closed until a row is opened.
    expect(html).not.toContain("Incident record");
  });
});

describe("IncidentRecord (spec-12 anatomy)", () => {
  it("renders kill-switch words, tri-state rollback, receipts, timeline actor kinds and continuity language", () => {
    const [inc341, inc329] = incidentRows();
    const html = renderToStaticMarkup(<IncidentRecord incident={inc341} />);
    expect(html).toContain("NOT engaged");
    expect(html).toContain("dep-prod-0619");
    // rollbackTaken=false renders the word "no" (recorded), not an em-dash.
    expect(html).toContain("rollback taken: no");
    // System vs operator events distinguished by word.
    expect(html).toContain("system");
    expect(html).toContain("operator");
    // Operator action with its receipt ref.
    expect(html).toContain("deployment.traffic.lowered");
    expect(html).toContain("rcpt-3411");
    // Evidence + continuity language verbatim from the record.
    expect(html).toContain("traces c341-*");
    expect(html).toContain("no error screens, no fabricated tool results");
    // PIR absent → em-dash + the standing rule.
    expect(html).toContain("Post-incident review is required");

    const minimal = renderToStaticMarkup(<IncidentRecord incident={inc329} />);
    // Unrecorded rollback is "not recorded", never "not taken".
    expect(minimal).toContain("not recorded — not “not taken”");
    // Unrecorded learner impact names its absence — never "no impact".
    expect(minimal).toContain("an absence, not “no impact”");
    // Absent session impact is an em-dash with the not-zero title.
    expect(minimal).toContain("Active-session impact could not be read");
  });
});

describe("incident chips", () => {
  it("severity, state and type chips render word + tone; unknown values render as themselves", () => {
    expect(renderToStaticMarkup(<SeverityChip severity="SEV-1" />)).toContain("SEV-1");
    expect(renderToStaticMarkup(<SeverityChip severity="SEV-9" />)).toContain("not in the severity ladder");
    expect(renderToStaticMarkup(<IncidentStateChip state="open" />)).toContain("bg-red-50");
    expect(renderToStaticMarkup(<IncidentStateChip state="weird" />)).toContain(
      "not in the incident lifecycle vocabulary",
    );
    expect(renderToStaticMarkup(<IncidentTypeWord type="pii_exposure" />)).toContain("pii exposure");
    expect(renderToStaticMarkup(<IncidentTypeWord type="mystery" />)).toContain(
      "not in the 17-type incident vocabulary",
    );
    expect(renderToStaticMarkup(<IncidentTypeWord type={null} />)).toContain("not classified");
    expect(renderToStaticMarkup(<ActorKindMark kind={null} />)).toContain("actor kind not served");
  });
});

// ---------------------------------------------------------------------------
// Audit console
// ---------------------------------------------------------------------------

describe("AuditClient", () => {
  it("unavailable: reason code + Retry, never an empty-but-plausible table", () => {
    const html = renderToStaticMarkup(
      <AuditClient read={unavailable("http_404", "audit service · model-ops events")} />,
    );
    expect(html).toContain("HTTP_404");
    expect(html).toContain("It is not zero.");
    expect(html).toContain("Retry");
    expect(html).not.toContain("<table");
  });

  it("empty: truthful zero, with the export-queue explanation still reachable", () => {
    const html = renderToStaticMarkup(
      <AuditClient
        read={empty({ events: [], chain: { state: null, deliveryFailures30d: null }, total: 0 })}
      />,
    );
    expect(html).toContain("truthful zero from the audit service");
    expect(html).toContain("Export…");
    expect(html).toContain("no synchronous download");
  });

  it("data: immutable columns, human vs service actors, signature honesty, server cursor", () => {
    const html = renderToStaticMarkup(<AuditClient read={ok(auditFeed())} />);
    // Column anatomy (screen 16).
    expect(html).toContain("When (UTC)");
    expect(html).toContain("Before → after");
    expect(html).toContain("25% → 10%");
    expect(html).toContain("deployment.traffic.lowered");
    expect(html).toContain("corr-341-9");
    expect(html).toContain("rcpt-3411");
    // Human vs service actors distinguished.
    expect(html).toContain("Platform Admin");
    expect(html).toContain("service identity");
    // Signature: served state renders; absent state is an explicit absence.
    expect(html).toContain("signed");
    expect(html).toContain("signature state not served");
    // Server cursor line uses the SERVER total, not the page length.
    expect(html).toContain("1,204");
    expect(html).toContain("server cursor");
    // Scope chip + export note.
    expect(html).toContain("scope: model-ops");
    expect(html).toContain("audited export queue");
  });
});

describe("ChainStatusChip — the service's own claim, never assumed", () => {
  it("verified renders with the 30d delivery-failure count", () => {
    const html = renderToStaticMarkup(
      <ChainStatusChip chain={{ state: "verified", deliveryFailures30d: 0 }} />,
    );
    expect(html).toContain("Chain verified · 0 delivery failures (30d)");
  });

  it("a served non-verified state renders verbatim as a warning", () => {
    const html = renderToStaticMarkup(
      <ChainStatusChip chain={{ state: "degraded", deliveryFailures30d: 2 }} />,
    );
    expect(html).toContain("Chain degraded");
    expect(html).toContain("bg-amber-50");
  });

  it("an absent chain block renders verification UNAVAILABLE — not verified, not failed", () => {
    const html = renderToStaticMarkup(<ChainStatusChip chain={null} />);
    expect(html).toContain("Chain verification unavailable");
    expect(html).not.toContain("Chain verified");
  });
});

describe("SignatureStateCell", () => {
  it("null is an explicit absence, never assumed signed", () => {
    const html = renderToStaticMarkup(<SignatureStateCell state={null} />);
    expect(html).toContain("signature state not served");
    expect(html).not.toContain(">signed<");
  });
});

// ---------------------------------------------------------------------------
// Loading state — skeleton only, no fabricated numbers
// ---------------------------------------------------------------------------

describe("console loading skeletons", () => {
  for (const [name, Loading] of [
    ["overview", OverviewLoading],
    ["incidents", IncidentsLoading],
    ["audit", AuditLoading],
  ] as const) {
    it(`${name}: renders busy skeleton blocks with no data-like content`, () => {
      const html = renderToStaticMarkup(<Loading />);
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain("nothing shown here is data");
      expect(html).toContain("motion-reduce:animate-none");
      expect(html).not.toContain("<table");
      expect(html).not.toContain("tabular-nums");
    });
  }

  it("ConsoleSkeleton renders the requested block count", () => {
    const html = renderToStaticMarkup(<ConsoleSkeleton blocks={2} />);
    expect((html.match(/h-28/g) ?? []).length).toBe(2);
  });
});
