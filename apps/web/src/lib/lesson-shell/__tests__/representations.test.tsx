// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseRepresentationOffers, parseRepresentationReceipt } from "@/lib/api/lesson-representations";
import { matchesRepresentation, replaceCurrentStep, useRepresentations, type RepresentationScope } from "../representations";
import type { ClientLesson, ClientStep } from "@aivo/lesson-shell";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { sceneSpecSchema } from "@aivo/content-pack/scene-spec";

const api = vi.hoisted(() => ({ readRepresentationOffers: vi.fn(), requestRepresentationReceipt: vi.fn(), readRepresentationReceipt: vi.fn(), applyRepresentationReceipt: vi.fn() }));
vi.mock("@/lib/api/lesson-representations", async (importOriginal) => ({ ...(await importOriginal()), ...api }));
const ok = (data: unknown) => ({ status: "success" as const, data });
const error = (code: string) => ({ status: "error" as const, error: { code, message: code } });
const step = { id: "step", stage: "learn" as const, kind: "teach" as const, prompt: "Before", objectiveRole: "target" as const };
const scope: RepresentationScope = { learnerId: "learner", sessionId: "session", step, stepIndex: 1, planVersion: 3, contentVersion: "content" };
const binding = { stepId: "step", stepIndex: 1, objectiveRole: "target", objectiveDigest: "digest" };
const offers = { contractVersion: "representation.v1", sessionId: "session", stepId: "step", planVersion: 3, contentVersion: "content", stepBinding: binding, profile: { status: "current", asOf: null }, offers: [{ kind: "plain_example", available: true }, { kind: "future", available: true }], responseMethods: [{ method: "tap", compatible: true }, { method: "future", compatible: true }], current: { representationId: null, revisionId: null, kind: null } };
const request = { requestId: "request-1", stepId: "step", planVersion: 3, contentVersion: "content", kind: "plain_example" as const };
const visual = { type: "scene", emoji: "🌳", caption: "A tree" };
const receipt = { contractVersion: "representation.v1", requestId: "request-1", sessionId: "session", stepId: "step", kind: "plain_example", basePlanVersion: 3, contentVersion: "content", status: "delivered", delivery: { revisionId: "revision", representationId: "representation", planVersion: 4, objectiveId: "objective", stepIndex: 1, stepBinding: binding, replacementStep: { ...step, prompt: "After", visual }, media: { visual: { kind: "diagram", altDescription: "A diagram" }, narration: { text: "Explanation" }, responseActivity: { stepKind: "teach", responseMethods: ["tap", "future"] } } } };
const ack = { status: "applied", requestId: "request-1", revisionId: "revision", planVersion: 4 };
const scene = projectSceneForClient(sceneSpecSchema.parse({ sceneId: "scene", tutor: "nova", band: "k5", theme: "ocean", skill: "counting", primitive: "ink", prompt: "Count", answer: { kind: "count", target: 3 } }));
const sceneReceipt = { ...receipt, delivery: { ...receipt.delivery, replacementStep: { ...step, kind: "ink", scene, visual } } };

beforeEach(() => { vi.clearAllMocks(); api.readRepresentationOffers.mockResolvedValue(ok(offers)); api.requestRepresentationReceipt.mockResolvedValue(ok(receipt)); api.readRepresentationReceipt.mockResolvedValue(ok(receipt)); api.applyRepresentationReceipt.mockResolvedValue(ok(ack)); });

