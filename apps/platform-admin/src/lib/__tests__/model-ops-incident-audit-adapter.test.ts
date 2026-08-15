/**
 * Incident + audit adapters, extended shapes (spec 12).
 *
 * Pins: the 17-type incident vocabulary; the full incident record fields
 * (operator actions with receipt refs, evidence, resolution, PIR ref,
 * tri-state rollback-taken); the audit feed envelope whose chain block is
 * the audit service's OWN claim — absent chain = null (never assumed
 * "verified"); adapters still throw on unrecognized wire (unknown ≠ empty).
 */
import { describe, expect, it } from "vitest";
import {
  MODEL_OPS_INCIDENT_TYPES,
  adaptAuditFeed,
  adaptIncidentDetail,
  adaptIncidentRows,
} from "@/lib/platform-api/model-ops-shared";

describe("the 17-type incident vocabulary (spec 12)", () => {
  it("carries exactly 17 types, transcribed", () => {
    expect(MODEL_OPS_INCIDENT_TYPES).toHaveLength(17);
    for (const t of [
      "safety_regression",
      "pii_exposure",
      "cross_tenant_concern",
      "prompt_injection_breach",
      "curriculum_hallucination",
      "invalid_action",
      "fabricated_tool_result",
      "model_outage",
      "gpu_outage",
      "latency_breach",
      "fallback_spike",
      "corrupted_artifact",
      "digest_mismatch",
      "revoked_dataset",
      "revoked_base",
      "license_change",
      "failed_rollback",
    ]) {
      expect(MODEL_OPS_INCIDENT_TYPES).toContain(t);
    }
  });
});

describe("incident record adaptation (full spec-12 fields)", () => {
  const full = {
    incidentId: "INC-341",
    severity: "SEV-2",
    state: "open",
    title: "canary fallback spike (Echo-heavy)",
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
      { at: "22:00", text: "fallback rate crossed 3% SLO", actorKind: "system" },
      { at: "22:14", text: "traffic lowered 25% → 10%", actorKind: "operator" },
    ],
    operatorActions: [
      { at: "22:14", action: "deployment.traffic.lowered", actor: "a.fields", receiptRef: "rcpt-3411" },
      { at: "22:20", action: "incident.note.added", actor: "a.fields" },
    ],
    evidence: ["traces c341-*", "toolset v27 diff"],
    learnerImpact:
      "lessons continued on hosted + deterministic fallback — no error screens, no fabricated tool results",
    mitigation: "traffic 25% → 10% (receipt rcpt-3411) · toolset v27 fix in review",
    resolution: "pending — post-incident review required before canary may resume raising traffic",
    pirRef: "PIR-2026-09",
  };

  it("keeps every record field, including per-action receipt refs", () => {
    const [row] = adaptIncidentRows({ incidents: [full] });
    expect(row.incidentType).toBe("fallback_spike");
    expect(row.rollbackTaken).toBe(false);
    expect(row.operatorActions).toHaveLength(2);
    expect(row.operatorActions[0].receiptRef).toBe("rcpt-3411");
    // Absent receipt ref survives as null — an absence the UI must show.
    expect(row.operatorActions[1].receiptRef).toBeNull();
    expect(row.evidence).toEqual(["traces c341-*", "toolset v27 diff"]);
    expect(row.learnerImpact).toContain("no error screens");
    expect(row.pirRef).toBe("PIR-2026-09");
    expect(row.timeline[0].actorKind).toBe("system");
    expect(row.timeline[1].actorKind).toBe("operator");
  });

  it("minimal rows keep honest absences: rollbackTaken/pir/evidence not invented", () => {
    const [row] = adaptIncidentRows({
      incidents: [{ id: "INC-1", state: "open", severity: "SEV-3", title: "x" }],
    });
    // Tri-state: "not recorded" is NOT "not taken".
    expect(row.rollbackTaken).toBeNull();
    expect(row.operatorActions).toEqual([]);
    expect(row.evidence).toEqual([]);
    expect(row.learnerImpact).toBeNull();
    expect(row.resolution).toBeNull();
    expect(row.pirRef).toBeNull();
    expect(row.sessionImpact).toBeNull();
  });

  it("detail adapter unwraps { incident } and throws on anything else", () => {
    const detail = adaptIncidentDetail({ incident: full });
    expect(detail.incidentId).toBe("INC-341");
    for (const garbage of [null, 42, {}, { incident: null }, { incident: "x" }, { incidents: [full] }]) {
      expect(() => adaptIncidentDetail(garbage), JSON.stringify(garbage)).toThrow();
    }
  });
});

describe("audit feed envelope (chain status is the service's own claim)", () => {
  it("keeps the served chain block verbatim + total + actorKind", () => {
    const feed = adaptAuditFeed({
      events: [
        {
          id: "evt-1",
          action: "deployment.traffic.lowered",
          at: "2026-08-13T22:31:00Z",
          actor: "a.fields",
          role: "Platform Admin",
          actorKind: "human",
          before: "25%",
          after: "10%",
          receipt_ref: "rcpt-3411",
          signature_state: "signed",
        },
        {
          id: "evt-2",
          action: "campaign.checkpoint.created",
          at: "2026-08-14T17:41:00Z",
          actor: "ml-train-orchestrator",
          actor_kind: "service",
        },
      ],
      chain: { state: "verified", deliveryFailures30d: 0 },
      total: 1204,
    });
    expect(feed.chain.state).toBe("verified");
    expect(feed.chain.deliveryFailures30d).toBe(0);
    expect(feed.total).toBe(1204);
    expect(feed.events[0].actorKind).toBe("human");
    expect(feed.events[1].actorKind).toBe("service");
    expect(feed.events[0].signatureState).toBe("signed");
  });

  it("an absent chain block stays null — never assumed verified", () => {
    const feed = adaptAuditFeed({
      events: [{ id: "evt-1", action: "artifact.registered", at: "t", actor: "x" }],
    });
    expect(feed.chain.state).toBeNull();
    expect(feed.chain.deliveryFailures30d).toBeNull();
    expect(feed.total).toBeNull();
    expect(feed.events[0].actorKind).toBeNull();
  });

  it("throws on unrecognized wire — a chain block alone is not a feed", () => {
    for (const garbage of [null, {}, { chain: { state: "verified" } }, { events: "x" }]) {
      expect(() => adaptAuditFeed(garbage), JSON.stringify(garbage)).toThrow();
    }
  });
});
