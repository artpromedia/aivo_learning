export const MEDIATION_RELATIONS = ["preserves", "adds_unsupported", "overgeneralizes", "drops_attribution", "literal_word_for_word", "loses_key_detail", "wrong_audience"] as const;
export const MEDIATION_MISCONCEPTIONS = ["unsupported_addition", "overgeneralizes_culture", "drops_source_attribution", "literal_idiom_transfer", "loses_key_detail", "audience_mismatch"] as const;
export type MediationRelation = typeof MEDIATION_RELATIONS[number];
export type MediationMisconception = typeof MEDIATION_MISCONCEPTIONS[number];
export interface MediationReference { card: number; span: number }
export interface MediationCard { title: string; who: string; where: string; when: string; text: string; spans: { start: number; end: number; text: string }[] }
export interface MediationSource { id: string; cards: MediationCard[]; audience: { label: string; language: "en" | "es"; purpose: string }; required: MediationReference[]; relay: string; reason: string }
export interface MediationChoice { text: string; language: "en" | "es"; relation: MediationRelation; audience: string; attribution: boolean; citations: MediationReference[]; reason: string }
export function mediationReferencesValid(source: MediationSource, references: MediationReference[]): boolean {
  return references.length > 0 && new Set(references.map(r => `${r.card}:${r.span}`)).size === references.length && references.every(r => {
    if (!Number.isInteger(r.card) || !Number.isInteger(r.span) || r.card < 0 || r.span < 0) return false;
    const card = source.cards[r.card], span = card?.spans[r.span];
    return !!card && !!span && Number.isInteger(span.start) && Number.isInteger(span.end) && span.start >= 0 && span.end > span.start && span.end <= card.text.length && !!span.text && card.text === card.text.normalize("NFC") && card.text.slice(span.start, span.end) === span.text;
  });
}
export function mediationSatisfies(source: MediationSource, choice: MediationChoice): boolean {
  return choice.relation === "preserves" && choice.attribution && choice.language === source.audience.language && choice.audience === source.audience.label && !!source.relay && choice.text === source.relay && mediationReferencesValid(source, source.required) && mediationReferencesValid(source, choice.citations) && JSON.stringify(choice.citations) === JSON.stringify(source.required);
}
export function mediationMisconception(relation: MediationRelation): MediationMisconception {
  return ({ preserves: "unsupported_addition", adds_unsupported: "unsupported_addition", overgeneralizes: "overgeneralizes_culture", drops_attribution: "drops_source_attribution", literal_word_for_word: "literal_idiom_transfer", loses_key_detail: "loses_key_detail", wrong_audience: "audience_mismatch" } as const)[relation];
}
const relations: Record<MediationRelation, string> = { preserves: "The relay preserves the source meaning, attribution, scope and intended audience.", adds_unsupported: "The relay adds a claim the provided source does not support.", overgeneralizes: "The relay turns a bounded fictional account into an unsupported general rule.", drops_attribution: "The relay loses the source attribution.", literal_word_for_word: "The relay transfers words literally instead of conveying their contextual meaning.", loses_key_detail: "The relay loses a detail required by the audience's purpose.", wrong_audience: "The relay does not fit the planned audience or language." };
export function mediationDisplay(source: MediationSource, choice?: MediationChoice) {
  return {
    notice: "Fictional authored source cards, not authentic quotations or real research. Candidate relays may be intentionally misleading. Statements concern only the named people, place and time. Simulation only — nothing is sent, arranged or purchased.",
    audience: `Target audience: ${source.audience.label}`, purpose: source.audience.purpose, language: source.audience.language,
    cards: source.cards.map(c => ({ title: c.title, who: c.who, where: c.where, when: c.when, text: c.text })),
    selected: choice?.text ?? "", selectedLanguage: choice?.language ?? source.audience.language,
    citations: choice?.citations.flatMap(r => { const card = source.cards[r.card], span = card?.spans[r.span]; return card && span ? [{ label: `Source ${r.card + 1} — ${card.who}`, text: span.text }] : []; }) ?? [],
    relation: choice ? relations[choice.relation] : "", reason: choice?.reason ?? "",
  };
}
