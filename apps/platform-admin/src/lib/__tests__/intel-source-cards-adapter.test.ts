/**
 * CC-11 — the training-source card adapter's honesty rules.
 *
 * Real registry columns map one to one; absent values stay null (never a
 * plausible default); a wire document that is not the source-card listing
 * THROWS so the read resolves to `unavailable` instead of an empty-but-
 * plausible inventory; the review queue and attention codes derive from
 * real state only.
 */
import { describe, expect, it } from "vitest";
import {
  SOURCE_CARD_CLASSIFICATIONS,
  adaptSourceCardRow,
  adaptSourceCardRows,
  awaitingReview,
  sourceCardAttention,
} from "@/lib/platform-api/intel-source-cards";

const ROW = {
  id: "9c4a2c0e-7b8f-4a4e-9f0a-2b1d3e4f5a6b",
  source_id: "gb-dfe-nc-2014-maths-ks1",
  version: "2014-09-01",
  revision: 2,
  level: "document",
  parent_source_id: "gb-dfe-nc-2014",
  parent_version: "2014-09-01",
  title: "Mathematics programmes of study: key stage 1",
  authority_name: "Department for Education",
  authority_kind: "national_ministry",
  rights_owner: "Crown copyright",
  jurisdiction_path: ["GB", "ENG"],
  language: "en-GB",
  source_url: "https://example.invalid/collection",
  asset_url: "https://example.invalid/asset",
  licence_identifier: "OGL-UK-3.0",
  licence_snapshot_sha256: "a".repeat(64),
  terms_effective_from: "2014-09-01",
  terms_effective_until: null,
  commercial_use: "permitted",
  model_training: "permitted",
  redistribution: "permitted",
  attribution: "required",
  share_alike: "does_not_apply",
  no_derivatives: "does_not_apply",
  trademark_restrictions: "does_not_apply",
  robots_or_api_terms: "does_not_apply",
  child_data: "none",
  personal_data: "none",
  retrieved_at_utc: "2026-08-30T10:15:00Z",
  content_sha256: "b".repeat(64),
  http_status: "200",
  evidence_uri: "s3://aivo-rights-evidence/retrieval/x",
  evidence_digest: `sha256:${"c".repeat(64)}`,
  card_digest: `sha256:${"d".repeat(64)}`,
  automation_issues: ["licence.attribution_required"],
  suggested_classification: "TRAINING_CANDIDATE",
  classification: null,
  state: "pending_second_approval",
  training_eligible: false,
  discovered_by: "CC-14",
  imported_by: "11111111-1111-4111-8111-111111111111",
  imported_at: "2026-09-01T00:00:00+00:00",
  revoked_at: null,
  reviewer: null,
  reviewed_at_utc: null,
  review_expires_at_utc: null,
  decision_count: "1",
  third_party_exclusion_count: 1,
  training_eligible_now: false,
  ineligibility_reason: "recorded-state:pending_second_approval:undecided",
};

describe("adaptSourceCardRow", () => {
  it("maps real registry columns and keeps absent values null", () => {
    const row = adaptSourceCardRow(ROW);
    expect(row.cardId).toBe(ROW.id);
    expect(row.sourceId).toBe("gb-dfe-nc-2014-maths-ks1");
    expect(row.parentSourceId).toBe("gb-dfe-nc-2014");
    expect(row.jurisdictionPath).toEqual(["GB", "ENG"]);
    expect(row.httpStatus).toBe(200);
    expect(row.decisionCount).toBe(1);
    expect(row.classification).toBeNull();
    expect(row.reviewer).toBeNull();
    expect(row.termsEffectiveUntil).toBeNull();
    expect(row.trainingEligible).toBe(false);
    expect(row.state).toBe("pending_second_approval");
    expect(row.suggestedClassification).toBe("TRAINING_CANDIDATE");
    expect(row.automationIssues).toEqual(["licence.attribution_required"]);
  });

  it("never invents a classification or state outside the closed vocabularies", () => {
    const row = adaptSourceCardRow({ ...ROW, suggested_classification: "PROBABLY_FINE", classification: "APPROVED" });
    expect(row.suggestedClassification).toBeNull();
    expect(row.classification).toBeNull();
    expect(SOURCE_CARD_CLASSIFICATIONS).not.toContain("APPROVED");
    expect(() => adaptSourceCardRow({ ...ROW, state: "approved" })).toThrow();
  });

  it("a wire document that is not the listing throws so the read resolves to unavailable", () => {
    expect(() => adaptSourceCardRows({ manifests: [] })).toThrow();
    expect(() => adaptSourceCardRows(null)).toThrow();
    expect(adaptSourceCardRows({ sourceCards: [] })).toEqual([]);
  });

  it("jsonb columns serialised as strings still adapt (postgres driver variance)", () => {
    const row = adaptSourceCardRow({ ...ROW, jurisdiction_path: '["US","US-CA"]', automation_issues: "[]" });
    expect(row.jurisdictionPath).toEqual(["US", "US-CA"]);
    expect(row.automationIssues).toEqual([]);
  });
});

