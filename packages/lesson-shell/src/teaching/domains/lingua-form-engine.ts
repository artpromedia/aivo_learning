export const FORM_MISCONCEPTIONS = ["ignores_time_word", "agreement_mismatch", "address_form_mismatch", "inconsistent_time_frame", "form_without_meaning"] as const;
export type FormMisconception = typeof FORM_MISCONCEPTIONS[number];
export interface FormFeatures {
  number: "singular" | "plural";
  person: "first" | "second" | "third";
  address: "none" | "familiar_one" | "respectful_one" | "familiar_group" | "group";
  time: "present" | "preterite" | "imperfect" | "near_future" | "future";
  meaning: string;
}
export interface FormCandidate { sentence: string; focus: string; features: FormFeatures }
export interface FormSource { id: string; context: string; cue: string; intention: string; required: FormFeatures; reason: string }
export function formSatisfies(source: FormSource, candidate: FormCandidate): boolean {
  return (["number", "person", "address", "time", "meaning"] as const).every(key => candidate.features[key] === source.required[key]);
}
const times = { present: "present", preterite: "completed past event (preterite)", imperfect: "past background or repeated habit (imperfect)", near_future: "planned future (going-to construction)", future: "future (simple future form)" };
const addresses = { none: "not addressing a listener", familiar_one: "one familiar listener; second-person singular verb", respectful_one: "one listener using the agreed respectful form; third-person singular verb", familiar_group: "a group using the agreed familiar plural form; second-person plural verb", group: "a group using the agreed plural address; third-person plural verb" };
function featureText(features: FormFeatures): string { return `${features.number}; ${features.person}-person verb; ${addresses[features.address]}; ${times[features.time]}.`; }
export function formDisplay(source: FormSource, candidate?: FormCandidate) {
  return {
    context: source.context, cue: source.cue, intention: source.intention,
    link: `Cue → intended form: ${featureText(source.required)} ${source.reason}`,
    sentence: candidate?.sentence ?? "", focus: candidate?.focus ?? "",
    features: candidate ? `Selected form: ${featureText(candidate.features)} Meaning: ${candidate.features.meaning}.` : "Choose a whole sentence form that preserves the intended meaning.",
  };
}
