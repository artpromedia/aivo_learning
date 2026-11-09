import type { AacState, CommunicationFunction, EchoModelKind } from "./echo-engine.js";
import { aacFunction, aacMessage } from "./echo-engine.js";
import { aacBoardModelSchema, type EchoSceneModel, type EchoTeachingSegment } from "./echo-model.js";
import { generateEchoLanguageSegment } from "./echo-language-generator.js";
import type { EchoLanguageSpec } from "./echo-language-specs.js";

export interface AacExample {
  situation: string;
  words: string[];
  function: CommunicationFunction;
  alternative: string[];
}
export interface EchoAacSpec {
  construct: string;
  demo: AacExample;
  guided: AacExample;
  fresh: AacExample;
  why: string;
}
export type EchoSpec<K extends EchoModelKind = EchoModelKind> = K extends "aac_board" ? EchoAacSpec : Extract<EchoLanguageSpec["kind"], K> extends never ? never : EchoLanguageSpec;

function board(example: AacExample): AacState {
  const words = [...new Set([...example.words, ...example.alternative])];
  return {
    cells: words.map((word, i) => ({ id: `c${i}`, word, category: /^(who|what|where|when|why|how)$/.test(word) ? "question" as const : i === 0 ? "core" as const : "fringe" as const })),
    selected: [], situation: example.situation,
    goal: { function: example.function, words: example.words },
  };
}
function select(state: AacState, words: string[]): AacState {
  return { ...state, selected: words.map(word => state.cells.find(c => c.word === word)!.id) };
}
function task(example: AacExample, id: string): Extract<EchoSceneModel, { kind: "aac_board" }>["guided"] {
  const state = board(example);
  const target = select(state, example.words);
  const distractor = select(state, example.alternative);
  return {
    id, prompt: example.situation, state,
    choices: [
      { label: aacMessage(distractor), state: distractor, misconception: aacFunction(target) === aacFunction(distractor) ? "message_detail_mismatch" : "request_vs_comment" },
      { label: aacMessage(target), state: target },
    ], correct: 1,
    hints: [`Think about the message needed here: ${example.words.join(" ")}.`],
    right: `The board says “${aacMessage(target)}”. That gives the partner the message needed here.`,
  };
}
export function generateEchoTeachingSegment(kind: EchoModelKind, spec: EchoAacSpec | EchoLanguageSpec, options: { segmentId: string; avoid?: readonly string[] }): EchoTeachingSegment | null {
  if ("kind" in spec) return kind === spec.kind ? generateEchoLanguageSegment(spec, options) : null;
  if (kind !== "aac_board") return null;
  const demoText = spec.demo.words.join(" ");
  const avoid = (options.avoid ?? []).map(token => token.trim().toLowerCase()).filter(Boolean);
  if (avoid.some(token => demoText.toLowerCase().includes(token))) return null;
  const empty = board(spec.demo);
  const message = select(empty, spec.demo.words);
  const guided = task(spec.guided, "together");
  const wrong = guided.choices[0]!.state;
  const segment: EchoTeachingSegment = {
    version: "teaching-segment/v1", segmentId: options.segmentId, domain: "communication",
    model: {
      kind, family: "echo-01", construct: spec.construct,
      beats: [
        { id: "scene", caption: spec.demo.situation, state: empty },
        { id: "message", caption: `I choose the words “${demoText}”. The partner can read this message.`, why: spec.why, state: message },
      ], guided,
      misconception: {
        id: guided.choices[0]!.misconception!, prompt: `Does “${aacMessage(wrong)}” give the message needed in this scene?`, state: wrong, claimHolds: false,
        feedbackYes: `“${aacMessage(wrong)}” is a valid message, but this scene needs “${spec.guided.words.join(" ")}”.`,
        feedbackNo: `Yes. “${aacMessage(wrong)}” has a different meaning from “${spec.guided.words.join(" ")}”.`,
        reteach: [{ id: "compare", caption: `Compare “${aacMessage(wrong)}” with “${spec.guided.words.join(" ")}”. The word choices change what the partner understands.`, why: "Any communication mode can carry a message. Here we are looking at its meaning, not speech.", state: guided.choices[guided.correct]!.state }],
        fresh: task(spec.fresh, "new-scene"),
      },
      practice: { prompt: "Try a message for a fictional partner, or skip practice. Choose the way that works for you.", modes: ["aac", "typed", "spoken"] },
      bridges: [
        { interest: "trains", caption: "Like choosing a destination on a train map, choose words for where your message needs to go." },
        { interest: "space", caption: "An astronaut can use a message board too. The words carry the meaning, not the way they are shared." },
        { interest: "dinosaurs", caption: "Imagine sharing a dinosaur discovery on a board. A noticing message can share an idea without asking for anything." },
      ],
    },
  };
  return aacBoardModelSchema.safeParse(segment.model).success ? segment : null;
}
