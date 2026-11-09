/**
 * The layered floor resolver (design §3): strictest wins, bands intersect,
 * lead days max, a silent topic is not allowed (D1), a silent consent mode
 * is written opt-in (D1), and a loosening overlay is reported with the
 * lower layer's rule id and citation.
 */
import { describe, expect, it } from "vitest";
import {
  WholeLearnerTightenOnlyViolation,
  assertTightenOnly,
  checkTightenOnly,
  resolveWholeLearnerFloors,
  wholeLearnerRuleIssues,
  type WholeLearnerPackLayerInput,
} from "../floors.js";
import type { WholeLearnerTopicRule } from "../vocab.js";

const FED_CITE = { authority: "PPRA", citation: "20 U.S.C. §1232h" };
const STATE_CITE = { authority: "Utah", citation: "Utah Code §53G-10-403" };

function rule(over: Partial<WholeLearnerTopicRule> & Pick<WholeLearnerTopicRule, "ruleId" | "layer" | "topic">): WholeLearnerTopicRule {
  return {
    allowed: true,
    gradeBands: ["k2", "g35", "g68", "g912"],
    consentMode: "parent_opt_in_written",
    noticeLeadDays: 0,
    annualNoticeRequired: true,
    parentInspectionRequired: true,
    rightsTransferAge: 18,
    shareRecipients: ["parent_with_record_rights", "counselor", "case_manager"],
    crisisProtocolRequired: false,
    dpiaRequired: false,
    retentionMaxDays: 365,
    analyticsAllowed: false,
    citations: [over.layer === "state_required" ? STATE_CITE : FED_CITE],
    severity: "blocking",
    ...over,
  };
}

const federal: WholeLearnerPackLayerInput = {
  layer: "federal_baseline",
  jurisdiction: "US",
  packId: "pack-us",
  rules: [
    rule({ ruleId: "us.feelings", layer: "federal_baseline", topic: "feelings_checkin", crisisProtocolRequired: true }),
    rule({ ruleId: "us.puberty", layer: "federal_baseline", topic: "human_growth_puberty", gradeBands: ["g35", "g68", "g912"] }),
    rule({ ruleId: "us.relationships", layer: "federal_baseline", topic: "relationships_sexual_health", gradeBands: ["g68", "g912"], noticeLeadDays: 7 }),
    rule({ ruleId: "us.nutrition", layer: "federal_baseline", topic: "nutrition_general", consentMode: "notice_opt_out" }),
  ],
};