describe("representation contract", () => {
  it("projects a matching applied receipt into an active stage instead of replacing its step", async () => {
    const replace = vi.fn(() => true);
    const project = vi.fn(() => true);
    const hook = renderHook(() => useRepresentations(scope, replace, () => "request-1", project));
    await waitFor(() => expect(hook.result.current.representations.offers).toBeTruthy());
    await act(async () => { await hook.result.current.requestRepresentation("plain_example"); });
    expect(project).toHaveBeenCalledWith(expect.objectContaining({ revisionId: "revision" }), request, scope);
    expect(replace).not.toHaveBeenCalled();
    expect(api.applyRepresentationReceipt).toHaveBeenCalled();
  });
  it("retains only scope-matching pending recovery bodies", () => {
    const pending = { requestId: request.requestId, status: "pending", body: request };
    expect(parseRepresentationOffers({ ...offers, pending })?.pending).toEqual(pending);
    for (const changed of [{ requestId: "another" }, { stepId: "another" }, { planVersion: 1 }, { contentVersion: "another" }]) {
      expect(parseRepresentationOffers({ ...offers, pending: { ...pending, body: { ...request, ...changed } } })).toBeNull();
    }
  });
  it("keeps unthemed examples and simplified words as distinct kinds", () => {
    const parsed = parseRepresentationOffers({ ...offers, offers: [{ kind: "plain_example", available: true }, { kind: "simplify_words", available: true }] });
    expect(parsed?.offers.map((item) => item.kind)).toEqual(["plain_example", "simplify_words"]);
    expect(parseRepresentationReceipt({ ...receipt, kind: "simplify_words" })?.kind).toBe("simplify_words");
    expect(parseRepresentationReceipt({ ...receipt, status: "failed", delivery: undefined, failure: { code: "media_failed", retryable: true, alternatives: ["plain_example", "simplify_words"] } })?.failure?.alternatives).toEqual(["plain_example", "simplify_words"]);
  });
  it("drops unknown offers and methods but rejects malformed required data", () => {
    const parsed = parseRepresentationOffers(offers)!;
    expect(parsed.offers.map((o) => o.kind)).toEqual(["plain_example"]);
    expect(parsed.responseMethods.map((o) => o.method)).toEqual(["tap"]);
    expect(parseRepresentationOffers({ ...offers, profile: null })).toBeNull();
    expect(parseRepresentationReceipt(receipt)?.delivery?.media.responseActivity.responseMethods).toEqual(["tap"]);
  });
  it.each(["altDescription", "narration"])("treats missing %s as recoverable media failure", (missing) => {
    const media = missing === "altDescription" ? { ...receipt.delivery.media, visual: { kind: "diagram" } } : { ...receipt.delivery.media, narration: { text: "" } };
    expect(parseRepresentationReceipt({ ...receipt, delivery: { ...receipt.delivery, media } })).toMatchObject({ status: "failed", failure: { code: "media_failed", retryable: true, alternatives: [] } });
  });
  it.each(["diagram", "scene"])("requires a replacement step visual for %s", (kind) => {
    const candidate = { ...receipt, delivery: { ...receipt.delivery, media: { ...receipt.delivery.media, visual: { kind, altDescription: "A graphic" } } } };
    expect(parseRepresentationReceipt(candidate)?.status).toBe("delivered");
    expect(parseRepresentationReceipt({ ...candidate, delivery: { ...candidate.delivery, replacementStep: step } })).toMatchObject({ status: "failed", failure: { code: "media_failed", retryable: true } });
  });
  it("matches every scope and binding field and replaces only the current step", () => {
    const parsed = parseRepresentationReceipt(receipt)!; const available = parseRepresentationOffers(offers)!;
    expect(matchesRepresentation(parsed, request, scope, available)).toBe(true);
    for (const changed of [{ sessionId: "other" }, { stepId: "other" }, { basePlanVersion: 2 }, { contentVersion: "other" }, { requestId: "other" }, { kind: "break" as const }]) expect(matchesRepresentation({ ...parsed, ...changed }, request, scope, available)).toBe(false);
    for (const changed of [{ objectiveDigest: "other" }, { stepId: "other" }, { stepIndex: 2 }, { objectiveRole: "prerequisite_bridge" as const }]) expect(matchesRepresentation({ ...parsed, delivery: { ...parsed.delivery!, stepBinding: { ...parsed.delivery!.stepBinding, ...changed } } }, request, scope, available)).toBe(false);
    const lesson = { steps: [{ ...step, id: "before" }, step, { ...step, id: "after" }] } as ClientLesson;
    expect(replaceCurrentStep(lesson, 1, parsed.delivery!.replacementStep).steps.map((s) => s.id)).toEqual(["before", "step", "after"]);
    expect(replaceCurrentStep(lesson, 1, parsed.delivery!.replacementStep).steps[1].prompt).toBe("After");
  });
  it("rejects projected-step answer keys and server-held copy", () => {
    const replacements = [
      { ...step, answer: [1] }, { ...step, masteryDelta: 2 }, { ...step, hints: ["answer"] },
      { ...step, choices: [{ t: "A", correct: true }] }, { ...step, subjects: [{ t: "A", correct: false }] },
      { ...step, scene: { ...scene, answer: { kind: "count", target: 3 } } },
      { ...step, scene: { ...scene, win: "answer" } },
      { ...step, scene: { ...scene, bandActivity: { kind: "coordplot", given: [[0, 0], [1, 0], [1, 1]], missing: [0, 1] } } },
    ];
    for (const replacementStep of replacements) expect(parseRepresentationReceipt({ ...receipt, delivery: { ...receipt.delivery, replacementStep } })).toMatchObject({ status: "failed", failure: { code: "media_failed", retryable: true } });
  });
});

