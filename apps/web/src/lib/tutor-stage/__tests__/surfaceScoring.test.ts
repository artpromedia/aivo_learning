import { afterEach, describe, expect, it, vi } from "vitest";
import {
  domainResponseArtifact, makeConfirmationOperation, makeSurfaceOperation,
  parseServedSurface, parseSurfaceReceipt, receiptEvidence, sendSurfaceOperation,
  stageResponseArtifact, surfaceMatchesScope, surfaceScopeKey, type ServedSurface,
} from "../surfaceScoring";
import { normalizeStageBeats } from "../beatAdapter";
import { clientStepSchema } from "@/lib/lesson-shell/clientStepSchema";

export const binding: ServedSurface = { contractVersion: "served-surface.v1", tenantId: "tenant", actorId: "actor", learnerId: "learner", sessionId: "session", stepId: "step", planVersion: 1, contentVersion: "pack@1:digest", surfaceId: "surface", surfaceRevision: "rev-1", scoringMode: "process" };
export const receipt = { surfaceId: "surface", learnerId: "learner", sessionId: "session", tutorKey: "nova", receiptId: "receipt-1", correct: null, score: 0, feedback: "We need to confirm this reading", misconceptions: [], mode: "process", verdict: "needs_confirmation" };
afterEach(() => vi.unstubAllGlobals());

describe("served scoring boundaries", () => {
  it("retains only complete server projections; no display/normalizer ID can forge one", () => {
    expect(parseServedSurface({ surfaceId: "surface" })).toBeUndefined();
    const [beat] = normalizeStageBeats([{ id: "beat", surface: { id: "surface", type: "choice_grid", prompt: "Choose", servedSurface: binding } }]);
    expect(beat.surface.servedSurface).toEqual(binding);
    const [unbound] = normalizeStageBeats([{ id: "beat", surface: { type: "choice_grid" } }]);
    expect(unbound.surface.servedSurface).toBeUndefined();
    const step = clientStepSchema.safeParse({ id: "step", stage: "practice", kind: "mcq", prompt: "Choose", servedSurface: binding });
    expect(step.success).toBe(true);
    if (step.success) expect(step.data.servedSurface).toEqual(binding);
  });
  it("pins tenant/actor/learner/session/step/content/plan and surface revision", () => {
    for (const [key, value] of Object.entries({ tenantId: "t2", actorId: "a2", learnerId: "l2", sessionId: "s2", stepId: "step2", planVersion: 2, contentVersion: "v2", surfaceId: "s2", surfaceRevision: "rev2" })) {
      expect(surfaceScopeKey({ ...binding, [key]: value })).not.toBe(surfaceScopeKey(binding));
    }
    expect(surfaceMatchesScope(binding, { learnerId: "other", sessionId: "session" })).toBe(false);
    expect(surfaceMatchesScope(binding, { learnerId: "learner", sessionId: "session", planVersion: 2 })).toBe(false);
    expect(surfaceMatchesScope(binding, { learnerId: "learner", sessionId: "session", actorId: "other-operator" })).toBe(false);
    expect(surfaceMatchesScope(binding, { learnerId: "learner", sessionId: "session", tenantId: "other-tenant" })).toBe(false);
    expect(surfaceMatchesScope(binding)).toBe(false);
  });
  it("copies only permitted raw fields and never correctness, expected answers or rubric scores", () => {
    const artifact = stageResponseArtifact({ kind: "choice", choiceId: "c1", label: "expected", correct: true });
    expect(artifact).toEqual({ selectedChoiceId: "c1" });
    const op = makeSurfaceOperation(binding, artifact, "op-1")!;
    expect(JSON.parse(op.body)).toEqual(expect.objectContaining({ operationId: "op-1", surface: { id: "surface", revision: "rev-1", scoring: { mode: "process" } }, response: { surfaceId: "surface", selectedChoiceId: "c1" } }));
    expect(op.body).not.toMatch(/correct|rubricScores|expected/);
    expect(makeSurfaceOperation(binding, { answer: "a", rubricScores: { x: 1 } } as never, "op")).toBeNull();
    expect(domainResponseArtifact({ text: "raw", correct: true, rubricScores: { x: 1 }, hintsUsed: 0 })).toEqual({ answer: "raw" });
    expect(domainResponseArtifact({ correct: true })).toBeNull();
    expect(makeSurfaceOperation(binding, { inkStrokes: [] }, "op")).toBeNull();
  });
  it("keeps uncertain work neither right nor wrong, null receipts UX-only, and support unknown", () => {
    const parsed = parseSurfaceReceipt(receipt, binding)!;
    expect(parsed.correct).toBeNull();
    expect(receiptEvidence(parsed)).toBe("needs_confirmation");
    expect(parseSurfaceReceipt({ ...receipt, correct: false }, binding)).toBeNull();
    expect(parseSurfaceReceipt({ ...receipt, learnerId: "other" }, binding)).toBeNull();
    expect(parseSurfaceReceipt({ ...receipt, servedSurface: { ...binding, surfaceRevision: "rev2" } }, binding)).toBeNull();
    const confirmed = { ...parsed, verdict: "confirmed" as const, correct: true };
    expect(receiptEvidence(confirmed)).toBe("participation");
    expect(receiptEvidence({ ...confirmed, receiptId: null })).toBe("ux_only");
    for (const state of ["supported", "independent", "insufficient"] as const) expect(receiptEvidence({ ...confirmed, supportEvidence: { state, ledgerVersion: 1 } })).toBe(state);
  });
  it("amends interpretation bound to original receipt; never sends replacement ink or a score", () => {
    const op = makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, " x + 2 ", "confirm-1")!;
    expect(op.path).toBe("/api/tutor/scoring-receipts/receipt-1/confirmation");
    expect(JSON.parse(op.body)).toEqual({ contractVersion: "surface-confirmation.v1", operationId: "confirm-1", originalReceiptId: "receipt-1", servedSurface: binding, interpretation: { text: " x + 2 " } });
    expect(makeConfirmationOperation(binding, { ...parseSurfaceReceipt(receipt, binding)!, receiptId: null }, "x", "op")).toBeNull();
  });
});

