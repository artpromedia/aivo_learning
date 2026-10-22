// @vitest-environment jsdom
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ClientStep } from "@aivo/lesson-shell";
import { renderWithIntl } from "@/test/render-with-intl";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { DomainTaskPanel, type TaskSupportCtx } from "./index";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const DIR = resolve(__dirname, "../../../../../../../docs/learning-experience/task-support");
const load = (f: string) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const fixture = (f: string) => load(`fixtures/${f}`) as ClientStep;
const WP = () => fixture("word-problem.client-step.json");
const SENT = () => fixture("sentence.compose-repeated-tokens.client-step.json");
const TENSE = () => fixture("tense.produce.client-step.json");
const BINDING = { itemKey: "nova.wp.compare-smaller.k2-001", itemVersion: 1, planVersion: 2 };

function taskCtx(over: Partial<TaskSupportCtx> = {}): TaskSupportCtx {
  return {
    planVersion: 2,
    resume: null,
    requestSupport: vi.fn(async () => ({ kind: "unavailable" as const })) as unknown as TaskSupportCtx["requestSupport"],
    saveDraft: vi.fn(async () => ({ kind: "saved" as const, revision: 1 })) as unknown as TaskSupportCtx["saveDraft"],
    ...over,
  };
}

async function panel(step: ClientStep, extra: Record<string, unknown> = {}) {
  const onRespond = (extra.onRespond as ReturnType<typeof vi.fn>) ?? vi.fn(async () => null);
  const r = await renderWithIntl(<DomainTaskPanel step={step} onRespond={onRespond} {...extra} />);
  return { ...r, onRespond };
}
const buttons = (c: HTMLElement) => [...c.querySelectorAll("button")] as HTMLButtonElement[];
const btn = (c: HTMLElement, text: string) => buttons(c).find((b) => b.textContent === text)!;
const click = async (el: Element) => {
  await act(async () => (el as HTMLElement).click());
};

describe("task-support@v1 web surfaces (Claude's captured fixtures)", () => {
  it("word problem: original wording, server stages, bound answer, server receipt", async () => {
    const receipt = load("envelopes/answer.200.word-problem-incorrect-retry.json");
    const onRespond = vi.fn(async () => receipt);
    const r = await panel(WP(), { onRespond, task: taskCtx(), readAloud: vi.fn() });
    expect(r.container.textContent).toContain("Mina has 12 cards. Mina has 5 more cards than Jo. How many cards does Jo have?");
    expect(btn(r.container, "Read it to me")).toBeTruthy();
    expect(btn(r.container, "Solve it with me")).toBeTruthy();
    await click(btn(r.container, "6. Check"));
    await click(btn(r.container, "Check"));
    expect(onRespond).toHaveBeenCalledWith(expect.objectContaining({ method: "choice", presentationId: "original" }), { taskBinding: BINDING });
    expect(r.container.textContent).toContain("Not quite yet");
    expect(r.intlErrors).toEqual([]);
  });

  it("never offers read-aloud when the item forbids it", async () => {
    const step = WP() as ClientStep & { domainTask: { payload: Record<string, unknown> } };
    step.domainTask.payload.readAloud = "not_permitted";
    const r = await panel(step, { task: taskCtx(), readAloud: vi.fn() });
    expect(btn(r.container, "Read it to me")).toBeUndefined();
    expect(btn(r.container, "What is it asking?")).toBeTruthy();
  });

  it("supports go through the server route and show only server content", async () => {
    const requestSupport = vi.fn(async () => ({
      kind: "served" as const,
      served: { accepted: true, replayed: false, support: { id: "sp-vocab", category: "vocabulary", content: "“More than” compares two amounts.", presentation: null }, assistance: {}, planVersion: 2 },
    }));
    const r = await panel(WP(), { task: taskCtx({ requestSupport: requestSupport as unknown as TaskSupportCtx["requestSupport"] }) });
    await click(btn(r.container, "What does “more than” mean here?"));
    expect(requestSupport).toHaveBeenCalledWith({ stepId: WP().id, supportId: "sp-vocab", binding: BINDING });
    expect(r.container.textContent).toContain("“More than” compares two amounts.");
  });

  it("sentence: repeated words are separate server instances", async () => {
    const onRespond = vi.fn(async () => null);
    const r = await panel(SENT(), { onRespond, task: taskCtx() });
    await click(btn(r.container, "The"));
    expect(btn(r.container, "The").disabled).toBe(true);
    expect(btn(r.container, "the").disabled).toBe(false);
    await click(btn(r.container, "the"));
    await click(btn(r.container, "dog"));
    await click(btn(r.container, "Check"));
    expect(onRespond).toHaveBeenCalledWith({ method: "tokens", tokens: ["t1", "t2", "t5"] }, expect.objectContaining({ taskBinding: expect.any(Object) }));
    expect(r.container.textContent).toContain("Saved on this device");
  });

  it("unbound session: no binding is invented", async () => {
    const onRespond = vi.fn(async () => answerNotSent("stale_task_binding"));
    const r = await panel(SENT(), { onRespond, task: taskCtx({ planVersion: null }) });
    await click(btn(r.container, "dog"));
    await click(btn(r.container, "Check"));
    expect(onRespond).toHaveBeenCalledWith({ method: "tokens", tokens: ["t5"] }, undefined);
    expect(r.container.textContent).toContain("This activity was updated");
  });

  it("tense: no model on an item that has none; server supports listed", async () => {
    const r = await panel(TENSE(), { task: taskCtx() });
    expect(r.container.textContent).not.toContain("Model sentence:");
    expect(btn(r.container, "Help with the action word")).toBeTruthy();
    expect(r.intlErrors).toEqual([]);
  });

  it("a malformed task-support payload fails closed", async () => {
    const step = WP() as ClientStep & { domainTask: { payload: Record<string, unknown> } };
    step.domainTask.payload.answer = 7;
    const r = await panel(step, { task: taskCtx() });
    expect(r.container.textContent).toContain("can't be shown right now");
  });
});
