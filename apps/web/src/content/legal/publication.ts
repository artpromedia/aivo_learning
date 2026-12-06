/**
 * Publication registry for the public legal / compliance documents.
 *
 * Every document under `src/content/legal/*.md` must have a record here.
 * `LegalPage` refuses to render a document unless its record says
 * `published` AND the markdown itself passes `findLegalContentViolations`
 * (no drafting instructions, no bracketed placeholders, no
 * confirm-before-publishing notes). A withheld document renders a neutral
 * unavailable notice instead of draft text.
 *
 * This registry records *publication state*, not legal sign-off. External
 * assurance work (counsel review, the SOC 2 engagement, ACR approval) must never be marked complete
 * from code; it is tracked in docs/compliance/external-blockers.md.
 *
 * `version`, `lastUpdated` and `contentSha256` are bound to the exact
 * markdown content by `src/lib/__tests__/legal-publication-metadata.test.ts`:
 * revising a document without updating its record here fails that test, so
 * the version/effective chips and change summaries the pages render can
 * never drift from the documents themselves.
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
  /** Document version, equal to the markdown header's `**Version:**` value. */
  version: string;
  /** Date the content was last materially revised (rendered in the page hero), equal to the markdown header's `**Last updated:**` value. */
  lastUpdated: string;
  /** sha256 (hex) of the canonical markdown file this record publishes. */
  contentSha256: string;
  /** One-line description used for the page's meta description and canonical metadata. */
  summary: string;
  /** Short factual notes on what changed in this version; rendered in the page's change box (empty = no box). */
  changeSummary: readonly string[];
  /** Governed claims (@aivo/public-claims-registry ids) this document renders; exposed as data-claim-ids in development and test builds. */
  claimIds: readonly string[];
}

export const LEGAL_PUBLICATION: Record<LegalKey, LegalPublicationRecord> = {
  privacy: {
    status: "published",
    version: "2.3",
    lastUpdated: "November 2, 2026",
    contentSha256: "557664a178b6dbc4bcc0a28addf7ee847dce2e1f27c64f1081b14cb70220f6b9",
    summary: "How AIVO Learning collects, uses, protects, and deletes personal information.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    claimIds: ["no-third-party-model-training", "virtual-brain-governance", "encryption", "subprocessors"],
  },
  terms: {
    status: "published",
    version: "2.3",
    lastUpdated: "November 2, 2026",
    contentSha256: "0b13bb8daaca854574221d033d90f0f40487abc6485d945dc666f1e268c0a995",
    summary: "The terms that govern use of Aivo Learning's services.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    claimIds: ["pricing-trial"],
  },
  cookie: {
    status: "published",
    version: "3.2",
    lastUpdated: "November 2, 2026",
    contentSha256: "5517ef5540e93d2d4c29332a270a1b1a49c84faf94a6badfd6f525c4c1dbde26",
    summary: "The cookies and similar technologies AIVO Learning actually uses, and your choices.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    claimIds: [],
  },
  coppa: {
    status: "published",
    version: "2.4",
    lastUpdated: "December 6, 2026",
    contentSha256: "8fd8635b9691ccd3868c895f54191af757002760a13ce24cfba00f4c806b60b7",
    summary: "How AIVO Learning protects children's privacy under COPPA.",
    changeSummary: [
      "Documented the purpose, moderator-only access, and 7-year post-closure maximum deletion timeframe for family safety records in Section 12.",
    ],
    claimIds: ["coppa-practices", "no-third-party-model-training"],
  },
  ferpa: {
    status: "published",
    version: "2.3",
    lastUpdated: "November 2, 2026",
    contentSha256: "8e4b0764419df2f435e59d7e86605659e637391a719152d3a6c48d121173f6e7",
    summary: "How AIVO Learning protects student education records under FERPA.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    claimIds: ["ferpa-practices"],
  },
  accessibility: {
    status: "published",
    version: "3.1",
    lastUpdated: "November 2, 2026",
    contentSha256: "2fa9f57e895cd03140b594cf5fe8b9d3068508e35ccf20b73380178b39ec92fa",
    summary: "AIVO Learning's accessibility target, assistive-technology testing status, and known limitations.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    claimIds: ["wcag-target", "acr-vpat", "accessibility-at-support"],
  },
  security: {
    status: "published",
    version: "3.1",
    lastUpdated: "November 2, 2026",
    contentSha256: "31fd4500a2cc56a5f84c0e911546fb3300aa46ae48f9f848c928e627a84453ac",
    summary: "The security safeguards protecting learner and family data, and what is still in progress.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "encryption", "mfa", "rbac", "backups", "restore-testing", "no-third-party-model-training", "model-disclosure"], // ids, never prose
  },
  trust: {
    status: "published",
    version: "3.2",
    lastUpdated: "November 2, 2026",
    contentSha256: "8ae0a4d822e17009d42d52732e9bb2c6db90d11430f779dbeba2f70e87f15be4",
    summary: "Every assurance claim AIVO Learning makes, each labeled with its real evidence status.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "wcag-target", "acr-vpat", "coppa-practices", "ferpa-practices", "subprocessors", "no-third-party-model-training", "no-emotion-inference", "virtual-brain-governance", "model-disclosure", "research-relationships"], // ids, never prose
  },
  "delete-account": {
    status: "published",
    version: "1.4",
    lastUpdated: "December 6, 2026",
    contentSha256: "bcd138a46174c6dce2875898fde346374fc63329c1c318f7f3a1d2a5409b9e81",
    summary: "How to delete an AIVO Learning account and what happens to the data.",
    changeSummary: [
      "Listed restricted family safety records in Sections 3 and 4 with their safeguarding purpose and 7-year post-closure maximum deletion limit.",
    ],
    claimIds: [],
  },
};

/**
 * The runtime draft-marker guard lives in `@/lib/legal-publication-guard` —
 * NOT here. This module is scanned by `scripts/check-public-claims.mjs` as
 * publishable content, so it must contain only publication metadata; a
 * pattern registry's regex literals would self-trigger the auditor.
 */
