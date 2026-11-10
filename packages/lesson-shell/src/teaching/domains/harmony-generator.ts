import { feelingMessage, plausibleFeelings, type FeelingState, type HarmonyModelKind } from "./harmony-engine.js";
import { harmonyTeachingSegmentSchema, type HarmonySceneModel, type HarmonyTeachingSegment } from "./harmony-model.js";
import type { FeelingExample, HarmonyFeelingSpec } from "./harmony-feeling-specs.js";
import type { HarmonySupportSpec } from "./harmony-support-specs.js";
import type { HarmonyStrengthSpec } from "./harmony-strength-specs.js";
import type { HarmonyGoalSpec } from "./harmony-goal-specs.js";
import { generateHarmonySupportSegment, generateHarmonyStrengthSegment, generateHarmonyGoalSegment } from "./harmony-development-generator.js";
import type { HarmonyInteractionSpec } from "./harmony-interaction-specs.js";
import { generateHarmonyInteractionSegment } from "./harmony-interaction-generator.js";
import { generateHarmonyChoiceSegment } from "./harmony-choice-generator.js";
import type { HarmonyChoiceSpec } from "./harmony-choice-specs.js";

export type HarmonySpec = HarmonyFeelingSpec | HarmonySupportSpec | HarmonyStrengthSpec | HarmonyGoalSpec | HarmonyInteractionSpec | HarmonyChoiceSpec;
function stateFor(example: FeelingExample): FeelingState {
  const state: FeelingState = {
    scene: example.scene, clues: example.clues.map((text, i) => ({ id: `clue-${i}`, text })),
    candidates: [
      ...example.feelings.map((word, i) => ({ word, supportedBy: [`clue-${i}`], contradictedBy: [] })),
      { word: example.excluded, supportedBy: [], contradictedBy: ["clue-1"] },
    ],
    plausibleWords: [], clarifyingQuestion: example.question, goal: "feelings", selected: { type: "feelings", words: [] }, intensity: "skip",
  };
  state.plausibleWords = plausibleFeelings(state);
  return state;
}
function person(example: FeelingExample): string { return example.scene.split(" ")[0]!.replace(/'s$/, ""); }
function task(example: FeelingExample, id: string, misconception: HarmonyFeelingSpec["misconception"] = "one_feeling_only"): Extract<HarmonySceneModel, { kind: "feeling_explorer" }>["guided"] {
  const state = stateFor(example);
  const target: FeelingState = { ...state, selected: { type: "feelings", words: [...example.feelings] } };
  const single: FeelingState = { ...state, selected: { type: "feelings", words: [example.feelings[0]] } };
  const contradicted: FeelingState = { ...state, selected: { type: "feelings", words: [example.excluded] } };
  return {
    id, prompt: `${example.scene} Which set fits all of ${person(example)}'s clues?`, state,
    choices: [
      { label: feelingMessage(single), state: single, misconception: "one_feeling_only" },
      { label: feelingMessage(target), state: target },
      { label: feelingMessage(contradicted), state: contradicted, misconception: misconception === "face_proves_feeling" ? "face_proves_feeling" : "single_clue_certainty" },
    ], correct: 1,
    hints: [`Start with this clue: ${example.clues[0]}`, `Now compare: ${example.clues[1]} Could ${person(example)} need two words?`],
    right: `${person(example)} may feel ${example.feelings.join(" and ")}. ${example.clues.join(" ")} We can still ask ${person(example)}.`,
  };
}
export function generateHarmonyTeachingSegment(kind: HarmonyModelKind, spec: HarmonySpec, options: { segmentId: string; avoid?: readonly string[] }): HarmonyTeachingSegment | null {
  try {
    if ("kind" in spec) {
      if (spec.kind !== kind) return null;
      if (spec.kind === "support_menu") return generateHarmonySupportSegment(spec, options);
      if (spec.kind === "strength_evidence") return generateHarmonyStrengthSegment(spec, options);
      if (spec.kind === "goal_plan") return generateHarmonyGoalSegment(spec, options);
      if (spec.kind === "decision_board" || spec.kind === "request_composer" || spec.kind === "share_check" || spec.kind === "setting_guide") return generateHarmonyChoiceSegment(spec, options);
      return generateHarmonyInteractionSegment(spec, options);
    }
    if (kind !== "feeling_explorer") return null;
    const demo = stateFor(spec.demo);
    const selected: FeelingState = { ...demo, selected: { type: "feelings", words: [...spec.demo.feelings] } };
    const question: FeelingState = { ...demo, goal: "question", selected: { type: "question", text: demo.clarifyingQuestion } };
    const probe = spec.misconception ?? "one_feeling_only";
    const guided = task(spec.guided, "together", probe);
    const wrong = guided.choices[probe === "one_feeling_only" ? 0 : 2]!.state;
    const e = spec.guided, name = person(e);
    const reason = probe === "one_feeling_only"
      ? `Keeping only ${e.feelings[0]} leaves out ${e.feelings[1]}. ${e.clues[1]}`
      : `${name}'s report does not support ${e.excluded}. ${e.clues[1]}`;
    const segment: HarmonyTeachingSegment = {
      version: "teaching-segment/v1", segmentId: options.segmentId, domain: "sel",
      model: {
        kind, family: "har-01", construct: spec.construct,
        beats: [
          { id: "notice", caption: spec.demo.scene, state: demo },
          { id: "compare", caption: `${feelingMessage(selected)} Both words have clues.`, why: spec.why, state: selected },
          { id: "ask", caption: `We can ask: ${demo.clarifyingQuestion} Sharing a feeling or its size is optional.`, state: question },
        ], guided,
        misconception: {
          id: probe, prompt: probe === "one_feeling_only" ? `Does only ${e.feelings[0]} cover ${name}'s report? ${e.clues[1]}` : `Can ${probe === "face_proves_feeling" ? "a face alone" : "one guess"} show that ${name} feels ${e.excluded}? ${e.clues[1]}`, state: wrong, claimHolds: false,
          feedbackYes: reason,
          feedbackNo: probe === "one_feeling_only" ? `${name}'s second clue still needs the word ${e.feelings[1]}. ${e.clues[1]}` : `${name}'s own words matter more than a guess about ${e.excluded}. ${e.clues[1]}`,
          reteach: [{ id: "both", caption: `${e.clues[0]} That supports ${e.feelings[0]}. ${e.clues[1]} That supports ${e.feelings[1]}. Keep both possibilities for ${name}.`, why: `${name}'s two clues support different feeling words; one word leaves part of the report out.`, state: guided.choices[guided.correct]!.state }],
          fresh: task(spec.fresh, "new-scene", probe),
        },
        practice: { prompt: "Try words, symbols or a question for an invented character. You never need to share your own feelings. You may skip.", modes: ["choose", "typed", "symbols"], skippable: true },
        bridges: [
          { interest: "trains", caption: "An invented passenger may feel eager to travel and worried about a new stop. Read both clues; ask instead of judging a face." },
          { interest: "space", caption: "A fictional explorer may be proud of a discovery and unsure about the next step. Both words can have support." },
          { interest: "dinosaurs", caption: "An invented fossil finder may feel curious and excited. Use the character's words as clues, not a picture alone." },
          ...(["apple", "apples"] as const).map(interest => ({ interest, caption: "A fictional grower can be proud of an apple harvest and sad the season is ending. One feeling need not erase the other." })),
          ...(["orange", "oranges"] as const).map(interest => ({ interest, caption: "An invented gardener may feel hopeful about orange blossoms and worried about frost. Check each clue and leave room to ask." })),
        ],
      },
    };
    const visibleDemo = JSON.stringify(segment.model.beats).toLowerCase();
    if ((options.avoid ?? []).some(token => token.trim() && visibleDemo.includes(token.trim().toLowerCase()))) return null;
    const parsed = harmonyTeachingSegmentSchema.safeParse(segment);
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}
