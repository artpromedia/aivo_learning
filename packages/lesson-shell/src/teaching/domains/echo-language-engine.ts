import type { ConversationState, StoryState } from "./echo-discourse-engine.js";
import type { SoundState, ContourState, ComposerState } from "./echo-awareness-engine.js";

export const DIRECTION_MISCONCEPTIONS = ["guess_missing_detail", "reverse_action_order", "ignore_condition"] as const;
export const SEMANTIC_MISCONCEPTIONS = ["one_feature_is_enough", "ignore_defining_feature", "opposite_means_same", "topic_is_definition"] as const;
export const SENTENCE_MISCONCEPTIONS = ["time_does_not_change_verb", "one_and_many_same", "connector_no_meaning", "word_order_no_meaning"] as const;
export const LISTENING_MISCONCEPTIONS = ["nearby_detail_is_support", "literal_only", "one_example_proves_all", "source_format_proves_truth", "reverse_event_order"] as const;
function sameContext(a: object, b: object, omitted: string[]): boolean {
  const context = (s: object) => JSON.stringify(Object.fromEntries(Object.entries(s).filter(([key]) => !omitted.includes(key))));
  return context(a) === context(b);
}

export interface DirectionState {
  situation: string;
  objects: { id: string; name: string; color: string; size: "small" | "large"; position: string }[];
  instructions: { verb: "point" | "move"; objectRef: string; relation?: string }[];
  connector: "first-then" | "before" | "after" | "if";
  condition: boolean;
  goal: { mode: "follow" | "clarify"; missing: "place" | "object" | "order" | null };
  selectedOrder: number[];
  question: "place" | "object" | "order" | null;
  guessedPlace?: string;
}
export function directionOrder(s: DirectionState): number[] {
  const order = s.instructions.map((_, i) => i);
  return s.connector === "if" && !s.condition ? [] : s.connector === "after" ? order.reverse() : order;
}
export function directionAction(s: DirectionState, index: number): string {
  const step = s.instructions[index]!;
  const object = s.objects.find(o => o.id === step.objectRef)!;
  return step.verb === "point" ? `Point to the ${object.name}` : `Move the ${object.name} to ${step.relation ?? s.guessedPlace ?? "an unspecified place"}`;
}
export function directionMessage(s: DirectionState): string {
  if (s.question === "object") return "Which object do you mean?";
  if (s.question === "order") return "Which action comes first?";
  if (s.question === "place") return `Where should the ${s.objects.find(o => o.id === s.instructions[0]!.objectRef)!.name} go?`;
  return s.selectedOrder.map(i => directionAction(s, i)).join("; ") || "Wait for the condition";
}
export function directionResult(s: DirectionState) {
  const result = s.objects.map(o => ({ ...o }));
  for (const i of s.selectedOrder) {
    const step = s.instructions[i]!;
    if (step.verb === "move" && (step.relation || s.guessedPlace)) result.find(o => o.id === step.objectRef)!.position = step.relation ?? s.guessedPlace!;
  }
  return result;
}
export function directionFits(task: DirectionState, response: DirectionState): boolean {
  if (!sameContext(task, response, ["selectedOrder", "question", "guessedPlace"])) return false;
  return task.goal.mode === "clarify" ? response.question === task.goal.missing && response.selectedOrder.length === 0 :
    response.question === null && !response.guessedPlace && JSON.stringify(response.selectedOrder) === JSON.stringify(directionOrder(task));
}

