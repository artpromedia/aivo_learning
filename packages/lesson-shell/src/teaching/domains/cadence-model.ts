import type { CadenceModel, CadenceSpec, CadenceTask, CadenceKind, CadenceFamily } from "./cadence-schema.js";
import { cadenceChoicePosition } from "./cadence-copy.js";

export interface CadenceExample<S> {
  state: S; prompt: string; hints: string[]; answer: string; explanation: string;
  distractors: { label: string; misconception: string; feedback: string }[];
}
export function cadenceWorkedModel<S>(config: {
  kind: CadenceKind; family: CadenceFamily; spec: CadenceSpec; segment: string;
  demo: CadenceExample<S> & { look: string; mark: string }; guided: CadenceExample<S>; fresh: CadenceExample<S>;
  demoMayRepeatFresh?: boolean;
  opening: string; why: string; construct: string;
  claim: { type: string; params: Record<string, string | number> };
  claimPrompt: string; claimHolds: boolean; reteach: string;
  createPrompt: string; createLabels: [string, string]; reflectionStems: string[];
}): CadenceModel<S> {
  const practice = [config.guided, config.fresh], captions = [config.demo.look, config.demo.mark, config.demo.explanation];
  if ([config.demo, ...practice].some(example => !example.answer.trim()) || config.guided.answer === config.fresh.answer || config.demo.answer === config.guided.answer || !config.demoMayRepeatFresh && config.demo.answer === config.fresh.answer || practice.some(example => JSON.stringify(example.state) === JSON.stringify(config.demo.state) || captions.some(caption => caption.toLowerCase().includes(example.answer.toLowerCase())))) throw new Error("CADENCE needs a distinct demo without practice answer labels");
  const task = (example: CadenceExample<S>, id: string): CadenceTask<S> => {
    const correct = cadenceChoicePosition(config.segment, id);
    const choices: CadenceTask<S>["choices"] = [...example.distractors];
    choices.splice(correct, 0, { label: example.answer });
    return { stage: "guided", purpose: "practice", id, prompt: example.prompt, state: example.state, ask: config.spec.focus, choices, correct, hints: example.hints, right: example.explanation };
  };
  return {
    kind: config.kind, family: config.family, focus: config.spec.focus, construct: config.construct,
    beats: [{ id: "look", state: { ...config.demo.state, highlight: false } as S, caption: config.demo.look }, { id: "mark", state: { ...config.demo.state, highlight: true } as S, caption: config.demo.mark }, { id: "conclude", state: { ...config.demo.state, highlight: true } as S, caption: config.demo.explanation, why: config.why }],
    guided: task(config.guided, "guided"),
    misconception: { id: "check", prompt: config.claimPrompt, state: config.guided.state, claim: config.claim, claimHolds: config.claimHolds,
      feedbackYes: config.reteach, feedbackNo: config.guided.explanation,
      reteach: [{ id: "isolate", state: config.guided.state, caption: config.reteach }, { id: "rebuild", state: config.guided.state, caption: config.guided.explanation, why: config.why }], fresh: task(config.fresh, "fresh") },
    create: { prompt: config.createPrompt, options: [config.guided.state, config.fresh.state].map((state, i) => ({ id: `plan-${i}`, label: config.createLabels[i]!, state })), reflectionStems: config.reflectionStems },
    themes: [{ variant: "plain", label: "Plain", nouns: {} }],
  };
}
