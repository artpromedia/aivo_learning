// @vitest-environment jsdom
import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { renderWithIntl } from "@/test/render-with-intl";
import { DomainTaskPanel } from "./index";
import type { ClientStep } from "@aivo/lesson-shell";
import { CL_CONTRACT_VERSION } from "@/lib/comprehension-language/contract";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const task = { taskId: "t1", itemVersion: 1, planRevision: 3 };
const lang = { targetLanguage: "en", responseLanguage: "en", dir: "ltr" };

function step(schema: string, payload: unknown): ClientStep {
  return {
    id: "s1", kind: "mcq", stage: "practice", purpose: "practice", prompt: "p", choices: null, hints: [],
    domainTask: { schema, construct: "c", scored: true, payload: { contractVersion: CL_CONTRACT_VERSION, task, ...(payload as object) } },
  } as unknown as ClientStep;
}

async function panel(schema: string, payload: unknown, onRespond: (v: unknown) => unknown = vi.fn(async () => null), extra: Record<string, unknown> = {}) {
  const r = await renderWithIntl(<DomainTaskPanel step={step(schema, payload)} onRespond={onRespond as never} {...extra} />);
  return { ...r, onRespond };
}

const q = (c: HTMLElement, sel: string) => c.querySelector(sel) as HTMLElement;
const byTest = (c: HTMLElement, id: string) => q(c, `[data-testid="${id}"]`);
const click = async (el: Element) => { await act(async () => (el as HTMLElement).click()); };
const setVal = async (el: Element, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const bankBtn = (c: HTMLElement, id: string) => q(c, `[data-testid="cl-composer-bank"] [data-token="${id}"]`);

beforeEach(() => sessionStorage.clear());

const WP = {
  problem: {
    text: "Mina has 12 cards. Mina has 5 more cards than Jo. How many does Jo have?",
    anchors: [{ id: "a1", text: "Mina has 12 cards" }, { id: "a2", text: "5 more cards than Jo" }, { id: "a3", text: "How many does Jo have?" }],
    language: lang,
  },
  stages: [{ id: "understand", status: "current" }, { id: "show", status: "upcoming" }, { id: "solve", status: "upcoming" }, { id: "check", status: "upcoming" }],
  representation: { kinds: ["bar_model"], maxParts: 3 },
  unitOptions: ["cards"],
  taskSupport: { supports: [{ kind: "read_aloud", countsAs: "access" }, { kind: "what_is_it_asking", countsAs: "strategy" }], languageRole: "access" },
};

describe("word problem workspace (T01)", () => {
  it("keeps the original question, sends the learner's selection and advances only on the server receipt", async () => {
    let resolve!: (v: unknown) => void;
    const onRespond = vi.fn(() => new Promise((r) => (resolve = r)));
    const { container } = await panel("NOVA-WP@v1", WP, onRespond);
    expect(byTest(container, "cl-wp-original").textContent).toContain("How many does Jo have?");
    await click(q(container, '[role="radio"]:nth-child(3)'));
    await click(byTest(container, "cl-wp-submit"));
    expect(onRespond).toHaveBeenCalledWith({
      contractVersion: CL_CONTRACT_VERSION,
      task,
      stage: "understand",
      work: { understand: { questionAnchorId: "a3", factAnchorIds: [], notEnoughInfo: false } },
    });
    expect(byTest(container, "cl-outcome").dataset.state).toBe("submitting");
    // Still on understand until the server says otherwise.
    expect(byTest(container, "cl-wp-stage-understand")).toBeTruthy();
    await act(async () =>
      resolve({
        result: "recorded",
        componentResults: {
          task,
          dimensions: [{ dimension: "comprehension", status: "demonstrated", evidence: "independent" }],
          stages: [{ id: "understand", status: "done" }, { id: "show", status: "current" }, { id: "solve", status: "upcoming" }, { id: "check", status: "upcoming" }],
        },
      }),
    );
    expect(byTest(container, "cl-wp-stage-show")).toBeTruthy();
    expect(q(container, '[data-dimension="comprehension"]').dataset.status).toBe("demonstrated");
  });

  it("offline: saved, no verdict, no stage advance", async () => {
    const { container } = await panel("NOVA-WP@v1", WP, vi.fn(async () => null));
    await click(q(container, '[role="radio"]'));
    await click(byTest(container, "cl-wp-submit"));
    expect(byTest(container, "cl-outcome").dataset.state).toBe("pending_sync");
    expect(byTest(container, "cl-wp-stage-understand")).toBeTruthy();
  });

  it("keeps quantity and unit together and restores a draft after remount", async () => {
    const solve = { ...WP, stages: [{ id: "understand", status: "done" }, { id: "solve", status: "current" }] };
    const first = await panel("NOVA-WP@v1", solve);
    await setVal(byTest(first.container, "cl-wp-answer"), "7");
    first.unmount();
    const second = await panel("NOVA-WP@v1", solve);
    expect((byTest(second.container, "cl-wp-answer") as HTMLInputElement).value).toBe("7");
    expect(byTest(second.container, "cl-wp-answer").closest('[role="group"]')!.querySelector("select")).toBeTruthy();
  });

  it("offers read-aloud only with TTS, and content supports only with a server route", async () => {
    const none = await panel("NOVA-WP@v1", WP);
    expect(byTest(none.container, "cl-support-bar")).toBeNull();
    none.unmount();
    const readAloud = vi.fn();
    const requestSupport = vi.fn(async () => ({ text: "It asks how many cards Jo has." }));
    const { container } = await panel("NOVA-WP@v1", WP, vi.fn(), { readAloud, requestSupport });
    await click(q(container, '[data-support="read_aloud"]'));
    expect(readAloud).toHaveBeenCalledWith(WP.problem.text, { lang: "en" });
    await click(q(container, '[data-support="what_is_it_asking"]'));
    expect(requestSupport).toHaveBeenCalledWith("what_is_it_asking");
    expect(byTest(container, "cl-support-content").textContent).toContain("Jo has");
  });

  it("an invalid payload is content-unavailable, never a guessed task", async () => {
    const { container } = await panel("NOVA-WP@v1", { problem: { text: "x" } });
    expect(byTest(container, "cl-content-unavailable")).toBeTruthy();
  });
});

const BANK = ["I", "think", "that", "is", "right"].map((w) => ({ tokenId: w.toLowerCase(), text: w }));

describe("sentence builder (T07/T08/T09)", () => {
  it("composes repeated words as separate instances and submits them", async () => {
    const onRespond = vi.fn(async () => ({ result: "recorded" }));
    const { container } = await panel("SENT-BUILD@v1", { demand: "create", bank: BANK, prompt: "What do you think?", language: lang }, onRespond);
    expect(byTest(container, "cl-sentence-model")).toBeNull();
    for (const id of ["i", "think", "that", "that", "is", "right"]) await click(bankBtn(container, id));
    await click(byTest(container, "cl-sentence-submit"));
    const value = (onRespond.mock.calls[0] as unknown[])[0] as { text: string; tokens: Array<{ instanceId: string }> };
    expect(value.text).toBe("I think that that is right");
    expect(new Set(value.tokens.map((x) => x.instanceId)).size).toBe(6);
    expect(byTest(container, "cl-outcome").dataset.state).toBe("recorded");
  });

  it("inserts after a selected word, reorders by keyboard, and undoes", async () => {
    const { container } = await panel("SENT-BUILD@v1", { demand: "create", bank: [...BANK, { tokenId: "really", text: "really" }], language: lang });
    for (const id of ["i", "think", "that", "is", "right"]) await click(bankBtn(container, id));
    const line = () => Array.from(container.querySelectorAll('[data-testid="cl-composer-line"] button')).map((b) => b.textContent).join(" ");
    await click(container.querySelectorAll('[data-testid="cl-composer-line"] button')[0]!);
    await click(bankBtn(container, "really"));
    expect(line()).toBe("I really think that is right");
    const really = q(container, '[data-testid="cl-composer-line"] button:not([aria-pressed="true"])[data-instance^="really"]');
    await click(really);
    await act(async () => really.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(line()).toBe("I think really that is right");
    await click(byTest(container, "cl-composer-undo"));
    expect(line()).toBe("I really think that is right");
  });

  it("shows the model only for reconstruction and refuses a model on generation", async () => {
    const rec = await panel("SENT-BUILD@v1", { demand: "reconstruct", model: "I like the park.", bank: BANK, language: lang });
    expect(byTest(rec.container, "cl-sentence-model").textContent).toBe("I like the park.");
    expect(byTest(rec.container, "cl-sentence-demand").textContent).toMatch(/rebuild/i);
    rec.unmount();
    const bad = await panel("SENT-BUILD@v1", { demand: "create", model: "I like the park.", bank: BANK, language: lang });
    expect(byTest(bad.container, "cl-content-unavailable")).toBeTruthy();
  });

  it("revision focus preserves the original draft and never rewrites it", async () => {
    const onRespond = vi.fn(async () => ({
      result: "recorded",
      componentResults: { task, dimensions: [{ dimension: "meaning", status: "demonstrated", evidence: "independent" }], revisionFocus: { note: "Add where it happened.", suggestion: "at the park" } },
    }));
    const { container } = await panel("SENT-BUILD@v1", { demand: "create", bank: [], allowTyping: true, language: lang }, onRespond);
    await setVal(byTest(container, "cl-composer-text"), "We played");
    await click(byTest(container, "cl-sentence-submit"));
    expect(byTest(container, "cl-revision-focus").textContent).toContain("Add where it happened.");
    expect(byTest(container, "cl-sentence-original").textContent).toContain("We played");
    expect((byTest(container, "cl-composer-text") as HTMLTextAreaElement).value).toBe("We played");
  });

  it("a retriable send failure keeps the work and offers retry", async () => {
    const onRespond = vi.fn().mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce(null);
    const { container } = await panel("SENT-BUILD@v1", { demand: "create", bank: BANK, language: lang }, onRespond);
    await click(bankBtn(container, "i"));
    await click(byTest(container, "cl-sentence-submit"));
    expect(byTest(container, "cl-outcome").dataset.state).toBe("error");
    await click(byTest(container, "cl-retry"));
    expect(onRespond).toHaveBeenCalledTimes(2);
    expect(onRespond.mock.calls[1]![0]).toEqual(onRespond.mock.calls[0]![0]);
    expect(byTest(container, "cl-outcome").dataset.state).toBe("pending_sync");
  });
});

describe("tense & time (T10–T12)", () => {
  const base = { scenario: "Yesterday Sam visited his gran.", timeCue: { text: "Yesterday", label: "past" }, language: lang, timeline: { points: [{ id: "p", label: "Before now" }, { id: "n", label: "Now" }, { id: "f", label: "Later" }], markerId: "p" } };

  it("recognition offers choices and sends the choice id, no client verdict", async () => {
    const onRespond = vi.fn(async () => ({ result: "recorded" }));
    const { container } = await panel("TENSE-TIME@v1", { ...base, demand: "recognize", responseModes: ["select"], choices: [{ id: "a", label: "went" }, { id: "b", label: "goes" }] }, onRespond);
    expect(byTest(container, "cl-tense-cue").textContent).toContain("Yesterday");
    expect(q(container, '[data-testid="cl-tense-timeline"] [aria-current="true"]').textContent).toContain("Before now");
    await click(q(container, '[role="radiogroup"] [role="radio"]'));
    await click(byTest(container, "cl-tense-submit"));
    expect(onRespond).toHaveBeenCalledWith(expect.objectContaining({ mode: "select", choiceId: "a" }));
    expect(container.textContent).not.toMatch(/correct/i);
  });

  it("production never shows the choices (no answer to copy)", async () => {
    const { container } = await panel("TENSE-TIME@v1", { ...base, demand: "produce", responseModes: ["type"], choices: [{ id: "a", label: "went" }, { id: "b", label: "goes" }] });
    expect(container.textContent).not.toContain("went");
    expect(byTest(container, "cl-composer-text")).toBeTruthy();
  });
});
