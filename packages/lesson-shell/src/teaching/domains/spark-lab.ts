import { sparkChoicePosition, sparkCopy } from "./spark-copy.js";
import type { SparkGradeBand, SparkModel, SparkTask } from "./spark-schema.js";

export interface LabFacts {
  formulas?: { formula: string; parts: { text: string; subscript: boolean }[] }[];
  givens: { label: string; value: string }[];
  results: { label: string; value: string }[];
  points: { x: number; y: number; radius: number }[];
  shells: { radius: number; electrons: { x: number; y: number }[] }[];
  ledger: { label: string; before: number; after: number }[];
}
export function labTotal(values: number[]): { value: number; exact: string } {
  const parts = values.map(value => {
    const [digits, exponent = "0"] = String(value).split("e");
    return { coefficient: BigInt(digits!.replace(".", "")), power: Number(exponent) - (digits!.split(".")[1]?.length ?? 0) };
  });
  let power = Math.min(0, ...parts.map(p => p.power));
  let coefficient = parts.reduce((sum, part) => sum + part.coefficient * 10n ** BigInt(part.power - power), 0n);
  if (coefficient === 0n) return { value: 0, exact: "0" };
  while (coefficient % 10n === 0n) { coefficient /= 10n; power++; }
  const exact = `${coefficient}e${power}`;
  return { value: Number(exact), exact };
}
export function labTask<S extends { gradeBand: SparkGradeBand }, A extends string>(state: S, ask: A, id: string, segmentId: string,
  prompt: string, answer: string, alternatives: { label: string; feedback: string }[], hints: string[], right: string): SparkTask<S, A> {
  const copy = (s: string) => sparkCopy(s, state.gradeBand);
  const wrong = [...new Map(alternatives.filter(c => c.label !== answer).map(c => [c.label, c])).values()].slice(0, 2);
  if (wrong.length !== 2) throw new Error("Two distinct scientific misconceptions are required");
  const correct = sparkChoicePosition(segmentId, id), choices: SparkTask<S, A>["choices"] = wrong.map(c => ({ label: copy(c.label), feedback: copy(c.feedback) }));
  choices.splice(correct, 0, { label: copy(answer) });
  return { id, state, ask, prompt: copy(prompt), choices, correct, hints: hints.map(copy), right: copy(right) };
}
export function labModel<S extends { gradeBand: SparkGradeBand; title: string; subject?: string }, A extends string, C extends string, F extends string>(
  kind: "particle_matter" | "reaction_ledger" | "force_motion" | "energy_bar" | "wave_lab" | "circuit_bench", focus: F, state: S, fresh: S, ask: A, segmentId: string,
  task: (s: S, ask: A, id: string, segment: string) => SparkTask<S, A>,
  captions: string[], why: string, claimState: S, claim: C, claimText: string, repair: string, construct?: string, repairWhy?: string,
): SparkModel<S, A, C, F> {
  const copy = (s: string) => sparkCopy(s, state.gradeBand);
  const subject = state.subject ?? `the ${state.title.split(" ")[0]!.toLowerCase()} example`;
  const cleanWhy = (text: string) => {
    const body = text.replace(`${state.title}: `, "").replaceAll(state.title.toLowerCase(), subject);
    if (body.toLowerCase().includes(subject.toLowerCase())) return copy(body);
    return copy(`For ${subject}, ${body.charAt(0).toLowerCase()}${body.slice(1)}`).replace(`For ${subject}, for ${subject}, `, `For ${subject}, `);
  };
  return { kind, family: kind === "particle_matter" ? "S03" : kind === "reaction_ledger" ? "S04" : kind === "force_motion" ? "S05" : kind === "energy_bar" ? "S06" : kind === "wave_lab" ? "S07" : "S08", focus, construct: copy(construct ?? `Explain ${state.title.toLowerCase()}.`),
    beats: captions.map((caption, j) => ({ id: `model-${j}`, state, caption: copy(caption), ...(j === 1 ? { why: copy(why) } : {}) })),
    guided: task(state, ask, "guided", segmentId),
    misconception: { id: "claim", prompt: copy(`Claim: ${claimText} Do you agree?`), state: claimState, claim: { type: claim, params: {} }, claimHolds: false,
      feedbackYes: copy(`You agreed, but this example contradicts the claim. ${repair}`), feedbackNo: copy(`You disagreed with the claim. ${repair}`),
      reteach: [{ id: "repair", state: claimState, caption: copy(repair), why: cleanWhy(repairWhy ?? repair.split(/(?<=[.!?])\s/)[0]!) }],
      fresh: task(fresh, ask, "fresh", segmentId) }, themes: [{ variant: "plain", label: "Plain version", nouns: {} }] };
}
