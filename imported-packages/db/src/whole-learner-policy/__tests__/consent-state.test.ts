/**
 * Consent evaluation (design §4.5), fail closed: version binding, revoke,
 * effective windows, opt-out without a dispatched notice, lead time, rights
 * transfer (only the student's own row counts), unknown age.
 */
import { describe, expect, it } from "vitest";
import { ageInYears, consentSatisfied, evaluateConsent, evaluateConsentDecision, type WholeLearnerConsentEvaluationInput, type WholeLearnerConsentRowLike } from "../consent-state.js";

const NOW = new Date("2026-11-03T12:00:00Z");
const V2 = "11111111-1111-4111-8111-111111111111";
const V1 = "00000000-0000-4000-8000-000000000000";

function row(over: Partial<WholeLearnerConsentRowLike> = {}): WholeLearnerConsentRowLike {
  return {
    consentType: "whole_learner.substance_use",
    granted: true,
    actorRole: "parent",
    policyVersion: V2,
    effectiveFrom: new Date("2026-10-01T00:00:00Z"),
    effectiveUntil: null,
    revokedAt: null,
    createdAt: new Date("2026-10-01T00:00:00Z"),
    ...over,
  };
}

function input(over: Partial<WholeLearnerConsentEvaluationInput> = {}): WholeLearnerConsentEvaluationInput {
  return {
    offered: true,
    mode: "parent_opt_in_written",
    rows: [],
    activeVersionId: V2,
    activatedAt: new Date("2026-09-15T00:00:00Z"),
    noticeDispatchedAt: null,
    noticeLeadDays: 0,
    learnerAgeYears: 12,
    rightsTransferAge: 18,
    now: NOW,
    ...over,
  };
}

describe("evaluateConsent — opt-in modes", () => {
  it("is not_offered (and never satisfied) when the topic is not offered, has no mode, no active version, or is not_permitted", () => {
    for (const over of [{ offered: false }, { mode: null }, { activeVersionId: null }, { mode: "not_permitted" as const }]) {
      const i = input({ ...over, rows: [row()] });
      expect(evaluateConsent(i)).toBe("not_offered");
      expect(consentSatisfied(i)).toBe(false);
    }
  });

  it("not_granted with no row; granted with a bound, unrevoked, effective grant", () => {
    expect(evaluateConsentDecision(input())).toMatchObject({ state: "not_granted", satisfied: false, reason: "no_decision" });
    const i = input({ rows: [row()] });
    expect(evaluateConsent(i)).toBe("granted");
    expect(consentSatisfied(i)).toBe(true);
    expect(consentSatisfied(input({ mode: "parent_opt_in_separate", rows: [row()] }))).toBe(true);
  });

  it("binds to the ACTIVE version: a grant for a superseded version satisfies nothing", () => {
    const i = input({ rows: [row({ policyVersion: V1 })] });
    expect(evaluateConsentDecision(i)).toMatchObject({ state: "not_granted", satisfied: false, reason: "grant_not_bound_to_version" });
    expect(consentSatisfied(input({ rows: [row({ policyVersion: null })] }))).toBe(false);
  });

  it("a revoked grant, or a newer opt-out row, is not_granted", () => {
    expect(evaluateConsentDecision(input({ rows: [row({ granted: false, revokedAt: new Date("2026-10-05T00:00:00Z") })] }))).toMatchObject({ state: "not_granted", reason: "grant_revoked" });
    // The ledger's revoke stamps the grant AND appends a revocation row (policyVersion null); the latest row decides.
    const rows = [row({ granted: false, revokedAt: new Date("2026-10-05T00:00:00Z") }), row({ granted: false, policyVersion: null, createdAt: new Date("2026-10-05T00:00:00Z"), revokedAt: new Date("2026-10-05T00:00:00Z") })];
    expect(consentSatisfied(input({ rows }))).toBe(false);
    // Re-granting after a revoke (a newer bound grant) serves again.
    expect(consentSatisfied(input({ rows: [...rows, row({ createdAt: new Date("2026-10-06T00:00:00Z") })] }))).toBe(true);
  });

  it("honours the effective window: expiry is not revocation but still authorises nothing", () => {
    expect(evaluateConsentDecision(input({ rows: [row({ effectiveUntil: new Date("2026-11-01T00:00:00Z") })] }))).toMatchObject({ state: "not_granted", reason: "grant_not_effective" });
    expect(consentSatisfied(input({ rows: [row({ effectiveFrom: new Date("2026-12-01T00:00:00Z") })] }))).toBe(false);
    expect(consentSatisfied(input({ rows: [row({ effectiveFrom: "2026-10-01T00:00:00Z", effectiveUntil: "2027-01-01T00:00:00Z", createdAt: "2026-10-01T00:00:00Z" })] }))).toBe(true);
  });
});

