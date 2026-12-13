import { afterEach, describe, expect, it, vi } from "vitest";
import {
  domainResponseArtifact, makeConfirmationOperation, makeSurfaceOperation,
  bindScoringTarget, parseServedSurfaceId, parseSurfaceReceipt, receiptEvidence, sendSurfaceOperation,
  stageResponseArtifact, surfaceScopeKey, type ServedSurface,
} from "../surfaceScoring";
import { normalizeStageBeats } from "../beatAdapter";
import { clientStepSchema } from "@/lib/lesson-shell/clientStepSchema";

export const binding: ServedSurface = { servedSurfaceId: "b886a0a0-0000-4000-8000-000000000001", tenantId: "tenant", actorId: "actor", actorRole: "PARENT", learnerId: "learner", sessionId: "session", stepId: "step", planVersion: 1, contentVersion: "pack@1:digest", surfaceId: "surface", scoringMode: "process" };
export const receipt = { servedSurfaceId: binding.servedSurfaceId, operationId: "op-1", surfaceId: "surface", learnerId: "learner", sessionId: "session", tutorKey: "nova", receiptId: "receipt-1", correct: null, score: 0, feedback: "We need to confirm this reading", misconceptions: [], mode: "process", verdict: "needs_confirmation" };
afterEach(() => vi.unstubAllGlobals());

