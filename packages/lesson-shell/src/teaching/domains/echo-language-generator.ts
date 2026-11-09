import { echoMessage, echoClaimHolds } from "./echo-engine.js";
import { echoTeachingSegmentSchema, type EchoTeachingSegment } from "./echo-model.js";
import type { EchoLanguageSpec, LanguageExample } from "./echo-language-specs.js";

export function generateEchoLanguageSegment(spec: EchoLanguageSpec, options: { segmentId: string; avoid?: readonly string[] }): EchoTeachingSegment | null {
  const { kind } = spec;
  const message = (example: LanguageExample) => echoMessage(kind, example.target);
  const task = (example: LanguageExample, id: string) => ({
    id, prompt: example.state.situation, state: example.state,
    choices: [
      { label: echoMessage(kind, example.distractor), state: example.distractor, misconception: example.misconception },
      { label: message(example), state: example.target },
    ], correct: 1, hints: [example.hint], right: example.why,
  });
  const guided = task(spec.guided, "together");
  const fresh = task(spec.fresh, "new-scene");
  const strategy = { direction_scene: "I ask for the missing information", semantic_map: "I compare the word meanings", sentence_builder: "I arrange the words to show the intended meaning", listening_timeline: "I check the captioned sources before choosing a meaning", conversation_map: "For this chosen goal, I add a message linked to my partner's turn", story_sequence: "I check how the events, details and audience fit this plan", sound_contrast: "I compare the reviewed written models, not someone’s production", phrase_contour: "I explore a meaning or access choice without judging a voice", message_composer: "I preview a fictional message; nothing is sent" }[kind];
  const demoAnswer = message(spec.demo);
  const demoCaption = `${strategy}: “${demoAnswer}”${/[.!?]$/.test(demoAnswer) ? "" : "."}`;
  const demoCopy = JSON.stringify([spec.demo.state, spec.demo.target, spec.demo.why, demoCaption]).toLowerCase();
  if ((options.avoid ?? []).some(token => token.trim() && demoCopy.includes(token.trim().toLowerCase()))) return null;
  const family = { direction_scene: "echo-02", semantic_map: "echo-03", sentence_builder: "echo-04", listening_timeline: "echo-05", conversation_map: "echo-06", story_sequence: "echo-07", sound_contrast: "echo-08", phrase_contour: "echo-09", message_composer: "echo-10" }[kind];
  const result = echoTeachingSegmentSchema.safeParse({
    version: "teaching-segment/v1", segmentId: options.segmentId, domain: "communication",
    model: {
      kind, family, construct: spec.construct,
      beats: [
        { id: "scene", caption: spec.demo.state.situation, state: spec.demo.state },
        { id: "compare", caption: demoCaption, why: spec.demo.why, state: spec.demo.target },
      ], guided,
      misconception: {
        id: spec.guided.misconception,
        prompt: `Does “${echoMessage(kind, spec.guided.distractor)}” fit this scene's goal?`,
        state: spec.guided.distractor, claimHolds: echoClaimHolds(kind, spec.guided.distractor),
        feedbackYes: spec.guided.contrast, feedbackNo: spec.guided.contrast,
        reteach: [{ id: "recheck", caption: spec.guided.contrast, why: spec.guided.why, state: spec.guided.target }], fresh,
      },
      practice: { prompt: kind === "message_composer" ? "Use fictional roles and details only. Preview a draft in writing or another mode. Nothing is sent; practice is optional." : "Try another example in writing, or rehearse in a way that works for you. Practice is optional.", modes: ["typed", "spoken"] },
      bridges: [{ interest: "trains", caption: "Like checking a train route, check each part of a message before deciding how it fits together." }],
    },
  });
  return result.success ? result.data : null;
}
