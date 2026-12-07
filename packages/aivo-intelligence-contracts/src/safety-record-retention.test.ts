import { describe, expect, it } from "vitest";

import {
  SAFETY_RECORD_RETENTION_RULES,
  SAFETY_RECORD_RETENTION_VERSION,
  normalizeJurisdiction,
  retentionDeadline,
  resolveSafetyRetention,
  safetyRetentionRuleFindings,
  schoolJurisdiction,
  usableSafetyRetentionRules,
  type SafetyRetentionQuery,
  type SafetyRetentionRule,
} from "./index.js";

const CHECK = { writer: "claude-code-cc17", checker: "codex-cx13", checkedOn: "2026-12-07", batch: "cc17-us-federal" };
const checked = (rule: SafetyRetentionRule, extra: Partial<SafetyRetentionRule> = {}): SafetyRetentionRule => ({
  ...rule,
  ...extra,
  check: CHECK,
});
const byId = (id: string) => SAFETY_RECORD_RETENTION_RULES.find((r) => r.id === id)!;
const FERPA = byId("us-school-ferpa-school-official.v2");
const IDEA = byId("us-school-idea-confidentiality.v1");
const COPPA = byId("us-family-coppa-retention.v2");
const POLICY = byId("aivo-family-published-retention.v1");

const school = (over: Partial<SafetyRetentionQuery> = {}): SafetyRetentionQuery => ({
  jurisdiction: "US-IA",
  serviceContext: "school",
  servedUnderIdea: true,
  learnerAge: 9,
  safetyCategory: "self_harm",
  ...over,
});

describe("the shipped rule table", () => {
  it("every rule is well formed and cites official text", () => {
    const ids = new Set<string>();
    for (const rule of SAFETY_RECORD_RETENTION_RULES) {
      expect(safetyRetentionRuleFindings(rule), rule.id).toEqual([]);
      expect(ids.has(rule.id), rule.id).toBe(false);
      ids.add(rule.id);
      for (const c of rule.citations) {
        // A law rule cites official text; AIVO's own policy cites its published pages.
        const official = (rule.basis ?? "law") === "law"
          ? /(^|\.)(ecfr\.gov|govinfo\.gov|[a-z.-]+\.gov|[a-z.-]+\.us)$/
          : /^aivolearning\.com$/;
        expect(new URL(c.url).hostname, `${rule.id} ${c.provision}`).toMatch(official);
      }
    }
  });

  it("no rule is usable until a different run has checked it", () => {
    // CC17 ships the US federal rules and the policy rule unchecked; a
    // different run checks them (CX13) and comms-svc applies only Codex's check.
    expect(SAFETY_RECORD_RETENTION_VERSION).toBe("safety-record-retention/2");
    expect(SAFETY_RECORD_RETENTION_RULES.every((r) => r.check === null)).toBe(true);
    expect(usableSafetyRetentionRules()).toEqual([]);
    expect(resolveSafetyRetention(school())).toMatchObject({ status: "unruled", unruledReason: "no_checked_rule" });
  });

  it("refuses a rule with no citation, or one checked by its own writer", () => {
    expect(safetyRetentionRuleFindings({ ...FERPA, citations: [] })).toContain("no_citation");
    const self = { ...FERPA, check: { ...CHECK, checker: " Claude-Code-CC17 " } };
    expect(safetyRetentionRuleFindings(self)).toContain("checker_is_writer");
    expect(usableSafetyRetentionRules([self])).toEqual([]);
    expect(usableSafetyRetentionRules([{ ...checked(FERPA), citations: [] }])).toEqual([]);
  });

  it("refuses an IDEA-only rule outside school records, where IDEA status is never recorded", () => {
    const family = { ...checked(FERPA), serviceContext: "family" as const, ideaOnly: true };
    expect(safetyRetentionRuleFindings(family)).toContain("idea_only_outside_school");
    expect(usableSafetyRetentionRules([family])).toEqual([]);
    expect(safetyRetentionRuleFindings({ ...family, serviceContext: "school" })).not.toContain("idea_only_outside_school");
  });
});

