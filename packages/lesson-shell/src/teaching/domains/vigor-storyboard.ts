import { vigorChoicePosition } from "./vigor-copy.js";
import type { VigorKind, VigorFamily, VigorModel, VigorSpec, VigorTask } from "./vigor-schema.js";

export function buildVigorStoryboard<S>(spec: VigorSpec, segment: string, variant: number, config: {
  kind: VigorKind; family: VigorFamily; construct: string;
  scene: (scenario: string, variant: number) => S;
  answer: (s: S, focus: string) => string;
  choices: (s: S, focus: string) => { label: string; misconception?: string; feedback?: string }[];
  prompt: (s: S, focus: string) => string; hints: (s: S, focus: string) => string[];
  explain: (s: S) => string; why: (s: S) => string;
  apply: string; knowledge: string; safety: string;
}): VigorModel<S> {
  const a = config.scene(spec.scenario, variant), b = config.scene(spec.scenario, (variant + 1) % 3), start = config.scene(spec.scenario, (variant + 2) % 3);
  const task = (state: S, id: string): VigorTask<S> => {
    const answer = config.answer(state, spec.focus), correct = vigorChoicePosition(segment, id);
    const choices = config.choices(state, spec.focus).filter(c => c.label !== answer);
    choices.splice(correct, 0, { label: answer });
    return { id, state, ask: spec.focus, prompt: config.prompt(state, spec.focus), correct, choices, hints: config.hints(state, spec.focus), right: config.explain(state) };
  };
  const wrong = config.choices(a, spec.focus).find(c => c.label !== config.answer(a, spec.focus))!;
  return {
    kind: config.kind, family: config.family, focus: spec.focus, construct: config.construct,
    beats: [{ id: "notice", state: start, caption: config.explain(start) }, { id: "compare", state: a, caption: config.explain(a), why: config.why(a) }],
    guided: task(a, "guided"),
    misconception: { id: "claim", state: a, prompt: `Mia says, “${wrong.label}” answers the question on this card. Does the diagram support her claim?`, claim: { type: spec.focus, params: { answer: wrong.label } }, claimHolds: false,
      feedbackYes: `Not quite. ${wrong.feedback}`, feedbackNo: `That’s right. ${wrong.feedback}`,
      reteach: [{ id: "look", state: start, caption: config.explain(start) }, { id: "connect", state: a, caption: config.explain(a), why: config.why(a) }], fresh: task(b, "fresh") },
    apply: { prompt: config.apply, options: [{ id: "describe", label: "Describe a diagram plan", mode: "describe", state: a }, { id: "watch", label: "Watch a worked diagram", mode: "watch", state: b }], reflectionStems: ["A detail in the diagram that helped me was…", "If I changed the diagram, I would check…"] },
    access: { alternatives: ["Describe, point, watch, or use seated or wheelchair-friendly versions. Physical movement is never required."], stopNote: "Use clear space. Stop if you feel dizzy or uncomfortable and ask a trusted adult for help." },
    safety: [config.safety], evidence: { knowledge: config.knowledge, performance: "Physical practice is optional and is not recorded as a skill check." }, themes: [{ variant: "plain", label: "Plain diagrams", nouns: {} }],
  };
}