describe("real submit transport and PROPOSED recovery/confirmation", () => {
  it("makes exactly one write on network loss and recovers using GET with same operation", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("lost")).mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "op-1", servedSurface: binding, status: "confirmed", receipt })));
    vi.stubGlobal("fetch", fetch);
    const op = makeSurfaceOperation(binding, { answer: "x" }, "op-1")!;
    expect(await sendSurfaceOperation(op)).toEqual({ status: "unknown" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/tutor/api/tutor/surface-submit");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", body: op.body, headers: { "Idempotency-Key": "op-1" } });
    expect(await sendSurfaceOperation(op, true)).toMatchObject({ status: "receipt", receipt: { receiptId: "receipt-1", correct: null } });
    expect(fetch.mock.calls[1][0]).toBe("/api/bff/tutor/api/tutor/surface-submissions/op-1?learnerId=learner&sessionId=session");
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "GET", cache: "no-store" });
    expect(fetch.mock.calls[1][1].body).toBeUndefined();
  });
  it.each([[401, {}, "unauthorized"], [403, {}, "unauthorized"], [409, {}, "stale"], [404, {}, "unavailable"], [501, {}, "unavailable"], [500, {}, "unknown"], [409, { code: "profile_authority_withdrawn", retryable: false, workPreserved: true }, "profile_withdrawn"], [503, { code: "profile_temporarily_unavailable", retryable: true, workPreserved: true }, "profile_outage"]])("classifies %i without fake receipts", async (status, payload, expected) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: status as number })));
    expect(await sendSurfaceOperation(makeSurfaceOperation(binding, { answer: "x" }, "op")!)).toEqual({ status: expected });
  });
  it("rejects malformed success, wrong operation/binding recovery and unlinked confirmation", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response("{}"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "other", servedSurface: binding, status: "confirmed", receipt })))
      .mockResolvedValueOnce(new Response(JSON.stringify(receipt)));
    vi.stubGlobal("fetch", fetch);
    const op = makeSurfaceOperation(binding, { answer: "x" }, "op")!;
    expect(await sendSurfaceOperation(op)).toEqual({ status: "unknown" });
    expect(await sendSurfaceOperation(op, true)).toEqual({ status: "unknown" });
    const confirm = makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, "x", "c")!;
    expect(await sendSurfaceOperation(confirm)).toEqual({ status: "unknown" });
  });
});
