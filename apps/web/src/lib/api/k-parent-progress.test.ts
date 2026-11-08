/**
 * K3/K4 client glue: the placement switch reads S1's fields defensively, the
 * Result → KResult mapping keeps the 409 reviewer name, and a queue row
 * becomes a rubric review item only when it is a K row with a rubric.
 */
import { describe, expect, it } from "vitest";
import { kPlacementSwitch, kPrekResult, kSubjectsResult, kTryAtHomeResult } from "./k-parent-progress";
import { isKSummativeRow, resultStatus, toKResult, toKRubricReviewItem } from "./k-review";
import type { DomainReviewQueueItem } from "./index";

const base = { learnerId: "l1", baselineCompletedAt: null, placements: [] };

describe("kPlacementSwitch", () => {
  it("prefers measuredBand, falls back to gradeBand, and never reads PreK as K", () => {
    expect(kPlacementSwitch(null)).toEqual({ isK: false, transitionedFromPreK: false });
    expect(kPlacementSwitch({ ...base, gradeBand: "K" } as never)).toEqual({ isK: true, transitionedFromPreK: false });
    expect(kPlacementSwitch({ ...base, gradeBand: "K", measuredBand: "PRE_K" } as never)).toEqual({ isK: false, transitionedFromPreK: false });
    expect(kPlacementSwitch({ ...base, gradeBand: "1", measuredBand: "K" } as never)).toEqual({ isK: true, transitionedFromPreK: false });
    expect(kPlacementSwitch({ ...base, gradeBand: "K", measuredBand: "K", transitionedFromPreK: { at: "x", prekObservationStatuses: {} } } as never)).toEqual({ isK: true, transitionedFromPreK: true });
    expect(kPlacementSwitch({ ...base, gradeBand: "K", measuredBand: "K", transitionedFromPreK: null } as never)).toEqual({ isK: true, transitionedFromPreK: false });
  });
});

describe("Result → KResult", () => {
  it("keeps the HTTP status and the 409 reviewer", () => {
    expect(toKResult({ status: "success", data: 1 })).toEqual({ ok: true, data: 1 });
    expect(resultStatus({ status: "error", error: { code: "SVC_409", message: "", ref: "AIVO-SVC-409" } })).toBe(409);
    expect(toKResult({ status: "error", error: { code: "SVC_409", message: "review_already_decided", ref: "AIVO-SVC-409", details: { decidedBy: "Ms. Lee" } } }))
      .toEqual({ ok: false, status: 409, error: "SVC_409", decidedBy: "Ms. Lee" });
    expect(toKResult({ status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "" } })).toEqual({ ok: false, status: undefined, error: "SERVICE_UNAVAILABLE" });
  });

  it("treats an unavailable tutor feed as a failed subjects section, never an empty one", () => {
    const body = { contract: "k-progress/1" as const, learnerId: "l1", measuredAt: "", source: { tutorEvidence: "unavailable" as const, reviews: "ok" as const }, subjects: [] };
    expect(kSubjectsResult({ status: "success", data: body })).toEqual({ ok: false, status: 503, error: "tutor_evidence_unavailable" });
    expect(kSubjectsResult({ status: "success", data: { ...body, source: { tutorEvidence: "ok", reviews: "ok" } } })).toEqual({ ok: true, data: [] });
    expect(kPrekResult({ status: "success", data: { learnerId: "l1", evidenceCount: 1, statuses: { reading: "emerging", math: "not_measured" } } as never }, (s) => s.toUpperCase()))
      .toEqual({ ok: true, data: [{ subject: "math", title: "MATH", status: "not_measured" }, { subject: "reading", title: "READING", status: "emerging" }] });
    expect(kTryAtHomeResult({ status: "success", data: { tasks: [{ taskId: "t", title: "T", body: "B", skillId: "s", subject: "math", acknowledged: null }] } }))
      .toEqual({ ok: true, data: [{ taskId: "t", title: "T", body: "B" }] });
  });
});

describe("toKRubricReviewItem", () => {
  const row = (over: Partial<DomainReviewQueueItem>): DomainReviewQueueItem => ({
    reviewId: "rev", status: "pending", responseId: "r", learnerId: "l", learnerName: "Maya", sessionId: "s", stepId: "st", itemId: "i", itemVersion: 1,
    response: {}, result: "pending_review", createdAt: "", rubricVersion: null, aiSuggestion: null, ...over,
  });
  const rubric = { version: "v", criteria: [{ id: "accuracy", description: "d", levels: [{ score: 0, label: "No", descriptor: "" }, { score: 2, label: "Yes", descriptor: "" }] }] };

  it("maps a K row and refuses legacy rows or K rows without a rubric", () => {
    expect(isKSummativeRow(row({}))).toBe(false);
    expect(isKSummativeRow(row({ kind: "domain_item", rubric: { version: "r@v1", criteria: [] } }))).toBe(false);
    expect(toKRubricReviewItem(row({ kind: "k_summative", rubric: { version: "v", criteria: [] } }))).toBeNull();
    expect(toKRubricReviewItem(row({ kind: "k_summative", rubric, title: "Show me", answer: "5", touches: 4, objects: 3 }))).toEqual({
      responseId: "r", learnerName: "Maya", title: "Show me", answer: "5", touches: 4, objects: 3,
      criteria: [{ id: "accuracy", description: "d", levels: [{ score: 0, label: "No", descriptor: "" }, { score: 2, label: "Yes", descriptor: "" }] }],
    });
    // No trace → no counts; no title → the prompt.
    expect(toKRubricReviewItem(row({ kind: "k_summative", rubric, prompt: "Tap each apple.", answer: "5", touches: null, objects: null }))).toMatchObject({ title: "Tap each apple.", answer: "5" });
    expect("touches" in toKRubricReviewItem(row({ kind: "k_summative", rubric, answer: "5" }))!).toBe(false);
  });
});
