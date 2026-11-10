import type { LinguaLine, LinguaOption, ListeningMisconception } from "./lingua-engine.js";
import { LINGUA_LISTENING_SPECS } from "./lingua-listening-specs.js";

export interface LinguaExample {
  prompt: string;
  lines: LinguaLine[];
  options: LinguaOption[];
  goal: { detail: string; value: string };
  register: "tú" | "usted" | "not_applicable";
  explanation: string;
  misconceptions?: Readonly<Record<number, ListeningMisconception>>;
}
export interface LinguaSpec {
  kind: "lingua_listening_timeline" | "lingua_register_roleplay";
  construct: string;
  demo: LinguaExample;
  guided: LinguaExample;
  fresh: LinguaExample;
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
  "aivo.world-languages.1.ask-answer-names": {
    kind: "lingua_register_roleplay", construct: "Trade names using a question card",
    demo: {
      prompt: "In this pretend exchange, Ana gives her name and asks yours. Use the role card: your name is Luis.",
      lines: [{ speaker: "Ana", text: "Me llamo Ana. ¿Cómo te llamas?", purpose: "Give a name and ask the partner's name." }],
      options: [{ message: "Me llamo Ana.", detail: "Role card name", value: "Ana", evidence: 0 }, { message: "Me llamo Luis.", detail: "Role card name", value: "Luis", evidence: 0 }],
      goal: { detail: "Role card name", value: "Luis" }, register: "tú",
      explanation: "Ana has already given her name. The role card says Luis, so the reply gives Luis's name rather than copying Ana's.",
    },
    guided: {
      prompt: "Now the pretend partner is Leo. Your new role card says Sara. Choose a reply that gives your role's name.",
      lines: [{ speaker: "Leo", text: "Hola, soy Leo. ¿Cómo te llamas?", purpose: "Introduce himself and ask for a name." }],
      options: [{ message: "Me llamo Leo.", detail: "Role card name", value: "Leo", evidence: 0 }, { message: "Me llamo Sara.", detail: "Role card name", value: "Sara", evidence: 0 }],
      goal: { detail: "Role card name", value: "Sara" }, register: "tú",
      explanation: "Sara is the name on your role card. Leo is the partner's name. Saying the partner's name does not answer for your role.",
    },
    fresh: {
      prompt: "A new pretend partner, Eva, asks your name. Your role card now says Omar. What can you say?",
      lines: [{ speaker: "Eva", text: "Soy Eva. ¿Cómo te llamas?", purpose: "Ask the partner's name after giving her own." }],
      options: [{ message: "Soy Eva.", detail: "Role card name", value: "Eva", evidence: 0 }, { message: "Soy Omar.", detail: "Role card name", value: "Omar", evidence: 0 }],
      goal: { detail: "Role card name", value: "Omar" }, register: "tú",
      explanation: "Soy Omar gives your role's name. Soy Eva would repeat the partner's name. You can also decline to share a real name; this scene uses fictional names only.",
    },
  },
  ...LINGUA_LISTENING_SPECS,
};
