import { describe, expect, it } from "vitest";
import { CL_CONTRACT_VERSION, parseSentence, parseTense, parseWordProblem, parseTaskSupport } from "../contract";
import { composerReducer, composerSnapshot, composerText, initialComposer } from "../composer";
import { classifyError, classifyOutcome } from "../receipt";
import { clearDraft, draftKey, loadDraft, memoryDraftStore, saveDraft } from "../drafts";

const task = { taskId: "t1", itemVersion: 2, planRevision: 5 };
const lang = { targetLanguage: "en", responseLanguage: "en", dir: "ltr" };

describe("contract parsers fail closed", () => {
  it("parses a word problem without exposing anchor classification", () => {
    const p = parseWordProblem({
      contractVersion: CL_CONTRACT_VERSION,
      task,
      problem: { text: "Mina has 12 cards. Mina has 5 more cards than Jo. How many does Jo have?", anchors: [{ id: "a1", text: "12 cards", kind: "quantity" }], language: lang },
      stages: [{ id: "understand", status: "current" }, { id: "solve", status: "upcoming" }],
    });
    expect(p?.problem.anchors).toEqual([{ id: "a1", text: "12 cards" }]);
    expect(p?.representation).toBeNull();
  });

  it("rejects an unknown contract version, missing identity and two current stages", () => {
    const base = { contractVersion: CL_CONTRACT_VERSION, task, problem: { text: "x", anchors: [] }, stages: [{ id: "understand", status: "current" }] };
    expect(parseWordProblem({ ...base, contractVersion: "v0" })).toBeNull();
    expect(parseWordProblem({ ...base, task: { taskId: "t1" } })).toBeNull();
    expect(parseWordProblem({ ...base, stages: [{ id: "understand", status: "current" }, { id: "show", status: "current" }] })).toBeNull();
  });

  it("refuses a sentence model on any demand but reconstruct (T07)", () => {
    const base = { contractVersion: CL_CONTRACT_VERSION, task, bank: [{ tokenId: "i", text: "I" }], language: lang };
    expect(parseSentence({ ...base, demand: "create", model: "I like the park." })).toBeNull();
    expect(parseSentence({ ...base, demand: "reconstruct", model: "I like the park." })?.model).toBe("I like the park.");
    expect(parseSentence({ ...base, demand: "create" })?.model).toBeNull();
  });

  it("rejects duplicate bank token ids and empty banks without typing", () => {
    const base = { contractVersion: CL_CONTRACT_VERSION, task, demand: "create" };
    expect(parseSentence({ ...base, bank: [{ tokenId: "a", text: "a" }, { tokenId: "a", text: "b" }] })).toBeNull();
    expect(parseSentence({ ...base, bank: [] })).toBeNull();
    expect(parseSentence({ ...base, bank: [], allowTyping: true })).not.toBeNull();
  });

  it("tense: recognition is select-only and production never offers choices", () => {
    const base = { contractVersion: CL_CONTRACT_VERSION, task, scenario: "Yesterday at the park", timeCue: { text: "yesterday", label: "past" } };
    const rec = parseTense({ ...base, demand: "recognize", responseModes: ["select", "type"], choices: [{ id: "a", label: "went" }, { id: "b", label: "goes" }] });
    expect(rec?.responseModes).toEqual(["select"]);
    const prod = parseTense({ ...base, demand: "produce", responseModes: ["select", "type"], choices: [{ id: "a", label: "went" }, { id: "b", label: "goes" }] });
    expect(prod?.responseModes).toEqual(["type"]);
    expect(prod?.choices).toEqual([]);
    expect(parseTense({ ...base, demand: "produce", responseModes: ["select"] })).toBeNull();
  });

  it("task support skips unknown kinds and defaults language to an access layer", () => {
    expect(parseTaskSupport({ supports: [{ kind: "teleport", countsAs: "access" }, { kind: "read_aloud", countsAs: "access" }] })).toEqual({
      supports: [{ kind: "read_aloud", countsAs: "access" }],
      languageRole: "access",
      framing: null,
    });
  });
});

