export const LEXICAL_MISCONCEPTIONS = ["false_cognate", "sound_or_spelling_alike", "ignores_context_clue", "wrong_category", "word_family_mismatch", "quantity_mismatch"] as const;
export type LexicalMisconception = typeof LEXICAL_MISCONCEPTIONS[number];
export interface LexicalReferent { id: string; meaning: string; glyph: string; description: string; category: string; quantity: number | null }
export interface LexicalEvidence { kind: "picture" | "context" | "morpheme" | "cognate" | "category" | "quantity" | "spelling"; span: string; language: "es" | "en"; explanation: string; referent: string; relation: "supports" | "lookalike_only"; cognateStatus: "true_cognate" | "false_friend" | "not_applicable" }
export interface LexicalSource { id: string; word: string; context: string; medium: "written" | "transcript"; referents: LexicalReferent[]; target: string; evidence: LexicalEvidence[]; requiredEvidence: number[]; family: { word: string; meaning: string }[] }
export interface LexicalChoice { referent: string; evidence: number[] }
export function lexicalSatisfies(source: LexicalSource, choice: LexicalChoice): boolean {
  return source.referents.some(r => r.id === choice.referent) && choice.referent === source.target && source.requiredEvidence.length > 0 && new Set(choice.evidence).size === choice.evidence.length && choice.evidence.length === source.requiredEvidence.length && source.requiredEvidence.every(i => choice.evidence.includes(i)) && choice.evidence.every(i => source.evidence[i]?.relation === "supports" && source.evidence[i]?.referent === choice.referent);
}
export function lexicalLabel(source: LexicalSource, choice: LexicalChoice): string { return source.referents.find(r => r.id === choice.referent)?.meaning ?? "No referent found."; }
export function lexicalDisplay(source: LexicalSource, choice?: LexicalChoice) {
  const selected = source.referents.find(r => r.id === choice?.referent);
  return {
    word: source.word, context: source.context,
    medium: source.medium === "transcript" ? "Fictional transcript and scene description — a complete text equivalent; no video or audio is required." : "Fictional written word map — pictures always have text descriptions.",
    referents: source.referents.map(r => ({ meaning: r.meaning, glyph: r.glyph, description: r.description, category: r.category, quantity: r.quantity === null ? "" : `Quantity: ${r.quantity}.` })),
    evidence: source.evidence.map(e => ({ span: e.span, language: e.language, explanation: e.explanation })),
    family: source.family.map(f => ({ ...f })),
    selected: selected ? { meaning: selected.meaning, description: selected.description, evidence: choice!.evidence.map(i => source.evidence[i]?.explanation ?? "No evidence at this reference.") } : null,
  };
}
