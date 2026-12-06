/**
 * DV7 seed for DB-10 `accommodation_token_mappings`, as data. Each row is a
 * normalized keyword phrase (lower case, single spaces) that maps wording
 * containing it, on word boundaries, to one support token. The in-code mapper
 * runs these rows until signed or agent-reviewed rows exist in the table;
 * the lead loads them as inactive rows (DB-10, DB-19).
 */
import type { SupportToken } from "@aivo/aivo-intelligence-contracts";

export interface AccommodationSeedRow {
  pattern: string;
  match: "keyword";
  supportToken: SupportToken;
  params: Record<string, unknown>;
  locale: "en";
}

const K = (supportToken: SupportToken, ...patterns: string[]): AccommodationSeedRow[] =>
  patterns.map((pattern) => ({ pattern, match: "keyword", supportToken, params: {}, locale: "en" }));

export const ACCOMMODATION_TOKEN_SEED: readonly AccommodationSeedRow[] = [
  ...K("extended_time", "extended time", "extra time", "additional time", "more time", "time and a half", "double time"),
  ...K("read_aloud", "read aloud", "read-aloud", "text to speech", "tts", "oral administration", "read to the student", "read to student", "read to the learner"),
  ...K("speech_to_text", "speech to text", "dictation", "voice typing"),
  ...K("captions", "caption", "captions", "captioned", "captioning", "subtitles"),
  ...K("audio_description", "audio description", "audio described"),
  ...K("large_text", "large print", "large text", "large font", "enlarged print", "enlarged text", "magnification", "magnifier"),
  ...K("high_contrast", "high contrast"),
  ...K("reduced_motion", "reduced motion", "no animation", "no animations"),
  ...K("chunking", "chunk", "chunked", "chunking", "shorter tasks", "shorter assignments", "shorter sections", "break tasks into", "break assignments into"),
  ...K("simplified_language", "simplified language", "simplified directions", "simplified wording", "plain language"),
  ...K("visual_supports", "visual supports", "visual support", "visual cues", "visual aids", "picture supports"),
  ...K("visual_schedule", "visual schedule", "picture schedule"),
  ...K("visual_timer", "visual timer", "time timer"),
  ...K("first_then", "first then", "first/then", "first-then"),
  ...K("transition_warnings", "transition warning", "transition warnings", "transition cues", "advance notice of transitions"),
  ...K("reduced_choices", "reduced choices", "reduced answer choices", "fewer choices", "fewer answer choices", "field of two", "field of 2", "field of three", "field of 3"),
  ...K("movement_breaks", "movement break", "movement breaks", "sensory break", "sensory breaks"),
  ...K("breaks", "frequent breaks", "scheduled breaks", "short breaks", "breaks as needed", "rest breaks"),
  ...K("switch_access", "switch access", "switch scanning"),
  ...K("aac", "aac", "augmentative", "speech generating device", "speech-generating device", "communication device", "communication board"),
  ...K("keyboard_input", "keyboard", "keyboarding", "typed responses", "type responses", "word processor"),
  ...K("scribe", "scribe", "adult writes responses", "adult records responses"),
  ...K("alternative_response", "alternate response", "alternative response", "alternate format", "alternative format", "point to answers", "point to responses", "oral responses", "oral response"),
  ...K("calculator", "calculator"),
  ...K("manipulatives", "manipulatives", "manipulative", "counters", "base ten blocks", "base-ten blocks"),
  ...K("graphic_organizer", "graphic organizer", "graphic organizers", "graphic organiser"),
  ...K("dyslexia_font", "dyslexia font", "dyslexic font", "dyslexia friendly font", "opendyslexic"),
  ...K("low_stimulation", "low stimulation", "low-stimulation", "reduced distractions", "reduced distraction", "reduced stimulation", "distraction free", "distraction-free", "quiet setting", "quiet space", "quiet room", "quiet area", "separate setting"),
  ...K("confirm_before_submit", "confirm before submit", "confirm before submitting"),
  ...K("screen_reader", "screen reader"),
  ...K("haptic_cues", "haptic", "tactile cues", "tactile cue"),
  ...K("cvi_presentation", "cvi", "cortical visual"),
];
