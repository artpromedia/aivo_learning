import { feelingMessage, plausibleFeelings, type FeelingState, type HarmonyModelKind } from "./harmony-engine.js";
import { harmonyTeachingSegmentSchema, type HarmonySceneModel, type HarmonyTeachingSegment } from "./harmony-model.js";
import type { FeelingExample, HarmonyFeelingSpec } from "./harmony-feeling-specs.js";

export type HarmonySpec = HarmonyFeelingSpec;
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
function task(example: FeelingExample, id: string): HarmonySceneModel["guided"] {
  const state = stateFor(example);
  const target: FeelingState = { ...state, selected: { type: "feelings", words: [...example.feelings] } };
  const single: FeelingState = { ...state, selected: { type: "feelings", words: [example.feelings[0]] } };
  const contradicted: FeelingState = { ...state, selected: { type: "feelings", words: [example.excluded] } };
  return {
    id, prompt: `${example.scene} Which words fit? Keep all that fit.`, state,
    choices: [
      { label: feelingMessage(single), state: single, misconception: "one_feeling_only" },
      { label: feelingMessage(target), state: target },
      { label: feelingMessage(contradicted), state: contradicted, misconception: "single_clue_certainty" },
    ], correct: 1,
    hints: ["Look at both clues. Which words fit?", "Two feelings can fit. We can ask. A face alone cannot tell us."],
    right: "Both words fit the clues. We can still ask. The person may share more or skip.",
  };
}
export function generateHarmonyTeachingSegment(kind: HarmonyModelKind, spec: HarmonySpec, options: { segmentId: string; avoid?: readonly string[] }): HarmonyTeachingSegment | null {
  if (kind !== "feeling_explorer") return null;
  try {
    const demo = stateFor(spec.demo);
    const selected: FeelingState = { ...demo, selected: { type: "feelings", words: [...spec.demo.feelings] } };
    const question: FeelingState = { ...demo, goal: "question", selected: { type: "question", text: demo.clarifyingQuestion } };
    const guided = task(spec.guided, "together");
    const wrong = guided.choices[0]!.state;
    const segment: HarmonyTeachingSegment = {
      version: "teaching-segment/v1", segmentId: options.segmentId, domain: "sel",
      model: {
        kind, family: "har-01", construct: spec.construct,
        beats: [
          { id: "notice", caption: spec.demo.scene, state: demo },
          { id: "compare", caption: `The clues support ${feelingMessage(selected)}. Both may fit.`, why: spec.why, state: selected },
          { id: "ask", caption: `We can ask: ${demo.clarifyingQuestion} Sharing a feeling or its size is optional.`, state: question },
        ], guided,
        misconception: {
          id: "one_feeling_only", prompt: "Does keeping only this word include all supported possibilities?", state: wrong, claimHolds: false,
          feedbackYes: "That word has support, but another word does too. One feeling does not cancel the other.",
          feedbackNo: "Yes: the set leaves out another supported possibility. A face or a single clue cannot prove the whole feeling.",
          reteach: [{ id: "both", caption: "Compare the two clues with both words. We can keep both and still ask the person.", why: spec.why, state: guided.choices[guided.correct]!.state }],
          fresh: task(spec.fresh, "new-scene"),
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
