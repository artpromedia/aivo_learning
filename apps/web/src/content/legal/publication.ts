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
 * assurance work (counsel review, the SOC 2 engagement, ACR approval) must never be marked complete
 * from code; it is tracked in docs/compliance/external-blockers.md.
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
  /** Governed claims (@aivo/public-claims-registry ids) this document renders; exposed as data-claim-ids in development and test builds. */
  claimIds: readonly string[];
}

export const LEGAL_PUBLICATION: Record<LegalKey, LegalPublicationRecord> = {
  privacy: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How AIVO Learning collects, uses, protects, and deletes personal information.",
    claimIds: ["no-third-party-model-training", "virtual-brain-governance", "encryption", "subprocessors"],
  },
  terms: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "The terms that govern use of AIVO Learning's services.",
    claimIds: ["pricing-trial"],
  },
  cookie: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "The cookies and similar technologies AIVO Learning actually uses, and your choices.",
    claimIds: [],
  },
  coppa: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How AIVO Learning protects children's privacy under COPPA.",
    claimIds: ["coppa-practices", "no-third-party-model-training"],
  },
  ferpa: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How AIVO Learning protects student education records under FERPA.",
    claimIds: ["ferpa-practices"],
  },
  accessibility: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "AIVO Learning's accessibility target, tested assistive-technology combinations, and known limitations.",
    claimIds: ["wcag-target", "acr-vpat", "accessibility-at-support"],
  },
  security: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "The security safeguards protecting learner and family data, and what is still in progress.",
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "encryption", "mfa", "rbac", "backups", "restore-testing", "no-third-party-model-training", "model-disclosure"], // ids, never prose
  },
  trust: {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "Every assurance claim AIVO Learning makes, each labeled with its real evidence status.",
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "wcag-target", "acr-vpat", "coppa-practices", "ferpa-practices", "subprocessors", "no-third-party-model-training", "no-emotion-inference", "virtual-brain-governance", "model-disclosure", "research-relationships"], // ids, never prose
  },
  "delete-account": {
    status: "published",
    lastUpdated: "August 15, 2026",
    summary: "How to delete an AIVO Learning account and what happens to the data.",
    claimIds: [],
  },
};

/**
 * The runtime draft-marker guard lives in `@/lib/legal-publication-guard` —
 * NOT here. This module is scanned by `scripts/check-public-claims.mjs` as
 * publishable content, so it must contain only publication metadata; a
 * pattern registry's regex literals would self-trigger the auditor.
 */

