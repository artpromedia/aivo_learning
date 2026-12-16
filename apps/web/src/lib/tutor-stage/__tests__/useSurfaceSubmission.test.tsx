// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSurfaceSubmission, type SurfaceSubmission } from "../useSurfaceSubmission";
import { scoringTarget, type ServedSurface } from "../surfaceScoring";
import { SurfaceReceiptReview } from "@/components/learner/SurfaceReceiptReview";
import messages from "../../../../messages/en.json";
import { NextIntlClientProvider } from "next-intl";
import { createMemoryStore, type KeyValueStore } from "@/lib/offline/storage";
import { surfaceScopeKey } from "../surfaceScoring";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const binding: ServedSurface = { servedSurfaceId: "b886a0a0-0000-4000-8000-000000000001", tenantId: "tenant", actorId: "actor", actorRole: "PARENT", learnerId: "learner", sessionId: "session", stepId: "step", planVersion: 1, contentVersion: "pack@1:digest", surfaceId: "surface", scoringMode: "process" };
const receipt = { servedSurfaceId: binding.servedSurfaceId, operationId: "op-1", surfaceId: "surface", learnerId: "learner", sessionId: "session", tutorKey: "nova", receiptId: "receipt-1", correct: null, score: 0, feedback: "Confirm reading", misconceptions: [], mode: "process", verdict: "needs_confirmation" };
let root: Root;
let host: HTMLDivElement;
let review: SurfaceSubmission;
const fetchMock = vi.fn();
const reply = (raw: unknown, status = 200) => new Response(JSON.stringify(raw), { status });
function Harness({ served = binding, learner = served.learnerId, store }: { served?: ServedSurface; learner?: string; store?: KeyValueStore }) {
  review = useSurfaceSubmission(scoringTarget(served.servedSurfaceId, served.surfaceId, served.scoringMode), { learnerId: learner, actorId: served.actorId, actorRole: served.actorRole, tenantId: served.tenantId, sessionId: served.sessionId, stepId: served.stepId, planVersion: served.planVersion, contentVersion: served.contentVersion }, undefined, store);
  return <NextIntlClientProvider locale="en" messages={{ surfaceScoring: messages.surfaceScoring }} timeZone="UTC"><SurfaceReceiptReview review={review} /></NextIntlClientProvider>;
}
async function mount(served = binding, learner = served.learnerId, store?: KeyValueStore) { await act(async () => { root.render(<Harness served={served} learner={learner} store={store} />); }); }
beforeEach(() => {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

it("does not score an unbound activity or manufacture a surface ID", async () => {
  await mount({ ...binding, servedSurfaceId: "not-a-uuid" });
  await act(async () => { await review.submit({ answer: "raw answer" }); });
  expect(review.status).toBe("unavailable"); expect(fetchMock).not.toHaveBeenCalled();
  expect(host.textContent).toContain("not available"); expect(host.textContent).not.toContain("raw answer");
});
it("locks the exact operation after a lost POST; edits/double-click cannot mint another write", async () => {
  fetchMock.mockRejectedValueOnce(new Error("lost"));
  await mount();
  const ink = [{ points: [{ x: 1, y: 2 }] }];
  await act(async () => { await Promise.all([review.submit({ inkStrokes: ink, recognitionBand: "uncertain" }), review.submit({ answer: "different" })]); });
  expect(review.status).toBe("unknown"); expect(review.canRecover).toBe(true);
  ink[0].points[0].x = 100;
  await act(async () => { await review.submit({ answer: "edit" }); });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(review.artifact?.inkStrokes).toEqual([{ points: [{ x: 1, y: 2 }] }]);
  fetchMock.mockResolvedValueOnce(reply({ code: "operation_not_found", error: "operation not found" }, 404));
  await act(async () => { await review.recover(); });
  expect(review.status).toBe("unknown"); expect(fetchMock.mock.calls[1][1].method).toBe("GET");
  await act(async () => { await review.submit({ answer: "new attempt after 404" }); });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  fetchMock.mockResolvedValueOnce(reply({ contractVersion: "surface-operation.v1", operationId: body.operationId, status: "confirmed", receipt: { ...receipt, operationId: body.operationId } }));
  await act(async () => { await review.recover(); });
  expect(review.status).toBe("receipt"); expect(review.receipt?.correct).toBeNull();
  expect(host.textContent).toContain("participation, not a right or wrong answer");
});
it.each([
  ["actor", { actorId: "a2" }], ["tenant", { tenantId: "t2" }],
  ["learner", { learnerId: "l2" }], ["session", { sessionId: "s2" }],
  ["step", { stepId: "step2" }], ["plan", { planVersion: 2 }],
  ["content", { contentVersion: "v2" }], ["surface", { surfaceId: "surface2" }],
  ["serve", { servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" }],
])("ignores late old %s responses and clears prior artifacts", async (_name, change) => {
  let finish!: (value: Response) => void;
  fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await mount();
  let first!: Promise<void>;
  await act(async () => { first = review.submit({ answer: "private old answer" }); });
  const changed = { ...binding, ...(change as Partial<ServedSurface>) };
  await mount(changed);
  expect(review.status).toBe("idle"); expect(host.textContent).not.toContain("private old answer");
  await act(async () => { finish(reply(receipt)); await first; });
  expect(review.status).toBe("idle"); expect(review.receipt).toBeUndefined();
  expect(host.textContent).not.toContain("Confirm reading");
});
it("hydrates a prior operation after remount; metadata has no artifact/body/token and recovery never rekeys", async () => {
  fetchMock.mockRejectedValueOnce(new Error("lost"));
  await mount();
  await act(async () => { await review.submit({ answer: "private raw artifact" }); });
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  const marker = localStorage.getItem(localStorage.key(0)!)!;
  expect(marker).toContain(body.operationId); expect(marker).toContain(binding.servedSurfaceId);
  expect(marker).not.toMatch(/artifact|private raw|Authorization|response|body|feedback/);
  act(() => root.unmount()); root = createRoot(host);
  await mount();
  expect(review.status).toBe("unknown"); expect(review.artifact).toBeUndefined();
  await act(async () => { await review.submit({ answer: "must not send" }); });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockResolvedValueOnce(reply({ contractVersion: "surface-operation.v1", operationId: body.operationId, status: "confirmed", receipt: { ...receipt, operationId: body.operationId } }));
  await act(async () => { await review.recover(); });
  expect(review.status).toBe("receipt"); expect(fetchMock.mock.calls[1][1].method).toBe("GET");
  expect(review.canConfirm).toBe(false); expect(host.querySelector("textarea")).toBeNull(); expect(host.textContent).toContain("original work is not loaded");
});
it.each(["read_failure", "corrupt", "wrong_scope", "write_failure"])("blocks new POST on %s without losing or rekeying prior metadata", async (failure) => {
  const key = `aivo:surface-operation:${surfaceScopeKey(binding)}`;
  const marker = { version: 1, scopeKey: surfaceScopeKey(binding), id: "old-op" };
  const store = createMemoryStore(failure === "corrupt" ? { [key]: "not-json" } : failure === "wrong_scope" ? { [key]: JSON.stringify({ ...marker, scopeKey: "other-actor" }) } : {});
  if (failure === "read_failure") store.getItem = vi.fn().mockRejectedValue(new Error("storage unavailable"));
  if (failure === "write_failure") store.setItem = vi.fn().mockRejectedValue(new Error("storage full"));
  await mount(binding, binding.learnerId, store);
  await act(async () => { await review.submit({ answer: "retained" }); });
  expect(review.status).toBe("unknown"); expect(review.canRecover).toBe(true); expect(fetchMock).not.toHaveBeenCalled();
  await act(async () => { await review.submit({ answer: "different" }); });
  expect(fetchMock).not.toHaveBeenCalled();
  if (failure === "write_failure") expect(review.artifact?.answer).toBe("retained");
});
it("blocks POST before hydration and ignores late old-actor hydration", async () => {
  let finish!: (value: string | null) => void;
  const store = createMemoryStore();
  store.getItem = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; })).mockResolvedValue(null);
  await mount(binding, binding.learnerId, store);
  expect(review.status).toBe("pending");
  await act(async () => { await review.submit({ answer: "not yet hydrated" }); });
  expect(fetchMock).not.toHaveBeenCalled();
  await mount({ ...binding, actorId: "new-actor" }, binding.learnerId, store);
  await act(async () => { finish(JSON.stringify({ version: 1, scopeKey: surfaceScopeKey(binding), id: "old-op" })); });
  expect(review.status).toBe("idle"); expect(review.canRecover).toBe(false);
});
it("does not send after a late metadata write when the actor changes", async () => {
  let finish!: () => void;
  const store = createMemoryStore();
  store.setItem = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  await mount(binding, binding.learnerId, store);
  let submitted!: Promise<void>;
  await act(async () => { submitted = review.submit({ answer: "old-actor work" }); });
  await mount({ ...binding, actorId: "new-actor" }, binding.learnerId, store);
  await act(async () => { finish(); await submitted; });
  expect(fetchMock).not.toHaveBeenCalled(); expect(review.status).toBe("idle");
});
it("retains original work through rolling-worker confirmation 501; only GET recovery is offered", async () => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, operationId: JSON.parse(init.body).operationId }))).mockResolvedValueOnce(reply({ error: "not implemented" }, 501));
  await mount();
  await act(async () => { await review.submit({ inkStrokes: [{ points: [1, 2] }], answer: "uncertain original" }); });
  expect(review.canConfirm).toBe(true);
  expect(host.querySelector("textarea")).not.toBeNull();
  await act(async () => { await review.confirm("corrected interpretation"); });
  expect(review.status).toBe("unavailable"); expect(review.canRecover).toBe(true); expect(review.canConfirm).toBe(false);
  expect(review.artifact?.answer).toBe("uncertain original");
  expect(host.textContent).toContain("not available");
  const confirmation = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(confirmation.originalReceiptId).toBeUndefined(); expect(confirmation.servedSurfaceId).toBeUndefined(); expect(confirmation.contractVersion).toBeUndefined();
  expect(confirmation.interpretation.text).toBe("corrected interpretation");
  expect(confirmation.inkStrokes).toBeUndefined();
  await act(async () => { await review.confirm("another reading"); });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it.each([undefined, "LEARNER", "service"])("hides amendment controls for %s and does not let direct calls bypass the policy", async (actorRole) => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, operationId: JSON.parse(init.body).operationId })));
  await mount({ ...binding, actorRole });
  await act(async () => { await review.submit({ answer: "original" }); });
  expect(review.canConfirm).toBe(false); expect(host.querySelector("textarea")).toBeNull(); expect(host.textContent).toContain("authorized adult");
  await act(async () => { await review.confirm("must not send"); }); expect(fetchMock).toHaveBeenCalledTimes(1);
});
it.each(["rubric", "hybrid"])("shows adult %s review gap rather than silently sending zero scores", async (mode) => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, mode, operationId: JSON.parse(init.body).operationId })));
  await mount(); await act(async () => { await review.submit({ answer: "original" }); });
  expect(review.canConfirm).toBe(false); expect(host.querySelector("textarea")).toBeNull(); expect(host.textContent).toContain("no zero score");
  await act(async () => { await review.confirm("must not send"); }); expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("recovers a lost adult confirmation after restart with exact lineage and participation-only result", async () => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, operationId: JSON.parse(init.body).operationId }))).mockRejectedValueOnce(new Error("lost"));
  await mount(); await act(async () => { await review.submit({ answer: "immutable original" }); await review.confirm("adult reading"); });
  expect(review.status).toBe("unknown");
  const opId = JSON.parse(fetchMock.mock.calls[1][1].body).operationId;
  act(() => root.unmount()); root = createRoot(host); await mount();
  expect(review.status).toBe("unknown"); expect(review.canConfirm).toBe(false);
  fetchMock.mockResolvedValueOnce(reply({ contractVersion: "surface-operation.v1", operationId: opId, status: "confirmed", receipt: { ...receipt, originalReceiptId: "receipt-1", receiptId: "confirmation-1", operationId: opId, verdict: "confirmed", correct: true, supportEvidence: { state: "independent", ledgerVersion: 1 } } }));
  await act(async () => { await review.recover(); });
  expect(review.receipt?.receiptId).toBe("confirmation-1"); expect(review.status).toBe("receipt"); expect(host.textContent).toContain("participation, not independent mastery");
  expect(fetchMock.mock.calls[2][1].method).toBe("GET"); expect(review.artifact).toBeUndefined();
});
it.each([[409, "profile_authority_withdrawn", "profile_withdrawn", false], [503, "profile_temporarily_unavailable", "profile_outage", true]])("keeps profile denial/outage separate with work preserved", async (httpStatus, code, status, canRecover) => {
  fetchMock.mockResolvedValueOnce(reply({ error: code, code, workPreserved: true }, httpStatus));
  await mount(); await act(async () => { await review.submit({ answer: "retained" }); });
  expect(review.status).toBe(status); expect(review.canRecover).toBe(canRecover); expect(review.artifact?.answer).toBe("retained");
  expect(host.textContent).toContain("preserved");
});
it("R5: clears stored operation marker on acknowledged unreadable outcome and retries with a new operationId", async () => {
  const storageKey = `aivo:surface-operation:${surfaceScopeKey(binding)}`;
  fetchMock
    .mockImplementationOnce((_url, init) => Promise.resolve(reply({
      ...receipt,
      mode: "exact",
      receiptId: null,
      correct: null,
      verdict: "confirmed",
      outcome: "unreadable",
      feedback: "That math expression could not be read. Check it and try again.",
      operationId: JSON.parse(init.body).operationId,
    })))
    .mockImplementationOnce((_url, init) => Promise.resolve(reply({
      ...receipt,
      mode: "exact",
      receiptId: "receipt-2",
      correct: true,
      score: 1,
      verdict: "confirmed",
      outcome: "scored",
      feedback: "Correct!",
      operationId: JSON.parse(init.body).operationId,
    })));
  await mount({ ...binding, scoringMode: "exact" });
  await act(async () => { await review.submit({ answer: "1//2" }); });
  expect(review.status).toBe("receipt");
  expect(review.receipt?.outcome).toBe("unreadable");
  expect(review.receipt?.receiptId).toBeNull();
  const firstOpId = JSON.parse(fetchMock.mock.calls[0][1].body).operationId;
  expect(localStorage.getItem(storageKey)).toBeNull();

  await act(async () => { await review.submit({ answer: "1/2" }); });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const secondOpId = JSON.parse(fetchMock.mock.calls[1][1].body).operationId;
  expect(secondOpId).not.toBe(firstOpId);
  expect(review.status).toBe("receipt");
  expect(review.receipt?.receiptId).toBe("receipt-2");
  expect(review.receipt?.correct).toBe(true);
});
it("R5: clears stored operation marker when GET recovery confirms an unreadable outcome", async () => {
  const exactBinding: ServedSurface = { ...binding, scoringMode: "exact" };
  const storageKey = `aivo:surface-operation:${surfaceScopeKey(exactBinding)}`;
  fetchMock.mockRejectedValueOnce(new Error("lost"));
  await mount(exactBinding);
  await act(async () => { await review.submit({ answer: "1//2" }); });
  const firstOpId = JSON.parse(fetchMock.mock.calls[0][1].body).operationId;
  expect(localStorage.getItem(storageKey)).toContain(firstOpId);

  fetchMock
    .mockResolvedValueOnce(reply({
      contractVersion: "surface-operation.v1",
      operationId: firstOpId,
      status: "confirmed",
      receipt: {
        ...receipt,
        mode: "exact",
        receiptId: null,
        correct: null,
        verdict: "confirmed",
        outcome: "unreadable",
        operationId: firstOpId,
      },
    }))
    .mockImplementationOnce((_url, init) => Promise.resolve(reply({
      ...receipt,
      mode: "exact",
      receiptId: "receipt-3",
      correct: true,
      score: 1,
      verdict: "confirmed",
      outcome: "scored",
      operationId: JSON.parse(init.body).operationId,
    })));
  await act(async () => { await review.recover(); });
  expect(review.receipt?.outcome).toBe("unreadable");
  expect(review.receipt?.receiptId).toBeNull();
  expect(localStorage.getItem(storageKey)).toBeNull();

  await act(async () => { await review.submit({ answer: "1/2" }); });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  const secondOpId = JSON.parse(fetchMock.mock.calls[2][1].body).operationId;
  expect(secondOpId).not.toBe(firstOpId);
  expect(review.receipt?.receiptId).toBe("receipt-3");
});
