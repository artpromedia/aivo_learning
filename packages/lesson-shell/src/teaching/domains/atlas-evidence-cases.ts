import { atlasFactSort, type AtlasCardCopy } from "./atlas-topic-spec-builders.js";
import type { AtlasFamilyId } from "./atlas-engines.js";

/** Accessible records in a supplied case, not observations about the learner. */
export function atlasEvidenceCase(family: AtlasFamilyId, title: string, rule: string, why: string, cards: [string, string, string, AtlasCardCopy?][], source = "Synthetic classroom case records, 2024; not estimates for a real community.") {
  const groups = [...new Set(cards.map(c => c[2]))].map(label => [label, label] as [string, string]);
  return atlasFactSort("evidence_sort", family, title, rule, why, "finding", groups, cards, source, "Which interpretation does this record support?");
}