export const FEATURE_KEYS = ["category", "function", "parts", "location", "attribute"] as const;
export type SemanticFeatures = Record<typeof FEATURE_KEYS[number], string>;
export interface SemanticState {
  situation: string; targetWord: string; features: SemanticFeatures;
  candidates: { word: string; features: SemanticFeatures }[];
  relation: "category" | "synonym" | "antonym";
  focus: (typeof FEATURE_KEYS[number])[];
  selectedWord: string | null;
}
const WORD_RELATIONS: Record<string, { synonym: string; antonym: string }> = {
  hot: { synonym: "warm", antonym: "cold" }, fast: { synonym: "quick", antonym: "slow" },
  full: { synonym: "filled", antonym: "empty" }, quiet: { synonym: "silent", antonym: "loud" },
};
export function semanticMatches(s: SemanticState): string[] {
  return s.candidates.filter(c => s.relation === "category" ? s.focus.every(key => c.features[key] === s.features[key]) : WORD_RELATIONS[s.targetWord]?.[s.relation] === c.word).map(c => c.word);
}
export function semanticRelation(s: SemanticState): string {
  return s.relation === "synonym" ? "similar meaning" : s.relation === "antonym" ? "opposite meaning" : "matching features";
}
export function semanticFits(task: SemanticState, response: SemanticState): boolean {
  return sameContext(task, response, ["selectedWord"]) && response.selectedWord !== null && semanticMatches(task).includes(response.selectedWord);
}

export type SentenceTime = "past" | "now" | "future";
export type ClauseMeaning = "cause" | "contrast" | "time" | "condition";
export interface SentenceState {
  situation: string;
  units: { id: string; text: string; role: "subject" | "verb" | "object" | "connector" | "clause" | "ending" }[];
  order: string[]; time: SentenceTime; number: "one" | "many";
  connectorMeaning: ClauseMeaning | null;
  goal: { mode: "plural" | "sentence"; noun: string; subject: string; verb: string; object: string; clause: string | null };
}
const VERBS: Record<string, { past: string; one: string; many: string }> = {
  carry: { past: "carried", one: "carries", many: "carry" }, cross: { past: "crossed", one: "crosses", many: "cross" },
  plant: { past: "planted", one: "plants", many: "plant" }, open: { past: "opened", one: "opens", many: "open" },
  walk: { past: "walked", one: "walks", many: "walk" }, paint: { past: "painted", one: "paints", many: "paint" },
  pack: { past: "packed", one: "packs", many: "pack" }, visit: { past: "visited", one: "visits", many: "visit" },
  read: { past: "read", one: "reads", many: "read" }, build: { past: "built", one: "builds", many: "build" },
};
export function sentenceVerb(lemma: string, time: SentenceTime, number: "one" | "many"): string {
  const forms = VERBS[lemma];
  if (!forms) return "";
  return time === "future" ? `will ${lemma}` : time === "past" ? forms.past : forms[number];
}
export function regularPlural(noun: string): string {
  return /[^aeiou]y$/.test(noun) ? `${noun.slice(0, -1)}ies` : /(?:s|x|z|ch|sh)$/.test(noun) ? `${noun}es` : `${noun}s`;
}
export const CLAUSE_CONNECTORS: Record<ClauseMeaning, string> = { cause: "because", contrast: "although", time: "while", condition: "if" };
export function sentenceMessage(s: SentenceState): string { return s.order.map(id => s.units.find(u => u.id === id)!.text).join(" "); }
export function sentenceExpected(s: SentenceState): string {
  if (s.goal.mode === "plural") return s.number === "many" ? regularPlural(s.goal.noun) : s.goal.noun;
  const get = (id: string) => s.units.find(u => u.id === id)!.text;
  return [get(s.goal.subject), sentenceVerb(s.goal.verb, s.time, s.number), get(s.goal.object), ...(s.connectorMeaning && s.goal.clause ? [CLAUSE_CONNECTORS[s.connectorMeaning], get(s.goal.clause)] : [])].join(" ");
}
export function sentenceFacts(s: SentenceState) {
  const verb = s.order.map(id => s.units.find(u => u.id === id)!).find(u => u.role === "verb");
  const connector = s.order.map(id => s.units.find(u => u.id === id)!).find(u => u.role === "connector");
  return { verbFits: !verb || verb.text === sentenceVerb(s.goal.verb, s.time, s.number), relation: Object.entries(CLAUSE_CONNECTORS).find(([, word]) => connector?.text === word)?.[0] ?? null };
}
export function sentenceFits(task: SentenceState, response: SentenceState): boolean { return sameContext(task, response, ["order"]) && sentenceMessage(response) === sentenceExpected(task); }