describe("resolveWholeLearnerFloors", () => {
  it("D1: a topic absent from every layer is not allowed and carries no citation", () => {
    const { floors, full } = resolveWholeLearnerFloors([federal]);
    const substance = floors.find((f) => f.topic === "substance_use")!;
    expect(substance).toMatchObject({ allowed: false, gradeBands: [], consentMode: "not_permitted", citations: [] });
    expect(full.get("substance_use")!.present).toBe(false);
    expect(full.get("substance_use")!.provenance.allowed).toBeUndefined();
    expect(resolveWholeLearnerFloors([]).floors.every((f) => f.allowed === false)).toBe(true);
  });

  it("D1: a present rule with no consent mode means written opt-in", () => {
    const silent = { ...rule({ ruleId: "x", layer: "federal_baseline", topic: "substance_use" }) } as Partial<WholeLearnerTopicRule>;
    delete silent.consentMode;
    const { floors } = resolveWholeLearnerFloors([{ layer: "federal_baseline", jurisdiction: "US", rules: [silent as WholeLearnerTopicRule] }]);
    expect(floors.find((f) => f.topic === "substance_use")).toMatchObject({ allowed: true, consentMode: "parent_opt_in_written" });
  });

  it("emits the six sensitive floors in client order and keeps nutrition_general only in `full`", () => {
    const { floors, full, appliedLayers } = resolveWholeLearnerFloors([federal]);
    expect(floors.map((f) => f.topic)).toEqual([
      "feelings_checkin",
      "mental_health_literacy",
      "human_growth_puberty",
      "relationships_sexual_health",
      "substance_use",
      "personal_safety_abuse_prevention",
    ]);
    expect(full.get("nutrition_general")).toMatchObject({ allowed: true, consentMode: "notice_opt_out", noticeLeadDays: 0 });
    expect(appliedLayers).toEqual([{ layer: "federal_baseline", jurisdiction: "US", packId: "pack-us" }]);
  });

  it("merges a state layer strictest-wins: consent mode, band intersection, lead-days max, flags OR, retention min", () => {
    const state: WholeLearnerPackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-UT",
      packId: "pack-ut",
      rules: [
        rule({
          ruleId: "ut.relationships",
          layer: "state_required",
          topic: "relationships_sexual_health",
          consentMode: "parent_opt_in_separate",
          gradeBands: ["g35", "g68"],
          noticeLeadDays: 3,
          dpiaRequired: true,
          retentionMaxDays: 90,
          shareRecipients: ["parent_with_record_rights"],
          rightsTransferAge: 18,
          digitalConsentAge: 13,
        }),
        rule({ ruleId: "ut.feelings", layer: "state_required", topic: "feelings_checkin", consentMode: "notice_opt_out", noticeLeadDays: 30 }),
      ],
    };
    // Order of layers passed must not matter.
    const { floors, full } = resolveWholeLearnerFloors([state, federal]);
    const rel = full.get("relationships_sexual_health")!;
    expect(rel.consentMode).toBe("parent_opt_in_separate");
    expect(rel.gradeBands).toEqual(["g68"]); // intersection of [g68, g912] and [g35, g68]
    expect(rel.noticeLeadDays).toBe(7); // max(7, 3)
    expect(rel.dpiaRequired).toBe(true);
    expect(rel.parentInspectionRequired).toBe(true);
    expect(rel.retentionMaxDays).toBe(90);
    expect(rel.shareRecipients).toEqual(["parent_with_record_rights"]);
    expect(rel.digitalConsentAge).toBe(13);
    expect(rel.citations).toEqual([FED_CITE, STATE_CITE]);
    expect(rel.provenance.consentMode).toMatchObject({ ruleId: "ut.relationships", layer: "state_required" });
    expect(rel.provenance.noticeLeadDays).toMatchObject({ ruleId: "us.relationships", layer: "federal_baseline" });
    expect(rel.provenance.gradeBands).toMatchObject({ ruleId: "ut.relationships" });
    expect(rel.sources.map((s) => s.ruleId)).toEqual(["us.relationships", "ut.relationships"]);

    // A looser state consent mode never loosens the floor; the larger lead time still wins.
    const feelings = floors.find((f) => f.topic === "feelings_checkin")!;
    expect(feelings.consentMode).toBe("parent_opt_in_written");
    expect(feelings.noticeLeadDays).toBe(30);
    expect(feelings.crisisProtocolRequired).toBe(true);
  });

  it("allowed is AND: a state layer can forbid a topic the federal layer allows, never the reverse", () => {
    const forbid: WholeLearnerPackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-ZZ",
      rules: [rule({ ruleId: "zz.puberty", layer: "state_required", topic: "human_growth_puberty", allowed: false })],
    };
    const { full } = resolveWholeLearnerFloors([federal, forbid]);
    expect(full.get("human_growth_puberty")!.allowed).toBe(false);
    expect(full.get("human_growth_puberty")!.provenance.allowed).toMatchObject({ ruleId: "zz.puberty" });

    const allowOnly: WholeLearnerPackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-ZZ",
      rules: [rule({ ruleId: "zz.substance", layer: "state_required", topic: "substance_use", allowed: true })],
    };
    const fedForbids: WholeLearnerPackLayerInput = {
      ...federal,
      rules: [...federal.rules, rule({ ruleId: "us.substance", layer: "federal_baseline", topic: "substance_use", allowed: false })],
    };
    expect(resolveWholeLearnerFloors([fedForbids, allowOnly]).full.get("substance_use")!.allowed).toBe(false);
  });

  it("ignores rules naming an unknown topic and always forces analyticsAllowed false / severity blocking", () => {
    const odd = { ...rule({ ruleId: "x", layer: "federal_baseline", topic: "substance_use" }), topic: "astrology" } as unknown as WholeLearnerTopicRule;
    const { full } = resolveWholeLearnerFloors([{ layer: "federal_baseline", jurisdiction: "US", rules: [odd] }]);
    expect([...full.values()].every((r) => r.analyticsAllowed === false && r.severity === "blocking")).toBe(true);
    expect(full.get("substance_use")!.present).toBe(false);
  });
});

