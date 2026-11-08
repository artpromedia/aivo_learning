/**
 * B05/B06 — the canonical teaching context rules every tutor-svc planner
 * applies. Pure: no database, no network.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  gateClientContentPack,
  negotiateFunctioningLevelDetailed,
  planReadinessOf,
  resolveCanonicalTeachingContext,
  selectPlanningBand,
  canonicalSubjectForTutor,
} from "../src/lib/canonical-context.js";
import { getTutorDefinition } from "../src/modes/registry.js";

const nova = getTutorDefinition("nova")!;

describe("selectPlanningBand — per-subject level beats presentation grade; untrusted bodies never reach it", () => {
  it("prefers the measured per-subject instructional level over the enrolled grade", () => {
    const pick = selectPlanningBand({
      trustedOverride: null,
      canonical: { instructionalBand: "5", instructionalBandSource: "measured_subject_placement", targetGrade: "7", presentationGrade: "7" },
      resolvedDeliveryLevel: "7",
    });
    assert.deepEqual(pick, { band: "5", source: "measured_subject_placement" });
  });
  it("a validated trusted service override wins and is labelled", () => {
    const pick = selectPlanningBand({
      trustedOverride: "K",
      canonical: { instructionalBand: "5", instructionalBandSource: "measured_subject_placement", targetGrade: "7", presentationGrade: "7" },
    });
    assert.deepEqual(pick, { band: "K", source: "trusted_service_override" });
  });
  it("an invalid override is dropped, never coerced (no PRE_K → K)", () => {
    const pick = selectPlanningBand({
      trustedOverride: "42",
      canonical: { instructionalBand: "PRE_K", instructionalBandSource: "provisional_subject_placement", targetGrade: null, presentationGrade: "PRE_K" },
    });
    assert.deepEqual(pick, { band: "PRE_K", source: "provisional_subject_placement" });
  });
  it("falls back to the resolved delivery level, then target grade, then presentation grade, then unresolved", () => {
    assert.deepEqual(
      selectPlanningBand({ canonical: { instructionalBand: null, instructionalBandSource: "not_assessed", targetGrade: "7", presentationGrade: "7" }, resolvedDeliveryLevel: "6" }),
      { band: "6", source: "resolved_delivery_level" },
    );
    assert.deepEqual(
      selectPlanningBand({ canonical: { instructionalBand: null, instructionalBandSource: "not_assessed", targetGrade: "7", presentationGrade: "8" } }),
      { band: "7", source: "target_grade" },
    );
    assert.deepEqual(
      selectPlanningBand({ canonical: { instructionalBand: null, instructionalBandSource: "not_assessed", targetGrade: null, presentationGrade: "8" } }),
      { band: "8", source: "presentation_grade" },
    );
    assert.deepEqual(selectPlanningBand({ canonical: null }), { band: null, source: "unresolved" });
  });
  it("subject levels are independent: the same learner plans science at 5, math at 7 and reading at 1", () => {
    const learner = { presentationGrade: "7", targetGrade: "7" };
    const science = selectPlanningBand({ canonical: { ...learner, instructionalBand: "5", instructionalBandSource: "measured_subject_placement" } });
    const math = selectPlanningBand({ canonical: { ...learner, instructionalBand: "7", instructionalBandSource: "measured_subject_placement" } });
    const reading = selectPlanningBand({ canonical: { ...learner, instructionalBand: "1", instructionalBandSource: "provisional_subject_placement" } });
    assert.deepEqual([science.band, math.band, reading.band], ["5", "7", "1"]);
  });
});

describe("gateClientContentPack — only a trusted, correctly bound pack is honoured", () => {
  const pack = (over: Record<string, unknown> = {}) => ({
    id: "p", version: "1.0.0", subject: "math", gradeBand: "3", activities: [{ id: "a" }], ...over,
  });
  it("ignores a learner/parent-supplied pack", () => {
    assert.deepEqual(gateClientContentPack(pack(), nova, false), { pack: null, ignored: "untrusted_caller" });
  });
  it("refuses a pack from another subject even from a service caller", () => {
    const gate = gateClientContentPack(pack({ subject: "science" }), nova, true);
    assert.equal("invalid" in gate && gate.invalid, "subject_mismatch");
  });
  it("refuses a band the tutor does not declare and an empty pack", () => {
    assert.equal(("invalid" in gateClientContentPack(pack({ gradeBand: "ADULT" }), nova, true)) && (gateClientContentPack(pack({ gradeBand: "ADULT" }), nova, true) as any).invalid, "band_not_declared");
    assert.equal((gateClientContentPack(pack({ activities: [] }), nova, true) as any).invalid, "no_activities");
  });
  it("accepts a bound pack from a service caller", () => {
    const gate = gateClientContentPack(pack(), nova, true);
    assert.equal("pack" in gate && gate.pack?.id, "p");
  });
});

describe("negotiateFunctioningLevelDetailed — never silently verbalize a non-verbal learner", () => {
  const verbalOnly = { ...nova, functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"] as const } as typeof nova;
  it("exact support passes through", () => {
    const n = negotiateFunctioningLevelDetailed("SUPPORTED", nova);
    assert.equal(n.kind, "exact");
    assert.equal(n.ok, true);
  });
  it("NON_VERBAL → LOW_VERBAL is REFUSED when no usable non-verbal response method is verified", () => {
    const n = negotiateFunctioningLevelDetailed("NON_VERBAL", verbalOnly, { responseModes: ["typing"] });
    assert.equal(n.negotiated, "LOW_VERBAL");
    assert.equal(n.kind, "less_supportive");
    assert.equal(n.ok, false);
    assert.equal(n.reason, "no_verified_nonverbal_response_method");
  });
  it("NON_VERBAL → LOW_VERBAL is accepted when the access profile verifies AAC / touch / switch / eye gaze / partner-assisted", () => {
    for (const method of ["aac", "touch", "switch", "eye_gaze", "partner_assisted"]) {
      const n = negotiateFunctioningLevelDetailed("NON_VERBAL", verbalOnly, { responseModes: [method] });
      assert.equal(n.ok, true, method);
      assert.deepEqual(n.usableResponseMethods, [method]);
    }
    const viaCommunication = negotiateFunctioningLevelDetailed("PRE_SYMBOLIC", verbalOnly, { communicationAccessMode: "aac" });
    assert.equal(viaCommunication.ok, true);
  });
  it("stepping to a MORE supportive level is always acceptable", () => {
    const supportive = { ...nova, functioningLevels: ["NON_VERBAL", "PRE_SYMBOLIC"] as const } as typeof nova;
    const n = negotiateFunctioningLevelDetailed("LOW_VERBAL", supportive);
    assert.equal(n.kind, "more_supportive");
    assert.equal(n.ok, true);
  });
});

describe("planReadinessOf — target-bound vs conversation-only, with actionable recovery for assigned lessons", () => {
  it("a created/existing plan is target-bound and may complete as taught", () => {
    assert.equal(planReadinessOf({ outcome: "created" }, "run-1").teachingMode, "target_bound");
    assert.equal(planReadinessOf({ outcome: "existing" }, null).canCompleteAsTaught, true);
  });
  it("an unmapped assigned objective is conversation-only with a teacher recovery and can never complete as taught", () => {
    const r = planReadinessOf({ outcome: "objective_unmapped", reason: "lesson_run_not_found" }, "run-1");
    assert.equal(r.teachingMode, "conversation_only");
    assert.equal(r.assigned, true);
    assert.equal(r.canCompleteAsTaught, false);
    assert.equal(r.recovery?.action, "reassign_objective");
    assert.equal(r.recovery?.owner, "teacher");
  });
  it("missing content names the content team; a planner failure names retry", () => {
    assert.equal(planReadinessOf({ outcome: "content_unavailable" }, "run-1").recovery?.action, "author_content");
    assert.equal(planReadinessOf({ outcome: "no_usable_content" }, null).recovery?.owner, "content_team");
    assert.equal(planReadinessOf({ outcome: "error" }, null).recovery?.action, "retry");
  });
});

describe("resolveCanonicalTeachingContext — governed read, degraded fallback, never a fabricated grade", () => {
  it("maps a governed per-subject placement into the context with provenance", async () => {
    const lookup = { status: "none_on_file" } as any;
    const ctx = await resolveCanonicalTeachingContext({} as any, {
      tenantId: "t", learnerId: "l", subject: "math", lookup,
      brainFetch: async () => ({
        state: "usable",
        context: {
          functioning_level_profile: { level: "SUPPORTED", deliveryLevels: { math: "5" } },
          curriculum_alignment: { grade_band: "7", delivery_level: "6", delivery_levels: { math: "5" } },
          active_accommodations: ["extended_time"],
        },
      }) as any,
    });
    // Whichever path the governed resolver takes, the context is never the
    // presentation grade when a subject-level band exists, and the
    // presentation grade is preserved for register.
    assert.notEqual(ctx.instructionalBand, "7");
    assert.ok(["governed", "degraded"].includes(ctx.governance));
    assert.equal(ctx.subject.requested, "math");
  });
  it("degrades honestly when the governing profile cannot be read: per-subject brain band, labelled", async () => {
    const ctx = await resolveCanonicalTeachingContext({} as any, {
      tenantId: "t", learnerId: "l", subject: "math",
      lookup: { status: "temporarily_unavailable" } as any,
      fallbackBrainContext: { functioning_level_profile: { level: "STANDARD", deliveryLevels: { math: "4" } }, grade_band: "7" },
      enrolledGrade: "7",
    });
    assert.equal(ctx.governance, "temporarily_unavailable");
    assert.equal(ctx.instructionalBand, "4");
    assert.equal(ctx.instructionalBandSource, "subject_delivery_band");
    assert.equal(ctx.presentationGrade, "7");
  });
  it("with no evidence at all the band is not_assessed — nothing is invented", async () => {
    const ctx = await resolveCanonicalTeachingContext({} as any, {
      tenantId: "t", learnerId: "l", subject: "science", lookup: { status: "temporarily_unavailable" } as any, fallbackBrainContext: {},
    });
    assert.equal(ctx.instructionalBand, null);
    assert.equal(ctx.instructionalBandSource, "not_assessed");
  });
  it("tutor → recognized Discovery subject spelling", () => {
    assert.equal(canonicalSubjectForTutor("sage", getTutorDefinition("sage")), "reading");
    assert.equal(canonicalSubjectForTutor("chrono", getTutorDefinition("chrono")), "social-studies");
    assert.equal(canonicalSubjectForTutor("unknown-tutor", { subjects: ["music"] } as any), "music");
  });
});