describe("derived review queue + attention", () => {
  const NOW = "2026-09-01T12:00:00Z";
  it("only undecided cards enter the rights-decision queue", () => {
    const rows = [
      adaptSourceCardRow(ROW),
      adaptSourceCardRow({ ...ROW, id: "2", state: "decided", classification: "REJECTED" }),
      adaptSourceCardRow({ ...ROW, id: "3", state: "awaiting_review" }),
      adaptSourceCardRow({ ...ROW, id: "4", state: "superseded" }),
    ];
    expect(awaitingReview(rows).map((r) => r.cardId)).toEqual([ROW.id, "3"]);
  });

  it("attention codes derive from real columns only", () => {
    expect(sourceCardAttention(adaptSourceCardRow(ROW), NOW)).toEqual({ code: "AWAITING_SECOND_APPROVAL", tone: "warn" });
    expect(sourceCardAttention(adaptSourceCardRow({ ...ROW, state: "revoked", revoked_at: NOW }), NOW)?.code).toBe("CARD_REVOKED");
    expect(sourceCardAttention(adaptSourceCardRow({ ...ROW, state: "decided", terms_effective_until: "2025-12-31" }), NOW)?.code).toBe("TERMS_EXPIRED");
    expect(sourceCardAttention(adaptSourceCardRow({ ...ROW, state: "decided", terms_effective_until: "2026-09-20" }), NOW)?.code).toBe("TERMS_EXPIRY_30D");
    expect(sourceCardAttention(adaptSourceCardRow({ ...ROW, state: "decided", review_expires_at_utc: "2026-08-01T00:00:00Z" }), NOW)?.code).toBe("REVIEW_EXPIRED");
    expect(
      sourceCardAttention(
        adaptSourceCardRow({ ...ROW, state: "decided", classification: "TRAINING_CANDIDATE", training_eligible: true, training_eligible_now: true, ineligibility_reason: null }),
        NOW,
      ),
    ).toBeNull();
  });
});

describe("live eligibility (0250 training_source_card_ineligibility)", () => {
  it("maps the live verdict next to the recorded flag and never defaults to eligible", () => {
    const row = adaptSourceCardRow(ROW);
    expect(row.trainingEligible).toBe(false);
    expect(row.trainingEligibleNow).toBe(false);
    expect(row.ineligibilityReason).toBe("recorded-state:pending_second_approval:undecided");
    // An older registry without the live column: not eligible now, reason unknown (null).
    const { training_eligible_now: _n, ineligibility_reason: _r, ...legacy } = ROW;
    const old = adaptSourceCardRow({ ...legacy, state: "decided", classification: "TRAINING_CANDIDATE", training_eligible: true });
    expect(old.trainingEligible).toBe(true);
    expect(old.trainingEligibleNow).toBe(false);
    expect(old.ineligibilityReason).toBeNull();
  });

  it("flags a recorded-eligible card whose grant or terms lapsed as ELIGIBILITY_LAPSED (danger)", () => {
    const lapsed = adaptSourceCardRow({
      ...ROW,
      state: "decided",
      classification: "TRAINING_CANDIDATE",
      training_eligible: true,
      training_eligible_now: false,
      ineligibility_reason: "terms-expired:2020-01-01",
    });
    expect(sourceCardAttention(lapsed, "2026-09-01T00:00:00Z")).toEqual({
      code: "ELIGIBILITY_LAPSED:terms-expired:2020-01-01",
      tone: "danger",
    });
    const live = adaptSourceCardRow({
      ...ROW,
      state: "decided",
      classification: "TRAINING_CANDIDATE",
      training_eligible: true,
      training_eligible_now: true,
      ineligibility_reason: null,
    });
    expect(live.trainingEligibleNow).toBe(true);
    expect(sourceCardAttention(live, "2026-09-01T00:00:00Z")).toBeNull();
  });
});
