import { describe, expect, it } from "vitest";
import { mayRender, soc2Wording } from "@aivo/public-claims-contract";
import {
  CLAIMS_REGISTRY,
  expiredClaims,
  getClaim,
  PUBLIC_CLAIMS,
  registryProblems,
  renderableClaims,
} from "./index.js";

const NOW = new Date("2026-08-15T12:00:00Z");

describe("registry integrity", () => {
  it("every record validates against the contract", () => {
    expect(registryProblems()).toEqual([]);
  });

  it("no record is expired at authoring time", () => {
    expect(expiredClaims(NOW).map((r) => r.claimId)).toEqual([]);
  });

  it("carries the canonical record set", () => {
    const ids = PUBLIC_CLAIMS.map((r) => r.claimId);
    for (const required of [
      "soc2-status",
      "coppa-practices",
      "ferpa-practices",
      "wcag-target",
      "acr-vpat",
      "penetration-testing",
      "encryption",
      "mfa",
      "rbac",
      "backups",
      "restore-testing",
      "disaster-recovery",
      "rpo-rto",
      "waf-ddos",
      "subprocessors",
      "no-third-party-model-training",
      "accessibility-at-support",
      "research-relationships",
      "efficacy-metrics",
      "pilot-summary",
      "testimonials",
      "app-availability",
      "tutor-count",
      "subject-count",
      "pricing-trial",
      "model-disclosure",
      "no-emotion-inference",
      "virtual-brain-governance",
    ]) {
      expect(ids).toContain(required);
    }
  });

  it("stamps the authoring SHA", () => {
    expect(CLAIMS_REGISTRY.sourceSha).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe("honesty invariants", () => {
  it("the pilot summary reports Aivo's own averages and no efficacy claim", () => {
    const pilot = getClaim("pilot-summary")!;
    expect(pilot.status).toBe("verified");
    expect(pilot.affirmation).toBe("self_assessed");
    expect(pilot.independentValidator).toBeNull();
    expect(pilot.figures?.source).toMatch(/47 learners/);
    expect(pilot.disclosure).toMatch(/no comparison group/);
    expect(pilot.disclosure).toMatch(/do not come from an independent test/);
    expect(pilot.figures?.series.observed).toHaveLength(4);
    expect(pilot.figures?.series.weeks).toHaveLength(4);
    expect(getClaim("efficacy-metrics")!.status).toBe("withdrawn");
  });

  it("nothing claims independent verification today", () => {
    for (const r of PUBLIC_CLAIMS) {
      expect(r.status).not.toBe("independently_verified");
      expect(r.independentValidator).toBeNull();
    }
  });

  it("SOC 2 renders only the in-progress wording and expires before Q1 2027 review", () => {
    const soc2 = getClaim("soc2-status")!;
    expect(soc2.publicText).toBe(soc2Wording("type2_in_progress").statement);
    expect(soc2.expiresAt).not.toBeNull();
    expect(mayRender(soc2, NOW)).toBe(true);
    expect(mayRender(soc2, new Date("2027-02-01T00:00:00Z"))).toBe(false);
  });

  it("claims without evidence do not render", () => {
    for (const id of ["disaster-recovery", "rpo-rto", "waf-ddos", "app-availability", "efficacy-metrics", "testimonials"]) {
      const r = getClaim(id)!;
      expect(mayRender(r, NOW)).toBe(false);
      expect(r.publicText).toBe("");
    }
  });

  it("renderable claims all carry evidence refs and verification dates", () => {
    for (const r of renderableClaims(NOW)) {
      expect(r.evidenceRefs.length).toBeGreaterThan(0);
      expect(r.verifiedAt).not.toBeNull();
    }
  });

  it("the model disclosure denies a production proprietary foundation model", () => {
    const r = getClaim("model-disclosure")!;
    expect(r.publicText).toContain("does not operate a proprietary foundation model in production");
  });

  it("emotion inference and meltdown prediction are prohibited wordings", () => {
    const r = getClaim("no-emotion-inference")!;
    expect(r.prohibitedAlternatives).toContain("before meltdowns occur");
    expect(r.prohibitedAlternatives).toContain("reads emotions");
  });

  it("Brain Clone and digital twin are prohibited public terms", () => {
    const r = getClaim("virtual-brain-governance")!;
    expect(r.prohibitedAlternatives).toContain("Brain Clone");
    expect(r.prohibitedAlternatives).toContain("digital twin");
  });
});
