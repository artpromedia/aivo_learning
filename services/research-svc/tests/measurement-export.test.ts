/**
 * F4 — pure export builder (docs/product-success/feature-contracts.md#f4).
 *
 *   F4-B1  seeded cohort with dropouts, a missing follow-up, supported
 *          responses and a corrected observation: denominators (invited
 *          unknown), k-suppression, insufficient exposure counted, the
 *          correction listed, claim eligibility withdrawn, no per-learner value
 *   F4-B3  partial failure: a measure whose values are all missing reports
 *          missingness and no mean
 *   F4-B4  determinism: same input (any order) ⇒ same digest
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_MINIMUM_OBSERVATIONS,
  K_ANONYMITY_MIN,
  SUPPRESSED,
  buildExport,
  computeDenominators,
  suppressionReason,
  type ExportInput,
  type ExportObservation,
  type ExportParticipant,
} from "../src/services/measurement/exports.js";
import { evidenceClassFromMasteryObservation } from "../src/services/measurement/observations.js";
import { isHumanReviewerId } from "../src/services/measurement/reviews.js";
import { meetsExposure } from "../src/services/measurement/participants.js";

const protocol: ExportInput["protocol"] = {
  id: "00000000-0000-4000-8000-00000000aaaa",
  version: 2,
  measures: [
    { measureId: "m1", name: "Outcome probe", kind: "outcome_probe", assessmentVersion: "probe-v3", instrumentRef: "probe:fractions" },
    { measureId: "m2", name: "Delayed check", kind: "delayed_check", assessmentVersion: "probe-v3", instrumentRef: "probe:fractions-delayed" },
    { measureId: "m3", name: "External measure", kind: "external_measure", assessmentVersion: "ext-1", instrumentRef: "district:benchmark" },
  ],
  exposureDefinition: { minSessions: 3, minIndependentObservations: 2, definition: "≥3 completed sessions and ≥2 independent observations" },
  analysisPlan: { estimands: ["descriptive only"] },
  invitationDenominatorKnown: false,
  activatedDigest: "f".repeat(64),
};

const pid = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const oid = (n: number) => `10000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

function participant(n: number, stage: string, exit: string | null = null, meets: boolean | null = true): ExportParticipant {
  return { id: pid(n), pseudonym: `p1_${n.toString(16).padStart(16, "0")}`, stage, exit, exposure: { sessions: meets ? 5 : 1, independentObservations: meets ? 3 : 0, meetsDefinition: meets } };
}

function obs(n: number, participant: number, measureId: string, window: string, evidenceClass: string, value: number | null, extra: Partial<ExportObservation> = {}): ExportObservation {
  return {
    id: oid(n),
    participantId: pid(participant),
    measureId,
    window,
    evidenceClass,
    value,
    missingReason: value === null ? "unspecified" : null,
    accommodations: [],
    supersededById: null,
    correctionIncidentKey: null,
    source: { kind: "probe", ref: `probe:${n}` },
    observedAt: new Date(Date.UTC(2026, 0, 1 + (n % 20))),
    createdAt: new Date(Date.UTC(2026, 0, 1 + (n % 20), 1)),
    ...extra,
  };
}

function seedCohort(): { participants: ExportParticipant[]; observations: ExportObservation[] } {
  const participants: ExportParticipant[] = [];
  for (let n = 1; n <= 10; n++) participants.push(participant(n, "retained"));
  participants.push(participant(11, "assessed", "withdrawn"));
  participants.push(participant(12, "enrolled", "lost_to_follow_up", false));
  participants.push(participant(13, "invited", "excluded", null));
  participants.push(participant(14, "activated", null, false));

  const observations: ExportObservation[] = [];
  let k = 1;
  // m1 baseline, independent: P01..P11 + P14 (12 values)
  for (const p of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14]) observations.push(obs(k++, p, "m1", "baseline", "independent", 0.3 + p * 0.01));
  // m1 follow_up, independent: P01..P10 (10 values); P11, P12 missing follow-up
  for (let p = 1; p <= 10; p++) observations.push(obs(k++, p, "m1", "follow_up", "independent", 0.5 + p * 0.01, p === 3 ? { accommodations: ["extended_time"] } : {}));
  observations.push(obs(k++, 11, "m1", "follow_up", "independent", null, { missingReason: "withdrawn_before_follow_up" }));
  observations.push(obs(k++, 12, "m1", "follow_up", "independent", null, { missingReason: "lost_to_follow_up" }));
  // m1 follow_up, supported: P03, P04 (2 values → suppressed, never dropped)
  observations.push(obs(k++, 3, "m1", "follow_up", "supported", 0.7));
  observations.push(obs(k++, 4, "m1", "follow_up", "supported", 0.72));
  // m2 delayed, independent: P01..P05 (5 values → suppressed below k)
  for (let p = 1; p <= 5; p++) observations.push(obs(k++, p, "m2", "delayed", "independent", 0.6 + p * 0.01));
  // m3: all missing (F4-B3)
  for (let p = 1; p <= 4; p++) observations.push(obs(k++, p, "m3", "baseline", "independent", null, { missingReason: "instrument_not_administered" }));
  // correction: P02 m1 baseline 0.32 → superseded by 0.5 (incident inc-1)
  const old = observations.find((o) => o.participantId === pid(2) && o.measureId === "m1" && o.window === "baseline")!;
  const corrected = obs(k++, 2, "m1", "baseline", "independent", 0.5, {
    correctionIncidentKey: "inc-1",
    source: { kind: "probe", ref: "probe:2", correction: { supersedes: old.id, incidentKey: "inc-1", reason: "scoring key error", actorId: "u-owner", correctedAt: "2026-02-01T00:00:00.000Z" } },
    observedAt: old.observedAt,
    createdAt: new Date(Date.UTC(2026, 1, 1)),
  });
  old.supersededById = corrected.id;
  observations.push(corrected);
  return { participants, observations };
}

function input(overrides: Partial<ExportInput> = {}): ExportInput {
  const { participants, observations } = seedCohort();
  return { protocol, participants, observations, exportVersion: 1, pseudonymScope: "research-export:tenant-a", generatedAt: "2026-03-01T00:00:00.000Z", ...overrides };
}

const cell = (e: ReturnType<typeof buildExport>, m: string, w: string, c: string) =>
  e.results.find((r) => r.measureId === m && r.window === w && r.evidenceClass === c);

describe("F4-B1 — export over a seeded cohort", () => {
  const e = buildExport(input());

  it("keeps the funnel denominators; the invited count is only a number when the protocol tracks it", () => {
    expect(e.denominators).toEqual({
      eligible: 14,
      invited: "unknown",
      consented: 13,
      enrolled: 13,
      activated: 12,
      assessed: 11,
      retained: 10,
      withdrawn: 1,
      excluded: 1,
      lostToFollowUp: 1,
    });
    // A known denominator counts the stage; the literal string is for a
    // denominator nobody tracks — invitations can happen outside AIVO, so a
    // tracked-participant count never substitutes for it.
    expect(computeDenominators(input().participants, true).invited).toBe(14);
    expect(computeDenominators(input().participants, false).invited).toBe("unknown");
    expect(computeDenominators([], false).invited).toBe("unknown");
  });

  it("reports mean/sd only where n ≥ k and n ≥ minimumObservations, and suppresses small cells (never drops them)", () => {
    const baseline = cell(e, "m1", "baseline", "independent")!;
    expect(baseline.n).toBe(12);
    expect(baseline.suppressed).toBe(false);
    expect(typeof baseline.mean).toBe("number");
    expect(typeof baseline.sd).toBe("number");
    // The corrected value (0.5) replaced the superseded one (0.32) for P02.
    const expected = [0.31, 0.5, 0.33, 0.34, 0.35, 0.36, 0.37, 0.38, 0.39, 0.4, 0.41, 0.44].reduce((a, b) => a + b, 0) / 12;
    expect(baseline.mean).toBeCloseTo(expected, 6);

    const followUp = cell(e, "m1", "follow_up", "independent")!;
    expect(followUp.n).toBe(10);
    expect(followUp.observations).toBe(12);
    expect(followUp.missing).toBe(2);
    expect(followUp.suppressed).toBe(false);
    expect(followUp.withAccommodations).toBe(1);

    const supported = cell(e, "m1", "follow_up", "supported")!;
    expect(supported.n).toBe(2);
    expect(supported.mean).toBe(SUPPRESSED);
    expect(supported.sd).toBe(SUPPRESSED);
    expect(supported.suppressionReason).toBe("below_k");

    const delayed = cell(e, "m2", "delayed", "independent")!;
    expect(delayed.n).toBe(5);
    expect(delayed.mean).toBe(SUPPRESSED);
    expect(delayed.suppressionReason).toBe("below_k");

    // k can never be lowered below K_ANONYMITY_MIN.
    const lowered = buildExport(input({ k: 2 }));
    expect(lowered.provenance.k).toBe(K_ANONYMITY_MIN);
    expect(cell(lowered, "m2", "delayed", "independent")!.mean).toBe(SUPPRESSED);
    // A higher minimumObservations suppresses on that rule.
    const strict = buildExport(input({ minimumObservations: 11 }));
    expect(cell(strict, "m1", "follow_up", "independent")!.suppressionReason).toBe("below_minimum_observations");
    expect(suppressionReason(9, 10, 8)).toBe("below_k");
    expect(suppressionReason(DEFAULT_MINIMUM_OBSERVATIONS - 1, 1, DEFAULT_MINIMUM_OBSERVATIONS)).toBe("below_minimum_observations");
  });

  it("counts insufficient exposure and attrition next to every result", () => {
    expect(e.completeness.insufficientExposure.count).toBe(2); // P12, P14
    expect(e.completeness.insufficientExposure.undetermined).toBe(1); // P13
    const baseline = cell(e, "m1", "baseline", "independent")!;
    expect(baseline.insufficientExposure).toBe(1); // P14 has a baseline value and is below exposure
    expect(baseline.attrition).toBe(1); // P11 withdrew
    for (const r of e.results) {
      expect(typeof r.insufficientExposure).toBe("number");
      expect(typeof r.attrition).toBe("number");
    }
    expect(e.completeness.attrition.total).toBe(3);
    expect(e.completeness.attrition.byStage.assessed).toEqual({ reached: 11, exitedAtStage: 1 });
    expect(e.completeness.attrition.byStage.enrolled).toEqual({ reached: 13, exitedAtStage: 1 });
    expect(e.completeness.attrition.byStage.invited).toEqual({ reached: 14, exitedAtStage: 1 });
    expect(e.completeness.attrition.byExit).toEqual({ withdrawn: 1, excluded: 1, lostToFollowUp: 1 });
  });

  it("lists the correction (lineage only) and keeps the claim gate withdrawn", () => {
    expect(e.correctionHistory).toHaveLength(1);
    expect(e.correctionHistory[0]).toMatchObject({
      measureId: "m1",
      window: "baseline",
      correctionIncidentKey: "inc-1",
      reason: "scoring key error",
    });
    expect(e.correctionHistory[0]).not.toHaveProperty("value");
    expect(e.claimEligibility).toEqual({
      efficacyMetrics: { status: "withdrawn", requires: "external_report", registry: "packages/public-claims-registry" },
    });
    expect(e.provenance).toMatchObject({
      protocolVersion: 2,
      exportVersion: 1,
      engineVersion: "measurement-export/1",
      k: 10,
      minimumObservations: 8,
      pseudonymScope: "research-export:tenant-a",
      generatedAt: "2026-03-01T00:00:00.000Z",
    });
    expect(e.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("never emits a per-learner value, pseudonym, or efficacy figure", () => {
    const wire = JSON.stringify(e);
    for (const p of input().participants) {
      expect(wire).not.toContain(p.pseudonym);
      expect(wire).not.toContain(p.id);
    }
    // The analysis payload carries no efficacy-shaped field (provenance only states what is NOT computed).
    const analysis = JSON.stringify({ results: e.results, denominators: e.denominators, completeness: e.completeness });
    expect(analysis).not.toMatch(/effectSize|improvement|equivalen|percentImprove|growth/i);
  });

  it("maps the mastery ledger's flags to evidence classes without promoting model grading", () => {
    expect(evidenceClassFromMasteryObservation({ supported: false, accessBarrier: false })).toBe("independent");
    expect(evidenceClassFromMasteryObservation({ supported: true, accessBarrier: false })).toBe("supported");
    expect(evidenceClassFromMasteryObservation({ supported: true, accessBarrier: true })).toBe("barrier");
    expect(meetsExposure(protocol, 3, 2)).toBe(true);
    expect(meetsExposure(protocol, 2, 2)).toBe(false);
    expect(meetsExposure({ exposureDefinition: {} }, 0, 0)).toBeNull();
    for (const id of ["service:mastery-svc", "model:claude", "tutor:fox", "service", "Model:x"]) expect(isHumanReviewerId(id)).toBe(false);
    expect(isHumanReviewerId("user-123")).toBe(true);
  });
});

describe("F4-B3 — a measure with every value missing", () => {
  const e = buildExport(input());
  it("reports missingness with reasons and no mean", () => {
    const m3 = e.completeness.missingness.m3;
    expect(m3.observed).toBe(0);
    expect(m3.missing).toBe(4);
    expect(m3.participantsObserved).toBe(0);
    expect(m3.missingReasons).toEqual({ instrument_not_administered: 4 });
    expect(m3.byWindow).toEqual({ baseline: { observed: 0, missing: 4 } });
    const c = cell(e, "m3", "baseline", "independent")!;
    expect(c.n).toBe(0);
    expect(c.observations).toBe(4);
    expect(c.missing).toBe(4);
    expect(c.mean).toBe(SUPPRESSED);
    expect(c.sd).toBe(SUPPRESSED);
    // The follow-up missingness of m1 is attributed to its reasons too.
    expect(e.completeness.missingness.m1.missingReasons).toEqual({ lost_to_follow_up: 1, withdrawn_before_follow_up: 1 });
    expect(e.completeness.missingness.m1.participantsWithoutObservation).toBe(1); // P12 (enrolled, no value)
  });
});

describe("F4-B4 — determinism", () => {
  it("produces the same digest for the same input, whatever the input order", () => {
    const a = buildExport(input());
    const b = buildExport(input());
    expect(a.digest).toBe(b.digest);
    expect(a).toEqual(b);
    const shuffled = input();
    shuffled.participants.reverse();
    shuffled.observations.sort(() => 0.5 - Math.random());
    const c = buildExport(shuffled);
    expect(c.digest).toBe(a.digest);
    expect(c.results).toEqual(a.results);
    // A different k changes provenance but the digest covers results+denominators+completeness only
    // when the suppression outcome is unchanged.
    const d = buildExport(input({ generatedAt: "2026-04-01T00:00:00.000Z", exportVersion: 2 }));
    expect(d.digest).toBe(a.digest);
    // Changing a value in a reportable cell changes the digest.
    const changed = input();
    changed.observations.find((o) => o.participantId === pid(5) && o.window === "follow_up" && o.evidenceClass === "independent")!.value = 0.99;
    expect(buildExport(changed).digest).not.toBe(a.digest);
  });
});
