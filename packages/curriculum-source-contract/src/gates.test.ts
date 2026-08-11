import { describe, expect, it } from "vitest";
import {
  licenseBlockers,
  maySync,
  syncBlockers,
  trainingUseBlockers,
} from "./gates.js";
import {
  AE_MOE_DESCRIPTOR,
  NG_NERDC_DESCRIPTOR,
  US_CCSS_CSP_DESCRIPTOR,
} from "./fixtures.js";
import type { CurriculumSourceDescriptor } from "./descriptor.js";

const NOW = "2026-08-11T00:00:00Z";

function verified(d: CurriculumSourceDescriptor): CurriculumSourceDescriptor {
  const out = structuredClone(d);
  out.verification = { state: "verified", lastHumanReviewAt: NOW };
  return out;
}

describe("syncBlockers (fail closed)", () => {
  it("blocks every unverified fixture — automation may not verify a source", () => {
    for (const d of [US_CCSS_CSP_DESCRIPTOR, NG_NERDC_DESCRIPTOR, AE_MOE_DESCRIPTOR]) {
      const codes = syncBlockers(d, { nowIso: NOW }).map((b) => b.code);
      expect(codes).toContain("source_not_verified");
      expect(maySync(d, { nowIso: NOW })).toBe(false);
    }
  });

  it("a verified CCSS descriptor passes the gates", () => {
    expect(syncBlockers(verified(US_CCSS_CSP_DESCRIPTOR), { nowIso: NOW })).toEqual([]);
  });

  it("rights-not-established blocks even a verified descriptor", () => {
    const d = verified(NG_NERDC_DESCRIPTOR);
    d.pause = { paused: false };
    const codes = syncBlockers(d, { nowIso: NOW }).map((b) => b.code);
    expect(codes).toContain("rights_not_established");
    expect(codes).toContain("instructional_use_not_allowed");
  });

  it("disputed and revoked verification states block with their own codes", () => {
    const disputed = verified(US_CCSS_CSP_DESCRIPTOR);
    disputed.verification.state = "disputed";
    expect(syncBlockers(disputed, { nowIso: NOW }).map((b) => b.code)).toContain("source_disputed");
    const revoked = verified(US_CCSS_CSP_DESCRIPTOR);
    revoked.verification.state = "revoked";
    expect(syncBlockers(revoked, { nowIso: NOW }).map((b) => b.code)).toContain("source_revoked");
  });

  it("pause and jurisdiction kill switch block independently of verification", () => {
    const d = verified(US_CCSS_CSP_DESCRIPTOR);
    d.pause = { paused: true, reason: "operator hold" };
    expect(syncBlockers(d, { nowIso: NOW }).map((b) => b.code)).toContain("source_paused");

    const e = verified(US_CCSS_CSP_DESCRIPTOR);
    expect(
      syncBlockers(e, { nowIso: NOW, pausedJurisdictions: ["US"] }).map((b) => b.code),
    ).toContain("jurisdiction_paused");
  });

  it("license windows are enforced at date granularity", () => {
    const notYet = verified(US_CCSS_CSP_DESCRIPTOR);
    notYet.license.licenseEffectiveFrom = "2030-01-01";
    expect(syncBlockers(notYet, { nowIso: NOW }).map((b) => b.code)).toContain(
      "license_not_yet_effective",
    );

    const expired = verified(US_CCSS_CSP_DESCRIPTOR);
    expired.license.licenseEffectiveUntil = "2026-08-10";
    expect(syncBlockers(expired, { nowIso: NOW }).map((b) => b.code)).toContain("license_expired");

    // The boundary day itself is still licensed.
    const boundary = verified(US_CCSS_CSP_DESCRIPTOR);
    boundary.license.licenseEffectiveUntil = "2026-08-11";
    expect(syncBlockers(boundary, { nowIso: NOW })).toEqual([]);
  });

  it("an unknown license identifier fails closed", () => {
    const d = verified(US_CCSS_CSP_DESCRIPTOR);
    d.license.licenseIdentifier = "totally-new-license";
    expect(syncBlockers(d, { nowIso: NOW }).map((b) => b.code)).toContain("license_unknown");
  });

  it("an overdue human review blocks", () => {
    const d = verified(US_CCSS_CSP_DESCRIPTOR);
    d.verification.nextHumanReviewAt = "2026-01-01T00:00:00Z";
    expect(syncBlockers(d, { nowIso: NOW }).map((b) => b.code)).toContain("human_review_overdue");
  });

  it("review-overdue compares parsed instants, not strings (non-Z offsets)", () => {
    const d = verified(US_CCSS_CSP_DESCRIPTOR);
    // 2026-08-11T23:00:00+12:00 is 11:00Z — EARLIER than 12:00Z now, so
    // overdue, even though the string sorts after "2026-08-11T12:00:00Z".
    d.verification.nextHumanReviewAt = "2026-08-11T23:00:00+12:00";
    expect(
      syncBlockers(d, { nowIso: "2026-08-11T12:00:00Z" }).map((b) => b.code),
    ).toContain("human_review_overdue");
    // And the same wall-clock string with a Z-future meaning does NOT block.
    d.verification.nextHumanReviewAt = "2026-08-11T23:00:00-02:00"; // 01:00Z next day
    expect(
      syncBlockers(d, { nowIso: "2026-08-11T12:00:00Z" }).map((b) => b.code),
    ).not.toContain("human_review_overdue");
  });
});

describe("trainingUseBlockers — a separate right, never implied by sync", () => {
  it("blocks training use for every launch fixture (none negotiated it)", () => {
    for (const d of [US_CCSS_CSP_DESCRIPTOR, NG_NERDC_DESCRIPTOR, AE_MOE_DESCRIPTOR]) {
      expect(
        trainingUseBlockers(d.license, NOW).map((b) => b.code),
      ).toContain("model_training_use_not_allowed");
    }
  });

  it("instructional permission alone never grants training use", () => {
    const lic = structuredClone(US_CCSS_CSP_DESCRIPTOR.license);
    expect(lic.instructionalUseAllowed).toBe(true);
    expect(licenseBlockers(lic, NOW)).toEqual([]);
    expect(trainingUseBlockers(lic, NOW).map((b) => b.code)).toEqual([
      "model_training_use_not_allowed",
    ]);
  });
});