describe("evaluateConsent — rights transfer", () => {
  it("at the transfer age only the student's own row counts; the guardian's screen reads rights_transferred", () => {
    const parentOnly = input({ learnerAgeYears: 18, rows: [row()] });
    expect(evaluateConsent(parentOnly)).toBe("rights_transferred");
    expect(consentSatisfied(parentOnly)).toBe(false);
    expect(evaluateConsentDecision(parentOnly)).toMatchObject({ rightsTransferred: true, reason: "no_decision" });

    const learnerRow = row({ actorRole: "learner", createdAt: new Date("2026-10-02T00:00:00Z") });
    const withStudent = input({ learnerAgeYears: 18, rows: [row(), learnerRow] });
    expect(consentSatisfied(withStudent)).toBe(true);
    expect(evaluateConsent(withStudent)).toBe("rights_transferred");
    expect(evaluateConsent({ ...withStudent, viewer: "learner" })).toBe("granted");
    expect(evaluateConsent({ ...input({ learnerAgeYears: 18, rows: [] }), viewer: "learner" })).toBe("not_granted");
  });

  it("before the transfer age a student's own row never counts", () => {
    expect(consentSatisfied(input({ learnerAgeYears: 17, rows: [row({ actorRole: "learner" })] }))).toBe(false);
    expect(consentSatisfied(input({ learnerAgeYears: 17, rows: [row()] }))).toBe(true);
  });

  it("an unknown age with a transfer age on the rule is never served, while the guardian still sees their decision", () => {
    const i = input({ learnerAgeYears: null, rows: [row()] });
    expect(evaluateConsentDecision(i)).toMatchObject({ state: "granted", satisfied: false, reason: "age_unknown", rightsTransferred: false });
    // With no transfer age on the floor the age is irrelevant.
    expect(consentSatisfied(input({ learnerAgeYears: null, rightsTransferAge: null, rows: [row()] }))).toBe(true);
  });
});

describe("evaluateConsent — notice / opt-out mode", () => {
  const optOut = (over: Partial<WholeLearnerConsentEvaluationInput> = {}) => input({ mode: "notice_opt_out", noticeLeadDays: 14, ...over });

  it("without a dispatched notice the parent is included but nothing is served", () => {
    const i = optOut();
    expect(evaluateConsentDecision(i)).toMatchObject({ state: "included_unless_opted_out", satisfied: false, reason: "notice_not_dispatched" });
    expect(consentSatisfied(i)).toBe(false);
  });

  it("serves only once the notice is at least noticeLeadDays old", () => {
    expect(evaluateConsentDecision(optOut({ noticeDispatchedAt: new Date("2026-10-25T00:00:00Z") }))).toMatchObject({ satisfied: false, reason: "notice_lead_time_pending" });
    expect(evaluateConsentDecision(optOut({ noticeDispatchedAt: new Date("2026-10-20T11:00:00Z") }))).toMatchObject({ state: "included_unless_opted_out", satisfied: true, reason: "included" });
    expect(consentSatisfied(optOut({ noticeDispatchedAt: new Date("2026-10-20T11:00:00Z"), activatedAt: null }))).toBe(false);
  });

  it("an opt-out row stands, regardless of version, until a newer explicit grant", () => {
    const served = { noticeDispatchedAt: new Date("2026-10-01T00:00:00Z") };
    const optedOut = optOut({ ...served, rows: [row({ granted: false, policyVersion: V1, revokedAt: new Date("2026-09-01T00:00:00Z"), createdAt: new Date("2026-09-01T00:00:00Z") })] });
    expect(evaluateConsent(optedOut)).toBe("opted_out");
    expect(consentSatisfied(optedOut)).toBe(false);
    const regranted = optOut({ ...served, rows: [...optedOut.rows, row({ createdAt: new Date("2026-10-02T00:00:00Z") })] });
    expect(evaluateConsent(regranted)).toBe("granted");
    expect(consentSatisfied(regranted)).toBe(true);
  });

  it("an explicit bound grant serves even before the notice lead time", () => {
    const i = optOut({ rows: [row()] });
    expect(evaluateConsentDecision(i)).toMatchObject({ state: "granted", satisfied: true, reason: "granted" });
    expect(consentSatisfied(optOut({ rows: [row({ policyVersion: V1 })] }))).toBe(false);
  });

  it("after rights transfer only the student's opt-out or grant counts and the guardian sees rights_transferred", () => {
    const served = { noticeDispatchedAt: new Date("2026-10-01T00:00:00Z"), learnerAgeYears: 18 };
    const parentOptOut = optOut({ ...served, rows: [row({ granted: false, revokedAt: new Date("2026-10-05T00:00:00Z") })] });
    expect(evaluateConsent(parentOptOut)).toBe("rights_transferred");
    expect(consentSatisfied(parentOptOut)).toBe(true);
    const studentOptOut = optOut({ ...served, rows: [row({ granted: false, actorRole: "learner", revokedAt: new Date("2026-10-05T00:00:00Z") })] });
    expect(consentSatisfied(studentOptOut)).toBe(false);
    expect(evaluateConsent({ ...studentOptOut, viewer: "learner" })).toBe("opted_out");
  });
});

describe("ageInYears", () => {
  it("counts whole years and returns null for an unknown date of birth", () => {
    expect(ageInYears(new Date("2008-11-03T00:00:00Z"), NOW)).toBe(18);
    expect(ageInYears("2008-11-04", NOW)).toBe(17);
    expect(ageInYears("2008-11-03", NOW)).toBe(18);
    expect(ageInYears(null, NOW)).toBeNull();
    expect(ageInYears("not a date", NOW)).toBeNull();
  });
});
