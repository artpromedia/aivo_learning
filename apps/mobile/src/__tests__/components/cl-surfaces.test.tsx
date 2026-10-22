import { render, fireEvent, act } from "@testing-library/react-native";
import * as React from "react";
import { DomainTaskPanel } from "../../components/lessonShellDomain";
import type { Step } from "@aivo/lesson-shell";
import { CL_CONTRACT_VERSION } from "@/lib/comprehension-language/contract";

const t = (k: string, v?: Record<string, string | number>) => (v ? `${k}:${JSON.stringify(v)}` : k);
const task = { taskId: "t1", itemVersion: 1, planRevision: 3 };
const lang = { targetLanguage: "en", responseLanguage: "en", dir: "ltr" };

function step(schema: string, payload: object, id = "s1"): Step {
  return { id, kind: "mcq", stage: "practice", prompt: "p", domainTask: { schema, construct: "c", scored: true, payload: { contractVersion: CL_CONTRACT_VERSION, task: { ...task, taskId: id }, ...payload } } } as unknown as Step;
}

async function panel(schema: string, payload: object, onRespond: jest.Mock = jest.fn(async () => null), extra: object = {}, id?: string) {
  const r = render(<DomainTaskPanel step={step(schema, payload, id)} onRespond={onRespond} t={t} {...extra} />);
  return { ...r, onRespond };
}

const press = async (el: Parameters<typeof fireEvent.press>[0]) => { await act(async () => { fireEvent.press(el); }); };

const WP = {
  problem: { text: "Mina has 12 cards. Mina has 5 more cards than Jo. How many does Jo have?", anchors: [{ id: "a1", text: "Mina has 12 cards" }, { id: "a3", text: "How many does Jo have?" }], language: lang },
  stages: [{ id: "understand", status: "current" }, { id: "solve", status: "upcoming" }],
  unitOptions: ["cards"],
  taskSupport: { supports: [{ kind: "read_aloud", countsAs: "access" }, { kind: "vocabulary", countsAs: "linguistic_cue" }], languageRole: "access" },
};

describe("comprehension-language mobile surfaces", () => {
  it("word problem: original stays visible, advances only on the server receipt", async () => {
    const onRespond = jest.fn(async () => ({ result: "recorded", componentResults: { task: { ...task, taskId: "s1" }, dimensions: [{ dimension: "comprehension", status: "demonstrated", evidence: "independent" }], stages: [{ id: "understand", status: "done" }, { id: "solve", status: "current" }] } }));
    const r = await panel("NOVA-WP@v1", WP, onRespond);
    expect(r.getByTestId("cl-wp-original").props.children).toContain("How many does Jo have?");
    await press(r.getByTestId("cl-wp-q-a3"));
    await press(r.getByTestId("cl-wp-submit"));
    expect(onRespond).toHaveBeenCalledWith(expect.objectContaining({ stage: "understand", work: { understand: { questionAnchorId: "a3", factAnchorIds: [], notEnoughInfo: false } } }));
    expect(r.getByTestId("cl-wp-stage-solve")).toBeTruthy();
    expect(r.getByTestId("cl-dim-comprehension-demonstrated")).toBeTruthy();
  });

  it("word problem offline: pending sync, no advance, no verdict", async () => {
    const r = await panel("NOVA-WP@v1", WP, jest.fn(async () => null), {}, "s2");
    await press(r.getByTestId("cl-wp-q-a1"));
    await press(r.getByTestId("cl-wp-submit"));
    expect(r.getByTestId("cl-outcome-pending_sync")).toBeTruthy();
    expect(r.getByTestId("cl-wp-stage-understand")).toBeTruthy();
  });

  it("supports: read-aloud needs TTS, content supports need the server route", async () => {
    const none = await panel("NOVA-WP@v1", WP, jest.fn(), {}, "s3");
    expect(none.queryByTestId("cl-support-bar")).toBeNull();
    none.unmount();
    const readAloud = jest.fn();
    const r = await panel("NOVA-WP@v1", WP, jest.fn(), { readAloud }, "s4");
    expect(r.queryByTestId("cl-support-vocabulary")).toBeNull();
    await press(r.getByTestId("cl-support-read_aloud"));
    expect(readAloud).toHaveBeenCalledWith(WP.problem.text, { lang: "en" });
  });

  it("sentence builder: repeated words are separate instances, insert/move/undo", async () => {
    const bank = ["I", "think", "that", "is", "right"].map((w) => ({ tokenId: w.toLowerCase(), text: w }));
    const onRespond = jest.fn(async () => ({ result: "recorded" }));
    const r = await panel("SENT-BUILD@v1", { demand: "create", bank, language: lang }, onRespond, {}, "s5");
    expect(r.queryByTestId("cl-sentence-model")).toBeNull();
    for (const id of ["i", "think", "that", "that", "is", "right"]) await press(r.getByTestId(`cl-bank-${id}`));
    await press(r.getByTestId("cl-token-that#4"));
    await press(r.getByTestId("cl-token-remove"));
    await press(r.getByTestId("cl-composer-undo"));
    await press(r.getByTestId("cl-sentence-submit"));
    const v = onRespond.mock.calls[0][0] as { text: string; tokens: Array<{ instanceId: string }> };
    expect(v.text).toBe("I think that that is right");
    expect(new Set(v.tokens.map((x) => x.instanceId)).size).toBe(6);
    expect(r.getByTestId("cl-outcome-recorded")).toBeTruthy();
  });

  it("sentence builder refuses a model on generation", async () => {
    const r = await panel("SENT-BUILD@v1", { demand: "create", model: "I like the park.", bank: [{ tokenId: "i", text: "I" }], language: lang }, jest.fn(), {}, "s6");
    expect(r.getByTestId("cl-content-unavailable")).toBeTruthy();
  });

  it("tense: production hides choices; recognition sends a choice id", async () => {
    const base = { scenario: "Yesterday Sam visited his gran.", timeCue: { text: "Yesterday", label: "past" }, language: lang, choices: [{ id: "a", label: "went" }, { id: "b", label: "goes" }] };
    const prod = await panel("TENSE-TIME@v1", { ...base, demand: "produce", responseModes: ["type"] }, jest.fn(), {}, "s7");
    expect(prod.queryByText("went")).toBeNull();
    expect(prod.getByTestId("cl-composer-text")).toBeTruthy();
    prod.unmount();
    const onRespond = jest.fn(async () => ({ result: "recorded" }));
    const rec = await panel("TENSE-TIME@v1", { ...base, demand: "recognize", responseModes: ["select"] }, onRespond, {}, "s8");
    await press(rec.getByTestId("cl-tense-choice-a"));
    await press(rec.getByTestId("cl-tense-submit"));
    expect(onRespond).toHaveBeenCalledWith(expect.objectContaining({ mode: "select", choiceId: "a" }));
  });
});
