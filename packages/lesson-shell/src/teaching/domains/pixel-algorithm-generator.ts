import { ALGORITHM_COUNT_RULE, runAlgorithms, type AlgorithmProgram } from "./pixel-algorithms.js";
import { algorithmAnswer, algorithmClaimHolds, algorithmTraceModelSchema, deriveAlgorithmState, searchCounts, type AlgorithmModel, type AlgorithmState } from "./pixel-algorithm-model.js";
import { ALGORITHM_FOCUSES, ALGORITHM_SCENARIOS, algorithmProgram, type AlgorithmFocus, type AlgorithmScenario } from "./pixel-algorithm-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const teaching: Record<AlgorithmFocus, { title: string; rule: string; prompt: string; ask: AlgorithmModel["guided"]["ask"] }> = {
  "linear-search": { title: "Search cards one by one", rule: "Linear search checks keys in order until a match. It can search an unordered list.", prompt: "Run the linear search. What does it report?", ask: "result" },
  "binary-search": { title: "Search an ordered list", rule: "Check ordering first. Use the lower middle index, floor((low + high) / 2). Compare its key, then keep the side that can contain the target.", prompt: "How many target-key comparisons does this binary search make? Do not count the input-order checks.", ask: "comparisons" },
  "binary-precondition": { title: "Check before binary search", rule: "Binary search cannot safely discard half an unordered list. This engine checks the key order before searching.", prompt: "What does the guarded binary search report for this order?", ask: "result" },
  "sort-order": { title: "Sort records by their keys", rule: "Swap adjacent cards only when the left key is larger. Each pass stops one place earlier; make one fewer pass than cards. Keep labels with keys.", prompt: "Which label order remains after the adjacent-pair sort?", ask: "result" },
  "sort-count": { title: "Count comparisons, not swaps", rule: "Compare adjacent pairs left to right. Each pass stops one place earlier; make one fewer pass than cards. Count every pair test, not just swaps.", prompt: "How many key comparisons does this fixed-pass adjacent-pair sort make?", ask: "comparisons" },
  "recursive-sum": { title: "Follow calls and returns", rule: "Each call adds one key to the returned smaller sum. The empty suffix returns 0 as its base case.", prompt: "What sum returns to the first call after every smaller call returns?", ask: "result" },
  "compare-search": { title: "Compare search work", rule: "Both searches use the same ordered cards and target. Count key-to-target comparisons separately from input-order checks.", prompt: "Which comparison counts belong to the linear search and binary search, in that order?", ask: "search-counts" },
  "greedy-move": { title: "Choose a one-turn strategy", rule: "For this one-turn card game, choose the largest immediate reward. A later reward is a different objective.", prompt: "Which move does the largest-immediate-reward strategy choose? Ignore next-turn rewards for this decision.", ask: "result" },
};
export const ALGORITHM_MISCONCEPTIONS = ["binary-on-unsorted", "swaps-as-comparisons", "missing-base-returns-zero", "greedy-always-optimal"] as const;
function stateFor(program: AlgorithmProgram, cursor = 0): AlgorithmState { const raw = { algorithm: "trace" as const, program, cursor }; return { ...raw, derived: deriveAlgorithmState(raw) }; }
export function algorithmDistractors(program: AlgorithmProgram, focus: AlgorithmFocus) {
  const final = runAlgorithms(program).final, actual = algorithmAnswer(stateFor(program), teaching[focus].ask), records = program.records;
  const run = (p: AlgorithmProgram) => runAlgorithms(p).final;
  const choice = (label: string, feedback: string) => ({ label, feedback: `${feedback} Here the answer is ${actual}, not ${label}.` });
  if (focus === "linear-search") return [choice(run({ records, ops: [{ op: "linear", target: records[0]!.key }] }).result!, "That stops at the first card instead of finding this target key."), choice(run({ records: [], ops: program.ops }).result!, "That skips the target card. This search must compare keys until it reaches the actual match.")];
  if (focus === "binary-search") return [choice(String(final.swaps), "That counts swaps, but this search does not swap cards. Count the middle-key tests."), choice(String(final.comparisons + final.orderChecks), "That includes the input-order checks. The question asks only for key-to-target comparisons.")];
  if (focus === "binary-precondition") {
    const op = program.ops[0]; if (op?.op !== "binary") throw new TypeError("Expected binary search");
    return [choice(run({ records, ops: [{ ...op, requireSorted: false }] }).result!, "That skips the order check and wrongly misses this target. The guarded search reports the out-of-order keys first."), choice(run({ records, ops: [{ op: "linear", target: op.target }] }).result!, "That is the linear search result. This binary search engine refuses the unordered input before it starts target comparisons.")];
  }
  if (focus === "sort-order") return [choice(JSON.stringify(records.map(r => r.label)), "That keeps the original order without doing the swaps."), choice(JSON.stringify([...final.records].reverse().map(r => r.label)), "That orders the keys from largest to smallest. This sort puts smaller keys first.")];
  if (focus === "sort-count") return [choice(String(final.swaps), "That counts only swaps. The sort also compares pairs that do not need a swap."), choice(String(final.comparisons + final.swaps), "That adds swaps as extra comparisons. Swapping is a separate operation after a comparison.")];
  if (focus === "recursive-sum") return [choice(run({ records: [], ops: [{ op: "sum", baseCase: true }] }).result!, "That uses only the empty base case. The waiting calls still add their own keys on the way back."), choice(run({ records: records.slice(0, 1), ops: [{ op: "sum", baseCase: true }] }).result!, "That returns just the first key. Each call must add the sum returned by the smaller call.")];
  if (focus === "compare-search") {
    const [linear, binary] = final.runs;
    return [choice(`linear ${binary!.comparisons}; binary ${linear!.comparisons}`, "That swaps the two algorithm counts. Match each comparison count to its own search."), choice(`linear ${linear!.comparisons}; binary ${binary!.comparisons + binary!.orderChecks}`, "That counts input-order checks as binary target comparisons. Keep those two measures separate.")];
  }
  const sorted = run({ records, ops: [{ op: "sort" }] }).records;
  return [choice(run({ records: sorted.slice(0, 1), ops: program.ops }).result!, "That chooses the smallest immediate reward. This strategy compares all immediate rewards and chooses the largest."), choice(run({ records: sorted.slice(-2, -1), ops: program.ops }).result!, "That stops at the second-largest reward. One remaining card offers a larger immediate reward.")];
}
function taskFor(s: AlgorithmScenario, focus: AlgorithmFocus, segmentId: string, id: string): AlgorithmModel["guided"] {
  const state = stateFor(algorithmProgram(s, focus)), copy = teaching[focus], answer = algorithmAnswer(state, copy.ask), correct = pixelChoicePosition(segmentId, id), choices: AlgorithmModel["guided"]["choices"] = algorithmDistractors(state.program, focus);
  choices.splice(correct, 0, { label: answer });
  return { id, state, ask: copy.ask, prompt: copy.prompt, choices, correct, hints: [copy.rule], right: `Yes. This run gives ${answer}. ${copy.rule}` };
}
function claimFor(s: AlgorithmScenario, focus: AlgorithmFocus) {
  let program = algorithmProgram(s, focus), type: AlgorithmModel["misconception"]["claim"]["type"], prompt: string, feedback: string, repaired = program, beforeCaption: string, afterCaption: string, beforeCursor: number | null = null;
  if (focus === "sort-count" || focus === "sort-order") {
    type = "swaps-are-comparisons"; prompt = "Every comparison is a swap. Do their counts match in this run?";
    const final = runAlgorithms(program).final; feedback = `This sort makes ${final.comparisons} comparisons and ${final.swaps} swaps. A pair can be in order already; comparing it still counts.`;
    beforeCursor = 1; beforeCaption = "The first pair is already in order. Comparing it still counts, even without a swap."; afterCaption = feedback;
  } else if (focus === "recursive-sum") {
    repaired = program; program = { ...program, ops: [{ op: "sum", baseCase: false }] }; type = "missing-base-zero"; prompt = "Without a base case, recursion returns 0 by itself. Is that true here?";
    const broken = runAlgorithms(program), fixed = runAlgorithms(repaired); feedback = `Without a base case: ${broken.final.result}. Calls reach a safety limit, not a return of 0. With the base case, the sum returns ${fixed.final.result}.`;
    beforeCaption = `Without the base case: ${broken.final.result}. Waiting calls cannot finish by themselves.`; afterCaption = `With the empty-suffix base case, the calls return in reverse order. The first call returns ${fixed.final.result}.`;
  } else if (focus === "greedy-move") {
    type = "greedy-is-global"; prompt = "The largest immediate reward also gives the largest two-turn total here. Is that true?";
    repaired = { ...program, ops: [{ op: "choose", horizon: "two" }] };
    feedback = `One turn: ${runAlgorithms(program).final.result}. Two turns: ${runAlgorithms(repaired).final.result}. A larger immediate reward need not give a larger two-turn total.`;
    beforeCaption = `Immediate-reward strategy: ${runAlgorithms(program).final.result}.`; afterCaption = `Two-turn strategy: ${runAlgorithms(repaired).final.result}. The objective changed, so the choice can change.`;
  } else {
    const counterexample = algorithmProgram(s, "binary-precondition"), op = counterexample.ops[0]; if (op?.op !== "binary") throw new TypeError("Expected binary search");
    program = { records: counterexample.records.slice(0, 3), ops: [{ ...op, requireSorted: false }] };
    repaired = { records: program.records, ops: [{ op: "linear", target: op.target }] }; type = "binary-any-order"; prompt = "Look at this card order. Binary search works safely without ordering these keys first. Is that true?";
    const bad = runAlgorithms(program).final.result, good = runAlgorithms(repaired).final.result;
    feedback = `Skipping the order check gives ${bad}. Linear search gives ${good}. Here binary search needs ordered keys before it can discard half the cards.`;
    beforeCaption = `Without checking order, binary search reports ${bad}. The target is still on a card.`; afterCaption = `Linear search reports ${good} on the same card order. Binary search needs ordered keys before discarding half.`;
  }
  return { program, repaired, claim: { type, params: {} }, prompt, feedback, beforeCursor, beforeCaption, afterCaption };
}
export function generateAlgorithmTraceModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): AlgorithmModel | null {
  if (spec.kind !== "algorithm_trace" || !ALGORITHM_FOCUSES.includes(spec.focus as AlgorithmFocus) || !ALGORITHM_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as AlgorithmFocus, copy = teaching[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const scenarios = [...ALGORITHM_SCENARIOS.filter(s => s.id === spec.scenario), ...ALGORITHM_SCENARIOS.filter(s => s.id !== spec.scenario)];
  const candidates = scenarios.map(s => ({ s, task: taskFor(s, focus, segmentId, "guided") }));
  for (const demo of scenarios) {
    const program = algorithmProgram(demo, focus), run = runAlgorithms(program), claim = claimFor(demo, focus), claimBefore = stateFor(claim.program), claimRun = runAlgorithms(claim.program), repairedRun = runAlgorithms(claim.repaired);
    const exposed = [run, claimRun, repairedRun].flatMap(r => r.trace.flatMap(row => [...(row.result === null ? [] : [row.result]), ...row.frames.flatMap(f => f.returned === null ? [] : [String(f.returned)]), ...(copy.ask === "comparisons" ? [String(row.comparisons)] : []), ...(copy.ask === "search-counts" && row.runs.length === 2 ? [searchCounts(row)] : [])]));
    if (exposed.some(v => excluded.has(normalizePixelAnswer(v)))) continue;
    for (const guided of candidates) for (const fresh of candidates) {
      if (new Set([demo.id, guided.s.id, fresh.s.id]).size !== 3) continue;
      const answers = [guided.task, fresh.task].map(t => t.choices[t.correct]!.label);
      if (answers[0] === answers[1] || [guided.task, fresh.task].some(task => task.choices.some(choice => excluded.has(normalizePixelAnswer(choice.label))))) continue;
      const cursors = [...new Set([0, 1, Math.floor(run.trace.length / 2), Math.max(1, run.trace.length - 2), run.trace.length])].sort((a, b) => a - b);
      const model: AlgorithmModel = { kind: "algorithm_trace", family: "C05", focus, construct: copy.title,
        beats: cursors.map((cursor, i) => { const state = stateFor(program, cursor); return { id: `algorithm-model-${i}`, state, caption: cursor === 0 ? `Our helper follows this algorithm. ${copy.rule}` : state.derived.snapshot.note, ...(i === cursors.length - 1 ? { why: copy.rule } : {}) }; }), guided: guided.task,
        misconception: { id: "algorithm-claim", prompt: claim.prompt, state: claimBefore, claim: claim.claim, claimHolds: algorithmClaimHolds(claimBefore, claim.claim), feedbackYes: claim.feedback, feedbackNo: `Right. ${claim.feedback}`,
          reteach: [{ id: "algorithm-before", state: stateFor(claim.program, claim.beforeCursor ?? claimRun.trace.length), caption: claim.beforeCaption }, { id: "algorithm-after", state: stateFor(claim.repaired, repairedRun.trace.length), caption: claim.afterCaption, why: ALGORITHM_COUNT_RULE }], fresh: taskFor(fresh.s, focus, segmentId, "fresh") },
        themes: [{ variant: "plain", label: "Helper", nouns: {} }, { variant: "space", label: "Robot", nouns: { helper: "robot" } }],
      };
      const parsed = algorithmTraceModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