describe("resolveSafetyRetention fails closed", () => {
  const table = [checked(FERPA), checked(IDEA)];

  it("an unknown place or context is unruled: kept, restricted, never destroyed automatically", () => {
    for (const [query, reason] of [
      [school({ jurisdiction: null }), "unknown_place"],
      [school({ jurisdiction: "Iowa" }), "unknown_place"],
      [school({ serviceContext: null }), "unknown_context"],
      [school({ jurisdiction: "GB" }), "no_checked_rule"],
    ] as const) {
      const d = resolveSafetyRetention(query, table);
      expect(d, reason).toMatchObject({ status: "unruled", unruledReason: reason, automaticDestruction: false, custodianDecides: true });
    }
    expect(resolveSafetyRetention(school({ jurisdiction: null }), table).readers).toEqual(["designated_reporter"]);
    expect(resolveSafetyRetention(school({ jurisdiction: null, serviceContext: "family" }), table)).toMatchObject({
      readers: ["safety_moderator"],
      custodian: "safety_moderator",
    });
  });

  it("a school learner under IDEA: the school decides, parents are told first, the access list is published", () => {
    const d = resolveSafetyRetention(school(), table);
    expect(d).toMatchObject({
      status: "ruled",
      ruleIds: [FERPA.id, IDEA.id],
      custodianDecides: true,
      custodian: "records_officer",
      automaticDestruction: false,
      readers: ["designated_reporter"],
      parentNoticeByCustodian: true,
      publishAccessList: true,
    });
    expect(d.citations.map((c) => c.provision)).toEqual([
      "34 CFR 99.31(a)(1)(i)(B)",
      "34 CFR 300.623(d)",
      "34 CFR 300.624",
      "34 CFR 300.611(a)",
    ]);
  });

  it("IDEA rules apply unless the learner is known not to be served under IDEA", () => {
    const d = resolveSafetyRetention(school({ servedUnderIdea: false }), table);
    expect(d.ruleIds).toEqual([FERPA.id]);
    expect(d.parentNoticeByCustodian).toBe(false);
    // Unknown keeps the IDEA duties: a school may serve a child under IDEA
    // without keeping the IEP in AIVO.
    const unknown = resolveSafetyRetention(school({ servedUnderIdea: null }), table);
    expect(unknown.ruleIds).toEqual([FERPA.id, IDEA.id]);
    expect(unknown.parentNoticeByCustodian).toBe(true);
    expect(unknown.publishAccessList).toBe(true);
  });

  it("a state rule adds to the federal ones; the longest minimum and every limit are kept", () => {
    const state: SafetyRetentionRule = {
      ...checked(FERPA),
      id: "us-ia-example-schedule.v1",
      jurisdiction: "US-IA",
      custodianDecides: true,
      period: { trigger: "services_ended", keepAtLeastDays: 1825 },
    };
    const d = resolveSafetyRetention(school(), [...table, state]);
    expect(d.ruleIds).toEqual([FERPA.id, IDEA.id, state.id]);
    expect(d.keepAtLeast).toEqual([{ trigger: "services_ended", days: 1825, ruleId: state.id }]);
    expect(resolveSafetyRetention(school({ jurisdiction: "US-CA" }), [...table, state]).ruleIds).not.toContain(state.id);
  });
});

