import type { LinguaLine, LinguaOption, ListeningMisconception, RegisterMisconception, LinguaInteraction, LinguaAddress } from "./lingua-engine.js";
import { LINGUA_LISTENING_SPECS } from "./lingua-listening-specs.js";
import { LINGUA_INTERACTION_SPECS } from "./lingua-interaction-specs.js";
import { LINGUA_READING_SPECS } from "./lingua-reading-specs.js";
import type { ReadingSource, ReadingMisconception } from "./lingua-reading-engine.js";
import { LINGUA_SPEECH_SPECS } from "./lingua-speech-specs.js";
import type { SpeechSource, SpeechMisconception } from "./lingua-speech-engine.js";

import { LINGUA_ENTRY_SPECS } from "./lingua-entry-specs.js";
import type { EntrySource, EntryMisconception } from "./lingua-entry-engine.js";

import { LINGUA_FORM_SPECS } from "./lingua-form-specs.js";
import type { FormSource, FormMisconception } from "./lingua-form-engine.js";
import { LINGUA_LEXICAL_SPECS } from "./lingua-lexical-specs.js";
import type { LexicalSource, LexicalMisconception } from "./lingua-lexical-engine.js";
import { LINGUA_SCRIPT_SPECS } from "./lingua-script-specs.js";
import type { ScriptSource, ScriptMisconception } from "./lingua-script-engine.js";
import { LINGUA_COMPOSER_SPECS } from "./lingua-composer-specs.js";
import type { ComposerSource, ComposerMisconception } from "./lingua-composer-engine.js";

import { LINGUA_MEDIATION_SPECS } from "./lingua-mediation-specs.js";
import type { MediationSource, MediationMisconception } from "./lingua-mediation-engine.js";

export interface LinguaExample {
  prompt: string;
  lines: LinguaLine[];
  options: LinguaOption[];
  goal: { detail: string; value: string };
  register: LinguaAddress | "not_applicable";
  interaction?: LinguaInteraction;
  reading?: ReadingSource;
  speech?: SpeechSource;
  entry?: EntrySource;
  form?: FormSource;
  lexical?: LexicalSource;
  script?: ScriptSource;
  mediation?: MediationSource;
  composer?: ComposerSource;
  explanation: string;
  misconceptions?: Readonly<Record<number, ListeningMisconception | RegisterMisconception | ReadingMisconception | SpeechMisconception | EntryMisconception | FormMisconception | LexicalMisconception | ScriptMisconception | ComposerMisconception | MediationMisconception>>;
}
export interface LinguaSpec {
  kind: "lingua_mediation_bridge" | "lingua_composer" | "lingua_script_board" | "lingua_lexical_map" | "lingua_form_builder" | "lingua_entry_map" | "lingua_listening_timeline" | "lingua_register_roleplay" | "lingua_text_reader" | "lingua_speech_rehearsal";
  construct: string;
  demo: LinguaExample;
  guided: LinguaExample;
  fresh: LinguaExample;
  /**
   * Parallel example sets for the same construct, tried in order when the
   * primary set shows an answer the lesson scores. Each is a complete set:
   * a parallel never mixes in a scene from the set it replaces.
   */
  parallels?: readonly { demo: LinguaExample; guided: LinguaExample; fresh: LinguaExample }[];
}
export const LINGUA_SPECS: Readonly<Record<string, LinguaSpec>> = {
  "aivo.world-languages.4.spoken-announcement-details": {
    kind: "lingua_listening_timeline", construct: "Fill in a plan from an announcement",
    demo: {
      prompt: "Read the school announcement transcript. Which room should the art group use?",
      lines: [{ speaker: "School announcer", text: "El grupo de arte se reúne en la sala dos. El grupo de música va a la sala tres.", purpose: "Tell each group its meeting room." }],
      options: [{ message: "La sala tres.", detail: "Art meeting room", value: "three", evidence: 0 }, { message: "La sala dos.", detail: "Art meeting room", value: "two", evidence: 0 }],
      goal: { detail: "Art meeting room", value: "two" }, register: "not_applicable",
      explanation: "The art group is linked to room two. Room three belongs to the music group in the same announcement.",
    },
    guided: {
      prompt: "Read the trip announcement transcript. Which day should you put on the museum plan?",
      lines: [{ speaker: "Trip organizer", text: "La visita al museo es el jueves. El viernes no hay visita.", purpose: "Confirm the day of the museum trip." }],
      options: [{ message: "El viernes.", detail: "Museum trip day", value: "Friday", evidence: 0 }, { message: "El jueves.", detail: "Museum trip day", value: "Thursday", evidence: 0 }],
      goal: { detail: "Museum trip day", value: "Thursday" }, register: "not_applicable",
      explanation: "The visit is on Thursday. The second sentence says there is no visit on Friday; hearing a day mentioned is not enough.",
    },
    fresh: {
      prompt: "Read the club announcement transcript. Where should the reading group meet?",
      lines: [{ speaker: "Club organizer", text: "El club de lectura se reúne en la biblioteca. El gimnasio está cerrado.", purpose: "Give the reading group's meeting place." }],
      options: [{ message: "En el gimnasio.", detail: "Reading meeting place", value: "gym", evidence: 0 }, { message: "En la biblioteca.", detail: "Reading meeting place", value: "library", evidence: 0 }],
      goal: { detail: "Reading meeting place", value: "library" }, register: "not_applicable",
      explanation: "The reading group meets in the library. The gym is mentioned only to say it is closed.",
    },
  },
  ...LINGUA_LISTENING_SPECS,
  ...LINGUA_INTERACTION_SPECS,
  ...LINGUA_READING_SPECS,
  ...LINGUA_SPEECH_SPECS,
  ...LINGUA_ENTRY_SPECS,
  ...LINGUA_FORM_SPECS,
  ...LINGUA_LEXICAL_SPECS,
  ...LINGUA_SCRIPT_SPECS,
  ...LINGUA_COMPOSER_SPECS,
  ...LINGUA_MEDIATION_SPECS,
};