describe("composer keeps token-instance identity", () => {
  const that = { tokenId: "that", text: "that" };
  it("composes repeated words, inserts, reorders and undoes (T08)", () => {
    let s = initialComposer();
    for (const t of [{ tokenId: "i", text: "I" }, { tokenId: "think", text: "think" }, that, that, { tokenId: "is", text: "is" }, { tokenId: "right", text: "right" }]) {
      s = composerReducer(s, { type: "add", token: t });
    }
    expect(composerText(s)).toBe("I think that that is right");
    const thats = s.tokens.filter((t) => t.tokenId === "that");
    expect(new Set(thats.map((t) => t.instanceId)).size).toBe(2);
    s = composerReducer(s, { type: "remove", instanceId: thats[1]!.instanceId });
    expect(composerText(s)).toBe("I think that is right");
    s = composerReducer(s, { type: "add", token: { tokenId: "really", text: "really" }, at: 1 });
    expect(composerText(s)).toBe("I really think that is right");
    s = composerReducer(s, { type: "move", instanceId: s.tokens[1]!.instanceId, to: 4 });
    expect(composerText(s)).toBe("I think that is really right");
    s = composerReducer(s, { type: "undo" });
    expect(composerText(s)).toBe("I really think that is right");
  });

  it("joins punctuation without a space and switches to typed text", () => {
    let s = initialComposer();
    s = composerReducer(s, { type: "add", token: { tokenId: "hi", text: "Hi" } });
    s = composerReducer(s, { type: "add", token: { tokenId: "dot", text: "." } });
    expect(composerText(s)).toBe("Hi.");
    s = composerReducer(s, { type: "setText", text: "Hello there" });
    expect(composerSnapshot(s)).toEqual({ method: "typed", tokens: [], text: "Hello there" });
    s = composerReducer(s, { type: "undo" });
    expect(composerText(s)).toBe("Hi.");
  });
});

describe("receipt classification never invents a verdict", () => {
  it("maps not-sent, offline, recorded and confirmed", () => {
    expect(classifyOutcome({ notSent: true, reason: "busy" }).kind).toBe("not_sent");
    expect(classifyOutcome(null).kind).toBe("pending_sync");
    expect(classifyOutcome({ result: "recorded", reasonCode: "scorer_unavailable" })).toEqual({ kind: "recorded", reason: "scorer_unavailable" });
    const c = classifyOutcome({ result: "correct", componentResults: { task, dimensions: [{ dimension: "relationship", status: "demonstrated", evidence: "independent" }, { dimension: "bogus" }] } }, task);
    expect(c.kind).toBe("confirmed");
    if (c.kind === "confirmed") expect(c.receipt.dimensions).toHaveLength(1);
  });

  it("flags a receipt for another plan revision and 409s as stale", () => {
    expect(classifyOutcome({ componentResults: { task: { ...task, planRevision: 4 }, dimensions: [] } }, task).kind).toBe("stale_plan");
    expect(classifyOutcome({ reasonCode: "plan_version_conflict" }).kind).toBe("stale_plan");
    expect(classifyError({ status: 409 }).kind).toBe("stale_plan");
    expect(classifyError({ status: 503 })).toEqual({ kind: "error", retriable: true });
    expect(classifyError({ status: 403 })).toEqual({ kind: "error", retriable: false });
  });
});

describe("drafts", () => {
  it("server savedWork wins, stale revisions are dropped", () => {
    const store = memoryDraftStore();
    saveDraft(store, { ...task, planRevision: 4 }, { old: true });
    saveDraft(store, task, { local: true });
    expect(loadDraft(store, task, null)).toEqual({ local: true });
    expect(store.keys()).toEqual([draftKey(task)]);
    expect(loadDraft(store, task, { server: true })).toEqual({ server: true });
    clearDraft(store, task);
    expect(loadDraft(store, task, null)).toBeNull();
  });
});
