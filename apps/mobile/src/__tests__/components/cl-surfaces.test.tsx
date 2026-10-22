import { render, fireEvent, act } from "@testing-library/react-native";
import * as React from "react";
import type { ClientStep } from "@aivo/lesson-shell";
import { DomainTaskPanel, type TaskSupportCtx } from "../../components/lessonShellDomain";

/* Claude's captured task-support@v1 fixtures (docs/learning-experience/task-support). */
const ROOT = "../../../../../docs/learning-experience/task-support";
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const WP = () => clone(require(`${ROOT}/fixtures/word-problem.client-step.json`)) as ClientStep & { domainTask: { payload: Record<string, unknown> } };
const SENT = () => clone(require(`${ROOT}/fixtures/sentence.compose-repeated-tokens.client-step.json`)) as ClientStep;
const TENSE = () => clone(require(`${ROOT}/fixtures/tense.produce.client-step.json`)) as ClientStep;
const INCORRECT = require(`${ROOT}/envelopes/answer.200.word-problem-incorrect-retry.json`);
const BINDING = { itemKey: "nova.wp.compare-smaller.k2-001", itemVersion: 1, planVersion: 2 };

const t = (k: string, v?: Record<string, string | number>) => (v ? `${k}:${JSON.stringify(v)}` : k);
const press = async (el: Parameters<typeof fireEvent.press>[0]) => {
  await act(async () => {
    fireEvent.press(el);
  });
};
function taskCtx(over: Partial<TaskSupportCtx> = {}): TaskSupportCtx {
  return {
    planVersion: 2,
    resume: null,
    requestSupport: jest.fn(async () => ({ kind: "unavailable" })) as unknown as TaskSupportCtx["requestSupport"],
    saveDraft: jest.fn(async () => ({ kind: "saved", revision: 1 })) as unknown as TaskSupportCtx["saveDraft"],
    ...over,
  };
}
function panel(step: ClientStep, extra: Record<string, unknown> = {}) {
  const onRespond = (extra.onRespond as jest.Mock) ?? jest.fn(async () => null);
  return { ...render(<DomainTaskPanel step={step} t={t} onRespond={onRespond} {...extra} />), onRespond };
}

describe("task-support@v1 mobile surfaces", () => {
  it("word problem: server stages, bound answer, server receipt", async () => {
    const step = WP();
    const onRespond = jest.fn(async () => INCORRECT);
    const r = panel(step, { onRespond, task: taskCtx(), readAloud: jest.fn() });
    expect(r.getByTestId("cl-wp-original")).toBeTruthy();
    expect(r.getByTestId("cl-support-sp-read")).toBeTruthy();
    await press(r.getByTestId("cl-wp-stage-check"));
    await press(r.getByTestId(`cl-wp-send-${step.id}`));
    expect(onRespond).toHaveBeenCalledWith(expect.objectContaining({ method: "choice", presentationId: "original" }), { taskBinding: BINDING });
    expect(r.getByTestId("cl-receipt-incorrect")).toBeTruthy();
  });

  it("read-aloud is never offered when the item forbids it", () => {
    const step = WP();
    step.domainTask.payload.readAloud = "not_permitted";
    const r = panel(step, { task: taskCtx(), readAloud: jest.fn() });
    expect(r.queryByTestId("cl-support-sp-read")).toBeNull();
    expect(r.getByTestId("cl-support-sp-ask")).toBeTruthy();
  });

  it("content supports come from the server route", async () => {
    const requestSupport = jest.fn(async () => ({
      kind: "served",
      served: { accepted: true, replayed: false, support: { id: "sp-vocab", category: "vocabulary", content: "More than compares.", presentation: null }, assistance: {}, planVersion: 2 },
    }));
    const step = WP();
    const r = panel(step, { task: taskCtx({ requestSupport: requestSupport as unknown as TaskSupportCtx["requestSupport"] }) });
    await press(r.getByTestId("cl-support-sp-vocab"));
    expect(requestSupport).toHaveBeenCalledWith({ stepId: step.id, supportId: "sp-vocab", binding: BINDING });
    expect(r.getByTestId("cl-support-served-sp-vocab")).toBeTruthy();
  });

  it("sentence: repeated words keep server instance ids; offline is pending, not a verdict", async () => {
    const onRespond = jest.fn(async () => null);
    const r = panel(SENT(), { onRespond, task: taskCtx() });
    await press(r.getByTestId("cl-bank-t1"));
    await press(r.getByTestId("cl-bank-t2"));
    await press(r.getByTestId("cl-bank-t5"));
    await press(r.getByTestId("cl-composer-earlier-t5"));
    await press(r.getByTestId("cl-send"));
    expect(onRespond).toHaveBeenCalledWith({ method: "tokens", tokens: ["t1", "t5", "t2"] }, expect.anything());
    expect(r.getByTestId("cl-outcome-pending_sync")).toBeTruthy();
  });

  it("tense: no model shown when the item has none", () => {
    const r = panel(TENSE(), { task: taskCtx() });
    expect(r.queryByTestId("cl-model")).toBeNull();
    expect(r.getByTestId("cl-support-sp-hint")).toBeTruthy();
  });

  it("malformed payload fails closed", () => {
    const step = WP();
    step.domainTask.payload.answer = 7;
    expect(panel(step).getByTestId("cl-content-unavailable")).toBeTruthy();
  });
});
