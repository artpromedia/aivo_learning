export const ENTRY_MISCONCEPTIONS = ["home_language_is_proficiency", "global_level_claim", "false_equivalence", "english_mistaken_for_spanish"] as const;
export type EntryMisconception = typeof ENTRY_MISCONCEPTIONS[number];
export interface EntrySource {
  id: string;
  target: "Spanish";
  instruction: "English";
  home: "English (fictional example, not your profile)";
  focus: "notice" | "compare" | "goal";
  cards: { text: string; language: "es" | "en"; context: string }[];
  comparison: string;
  practice: { action: string; count: number; when: string };
}
export interface EntryMove { target: "Spanish" | "English"; instruction: "Spanish" | "English"; card: number; comparison: "this_example" | "all_languages_identical"; goal: "specific_practice" | "global_level" | "home_language_level" }
export function entrySatisfies(source: EntrySource, move: EntryMove): boolean {
  return move.target === source.target && move.instruction === source.instruction && source.cards[move.card]?.language === "es" && move.comparison === "this_example" && move.goal === "specific_practice";
}
export function entryDisplay(source: EntrySource) {
  return {
    target: `Language we are learning: ${source.target}.`,
    instruction: `Language of these instructions: ${source.instruction}.`,
    home: `Home-language comparison: ${source.home}. A home language or interface language does not tell us Spanish proficiency.`,
    cards: source.cards.map(c => ({ ...c, label: c.language === "es" ? "Spanish in this fictional environment" : "English in this fictional environment" })),
    comparison: source.comparison,
    practice: `Practice goal: ${source.practice.action}; ${source.practice.count} examples; ${source.practice.when}. This is a practice plan, not a proficiency level.`,
  };
}
