export const SPEECH_MISCONCEPTIONS = ["written_stress_changes_meaning", "question_as_statement", "drops_key_word", "accent_as_failure", "restarts_instead_of_repairs", "missing_audience_detail"] as const;
export type SpeechMisconception = typeof SPEECH_MISCONCEPTIONS[number];
export interface SpeechWord { text: string; syllables: string[] }
export interface SpeechSource {
  message: string; purpose: string; audience: string;
  words: SpeechWord[]; focus: number; groups: string[]; neededDetails: string[];
  repair: { original: string; repaired: string; reason: string };
  alternative: string;
  contrast?: { other: SpeechWord; meaning: string; otherMeaning: string };
  capture: "none"; modes: ["text", "aac", "typed"];
}
export interface SpeechPlan { details: string[]; stress: number; intonation: "question" | "statement"; accent: "meaning_first" | "copy_one_model"; repair: "local" | "restart_all" }
export function writtenStress(word: SpeechWord): number {
  const marked = word.syllables.findIndex(s => /[áéíóú]/i.test(s));
  if (marked >= 0) return marked;
  return Math.max(0, word.syllables.length - ((/[aeiouü]$/i.test(word.text) || /[aeiouü][ns]$/i.test(word.text)) ? 2 : 1));
}
export function speechPlanSatisfies(source: SpeechSource, plan: SpeechPlan): boolean {
  const focus = source.words[source.focus];
  return !!focus && source.neededDetails.every(d => plan.details.includes(d)) && plan.stress === writtenStress(focus) && plan.intonation === (source.groups.some(g => g.includes("¿")) ? "question" : "statement") && plan.accent === "meaning_first" && plan.repair === "local";
}
export function speechDisplay(source: SpeechSource) {
  const focus = source.words[source.focus];
  const pattern = (word: SpeechWord) => `${word.text}: ${word.syllables.join("·")} — written stress position ${writtenStress(word) + 1} (${word.syllables[writtenStress(word)]}).`;
  return {
    message: source.message, purpose: source.purpose, audience: source.audience,
    words: source.words.map(pattern),
    focus: focus ? pattern(focus) : "No focus word available.",
    pauses: source.groups.map(text => ({ text, annotation: text.includes("¿") ? /¿(?:qué|quién|cómo|dónde|cuándo|cuánt[oa]s?|por qué)(?=[\s,;:?])/iu.test(text) ? "Written wh-question cue: possible fall ↘; natural patterns vary." : "Written yes/no question cue: possible rise ↗; natural patterns vary." : "Written statement cue: possible fall ↘; natural patterns vary." })),
    repair: source.repair, alternative: source.alternative,
    contrast: source.contrast && focus ? `${focus.text}: ${source.contrast.meaning}. ${pattern(source.contrast.other)} Meaning: ${source.contrast.otherMeaning}. The written contrast changes meaning; a different accent alone does not imply communication failure.` : "These are written word patterns, not a judgment of anyone's voice or accent.",
  };
}
