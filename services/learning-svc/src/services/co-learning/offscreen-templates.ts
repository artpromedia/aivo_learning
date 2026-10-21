/**
 * Optional offscreen follow-ups for the co-learning debrief (E1).
 *
 * Each template is short, optional, uses ordinary household materials, and
 * is keyed by subject family — never by a specific lesson — so a science
 * session and a mathematics session pick their own task through the same
 * code path. reviewStatus is honestly `draft_pending_review`: no qualified
 * learning reviewer has signed these off yet; the debrief says so and the
 * adult surface must show it. An observation recorded against a follow-up is
 * supported adult evidence at most (never independent).
 */
export interface OffscreenTemplate {
  key: string;
  version: number;
  subjectFamily: "science" | "math" | "ela" | "general";
  title: string;
  steps: string[];
  materials: string[];
  minutes: number;
  ageBand: { min: number; max: number };
  reviewStatus: "reviewed" | "draft_pending_review";
}

export const OFFSCREEN_TEMPLATES: readonly OffscreenTemplate[] = [
  {
    key: "science.observe-and-sort",
    version: 1,
    subjectFamily: "science",
    title: "Spot it at home",
    steps: [
      "Pick three things from the kitchen or garden (for example a leaf, an onion skin, a slice of fruit).",
      "Ask your child to say which ones were once living and how they can tell.",
      "Ask them to point to one part and explain what it does, using a word from today's lesson.",
    ],
    materials: ["three everyday items from the kitchen or garden"],
    minutes: 10,
    ageBand: { min: 6, max: 14 },
    reviewStatus: "draft_pending_review",
  },
  {
    key: "math.everyday-numbers",
    version: 1,
    subjectFamily: "math",
    title: "Numbers around the house",
    steps: [
      "Find a real number together: a price, a recipe amount, or a count of plates.",
      "Ask your child to solve one small question with it, the way they did in the lesson.",
      "Ask them to explain how they know their answer makes sense.",
    ],
    materials: ["a receipt, recipe, or a handful of household objects"],
    minutes: 10,
    ageBand: { min: 5, max: 14 },
    reviewStatus: "draft_pending_review",
  },
  {
    key: "ela.tell-it-back",
    version: 1,
    subjectFamily: "ela",
    title: "Tell it back",
    steps: [
      "Ask your child to tell you, in their own words or way of communicating, one thing they learned.",
      "Ask one 'why' or 'how' question about it.",
      "Let them choose a way to show it: draw, act out, or point to pictures.",
    ],
    materials: ["paper and a pencil (optional)"],
    minutes: 5,
    ageBand: { min: 4, max: 14 },
    reviewStatus: "draft_pending_review",
  },
  {
    key: "general.teach-me",
    version: 1,
    subjectFamily: "general",
    title: "Teach me one thing",
    steps: [
      "Ask your child to teach you one idea from today's lesson.",
      "Ask them to show you an example.",
      "Say what you learned from them.",
    ],
    materials: [],
    minutes: 5,
    ageBand: { min: 4, max: 14 },
    reviewStatus: "draft_pending_review",
  },
];

const SUBJECT_FAMILY: Array<[RegExp, OffscreenTemplate["subjectFamily"]]> = [
  [/science|biology|chemistry|physics|earth/i, "science"],
  [/math|arith|algebra|geometry|number/i, "math"],
  [/ela|english|reading|writing|literacy|language arts|phonics/i, "ela"],
];

export function subjectFamilyOf(subject: string | null | undefined): OffscreenTemplate["subjectFamily"] {
  for (const [re, family] of SUBJECT_FAMILY) if (subject && re.test(subject)) return family;
  return "general";
}

/** The follow-up for a session's subject (general when the family has none). */
export function offscreenTemplateFor(subject: string | null | undefined): OffscreenTemplate {
  const family = subjectFamilyOf(subject);
  return (
    OFFSCREEN_TEMPLATES.find((t) => t.subjectFamily === family) ??
    OFFSCREEN_TEMPLATES.find((t) => t.subjectFamily === "general")!
  );
}

export function offscreenTemplateByKey(key: string): OffscreenTemplate | null {
  return OFFSCREEN_TEMPLATES.find((t) => t.key === key) ?? null;
}
