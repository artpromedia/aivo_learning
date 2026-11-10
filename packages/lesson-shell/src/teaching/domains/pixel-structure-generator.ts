import { runStructures, type StructureProgram } from "./pixel-structures.js";
import { deriveStructureState, dataStructureModelSchema, structureAnswer, structureClaimHolds, type StructureModel, type StructureState } from "./pixel-structure-model.js";
import { STRUCTURE_FOCUSES, STRUCTURE_SCENARIOS, structureProgram, type StructureFocus, type StructureScenario } from "./pixel-structure-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const teaching: Record<StructureFocus, { title: string; rule: string; prompt: string; claim: StructureModel["misconception"]["claim"]["type"]; misconception: string }> = {
  "list-index": { title: "Read a list by index", rule: "The first index is 0. A write replaces one item; a later read uses the new value.", prompt: "Run both operations. What does the read return?", claim: "index-one", misconception: "The first item has index 1. Is that true here?" },
  stack: { title: "Use a stack", rule: "A stack removes the last item added. Push adds at that same end.", prompt: "Run the push and pop. Which item does pop return?", claim: "stack-first", misconception: "Pop removes the first item in the stack. Is that true here?" },
  queue: { title: "Use a queue", rule: "A queue removes the oldest item. New items join at the other end.", prompt: "Run the enqueue and dequeue. Which item leaves the queue?", claim: "queue-newest", misconception: "Dequeue removes the newest item. Is that true here?" },
  dictionary: { title: "Store and find data by key", rule: "A dictionary looks up a key, not a value. Putting the same key again replaces its value.", prompt: "Store the new value. What does the lookup return?", claim: "lookup-by-value", misconception: "To find a key, search the stored values instead. Is that right here?" },
  "value-copy": { title: "Keep a copy before clearing", rule: "A value copy has its own storage. Clearing the practice file does not clear that copy.", prompt: "Copy the practice file. Clear it. What is in backup at the end?", claim: "copy-shares", misconception: "Clearing practice clears backup too. Is that true here?" },
  "bit-value": { title: "Read unsigned bit places", rule: "Each bit has a place value. Add the place values where the bit is 1.", prompt: "What whole number do these unsigned bits represent?", claim: "bits-equal", misconception: "Each 1 contributes just 1, wherever it sits. Is that true here?" },
  encoding: { title: "Encode with two keys", rule: "The same symbol can have different bits under different keys. Read the new key, not the old one.", prompt: "Encode the symbol twice. What bits does the second key produce?", claim: "same-key-meaning", misconception: "Changing the key cannot change the bits for this symbol. Is that true here?" },
  "stack-queue": { title: "Compare a stack and a queue", rule: "A stack removes the last item added. A queue removes the first. Choose by the order you need.", prompt: "Run both removals. Which item leaves the queue?", claim: "stack-first", misconception: "A stack removes its first item, just like a queue. Is that true here?" },
};
export const STRUCTURE_MISCONCEPTIONS = ["stack-first", "queue-newest", "index-one", "lookup-by-value", "copy-shares", "equal-bit-weights", "old-codebook"] as const;
function stateFor(s: StructureScenario, focus: StructureFocus, cursor = 0): StructureState {
  const raw = { structure: "store" as const, program: structureProgram(s, focus), cursor };
  return { ...raw, derived: deriveStructureState(raw) };
}
export function structureDistractors(program: StructureProgram, focus: StructureFocus) {
  const first = program.initial.lists[0], run = (ops: StructureProgram["ops"]) => runStructures({ ...program, ops }).final.output!;
  const actual = runStructures(program).final.output!;
  const choice = (label: string, feedback: string) => ({ label, feedback: `${feedback} Here output is ${actual}, not ${label}.` });
  if (focus === "list-index") return [choice(run([{ op: "read", name: first!.name, index: 0 }]), "That starts counting at 1 and reads the first item. This read asks for index 1, the second item."), choice(run(program.ops.slice(1)), "That skips the write. The write changes index 1 before the read uses it.")];
  if (focus === "stack") return [choice(run([{ op: "read", name: first!.name, index: 0 }]), "That removes the first item, as a queue would. Here pop removes the new item just pushed on the stack."), choice(run(program.ops.slice(1)), "That skips the push. The new item is now at the top, above the old last item.")];
  if (focus === "queue") return [choice(run([...program.ops.slice(0, 1), { op: "pop", name: first!.name }]), "That removes the newest item. This queue serves its oldest waiting item first."), choice(run([{ op: "read", name: first!.name, index: 1 }]), "That skips the first waiting item. Dequeue must remove the item at the front before the second one.")];
  if (focus === "dictionary") {
    const put = program.ops[0]; if (put?.op !== "put") throw new TypeError("Expected dictionary update");
    return [choice(run([put, { op: "lookup", key: String(put.value) }]), "That searches by the value, not the key. This lookup uses the key note. ∅ means no matching key."), choice(run(program.ops.slice(1)), "That keeps the old value. Putting note again replaces it; it does not create a second note key.")];
  }
  if (focus === "value-copy") return [choice(run(program.ops.map(op => op.op === "copy" ? { ...op, mode: "reference" } : op)), "That shares storage instead of copying the values. Here backup gets its own storage before practice is cleared."), choice(runStructures({ ...program, initial: { ...program.initial, lists: [{ ...first!, values: first!.values.slice(0, 1) }] } }).final.output!, "That copies only the first item. This value copy keeps every item, not just one.")];
  if (focus === "stack-queue") return [choice(run([{ op: "pop", name: "stack" }]), "That is the stack removal, not the queue removal. The queue serves the oldest item first."), choice(run([{ op: "read", name: "queue", index: 1 }]), "That skips the first queue item. The second item must wait its turn.")];
  if (focus === "bit-value") {
    const op = program.ops[0]; if (op?.op !== "bits") throw new TypeError("Expected bits");
    const ones = String(runStructures(program).final.bitRows.filter(r => r.bit === 1).length);
    let changed = [...op.bits], wrong = ones;
    for (let i = changed.length - 1; i >= 0 && wrong === ones; i--) { changed = [...op.bits]; changed[i] = changed[i] === 1 ? 0 : 1; wrong = run([{ ...op, bits: changed }]); }
    return [choice(ones, "That gives every 1 bit the same weight. Use the place column: a 1 on the left can contribute more."), choice(wrong, "That changes one bit before reading it. Keep the displayed bits unchanged and add their actual place values.")];
  }
  const last = program.ops[1]; if (last?.op !== "encode") throw new TypeError("Expected two keys");
  const changed = last.codebook.map(e => { const n = (parseInt(e.bits.join(""), 2) + 1) % (2 ** e.bits.length); return { ...e, bits: n.toString(2).padStart(e.bits.length, "0").split("").map(Number) as (0 | 1)[] }; });
  return [choice(run(program.ops.slice(0, 1)), "That uses the first key again. The second operation has a new symbol-to-bits table."), choice(run([{ ...last, codebook: changed }]), "That shifts the second key to a different row. Find this symbol in the actual second key table.")];
}
function taskFor(s: StructureScenario, focus: StructureFocus, segmentId: string, id: string): StructureModel["guided"] {
  const state = stateFor(s, focus), answer = structureAnswer(state), correct = pixelChoicePosition(segmentId, id), choices: StructureModel["guided"]["choices"] = structureDistractors(state.program, focus);
  choices.splice(correct, 0, { label: answer });
  return { id, state, ask: "output", prompt: teaching[focus].prompt, choices, correct, hints: [teaching[focus].rule], right: `Yes. The final output is ${answer}.` };
}
export function generateDataStructureModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): StructureModel | null {
  if (spec.kind !== "data_structure" || !STRUCTURE_FOCUSES.includes(spec.focus as StructureFocus) || !STRUCTURE_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as StructureFocus, copy = teaching[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const scenarios = [...STRUCTURE_SCENARIOS.filter(s => s.id === spec.scenario), ...STRUCTURE_SCENARIOS.filter(s => s.id !== spec.scenario)];
  const candidates = scenarios.map(s => ({ s, task: taskFor(s, focus, segmentId, "guided") }));
  for (const demo of scenarios) {
    const before = stateFor(demo, focus), run = runStructures(before.program), after = stateFor(demo, focus, run.trace.length), answer = structureAnswer(after);
    if (run.trace.some(row => row.state.output !== null && excluded.has(normalizePixelAnswer(row.state.output)))) continue;
    for (const guided of candidates) for (const fresh of candidates) {
      if (new Set([demo.id, guided.s.id, fresh.s.id]).size !== 3) continue;
      const answers = [guided.task, fresh.task].map(t => t.choices[t.correct]!.label);
      if (answers[0] === answers[1] || answers.some(v => excluded.has(normalizePixelAnswer(v)))) continue;
      const outputs = run.trace.flatMap(row => row.state.output === null ? [] : [row.state.output]);
      const feedback = `${copy.rule} The trace outputs ${outputs.join(" then ")}. Read each operation beside its output.`;
      const model: StructureModel = { kind: "data_structure", family: "C04", focus, construct: copy.title,
        beats: [before, ...run.trace.map((_, i) => stateFor(demo, focus, i + 1))].map((state, i) => ({ id: `structure-model-${i}`, state, caption: i === 0 ? `Our helper follows these operations. ${copy.rule}` : state.derived.snapshot.output === null ? "The operation changed storage. Read the updated contents before the next operation." : `This operation outputs ${state.derived.snapshot.output}.`, ...(i === 1 ? { why: copy.rule } : {}) })),
        guided: guided.task, misconception: { id: "structure-claim", prompt: copy.misconception, state: before, claim: { type: copy.claim, params: {} }, claimHolds: structureClaimHolds(before, { type: copy.claim, params: {} }), feedbackYes: feedback, feedbackNo: `Right. ${feedback}`,
          reteach: [{ id: "structure-before", state: before, caption: "Start with the shown data. Each operation follows its own access rule." }, { id: "structure-after", state: after, caption: feedback, why: copy.rule }], fresh: taskFor(fresh.s, focus, segmentId, "fresh") },
        themes: [{ variant: "plain", label: "Helper", nouns: {} }, { variant: "space", label: "Robot", nouns: { helper: "robot" } }],
      };
      const parsed = dataStructureModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
