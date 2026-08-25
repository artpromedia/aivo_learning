/**
 * Runtime guard: patterns that mark a document as unpublishable draft
 * material. `scripts/check-public-claims.mjs` is the exhaustive build-time
 * authority; this subset exists so a draft that somehow reaches a deployed
 * image is withheld at request time instead of rendered.
 *
 * Lives in lib (not content/legal): the build-time auditor scans the content
 * directory as publishable text, and a pattern registry's own regex literals
 * must never be scanned as if they were claims.
 */
const DRAFT_MARKERS: { re: RegExp; label: string }[] = [
  { re: /\[Date\]/, label: "[Date] placeholder" },
  { re: /\[confirm/i, label: "bracketed confirm placeholder" },
  { re: /confirm before publishing/i, label: "confirm-before-publishing instruction" },
  { re: /confirm\/adjust/i, label: "confirm/adjust instruction" },
  { re: /template to populate/i, label: "template-to-populate instruction" },
  { re: /populate and (keep|maintain)/i, label: "populate-and-maintain instruction" },
  { re: /populate with the specific/i, label: "populate-with instruction" },
  { re: /state your (committed )?(rpo|rto)/i, label: "state-your-RPO/RTO instruction" },
  { re: /\[(In progress|Planned|Available|If pursued|Timeline|Observation window|Cadence|Region)/i, label: "bracketed status placeholder" },
  { re: /\[\d+(?:[–-]\d+)?\]\s*(days|months|business days|h\b|m\b)/i, label: "bracketed numeric placeholder" },
  { re: /RPO \[\d+h?\]|RTO \[\d+h?\]/i, label: "bracketed RPO/RTO placeholder" },
  { re: /\((Consider|Ensure|Maintain|Populate|Confirm)\b[^)]*\)/, label: "internal drafting note" },
  { re: /\bTODO\b|\bFIXME\b|\bHACK\b/, label: "TODO/FIXME/HACK marker" },
  { re: /\[participates \/ does not/i, label: "unresolved participation placeholder" },
];

/** Returns human-readable violation labels for draft markers found in a legal markdown document. */
export function findLegalContentViolations(md: string): string[] {
  const found: string[] = [];
  for (const { re, label } of DRAFT_MARKERS) {
    if (re.test(md)) found.push(label);
  }
  return found;
}