describe("family accounts (COPPA)", () => {
  const family = (over: Partial<SafetyRetentionQuery> = {}): SafetyRetentionQuery => ({
    jurisdiction: "US-TX",
    serviceContext: "family",
    servedUnderIdea: null,
    learnerAge: 9,
    safetyCategory: "distress",
    ...over,
  });

  it("carries the owner's 7 years as a limit from account closure, with no floor, and is not yet checked", () => {
    expect(COPPA.period).toEqual({ trigger: "account_closed", deleteWithinYears: 7 });
    expect(COPPA.check).toBeNull();
    expect(resolveSafetyRetention(family())).toMatchObject({ status: "unruled", unruledReason: "no_checked_rule" });
  });

  it("without the owner's timeframe the rule cannot apply", () => {
    const unset = checked(COPPA, { period: { trigger: "account_closed", deleteWithinDays: null } });
    expect(resolveSafetyRetention(family(), [unset])).toMatchObject({
      status: "unruled",
      unruledReason: "owner_timeframe_missing",
      automaticDestruction: false,
    });
  });

  it("with a timeframe, records are destroyed on time, except an abuse disclosure", () => {
    const set = checked(COPPA, { period: { trigger: "account_closed", deleteWithinDays: 30 } });
    expect(resolveSafetyRetention(family(), [set])).toMatchObject({
      status: "ruled",
      automaticDestruction: true,
      custodianDecides: false,
      deleteWithin: [{ trigger: "account_closed", days: 30, ruleId: COPPA.id }],
      readers: ["safety_moderator"],
    });
    expect(resolveSafetyRetention(family({ safetyCategory: "abuse_disclosure" }), [set])).toMatchObject({
      automaticDestruction: false,
      custodianDecides: true,
      custodian: "safety_moderator",
    });
  });

  it("applies only under 13, and not when the age is unknown", () => {
    const set = checked(COPPA, { period: { trigger: "account_closed", deleteWithinDays: 30 } });
    expect(resolveSafetyRetention(family({ learnerAge: 13 }), [set]).unruledReason).toBe("no_checked_rule");
    expect(resolveSafetyRetention(family({ learnerAge: null }), [set]).unruledReason).toBe("no_checked_rule");
  });
});

describe("an abuse disclosure is never destroyed automatically", () => {
  it("even when every rule allows automatic destruction", () => {
    const auto: SafetyRetentionRule = {
      ...checked(FERPA),
      id: "test-automatic.v1",
      custodianDecides: false,
      automaticDestruction: true,
      period: { trigger: "alert_raised", deleteWithinDays: 10 },
    };
    expect(resolveSafetyRetention(school({ safetyCategory: "self_harm" }), [auto]).automaticDestruction).toBe(true);
    expect(resolveSafetyRetention(school({ safetyCategory: "abuse_disclosure" }), [auto])).toMatchObject({
      automaticDestruction: false,
      custodianDecides: true,
      custodian: "records_officer",
    });
  });
});

describe("places", () => {
  it("normalises a family learner's country and region", () => {
    expect(normalizeJurisdiction({ country: "US", region: "Iowa" })).toBe("US-IA");
    expect(normalizeJurisdiction({ country: "United States", region: "ny" })).toBe("US-NY");
    expect(normalizeJurisdiction({ country: "usa", region: "US-DC" })).toBe("US-DC");
    expect(normalizeJurisdiction({ country: "US", region: "Narnia" })).toBe("US");
    expect(normalizeJurisdiction({ country: "gb", region: "England" })).toBe("GB");
    expect(normalizeJurisdiction({ country: "Britain" })).toBeNull();
    expect(normalizeJurisdiction({ country: null, region: "Iowa" })).toBeNull();
  });

  it("reads a school's free-text state, and never guesses", () => {
    expect(schoolJurisdiction("IA")).toBe("US-IA");
    expect(schoolJurisdiction(" new  york ")).toBe("US-NY");
    expect(schoolJurisdiction("Puerto Rico")).toBe("US-PR");
    expect(schoolJurisdiction("Virgin Islands")).toBe("US-VI");
    expect(schoolJurisdiction("Ontario")).toBeNull();
    expect(schoolJurisdiction("")).toBeNull();
    expect(schoolJurisdiction(null)).toBeNull();
  });
});

