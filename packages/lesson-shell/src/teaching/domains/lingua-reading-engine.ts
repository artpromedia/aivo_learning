export const READING_MISCONCEPTIONS = ["keyword_without_answer", "gloss_as_claim", "inference_beyond_text", "detail_as_main_idea", "author_reader_confusion", "false_cognate", "reverses_text_order", "chart_unit_confusion", "source_conflation"] as const;
export type ReadingMisconception = typeof READING_MISCONCEPTIONS[number];
export type ReadingClaimKind = "stated" | "inferred" | "reader_opinion" | "gloss";
export interface ReadingClaim { kind: ReadingClaimKind; spans: number[] }
export interface ReadingSource {
  title: string;
  original: string;
  spans: { text: string; source: string }[];
  glosses: { word: string; gloss: string }[];
  structure: { kind: "sequence" | "main" | "detail" | "compare" | "chart"; spans: number[] }[];
  anchors: { detail: string; value: string; kind: "stated" | "inferred"; spans: number[] }[];
}
export function readingSupported(source: ReadingSource, option: { detail: string; value: string; claim?: ReadingClaim }): boolean {
  const claim = option.claim;
  return !!claim && claim.spans.length > 0 && new Set(claim.spans).size === claim.spans.length && source.anchors.some(a => a.detail === option.detail && a.value === option.value && a.kind === claim.kind && a.spans.length === claim.spans.length && a.spans.every(s => claim.spans.includes(s)));
}
export function readingLabel(option: { message: string; claim?: ReadingClaim }): string {
  const kinds = { stated: "Text states", inferred: "Reader inference", reader_opinion: "Reader opinion", gloss: "Gloss suggestion" };
  return option.claim ? `${option.message} — ${kinds[option.claim.kind]}; ${option.claim.spans.length ? option.claim.spans.map(s => `Span ${s + 1}`).join(", ") : "no source span"}.` : option.message;
}
export function readingDisplay(source: ReadingSource, option?: { detail: string; value: string; claim?: ReadingClaim }) {
  const names = { sequence: "Sequence", main: "Main idea", detail: "Supporting details", compare: "Compare sources", chart: "Chart labels and values" };
  return {
    title: source.title,
    spans: source.spans.map((span, i) => ({ ...span, number: i + 1, label: `Span ${i + 1} — ${span.source}` })),
    glosses: source.glosses,
    structure: source.structure.map(part => ({ label: names[part.kind], spans: part.spans.map(s => `Span ${s + 1}`).join(" → ") })),
    selectedEvidence: option?.claim?.spans.map(s => s + 1) ?? [],
    claim: option?.claim ? readingLabel({ message: "Claim", claim: option.claim }) : "No claim selected yet.",
    support: option ? readingSupported(source, option) ? "The cited source spans support this claim type and meaning." : "These source spans do not support this claim type and meaning." : "Choose a claim with its source spans; a gloss is not a source claim.",
  };
}
