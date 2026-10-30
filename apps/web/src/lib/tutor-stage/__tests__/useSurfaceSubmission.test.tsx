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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const binding: ServedSurface = { servedSurfaceId: "b886a0a0-0000-4000-8000-000000000001", tenantId: "tenant", actorId: "actor", learnerId: "learner", sessionId: "session", stepId: "step", planVersion: 1, contentVersion: "pack@1:digest", surfaceId: "surface", scoringMode: "process" };
const receipt = { surfaceId: "surface", learnerId: "learner", sessionId: "session", tutorKey: "nova", receiptId: "receipt-1", correct: null, score: 0, feedback: "Confirm reading", misconceptions: [], mode: "process", verdict: "needs_confirmation" };
let root: Root;
let host: HTMLDivElement;
let review: SurfaceSubmission;
const fetchMock = vi.fn();
const reply = (raw: unknown, status = 200) => new Response(JSON.stringify(raw), { status });
function Harness({ served = binding, learner = served.learnerId }: { served?: ServedSurface; learner?: string }) {
  review = useSurfaceSubmission(scoringTarget(served.servedSurfaceId, served.surfaceId, served.scoringMode), { learnerId: learner, actorId: served.actorId, tenantId: served.tenantId, sessionId: served.sessionId, stepId: served.stepId, planVersion: served.planVersion, contentVersion: served.contentVersion });
  return <NextIntlClientProvider locale="en" messages={{ surfaceScoring: messages.surfaceScoring }} timeZone="UTC"><SurfaceReceiptReview review={review} /></NextIntlClientProvider>;
}
async function mount(served = binding, learner = served.learnerId) { await act(async () => { root.render(<Harness served={served} learner={learner} />); }); }
beforeEach(() => {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock);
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
  fetchMock.mockResolvedValueOnce(reply({ contractVersion: "surface-operation.v1", operationId: body.operationId, servedSurfaceId: binding.servedSurfaceId, status: "pending" }));
  await act(async () => { await review.recover(); });
  expect(review.status).toBe("queued"); expect(fetchMock.mock.calls[1][1].method).toBe("GET");
  fetchMock.mockResolvedValueOnce(reply({ contractVersion: "surface-operation.v1", operationId: body.operationId, servedSurfaceId: binding.servedSurfaceId, status: "confirmed", receipt }));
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
  act(() => { first = review.submit({ answer: "private old answer" }); });
  const changed = { ...binding, ...(change as Partial<ServedSurface>) };
  await mount(changed);
  expect(review.status).toBe("idle"); expect(host.textContent).not.toContain("private old answer");
  await act(async () => { finish(reply(receipt)); await first; });
  expect(review.status).toBe("idle"); expect(review.receipt).toBeUndefined();
  expect(host.textContent).not.toContain("Confirm reading");
});
it("retains original work through proposed correction 501; only GET recovery is offered", async () => {
  fetchMock.mockResolvedValueOnce(reply(receipt)).mockResolvedValueOnce(reply({ error: "not implemented" }, 501));
  await mount();
  await act(async () => { await review.submit({ inkStrokes: [{ points: [1, 2] }], answer: "uncertain original" }); });
  expect(review.canConfirm).toBe(true);
  expect(host.querySelector("textarea")).not.toBeNull();
  await act(async () => { await review.confirm("corrected interpretation"); });
  expect(review.status).toBe("unavailable"); expect(review.canRecover).toBe(true); expect(review.canConfirm).toBe(false);
  expect(review.artifact?.answer).toBe("uncertain original");
  expect(host.textContent).toContain("not available");
  const confirmation = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(confirmation.originalReceiptId).toBe("receipt-1");
  expect(confirmation.interpretation.text).toBe("corrected interpretation");
  expect(confirmation.inkStrokes).toBeUndefined();
  await act(async () => { await review.confirm("another reading"); });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it.each([[409, "profile_authority_withdrawn", "profile_withdrawn", false], [503, "profile_temporarily_unavailable", "profile_outage", true]])("keeps profile denial/outage separate with work preserved", async (httpStatus, code, status, canRecover) => {
  fetchMock.mockResolvedValueOnce(reply({ error: code, code, workPreserved: true }, httpStatus));
  await mount(); await act(async () => { await review.submit({ answer: "retained" }); });
  expect(review.status).toBe(status); expect(review.canRecover).toBe(canRecover); expect(review.artifact?.answer).toBe("retained");
  expect(host.textContent).toContain("preserved");
});
