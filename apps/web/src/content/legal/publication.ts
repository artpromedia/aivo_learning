/**
 * Publication registry for the public legal / compliance documents.
 *
 * Every document under `src/content/legal/*.md` must have a record here.
 * `LegalPage` refuses to render a document unless its record says
 * `published` AND the markdown itself passes `findLegalContentViolations`
 * (no drafting instructions, no bracketed placeholders, no
 * confirm-before-publishing notes). A withheld document renders an honest
 * notice instead of draft text.
 *
 * This registry records *publication state*, not legal sign-off. External
 * assurance work (counsel review, SOC 2 report, ACR approval) is tracked in
 * docs/compliance/external-blockers.md and must never be marked complete
 * from code.
 */

export const LEGAL_KEYS = [
  "privacy",
  "terms",
  "cookie",
  "coppa",
  "ferpa",
  "accessibility",
  "security",
  "trust",
  "delete-account",
] as const;

export type LegalKey = (typeof LEGAL_KEYS)[number];

export type LegalPublicationStatus = "published" | "draft";

export interface LegalPublicationRecord {
  status: LegalPublicationStatus;
  /** Date the content was last materially revised (rendered in the page hero). */
  lastUpdated: string;
  /** One-line description used for the page's meta description and canonical metadata. */
  summary: string;
}

export const LEGAL_PUBLICATION: Record<LegalKey, LegalPublicationRecord> = {
  privacy: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How AIVO Learning collects, uses, protects, and deletes personal information.",
  },
  terms: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "The terms that govern use of AIVO Learning's services.",
  },
  cookie: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "The cookies and similar technologies AIVO Learning actually uses, and your choices.",
  },
  coppa: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How AIVO Learning protects children's privacy under COPPA.",
  },
  ferpa: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How AIVO Learning protects student education records under FERPA.",
  },
  accessibility: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "AIVO Learning's accessibility target, tested assistive-technology combinations, and known limitations.",
  },
  security: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "The security safeguards protecting learner and family data, and what is still in progress.",
  },
  trust: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "Every assurance claim AIVO Learning makes, each labeled with its real evidence status.",
  },
  "delete-account": {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How to delete an AIVO Learning account and what happens to the data.",
  },
};

/**
 * Runtime guard: patterns that mark a document as unpublishable draft
 * material. `scripts/check-public-claims.mjs` is the exhaustive build-time
 * authority; this subset exists so a draft that somehow reaches a deployed
 * image is withheld at request time instead of rendered.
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