describe("representation session state", () => {
  it("restores delivered work from offers without issuing a new request", async () => {
    api.readRepresentationOffers.mockResolvedValue(ok({ ...offers, pending: { requestId: request.requestId, status: "delivered", body: request } }));
    const replace = vi.fn(() => true);
    const makeId = vi.fn(() => "new-key");
    const { result } = renderHook(() => useRepresentations(scope, replace, makeId));
    await waitFor(() => expect(result.current.representations.status).toBe("uncertain"));
    await act(async () => { await result.current.requestRepresentation("plain_example"); });
    expect(api.requestRepresentationReceipt).not.toHaveBeenCalled();
    await act(async () => { await result.current.retryRepresentation(); });
    expect(api.readRepresentationReceipt).toHaveBeenCalledWith("session", "request-1");
    expect(api.requestRepresentationReceipt).not.toHaveBeenCalled();
    expect(makeId).not.toHaveBeenCalled();
    expect(result.current.representations.status).toBe("applied");
  });
  it("resumes a recovered pending receipt with exactly the server-retained body", async () => {
    api.readRepresentationOffers.mockResolvedValue(ok({ ...offers, pending: { requestId: request.requestId, status: "pending", body: request } }));
    api.readRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, status: "pending", delivery: undefined }));
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "new-key"));
    await waitFor(() => expect(result.current.representations.status).toBe("uncertain"));
    await act(async () => { await result.current.retryRepresentation(); });
    expect(api.requestRepresentationReceipt).toHaveBeenCalledOnce();
    expect(api.requestRepresentationReceipt).toHaveBeenCalledWith("session", request);
    expect(result.current.representations.status).toBe("applied");
  });
  it("never requests a reserved or unoffered kind", async () => {
    api.readRepresentationOffers.mockResolvedValue(ok({ ...offers, offers: [...offers.offers, { kind: "simplify_words", available: true }] }));
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => { await result.current.requestRepresentation("simplify_words"); await result.current.requestRepresentation("break"); });
    expect(api.requestRepresentationReceipt).not.toHaveBeenCalled();
  });
  it("requires the independently served content version", async () => {
    const { result } = renderHook(() => useRepresentations({ ...scope, contentVersion: null }, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("unavailable"));
    expect(api.readRepresentationOffers).not.toHaveBeenCalled();
  });
  it("maps engine bridge to prerequisite_bridge only for the binding", async () => {
    const bridgeStep = { ...step, objectiveRole: "bridge" as const };
    const bridgeBinding = { ...binding, objectiveRole: "prerequisite_bridge" };
    const bridgeOffers = { ...offers, stepBinding: bridgeBinding };
    const bridgeReceipt = { ...receipt, delivery: { ...receipt.delivery, stepBinding: bridgeBinding, replacementStep: { ...bridgeStep, visual } } };
    expect(parseRepresentationOffers({ ...offers, stepBinding: { ...binding, objectiveRole: "bridge" } })).toBeNull();
    api.readRepresentationOffers.mockResolvedValue(ok(bridgeOffers));
    api.requestRepresentationReceipt.mockResolvedValue(ok(bridgeReceipt));
    const replace = vi.fn(() => true);
    const { result } = renderHook(() => useRepresentations({ ...scope, step: bridgeStep }, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => { await result.current.requestRepresentation("plain_example"); });
    expect(result.current.representations.status).toBe("applied");
    expect(replace).toHaveBeenCalledOnce();
  });
  it.each(["offers", "request", "poll", "ack"] as const)("handles governed-profile refusals on %s", async (phase) => {
    for (const [code, expected] of [["profile_authority_withdrawn", "profile_withdrawn"], ["profile_temporarily_unavailable", "profile_unavailable"]] as const) {
      vi.clearAllMocks();
      api.readRepresentationOffers.mockReset().mockResolvedValue(ok(offers));
      api.requestRepresentationReceipt.mockReset().mockResolvedValue(ok(receipt));
      api.readRepresentationReceipt.mockReset().mockResolvedValue(ok(receipt));
      api.applyRepresentationReceipt.mockReset().mockResolvedValue(ok(ack));
      const refusal = { status: "error", error: { code: "SVC_ERROR", message: code, details: { code, httpStatus: code === "profile_authority_withdrawn" ? 409 : 503 } } };
      if (phase === "offers") api.readRepresentationOffers.mockResolvedValueOnce(refusal);
      if (phase === "request") api.requestRepresentationReceipt.mockResolvedValueOnce(refusal);
      if (phase === "poll") { api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, status: "pending", delivery: undefined, pollAfterMs: 250 })); api.readRepresentationReceipt.mockResolvedValueOnce(refusal); }
      if (phase === "ack") api.applyRepresentationReceipt.mockResolvedValueOnce(refusal);
      const replace = vi.fn(() => true);
      const { result, unmount } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
      if (phase !== "offers") {
        await waitFor(() => expect(result.current.representations.status).toBe("idle"));
        await act(async () => { await result.current.requestRepresentation("plain_example"); });
      }
      await waitFor(() => expect(result.current.representations.status).toBe(expected));
      expect(result.current.representations.offers).toBeNull();
      expect(replace).not.toHaveBeenCalled();
      if (expected === "profile_unavailable") {
        await act(async () => { await result.current.retryRepresentation(); });
        await waitFor(() => expect(result.current.representations.status).toBe(phase === "offers" ? "idle" : "applied"));
        if (phase === "ack") expect(api.applyRepresentationReceipt.mock.calls[1]).toEqual(api.applyRepresentationReceipt.mock.calls[0]);
        if (phase === "request" || phase === "poll") expect(api.readRepresentationReceipt).toHaveBeenLastCalledWith("session", "request-1");
      }
      unmount();
    }
  });
  it("keeps confirmed media across plan refresh, but not a new step", async () => {
    const replace = vi.fn(() => true);
    const { result, rerender } = renderHook(({ current }) => useRepresentations(current, replace, () => "request-1"), { initialProps: { current: scope } });
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.applied?.delivery.revisionId).toBe("revision");
    api.readRepresentationOffers.mockResolvedValue(ok({ ...offers, planVersion: 4 }));
    rerender({ current: { ...scope, planVersion: 4, step: { ...step, prompt: "After" } } });
    await waitFor(() => expect(result.current.representations.offers?.planVersion).toBe(4));
    expect(result.current.representations.applied?.kind).toBe("plain_example");
    rerender({ current: { ...scope, step: { ...step, id: "other" }, stepIndex: 2 } });
    expect(result.current.representations.applied).toBeUndefined();
  });
  it("stays pending until delivery and does not apply until the ack", async () => {
    let resolveAck!: (value: unknown) => void;
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, status: "pending", delivery: undefined, pollAfterMs: 250 }));
    api.applyRepresentationReceipt.mockReturnValueOnce(new Promise((resolve) => { resolveAck = resolve; }));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    act(() => { void result.current.requestRepresentation("plain_example"); });
    await waitFor(() => expect(result.current.representations.status).toBe("pending"));
    await waitFor(() => expect(result.current.representations.status).toBe("applying"));
    expect(replace).not.toHaveBeenCalled();
    await act(async () => { resolveAck(ok(ack)); });
    expect(result.current.representations.status).toBe("applied"); expect(replace).toHaveBeenCalledOnce();
  });
  it("recovers uncertain POST using the same receipt key without reposting", async () => {
    api.requestRepresentationReceipt.mockResolvedValueOnce(error("NETWORK"));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("uncertain");
    await act(async () => result.current.retryRepresentation());
    expect(api.readRepresentationReceipt).toHaveBeenCalledWith("session", "request-1");
    expect(api.requestRepresentationReceipt).toHaveBeenCalledTimes(1);
    expect(api.requestRepresentationReceipt).toHaveBeenCalledWith("session", request);
    expect(result.current.representations.status).toBe("applied");
  });
  it("reposts the exact body after a missing recovery receipt", async () => {
    api.requestRepresentationReceipt.mockResolvedValueOnce(error("NETWORK")); api.readRepresentationReceipt.mockResolvedValueOnce(error("SVC_404"));
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example")); await act(async () => result.current.retryRepresentation());
    expect(api.requestRepresentationReceipt.mock.calls).toEqual([["session", request], ["session", request]]);
  });
  it("ignores old-step and sibling deliveries", async () => {
    let resolvePost!: (value: unknown) => void;
    api.requestRepresentationReceipt.mockReturnValueOnce(new Promise((resolve) => { resolvePost = resolve; }));
    const replace = vi.fn(() => true); const { result, rerender } = renderHook(({ current }) => useRepresentations(current, replace, () => "request-1"), { initialProps: { current: scope } });
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    act(() => { void result.current.requestRepresentation("plain_example"); });
    rerender({ current: { ...scope, step: { ...step, id: "other" }, stepIndex: 2 } });
    await act(async () => { resolvePost(ok(receipt)); }); expect(replace).not.toHaveBeenCalled(); expect(api.applyRepresentationReceipt).not.toHaveBeenCalled();
  });
  const scopeChanges: [string, RepresentationScope][] = [
    ["learner", { ...scope, learnerId: "sibling" }],
    ["session", { ...scope, sessionId: "other-session" }],
    ["step", { ...scope, step: { ...step, id: "other-step" } }],
    ["planVersion", { ...scope, planVersion: 4 }],
    ["contentVersion", { ...scope, contentVersion: "other-content" }],
  ];
  it.each(scopeChanges.flatMap(([field, current]) => (["request", "poll", "ack"] as const).map((phase) => ({ field, current, phase }))))(
    "ignores a late $phase response after $field changes",
    async ({ current, phase }) => {
      let resolveLate!: (value: unknown) => void;
      const late = new Promise((resolve) => { resolveLate = resolve; });
      if (phase === "request") api.requestRepresentationReceipt.mockReturnValueOnce(late);
      if (phase === "poll") {
        api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, status: "pending", delivery: undefined, pollAfterMs: 250 }));
        api.readRepresentationReceipt.mockReturnValueOnce(late);
      }
      if (phase === "ack") api.applyRepresentationReceipt.mockReturnValueOnce(late);
      const nextOffers = { ...offers, sessionId: current.sessionId, stepId: current.step.id, planVersion: current.planVersion, contentVersion: current.contentVersion, stepBinding: { ...binding, stepId: current.step.id } };
      api.readRepresentationOffers.mockResolvedValueOnce(ok(offers)).mockResolvedValueOnce(ok(nextOffers));
      const replace = vi.fn(() => true);
      const { result, rerender } = renderHook(({ current }) => useRepresentations(current, replace, () => "request-1"), { initialProps: { current: scope } });
      await waitFor(() => expect(result.current.representations.status).toBe("idle"));
      let operation!: Promise<void>;
      act(() => { operation = result.current.requestRepresentation("plain_example"); });
      const target = phase === "request" ? api.requestRepresentationReceipt : phase === "poll" ? api.readRepresentationReceipt : api.applyRepresentationReceipt;
      await waitFor(() => expect(target).toHaveBeenCalledTimes(1));
      rerender({ current });
      await waitFor(() => expect(result.current.representations.offers?.contentVersion).toBe(current.contentVersion));
      await waitFor(() => expect(result.current.representations.status).toBe("idle"));
      const before = result.current.representations;
      await act(async () => { resolveLate(ok(phase === "ack" ? ack : receipt)); await operation; });
      expect(result.current.representations).toEqual(before);
      expect(replace).not.toHaveBeenCalled();
      if (phase !== "ack") expect(api.applyRepresentationReceipt).not.toHaveBeenCalled();
    },
  );
  it("ignores sibling receipts and objective mismatch without applying", async () => {
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, requestId: "sibling" }));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(replace).not.toHaveBeenCalled(); expect(api.applyRepresentationReceipt).not.toHaveBeenCalled();
  });
  it.each(["stale_step", "plan_version_conflict", "mismatch"])("drops old offers immediately and re-reads on %s", async (cause) => {
    let resolveOffers!: (value: unknown) => void;
    api.readRepresentationOffers.mockResolvedValueOnce(ok(offers)).mockReturnValueOnce(new Promise((resolve) => { resolveOffers = resolve; }));
    api.requestRepresentationReceipt.mockResolvedValueOnce(cause === "mismatch" ? ok({ ...receipt, stepId: "other" }) : { status: "error", error: { code: "CONFLICT", message: "conflict", details: { httpStatus: 409, code: cause } } });
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations).toMatchObject({ status: "stale", offers: null });
    expect(api.readRepresentationOffers).toHaveBeenLastCalledWith("session", "step", 3);
    await act(async () => resolveOffers(ok({ ...offers, offers: [{ kind: "show_me", available: true }] })));
    expect(result.current.representations.offers?.offers.map((offer) => offer.kind)).toEqual(["show_me"]);
  });
  it("keeps stale offers empty if the refresh fails", async () => {
    api.readRepresentationOffers.mockResolvedValueOnce(ok(offers)).mockResolvedValueOnce(error("NETWORK"));
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, stepId: "other" }));
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations).toMatchObject({ status: "stale", offers: null });
  });
  it("re-reads when an offers response belongs to another step", async () => {
    let resolveOffers!: (value: unknown) => void;
    api.readRepresentationOffers.mockResolvedValueOnce(ok({ ...offers, stepId: "other" })).mockReturnValueOnce(new Promise((resolve) => { resolveOffers = resolve; }));
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("stale"));
    expect(result.current.representations.offers).toBeNull();
    await act(async () => resolveOffers(ok(offers)));
    expect(result.current.representations.offers?.stepId).toBe("step");
  });
  it("reports media failure with available alternatives", async () => {
    api.readRepresentationOffers.mockResolvedValueOnce(ok({ ...offers, offers: [...offers.offers, { kind: "show_me", available: true }] }));
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, delivery: { ...receipt.delivery, media: { ...receipt.delivery.media, narration: { text: "" } } } }));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations).toMatchObject({ status: "failed", failure: { code: "media_failed", retryable: true, alternatives: ["show_me"] } });
    expect(replace).not.toHaveBeenCalled();
  });
  it("starts a fresh attempt after a definitive retryable failure", async () => {
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...receipt, status: "failed", delivery: undefined, failure: { code: "generation_timeout", retryable: true, alternatives: [] } })).mockResolvedValueOnce(ok({ ...receipt, requestId: "request-2" }));
    api.applyRepresentationReceipt.mockResolvedValueOnce(ok({ ...ack, requestId: "request-2" }));
    const makeId = vi.fn().mockReturnValueOnce("request-1").mockReturnValueOnce("request-2");
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), makeId));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("failed");
    await act(async () => result.current.retryRepresentation());
    expect(api.requestRepresentationReceipt.mock.calls).toEqual([["session", request], ["session", { ...request, requestId: "request-2" }]]);
    expect(api.readRepresentationReceipt).not.toHaveBeenCalled();
    expect(result.current.representations.status).toBe("applied");
  });
  it("retries the exact acknowledgment without showing unconfirmed content", async () => {
    api.applyRepresentationReceipt.mockResolvedValueOnce(error("NETWORK"));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("apply_uncertain"); expect(replace).not.toHaveBeenCalled();
    await act(async () => result.current.retryRepresentation());
    expect(api.applyRepresentationReceipt.mock.calls).toEqual([["session", "request-1", { revisionId: "revision", planVersion: 4 }], ["session", "request-1", { revisionId: "revision", planVersion: 4 }]]);
    expect(api.readRepresentationReceipt).not.toHaveBeenCalled();
    expect(result.current.representations.status).toBe("applied"); expect(replace).toHaveBeenCalledOnce();
  });
  it("applies a valid projected scene and refuses a leaked answer", async () => {
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok(sceneReceipt));
    let lesson = { steps: [{ ...step, id: "before" }, step, { ...step, id: "after" }] } as ClientLesson;
    const replace = vi.fn((replacement: ClientStep) => { lesson = replaceCurrentStep(lesson, 1, replacement); return true; });
    const { result, unmount } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("applied");
    expect(replace).toHaveBeenCalledWith(expect.objectContaining({ scene }), 4, expect.anything());
    expect(lesson.steps.map((s) => s.id)).toEqual(["before", "step", "after"]);
    expect(lesson.steps[1].scene).toEqual(scene);
    unmount(); replace.mockClear(); api.applyRepresentationReceipt.mockClear();
    api.requestRepresentationReceipt.mockResolvedValueOnce(ok({ ...sceneReceipt, requestId: "request-2", delivery: { ...sceneReceipt.delivery, replacementStep: { ...sceneReceipt.delivery.replacementStep, scene: { ...scene, answer: { kind: "count", target: 3 } } } } }));
    const second = renderHook(() => useRepresentations(scope, replace, () => "request-2"));
    await waitFor(() => expect(second.result.current.representations.status).toBe("idle"));
    await act(async () => second.result.current.requestRepresentation("plain_example"));
    expect(second.result.current.representations.status).toBe("failed");
    expect(replace).not.toHaveBeenCalled(); expect(api.applyRepresentationReceipt).not.toHaveBeenCalled();
  });
  it("does not claim applied if the in-memory splice is refused", async () => {
    const replace = vi.fn(() => false); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("stale");
  });
  it("does not splice on a mismatched acknowledgment", async () => {
    api.applyRepresentationReceipt.mockResolvedValueOnce(ok({ ...ack, revisionId: "other" }));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("apply_uncertain"); expect(replace).not.toHaveBeenCalled();
  });
  it("retries the same acknowledgement after an authorization failure", async () => {
    api.applyRepresentationReceipt.mockResolvedValueOnce({ status: "error", error: { code: "DENIED", message: "denied", details: { httpStatus: 401 } } }).mockResolvedValueOnce(ok(ack));
    const replace = vi.fn(() => true); const { result } = renderHook(() => useRepresentations(scope, replace, () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe("idle"));
    await act(async () => result.current.requestRepresentation("plain_example"));
    expect(result.current.representations.status).toBe("unauthorized"); expect(replace).not.toHaveBeenCalled();
    await act(async () => result.current.retryRepresentation());
    expect(api.applyRepresentationReceipt.mock.calls[1]).toEqual(api.applyRepresentationReceipt.mock.calls[0]);
    expect(result.current.representations.status).toBe("applied");
  });
  it.each([["SVC_404", "unavailable"], ["SVC_501", "unavailable"], ["SVC_401", "unauthorized"], ["SVC_403", "unauthorized"]])("classifies %s as %s", async (code, status) => {
    api.readRepresentationOffers.mockResolvedValueOnce(error(code));
    const { result } = renderHook(() => useRepresentations(scope, vi.fn(() => true), () => "request-1"));
    await waitFor(() => expect(result.current.representations.status).toBe(status));
  });
});