describe("AIVO's published limit for every family safety record (D14 as amended 2026-12-07)", () => {
  const family = (over: Partial<SafetyRetentionQuery> = {}): SafetyRetentionQuery => ({
    jurisdiction: "US-TX",
    serviceContext: "family",
    servedUnderIdea: null,
    learnerAge: 15,
    safetyCategory: "distress",
    ...over,
  });
  const policy = checked(POLICY);

  it("is AIVO policy for every place, 7 calendar years from closure, cites the published pages, and is not yet checked", () => {
    expect(POLICY).toMatchObject({
      basis: "aivo_policy",
      jurisdiction: "*",
      serviceContext: "family",
      custodianDecides: false,
      automaticDestruction: true,
      readers: ["safety_moderator"],
      period: { trigger: "account_closed", deleteWithinYears: 7 },
      check: null,
    });
    expect(POLICY.underAge).toBeUndefined();
    expect(POLICY.citations.map((c) => c.url)).toEqual(["https://aivolearning.com/delete-account", "https://aivolearning.com/coppa"]);
  });

  it("covers the families COPPA leaves out: 13 and older, unknown age, outside the US, unknown place", () => {
    for (const [query, lawStatus] of [
      [family(), "no_checked_rule"],
      [family({ learnerAge: null }), "no_checked_rule"],
      [family({ jurisdiction: "GB", learnerAge: 8 }), "no_checked_rule"],
      [family({ jurisdiction: null }), "unknown_place"],
      [family({ jurisdiction: "Iowa", learnerAge: null }), "unknown_place"],
    ] as const) {
      expect(resolveSafetyRetention(query, [policy]), JSON.stringify(query)).toMatchObject({
        status: "ruled",
        ruleIds: [POLICY.id],
        lawStatus,
        custodian: "safety_moderator",
        custodianDecides: false,
        automaticDestruction: true,
        deleteWithin: [{ trigger: "account_closed", years: 7, ruleId: POLICY.id }],
        keepAtLeast: [],
        readers: ["safety_moderator"],
      });
    }
  });

  it("never destroys an abuse disclosure automatically", () => {
    expect(resolveSafetyRetention(family({ safetyCategory: "abuse_disclosure" }), [policy])).toMatchObject({
      status: "ruled",
      automaticDestruction: false,
      custodianDecides: true,
      custodian: "safety_moderator",
    });
  });

  it("applies beside COPPA for a US child under 13, policy first", () => {
    const d = resolveSafetyRetention(family({ learnerAge: 9 }), [checked(COPPA), policy]);
    expect(d).toMatchObject({ status: "ruled", lawStatus: "checked", automaticDestruction: true });
    expect(d.ruleIds).toEqual([POLICY.id, COPPA.id]);
    expect(d.deleteWithin).toEqual([
      { trigger: "account_closed", years: 7, ruleId: POLICY.id },
      { trigger: "account_closed", years: 7, ruleId: COPPA.id },
    ]);
  });

  it("keeps a longer legal minimum beside the limit, for the retention job to report as a conflict", () => {
    const keepLonger: SafetyRetentionRule = {
      ...checked(COPPA),
      id: "gb-example-minimum.v1",
      jurisdiction: "GB",
      underAge: undefined,
      period: { trigger: "account_closed", keepAtLeastYears: 10 },
      automaticDestruction: false,
      custodianDecides: true,
    };
    const d = resolveSafetyRetention(family({ jurisdiction: "GB" }), [policy, keepLonger]);
    expect(d).toMatchObject({ lawStatus: "checked", automaticDestruction: false, custodianDecides: true });
    expect(d.keepAtLeast).toEqual([{ trigger: "account_closed", years: 10, ruleId: keepLonger.id }]);
    expect(d.deleteWithin).toEqual([{ trigger: "account_closed", years: 7, ruleId: POLICY.id }]);
  });

  it("does not reach school records, which the school keeps as custodian", () => {
    expect(resolveSafetyRetention({ ...family(), serviceContext: "school" }, [policy])).toMatchObject({
      status: "unruled",
      unruledReason: "no_checked_rule",
    });
    expect(resolveSafetyRetention({ ...family({ jurisdiction: null }), serviceContext: "school" }, [policy])).toMatchObject({
      status: "unruled",
      unruledReason: "unknown_place",
    });
  });

  it("only AIVO's own policy may apply everywhere", () => {
    const lawEverywhere = { ...policy, basis: "law" as const };
    expect(safetyRetentionRuleFindings(lawEverywhere)).toContain("everywhere_without_policy");
    expect(usableSafetyRetentionRules([lawEverywhere])).toEqual([]);
    expect(safetyRetentionRuleFindings({ ...policy, jurisdiction: "us" })).toContain("jurisdiction_format");
  });

  it("never sets how long a school keeps its records", () => {
    const schoolPolicy = { ...policy, serviceContext: "school" as const };
    expect(safetyRetentionRuleFindings(schoolPolicy)).toContain("policy_outside_family");
    expect(usableSafetyRetentionRules([schoolPolicy])).toEqual([]);
    expect(resolveSafetyRetention({ ...family({ jurisdiction: null }), serviceContext: "school" }, [schoolPolicy])).toMatchObject({
      status: "unruled",
      automaticDestruction: false,
    });
  });
});