describe("checkTightenOnly", () => {
  const looser: WholeLearnerPackLayerInput = {
    layer: "state_required",
    jurisdiction: "US-ZZ",
    rules: [
      rule({
        ruleId: "zz.relationships",
        layer: "state_required",
        topic: "relationships_sexual_health",
        consentMode: "notice_opt_out",
        gradeBands: ["g35", "g68"],
        noticeLeadDays: 2,
        parentInspectionRequired: false,
        retentionMaxDays: 1000,
      }),
      rule({ ruleId: "zz.feelings", layer: "state_required", topic: "feelings_checkin", crisisProtocolRequired: false }),
      rule({ ruleId: "zz.new", layer: "state_required", topic: "substance_use", consentMode: "notice_opt_out" }),
    ],
  };

  it("lists every loosening with the upper rule id, the field, and the lower layer's citation and rule id", () => {
    const violations = checkTightenOnly(federal, looser);
    const fields = violations.map((v) => `${v.ruleId}:${v.field}`);
    expect(fields).toEqual([
      "zz.relationships:consentMode",
      "zz.relationships:gradeBands",
      "zz.relationships:noticeLeadDays",
      "zz.relationships:parentInspectionRequired",
      "zz.relationships:retentionMaxDays",
      "zz.feelings:crisisProtocolRequired",
    ]);
    for (const v of violations) {
      expect(v.layer).toBe("state_required");
      expect(v.citation).toEqual(FED_CITE);
      expect(v.floorRuleId).toMatch(/^us\./);
      expect(v.reason.length).toBeGreaterThan(0);
    }
    // A topic the lower layer does not name is free for the upper layer to define.
    expect(violations.some((v) => v.ruleId === "zz.new")).toBe(false);
  });

  it("accepts a tightening overlay and rejects analytics on any rule", () => {
    const tighter: WholeLearnerPackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-UT",
      rules: [rule({ ruleId: "ut.relationships", layer: "state_required", topic: "relationships_sexual_health", consentMode: "parent_opt_in_separate", gradeBands: ["g912"], noticeLeadDays: 14 })],
    };
    expect(checkTightenOnly(federal, tighter)).toEqual([]);
    expect(() => assertTightenOnly(federal, tighter)).not.toThrow();

    const analytics = { ...tighter, rules: [{ ...tighter.rules[0], analyticsAllowed: true } as unknown as WholeLearnerTopicRule] };
    expect(checkTightenOnly(federal, analytics).map((v) => v.field)).toEqual(["analyticsAllowed"]);
  });

  it("assertTightenOnly throws a WholeLearnerTightenOnlyViolation carrying the list", () => {
    let caught: unknown;
    try {
      assertTightenOnly(federal, looser);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(WholeLearnerTightenOnlyViolation);
    const err = caught as WholeLearnerTightenOnlyViolation;
    expect(err.name).toBe("WholeLearnerTightenOnlyViolation");
    expect(err.violations).toHaveLength(6);
    expect(err.message).toContain("zz.relationships");
    expect(err.message).toContain("tighten-only");
  });
});

describe("wholeLearnerRuleIssues", () => {
  it("accepts a well-formed rule and names every defect of a malformed one", () => {
    expect(wholeLearnerRuleIssues(rule({ ruleId: "ok", layer: "federal_baseline", topic: "substance_use" }), "federal_baseline")).toEqual([]);
    const bad = { ruleId: "", layer: "district_policy", topic: "astrology", gradeBands: ["g13"], noticeLeadDays: -1, analyticsAllowed: true, severity: "advisory", citations: [] };
    const issues = wholeLearnerRuleIssues(bad);
    expect(issues.join("\n")).toMatch(/ruleId is required/);
    expect(issues.join("\n")).toMatch(/layer must be one of/);
    expect(issues.join("\n")).toMatch(/topic must be one of/);
    expect(issues.join("\n")).toMatch(/analyticsAllowed must be false/);
    expect(issues.join("\n")).toMatch(/severity must be "blocking"/);
    expect(issues.join("\n")).toMatch(/at least one \{authority, citation\}/);
    expect(wholeLearnerRuleIssues(rule({ ruleId: "x", layer: "state_required", topic: "substance_use" }), "federal_baseline")).toEqual([
      'x: layer "state_required" does not match the pack layer "federal_baseline"',
    ]);
    expect(wholeLearnerRuleIssues(null)).toEqual(["rule must be an object"]);
  });
});