describe("served scoring boundaries", () => {
  it("joins the real top-level servedSurfaces map only by actual surface ID", () => {
    const beats = [{ id: "beat", surface: { id: "surface", type: "choice_grid" as const, prompt: "Choose" } }];
    const pins = [{ surfaceId: "surface", servedSurfaceId: binding.servedSurfaceId }];
    expect(normalizeStageBeats(beats, pins)[0].surface.servedSurfaceId).toBe(binding.servedSurfaceId);
    for (const raw of [[], {}, [{ ...pins[0], servedSurfaceId: "bad" }], [...pins, ...pins], [{ ...pins[0], surfaceId: "other" }]]) {
      expect(normalizeStageBeats(beats, raw)[0].surface.servedSurfaceId).toBeUndefined();
    }
    expect(normalizeStageBeats([{ id: "surface", surface: { type: "choice_grid" } }], pins)[0].surface.servedSurfaceId).toBeUndefined();
    expect(normalizeStageBeats([{ ...beats[0], surface: { ...beats[0].surface, servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" } }], pins)[0].surface.servedSurfaceId).toBeUndefined();
  });
  it("retains only complete server projections; no display/normalizer ID can forge one", () => {
    expect(parseServedSurfaceId({ surfaceId: "surface" })).toBeUndefined();
    const [beat] = normalizeStageBeats([{ id: "beat", surface: { id: "surface", type: "choice_grid", prompt: "Choose", servedSurfaceId: binding.servedSurfaceId } }]);
    expect(beat.surface.servedSurfaceId).toBeUndefined();
    const [unbound] = normalizeStageBeats([{ id: "beat", surface: { type: "choice_grid" } }]);
    expect(unbound.surface.servedSurfaceId).toBeUndefined();
    const [missingId] = normalizeStageBeats([{ id: "beat", surface: { servedSurfaceId: binding.servedSurfaceId, type: "choice_grid" } }]);
    expect(missingId.surface.servedSurfaceId).toBeUndefined();
    const step = clientStepSchema.safeParse({ id: "step", stage: "practice", kind: "mcq", prompt: "Choose", servedSurfaceId: binding.servedSurfaceId });
    expect(step.success).toBe(true);
    if (step.success) expect(step.data.servedSurfaceId).toEqual(binding.servedSurfaceId);
  });
  it("pins tenant/actor/learner/session/step/content/plan and surface revision", () => {
    for (const [key, value] of Object.entries({ tenantId: "t2", actorId: "a2", learnerId: "l2", sessionId: "s2", stepId: "step2", planVersion: 2, contentVersion: "v2", surfaceId: "s2", servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" })) {
      expect(surfaceScopeKey({ ...binding, [key]: value })).not.toBe(surfaceScopeKey(binding));
    }
    const target = { servedSurfaceId: binding.servedSurfaceId, surfaceId: "surface", scoringMode: "process" };
    expect(bindScoringTarget(target)).toBeUndefined();
    expect(bindScoringTarget(target, { learnerId: "learner" })).toMatchObject({ servedSurfaceId: binding.servedSurfaceId, learnerId: "learner" });
  });
  it("allows actual serve pins without inventing lesson session/step/version fields", () => {
    const target = bindScoringTarget({ servedSurfaceId: binding.servedSurfaceId, surfaceId: "surface", scoringMode: "process" }, { learnerId: "learner", actorId: "actor", tenantId: "tenant" })!;
    const body = JSON.parse(makeSurfaceOperation(target, { answer: "raw" }, "op")!.body);
    expect(body.servedSurfaceId).toBe(binding.servedSurfaceId);
    expect(body.sessionId).toBeUndefined(); expect(body.segmentId).toBeUndefined();
    expect(parseSurfaceReceipt({ ...receipt, sessionId: null }, target)?.correct).toBeNull();
  });
  it("copies only permitted raw fields and never correctness, expected answers or rubric scores", () => {
    const artifact = stageResponseArtifact({ kind: "choice", choiceId: "c1", label: "expected", correct: true });
    expect(artifact).toEqual({ selectedChoiceId: "c1" });
    const op = makeSurfaceOperation(binding, artifact, "op-1")!;
    expect(JSON.parse(op.body)).toEqual(expect.objectContaining({ operationId: "op-1", servedSurfaceId: binding.servedSurfaceId, surface: { id: "surface", scoring: { mode: "process" } }, response: { surfaceId: "surface", selectedChoiceId: "c1" } }));
    expect(op.body).not.toMatch(/servedSurface"|actorId|surfaceRevision|contractVersion/);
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
    expect(parseSurfaceReceipt({ ...receipt, servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" }, binding)).toBeNull();
    const confirmed = { ...parsed, verdict: "confirmed" as const, correct: true };
    expect(receiptEvidence(confirmed)).toBe("participation");
    expect(receiptEvidence({ ...confirmed, receiptId: null })).toBe("ux_only");
    for (const state of ["supported", "independent", "insufficient"] as const) expect(receiptEvidence({ ...confirmed, supportEvidence: { state, ledgerVersion: 1 } })).toBe(state);
  });
  it("amends interpretation bound to original receipt; never sends replacement ink or a score", () => {
    const op = makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, " x + 2 ", "confirm-1")!;
    expect(op.path).toBe("/api/tutor/scoring-receipts/receipt-1/confirmation");
    expect(JSON.parse(op.body)).toEqual({ operationId: "confirm-1", interpretation: { text: "x + 2" } });
    expect(makeConfirmationOperation(binding, { ...parseSurfaceReceipt(receipt, binding)!, receiptId: null }, "x", "op")).toBeNull();
  });
});

describe("real submit/recovery and adult confirmation", () => {
  it.each([undefined, "LEARNER", "learner", "service", "unknown"])("does not construct adult amendments for role %s", (actorRole) => {
    expect(makeConfirmationOperation({ ...binding, actorRole }, parseSurfaceReceipt(receipt, binding)!, "x", "c")).toBeNull();
  });
  it.each(["rubric", "hybrid"] as const)("does not silently submit a zero-score text-only %s confirmation", (mode) => {
    expect(makeConfirmationOperation(binding, { ...parseSurfaceReceipt(receipt, binding)!, mode }, "x", "c")).toBeNull();
  });
  it("bounds text and never upgrades adult linked confirmations to independent evidence", () => {
    const original = parseSurfaceReceipt(receipt, binding)!;
    expect(makeConfirmationOperation(binding, original, "x".repeat(4001), "c")).toBeNull();
    expect(makeConfirmationOperation(binding, original, "   ", "c")).toBeNull();
    expect(receiptEvidence({ ...original, originalReceiptId: "old", verdict: "confirmed", correct: true, supportEvidence: { state: "independent", ledgerVersion: 1 } })).toBe("participation");
  });
  it.each([[403, "reviewer_required"], [409, "already_confirmed"], [409, "not_confirmable"], [422, "artifact_unavailable"]] as const)("preserves actual confirmation refusal %s %s", async (status, code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code }), { status })));
    expect(await sendSurfaceOperation(makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, "x", "c")!)).toEqual({ status: code });
  });
  it.each([{}, { originalReceiptId: "wrong" }, { originalReceiptId: "receipt-1", receiptId: "receipt-1" }, { originalReceiptId: "receipt-1", receiptId: null }, { originalReceiptId: "receipt-1", verdict: "needs_confirmation", correct: null }])("refuses wrong lineage/new-receipt semantics on confirmation and GET recovery %j", async (change) => {
    const wrong = { ...receipt, verdict: "confirmed", correct: true, operationId: "c", receiptId: "new-receipt", ...change };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(wrong))).mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "c", status: "confirmed", receipt: wrong }))));
    const op = makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, "x", "c")!;
    expect(await sendSurfaceOperation(op)).toEqual({ status: "unknown" }); expect(await sendSurfaceOperation(op, true)).toEqual({ status: "unknown" });
  });
  it("consumes the actual adult linked receipt and shared recovery shape", async () => {
    const linked = { ...receipt, receiptId: "new-receipt", originalReceiptId: "receipt-1", operationId: "c", verdict: "confirmed", correct: true };
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(linked))).mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "c", status: "confirmed", receipt: linked })));
    vi.stubGlobal("fetch", fetch);
    const op = makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, "x", "c")!;
    for (const recover of [false, true]) expect(await sendSurfaceOperation(op, recover)).toMatchObject({ status: "receipt", receipt: { originalReceiptId: "receipt-1", receiptId: "new-receipt" } });
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/tutor/api/tutor/scoring-receipts/receipt-1/confirmation");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { "Idempotency-Key": "c" }, body: JSON.stringify({ operationId: "c", interpretation: { text: "x" } }) });
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "GET" });
  });
  it.each([
    { servedSurfaceId: undefined }, { servedSurfaceId: null }, { servedSurfaceId: "not-a-uuid" },
    { servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" },
    { operationId: undefined }, { operationId: "other" }, { sessionId: "other" },
    { learnerId: "other" }, { surfaceId: "other" },
  ])("rejects missing or mismatched canonical echoes on direct submit AND recovery: %j", async (change) => {
    const wrong = { ...receipt, ...change };
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(wrong)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "op-1", status: "confirmed", receipt: wrong })));
    vi.stubGlobal("fetch", fetch);
    const op = makeSurfaceOperation(binding, { answer: "raw" }, "op-1")!;
    expect(await sendSurfaceOperation(op)).toEqual({ status: "unknown" });
    expect(await sendSurfaceOperation(op, true)).toEqual({ status: "unknown" });
  });
  it("rejects an unexpected session even when no lesson session was sent", async () => {
    const op = makeSurfaceOperation({ ...binding, sessionId: undefined }, { answer: "raw" }, "op-1")!;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(receipt))));
    expect(await sendSurfaceOperation(op)).toEqual({ status: "unknown" });
  });
  it("accepts the actual echoed POST and does not require invented outer recovery pin", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(receipt))));
    expect(await sendSurfaceOperation(makeSurfaceOperation(binding, { answer: "x" }, "op-1")!)).toMatchObject({ status: "receipt", receipt: { servedSurfaceId: binding.servedSurfaceId, operationId: "op-1" } });
  });
  it("makes exactly one write on network loss and recovers using GET with same operation", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("lost")).mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "op-1", status: "confirmed", receipt })));
    vi.stubGlobal("fetch", fetch);
    const op = makeSurfaceOperation(binding, { answer: "x" }, "op-1")!;
    expect(await sendSurfaceOperation(op)).toEqual({ status: "unknown" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/tutor/api/tutor/surface-submit");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", body: op.body, headers: { "Idempotency-Key": "op-1" } });
    expect(await sendSurfaceOperation(op, true)).toMatchObject({ status: "receipt", receipt: { receiptId: "receipt-1", correct: null } });
    expect(fetch.mock.calls[1][0]).toBe("/api/bff/tutor/api/tutor/surface-submissions/op-1?learnerId=learner");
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
  it("accepts confirmed correct:null receipts for participation and unreadable outcomes with null receiptId", async () => {
    const participation = {
      ...receipt,
      verdict: "confirmed" as const,
      correct: null,
      receiptId: null,
      outcome: "participation" as const,
      participation: "engaged" as const,
    };
    const unreadable = {
      ...receipt,
      verdict: "confirmed" as const,
      correct: null,
      receiptId: null,
      outcome: "unreadable" as const,
    };
    const bareConfirmedNull = { ...receipt, verdict: "confirmed" as const, correct: null, receiptId: null };

    const parsedParticipation = parseSurfaceReceipt(participation, binding);
    expect(parsedParticipation).not.toBeNull();
    expect(parsedParticipation?.outcome).toBe("participation");
    expect(parsedParticipation?.participation).toBe("engaged");
    expect(receiptEvidence(parsedParticipation!)).toBe("participation");

    const parsedUnreadable = parseSurfaceReceipt(unreadable, binding);
    expect(parsedUnreadable).not.toBeNull();
    expect(parsedUnreadable?.outcome).toBe("unreadable");
    expect(receiptEvidence(parsedUnreadable!)).toBe("ux_only");

    expect(parseSurfaceReceipt(bareConfirmedNull, binding)).toBeNull();

    const confirmedParticipation = {
      ...participation,
      operationId: "c",
      originalReceiptId: "receipt-1",
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(participation)))
      .mockResolvedValueOnce(new Response(JSON.stringify(confirmedParticipation)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ contractVersion: "surface-operation.v1", operationId: "c", status: "confirmed", receipt: confirmedParticipation })));
    vi.stubGlobal("fetch", fetchMock);

    const submitOp = makeSurfaceOperation(binding, { answer: "engaged" }, "op-1")!;
    expect(await sendSurfaceOperation(submitOp)).toMatchObject({
      status: "receipt",
      receipt: { correct: null, receiptId: null, outcome: "participation", participation: "engaged" },
    });

    const confirmOp = makeConfirmationOperation(binding, parseSurfaceReceipt(receipt, binding)!, "adult read", "c")!;
    expect(await sendSurfaceOperation(confirmOp)).toMatchObject({
      status: "receipt",
      receipt: { originalReceiptId: "receipt-1", correct: null, receiptId: null, outcome: "participation" },
    });
    expect(await sendSurfaceOperation(confirmOp, true)).toMatchObject({
      status: "receipt",
      receipt: { originalReceiptId: "receipt-1", correct: null, receiptId: null, outcome: "participation" },
    });
  });
});