export interface ListeningFact { key: string; value: string }
export interface ListeningState {
  situation: string;
  segments: { id: string; speaker: string; text: string; facts: ListeningFact[]; medium: "text" | "chart" | "notice"; checked: boolean }[];
  questionType: "main idea" | "detail" | "sequence" | "inference" | "idiom" | "fact-opinion";
  meanings: { id: string; text: string; evidenceSegment: string[]; claim: ListeningFact; reading: "literal" | "intended" }[];
  rules: { when: ListeningFact; then: ListeningFact }[];
  goal: { key: string; minimumSources: number; requireChecked: boolean };
  selectedMeaning: string | null;
}
export const LISTENING_IDIOMS: Readonly<Record<string, string>> = { "break the ice": "start a friendly conversation", "on the same page": "understand the same plan", "a piece of cake": "easy to do" };
export function listeningEvidence(s: ListeningState, meaningId: string): string[] {
  const meaning = s.meanings.find(m => m.id === meaningId);
  if (!meaning || meaning.claim.key !== s.goal.key) return [];
  const eligible = s.segments.filter(segment => meaning.evidenceSegment.includes(segment.id) && (!s.goal.requireChecked || segment.checked));
  const facts = eligible.flatMap(segment => segment.facts);
  const derived = [...facts];
  for (const rule of s.rules) if (facts.some(f => f.key === rule.when.key && f.value === rule.when.value)) derived.push(rule.then);
  if (s.questionType === "sequence") derived.push({ key: "sequence", value: eligible.flatMap(segment => segment.facts.filter(f => f.key === "event").map(f => f.value)).join(" then ") });
  if (s.questionType === "idiom") for (const fact of facts) if (fact.key === "expression" && LISTENING_IDIOMS[fact.value] && meaning.reading === "intended") derived.push({ key: "meaning", value: LISTENING_IDIOMS[fact.value]! });
  if (s.questionType === "fact-opinion") for (const segment of eligible) derived.push({ key: "statement kind", value: /\b(best|favorite|I think)\b/i.test(segment.text) ? "opinion" : "fact" });
  if (!derived.some(f => f.key === meaning.claim.key && f.value === meaning.claim.value)) return [];
  if (s.questionType === "sequence") return eligible.filter(segment => segment.facts.some(f => f.key === "event")).map(segment => segment.id);
  return eligible.filter(segment => {
    const values = [...segment.facts];
    for (const rule of s.rules) if (segment.facts.some(f => f.key === rule.when.key && f.value === rule.when.value)) values.push(rule.then);
    if (s.questionType === "idiom" && meaning.reading === "intended") for (const f of segment.facts) if (f.key === "expression" && LISTENING_IDIOMS[f.value]) values.push({ key: "meaning", value: LISTENING_IDIOMS[f.value]! });
    if (s.questionType === "fact-opinion") values.push({ key: "statement kind", value: /\b(best|favorite|I think)\b/i.test(segment.text) ? "opinion" : "fact" });
    return values.some(f => f.key === meaning.claim.key && f.value === meaning.claim.value);
  }).map(segment => segment.id);
}
export function listeningFits(task: ListeningState, response: ListeningState): boolean {
  return sameContext(task, response, ["selectedMeaning"]) && !!response.selectedMeaning && listeningEvidence(task, response.selectedMeaning).length >= task.goal.minimumSources;
}
export function listeningMessage(s: ListeningState): string { return s.meanings.find(m => m.id === s.selectedMeaning)?.text ?? ""; }
export type EchoLanguageKind = "direction_scene" | "semantic_map" | "sentence_builder" | "listening_timeline" | "conversation_map" | "story_sequence" | "sound_contrast" | "phrase_contour" | "message_composer";
export type EchoLanguageState = DirectionState | SemanticState | SentenceState | ListeningState | ConversationState | StoryState | SoundState | ContourState | ComposerState;
