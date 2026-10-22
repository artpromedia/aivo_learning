import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { ClientStep } from "@aivo/lesson-shell";
import { bindingOf, parseSentenceStep, parseTenseStep, parseWordProblemStep, promptPieces, readAloudPermitted } from "../contract";
import { composerDraft, composerReducer, composerResponse, initialComposer } from "../composer";
import { classifyTaskOutcome } from "../receipt";
import { clearDraft, loadDraft, memoryDraftStore, saveLocalDraft } from "../drafts";
import { answerNotSent } from "../../lesson-shell/answerOutcome";

const DIR = resolve(__dirname, "../../../../../../docs/learning-experience/task-support");
const load = (f: string) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const wpStep = load("fixtures/word-problem.client-step.json") as ClientStep;
const sentStep = load("fixtures/sentence.compose-repeated-tokens.client-step.json") as ClientStep;
const tenseStep = load("fixtures/tense.produce.client-step.json") as ClientStep;

describe("task-support@v1 contract", () => {
  it("parses Claude's captured client steps", () => {
    const wp = parseWordProblemStep(wpStep)!;
    expect(wp.ref).toEqual({ stepId: wpStep.id, itemKey: "nova.wp.compare-smaller.k2-001", itemVersion: 1 });
    expect(wp.binding?.capability).toBe("usable");
    expect(parseSentenceStep(sentStep)?.payload.family).toBe("sentence");
    expect(parseTenseStep(tenseStep)?.payload.family).toBe("tense");
  });

  it("fails closed on a wrong schema, a missing itemRef or an invalid payload", () => {
    expect(parseSentenceStep(wpStep)).toBeNull();
    const noRef = structuredClone(wpStep) as ClientStep & { domainTask: { itemRef?: unknown } };
    delete noRef.domainTask.itemRef;
    expect(parseWordProblemStep(noRef)).toBeNull();
    const bad = structuredClone(wpStep) as ClientStep & { domainTask: { payload: Record<string, unknown> } };
    bad.domainTask.payload.answer = 7;
    expect(parseWordProblemStep(bad)).toBeNull();
  });

  it("binds to the server plan version and never invents one", () => {
    const ref = parseWordProblemStep(wpStep)!.ref;
    expect(bindingOf(ref, 3)).toEqual({ itemKey: ref.itemKey, itemVersion: 1, planVersion: 3 });
    expect(bindingOf(ref, null)).toBeNull();
  });

  it("respects readAloud not_permitted", () => {
    expect(readAloudPermitted(wpStep)).toBe(true);
    const r = structuredClone(wpStep) as ClientStep & { domainTask: { payload: Record<string, unknown> } };
    r.domainTask.payload.readAloud = "not_permitted";
    expect(readAloudPermitted(r)).toBe(false);
  });

  it("splits the prompt at anchors without changing its text", () => {
    const prompt = "Mina has 5 more cards than Jo. How many cards does Jo have?";
    const pieces = promptPieces(prompt, {
      contractVersion: "task-support@v1", subject: "math", adapter: "x", language: "en", source: "prompt",
      question: { start: 31, end: prompt.length },
      anchors: [{ demand: "comparative", start: 11, end: 26, text: "more cards than" }, { demand: "quantity", start: 0, end: 3, text: "nope" }],
    });
    expect(pieces.map((p) => p.text).join("")).toBe(prompt);
    expect(pieces.find((p) => p.demand)?.text).toBe("more cards than");
    expect(pieces.filter((p) => p.demand)).toHaveLength(1);
    expect(pieces.some((p) => p.question)).toBe(true);
  });
});

describe("composer", () => {
  const bank = parseSentenceStep(sentStep)!.payload.tokens!;
  it("keeps repeated words as distinct server instances and submits ordered ids", () => {
    let s = initialComposer();
    s = composerReducer(s, { type: "add", token: bank[0]! });
    s = composerReducer(s, { type: "add", token: bank[4]! });
    s = composerReducer(s, { type: "add", token: bank[5]! });
    s = composerReducer(s, { type: "add", token: bank[1]! });
    s = composerReducer(s, { type: "add", token: bank[1]! });
    expect(composerResponse(s)).toEqual({ method: "tokens", tokens: ["t1", "t5", "t6", "t2"] });
    s = composerReducer(s, { type: "move", instanceId: "t2", to: 0 });
    s = composerReducer(s, { type: "undo" });
    expect(composerResponse(s, "aac")).toEqual({ method: "aac", tokens: ["t1", "t5", "t6", "t2"] });
    const restored = initialComposer(composerDraft(s), bank);
    expect(restored.tokens.map((t) => t.instanceId)).toEqual(["t1", "t5", "t6", "t2"]);
  });
  it("typed text submits as text", () => {
    const s = composerReducer(initialComposer(), { type: "setText", text: " The dog ran. " });
    expect(composerResponse(s)).toEqual({ method: "text", text: "The dog ran." });
  });
});

describe("receipt", () => {
  const ref = parseWordProblemStep(wpStep)!.ref;
  it("reads the server taskEvidence receipt only", () => {
    const res = load("envelopes/answer.200.word-problem-incorrect-retry.json");
    const o = classifyTaskOutcome(res, ref);
    expect(o.kind).toBe("receipt");
    if (o.kind === "receipt") expect(o.receipt.result).toBe("incorrect");
  });
  it("is truthful when nothing landed", () => {
    expect(classifyTaskOutcome(null, ref).kind).toBe("pending_sync");
    expect(classifyTaskOutcome(answerNotSent("busy"), ref).kind).toBe("not_sent");
    expect(classifyTaskOutcome(answerNotSent("stale_task_binding"), ref).kind).toBe("stale_binding");
    expect(classifyTaskOutcome({ result: "correct" }, ref).kind).toBe("recorded");
  });
  it("treats a receipt for another item as stale", () => {
    const res = load("envelopes/answer.200.word-problem-incorrect-retry.json");
    expect(classifyTaskOutcome(res, { ...ref, itemVersion: 2 }).kind).toBe("stale_binding");
  });
});

describe("drafts", () => {
  const ref = parseWordProblemStep(wpStep)!.ref;
  it("server draft wins; old plan versions are dropped", () => {
    const store = memoryDraftStore();
    saveLocalDraft(store, ref, 0, { draft: { a: 1 }, stage: "facts", revision: 0 });
    expect(loadDraft(store, ref, 0, null)?.source).toBe("local");
    const server = { itemKey: ref.itemKey, itemVersion: 1, planVersion: 0, revision: 4, stage: "understand" as const, draft: { b: 2 }, savedAt: "x" };
    expect(loadDraft(store, ref, 0, server)).toMatchObject({ source: "server", revision: 4, draft: { b: 2 } });
    expect(loadDraft(store, ref, 1, null)).toBeNull();
    expect(store.keys()).toHaveLength(0);
    saveLocalDraft(store, ref, 1, { draft: {}, stage: null, revision: 0 });
    clearDraft(store, ref, 1);
    expect(store.keys()).toHaveLength(0);
  });
});