describe("periods in calendar years", () => {
  it("ends on the anniversary, never a day later", () => {
    expect(retentionDeadline(new Date("2026-12-07T10:30:00Z"), { years: 7 }).toISOString()).toBe("2033-12-07T10:30:00.000Z");
    // 29 February moves back to 28 February in a year without one.
    expect(retentionDeadline(new Date("2028-02-29T08:00:00Z"), { years: 7 }).toISOString()).toBe("2035-02-28T08:00:00.000Z");
    // Seven years holding one leap day are 2556 days: v1's 2557 days ran a day past.
    const from = new Date("2028-03-01T00:00:00Z");
    const end = retentionDeadline(from, { years: 7 });
    expect(end.toISOString()).toBe("2035-03-01T00:00:00.000Z");
    expect((end.getTime() - from.getTime()) / 86_400_000).toBe(2556);
    expect(retentionDeadline(from, { days: 2557 }) > end).toBe(true);
    expect(retentionDeadline(from, { days: 30 }).toISOString()).toBe("2028-03-31T00:00:00.000Z");
  });

  it("refuses a period that gives a limit or a minimum both ways, or a limit before the minimum", () => {
    const base = checked(POLICY);
    const findings = (period: SafetyRetentionRule["period"]) => safetyRetentionRuleFindings({ ...base, period });
    expect(findings({ trigger: "account_closed", deleteWithinYears: 7, deleteWithinDays: 2556 })).toContain("delete_days_and_years");
    expect(findings({ trigger: "account_closed", deleteWithinYears: 7, keepAtLeastDays: 1, keepAtLeastYears: 1 })).toContain("keep_days_and_years");
    expect(findings({ trigger: "account_closed", deleteWithinYears: 0 })).toContain("delete_years");
    expect(findings({ trigger: "account_closed", deleteWithinYears: 1.5 })).toContain("delete_years");
    expect(findings({ trigger: "account_closed", deleteWithinYears: 7, keepAtLeastYears: 8 })).toContain("delete_before_keep");
    expect(findings({ trigger: "account_closed", deleteWithinYears: 7, keepAtLeastYears: 7 })).not.toContain("delete_before_keep");
    // Mixed units are compared at their most cautious: 7 years can be 2555 days.
    expect(findings({ trigger: "account_closed", deleteWithinYears: 7, keepAtLeastDays: 2556 })).toContain("delete_before_keep");
    expect(findings({ trigger: "account_closed", deleteWithinYears: 7, keepAtLeastDays: 2555 })).not.toContain("delete_before_keep");
    expect(findings({ trigger: "account_closed" })).toContain("automatic_without_period");
  });
});
