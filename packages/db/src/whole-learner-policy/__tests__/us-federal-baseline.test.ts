/**
 * The shipped US federal baseline pack is DRAFT data: never approved or
 * active, every rule cited, blocking, no analytics, written opt-in for every
 * sensitive topic (D1), crisis protocol for check-ins and mental-health
 * literacy, parent inspection, rights transfer at 18 — and the floors it
 * resolves to are pinned as a golden.
 */
import { describe, expect, it } from "vitest";
import { resolveWholeLearnerFloors, wholeLearnerRuleIssues } from "../floors.js";
import { US_FEDERAL_BASELINE_PACK, US_FEDERAL_BASELINE_PACK_VERSION, WHOLE_LEARNER_SEED_PACKS } from "../packs/us-federal-baseline.js";
import { selectServingPacks } from "../read.js";
import { WHOLE_LEARNER_SENSITIVE_TOPICS, WHOLE_LEARNER_TOPICS } from "../vocab.js";

describe("US federal baseline pack (draft data)", () => {
  it("is a draft federal_baseline pack for US that counsel must verify", () => {
    expect(US_FEDERAL_BASELINE_PACK).toMatchObject({
      domain: "whole_learner",
      jurisdiction: "US",
      layer: "federal_baseline",
      version: US_FEDERAL_BASELINE_PACK_VERSION,
      state: "draft",
      sourceAuthority: "U.S. federal statutes (counsel to verify)",
    });
    expect(WHOLE_LEARNER_SEED_PACKS.every((p) => p.state === "draft")).toBe(true);
    expect(WHOLE_LEARNER_SEED_PACKS.some((p) => (p.state as string) === "approved" || (p.state as string) === "active")).toBe(false);
  });

  it("has exactly one well-formed rule per topic, each blocking, cited and analytics-free", () => {
    expect(US_FEDERAL_BASELINE_PACK.rules.map((r) => r.topic).sort()).toEqual([...WHOLE_LEARNER_TOPICS].sort());
    for (const rule of US_FEDERAL_BASELINE_PACK.rules) {
      expect(wholeLearnerRuleIssues(rule, "federal_baseline"), rule.ruleId).toEqual([]);
      expect(rule.layer).toBe("federal_baseline");
      expect(rule.severity).toBe("blocking");
      expect(rule.analyticsAllowed).toBe(false);
      expect(rule.citations.length).toBeGreaterThanOrEqual(1);
      expect(rule.citations.filter((c) => c.authority !== "COUNSEL_TO_SET").length, `${rule.ruleId} cites a statute`).toBeGreaterThanOrEqual(1);
      expect(rule.citations.some((c) => c.authority === "COUNSEL_TO_SET"), `${rule.ruleId} marks its draft floors`).toBe(true);
      expect(rule.parentInspectionRequired).toBe(true);
      expect(rule.annualNoticeRequired).toBe(true);
      expect(rule.rightsTransferAge).toBe(18);
      expect(rule.allowed).toBe(true);
    }
    expect(new Set(US_FEDERAL_BASELINE_PACK.rules.map((r) => r.ruleId)).size).toBe(US_FEDERAL_BASELINE_PACK.rules.length);
  });

  it("requires written parent opt-in for every sensitive topic and a crisis protocol for check-ins and mental-health literacy", () => {
    for (const topic of WHOLE_LEARNER_SENSITIVE_TOPICS) {
      const rule = US_FEDERAL_BASELINE_PACK.rules.find((r) => r.topic === topic)!;
      expect(rule.consentMode, topic).toBe("parent_opt_in_written");
      expect(rule.crisisProtocolRequired, topic).toBe(topic === "feelings_checkin" || topic === "mental_health_literacy");
    }
    const feelings = US_FEDERAL_BASELINE_PACK.rules.find((r) => r.topic === "feelings_checkin")!;
    expect(feelings.citations.map((c) => c.authority)).toEqual(["PPRA", "FERPA", "COPPA", "ESSA Title IV", "CAPTA", "COUNSEL_TO_SET"]);
    expect(feelings.citations.find((c) => c.authority === "ESSA Title IV")!.citation).toMatch(/verify/i);
    const nutrition = US_FEDERAL_BASELINE_PACK.rules.find((r) => r.topic === "nutrition_general")!;
    expect(nutrition).toMatchObject({ allowed: true, consentMode: "notice_opt_out", noticeLeadDays: 0, crisisProtocolRequired: false });
  });

  it("resolves to the golden floors", () => {
    const { floors, full, appliedLayers } = resolveWholeLearnerFloors([{ layer: "federal_baseline", jurisdiction: "US", packId: "pack-us", rules: US_FEDERAL_BASELINE_PACK.rules }]);
    expect(appliedLayers).toEqual([{ layer: "federal_baseline", jurisdiction: "US", packId: "pack-us" }]);
    const golden = floors.map((f) => ({
      topic: f.topic,
      allowed: f.allowed,
      gradeBands: f.gradeBands,
      consentMode: f.consentMode,
      noticeLeadDays: f.noticeLeadDays,
      parentInspectionRequired: f.parentInspectionRequired,
      crisisProtocolRequired: f.crisisProtocolRequired,
      authorities: f.citations.map((c) => c.authority),
    }));
    expect(golden).toEqual([
      { topic: "feelings_checkin", allowed: true, gradeBands: ["k2", "g35", "g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, parentInspectionRequired: true, crisisProtocolRequired: true, authorities: ["PPRA", "FERPA", "COPPA", "ESSA Title IV", "CAPTA", "COUNSEL_TO_SET"] },
      { topic: "mental_health_literacy", allowed: true, gradeBands: ["g35", "g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, parentInspectionRequired: true, crisisProtocolRequired: true, authorities: ["PPRA", "FERPA", "COPPA", "ESSA Title IV", "CAPTA", "COUNSEL_TO_SET"] },
      { topic: "human_growth_puberty", allowed: true, gradeBands: ["g35", "g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, parentInspectionRequired: true, crisisProtocolRequired: false, authorities: ["PPRA", "FERPA", "COPPA", "COUNSEL_TO_SET"] },
      { topic: "relationships_sexual_health", allowed: true, gradeBands: ["g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, parentInspectionRequired: true, crisisProtocolRequired: false, authorities: ["PPRA", "FERPA", "COPPA", "COUNSEL_TO_SET"] },
      { topic: "substance_use", allowed: true, gradeBands: ["g35", "g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, parentInspectionRequired: true, crisisProtocolRequired: false, authorities: ["PPRA", "FERPA", "COPPA", "COUNSEL_TO_SET"] },
      { topic: "personal_safety_abuse_prevention", allowed: true, gradeBands: ["k2", "g35", "g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, parentInspectionRequired: true, crisisProtocolRequired: false, authorities: ["PPRA", "FERPA", "COPPA", "CAPTA", "COUNSEL_TO_SET"] },
    ]);
    const nutrition = full.get("nutrition_general")!;
    expect(nutrition).toMatchObject({ present: true, allowed: true, consentMode: "notice_opt_out", noticeLeadDays: 0, rightsTransferAge: 18, digitalConsentAge: 13, retentionMaxDays: 365 });
    expect(full.get("feelings_checkin")!.provenance.consentMode).toMatchObject({ ruleId: "us-federal.feelings_checkin", layer: "federal_baseline" });
  });
});

describe("selectServingPacks (fail closed)", () => {
  const base = { domain: "whole_learner", rules: US_FEDERAL_BASELINE_PACK.rules, legalReview: null, effectiveStart: null, effectiveEnd: null, importedBy: null, reviewedBy: null, reviewedAt: null, activatedBy: null, activatedAt: null, rollbackReason: null, sourceAuthority: "x", createdAt: new Date(), updatedAt: new Date() };
  const pack = (over: { id: string; jurisdiction: string; layer: string; state: string; version?: string }) => ({ ...base, version: "1", ...over });

  it("a draft pack serves nothing; an active national pack serves a non-federation country", () => {
    expect(selectServingPacks([pack({ id: "a", jurisdiction: "US", layer: "federal_baseline", state: "draft" })], { country: "US", subdivision: null })).toMatchObject({
      status: "not_active",
      blocking: { jurisdiction: "US", layer: "federal_baseline", state: "draft", packId: "a" },
    });
    const r = selectServingPacks([pack({ id: "a", jurisdiction: "US", layer: "federal_baseline", state: "active" })], { country: "us", subdivision: null });
    expect(r.status).toBe("active");
    if (r.status === "active") expect(r.layers.map((l) => [l.layer, l.jurisdiction, l.packId])).toEqual([["federal_baseline", "US", "a"]]);
  });

  it("D4: a subdivision pack that is missing or not active blocks even when the federal pack is active", () => {
    const federalActive = pack({ id: "a", jurisdiction: "US", layer: "federal_baseline", state: "active" });
    expect(selectServingPacks([federalActive], { country: "US", subdivision: "CA" })).toMatchObject({ status: "not_active", blocking: { jurisdiction: "US-CA", layer: "state_required", state: "missing", packId: null } });
    expect(selectServingPacks([federalActive, pack({ id: "b", jurisdiction: "US-CA", layer: "state_required", state: "legal_review" }), pack({ id: "c", jurisdiction: "US-CA", layer: "state_required", state: "retired", version: "0" })], { country: "US", subdivision: "ca" })).toMatchObject({
      status: "not_active",
      blocking: { jurisdiction: "US-CA", layer: "state_required", state: "legal_review", packId: "b" },
    });
    const both = selectServingPacks([federalActive, pack({ id: "b", jurisdiction: "US-CA", layer: "state_required", state: "active" })], { country: "US", subdivision: "CA" });
    expect(both.status).toBe("active");
    if (both.status === "active") expect(both.layers.map((l) => l.packId)).toEqual(["a", "b"]);
    // A pack in another domain, or a state pack filed under the wrong layer, never serves.
    expect(selectServingPacks([{ ...federalActive, domain: "iep" }], { country: "US", subdivision: null }).status).toBe("not_active");
    expect(selectServingPacks([federalActive, pack({ id: "b", jurisdiction: "US-CA", layer: "federal_baseline", state: "active" })], { country: "US", subdivision: "CA" }).status).toBe("not_active");
  });
});
