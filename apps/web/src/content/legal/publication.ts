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
    contentSha256: "5a20dc32b43f99570b1c1b959377762f15c19080758649555aad1e88c7dbaf2c",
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
    contentSha256: "c07cb8f545e8b86e2da8934b36550111e779b1143b8a0e155f74965e2fa14773",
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
    version: "2.3",
    lastUpdated: "November 2, 2026",
    contentSha256: "4dafb6b6152d6b08a73b9fa6559e7dd56b0c029657b9a66e72cb4ea19ec0feb8",
    summary: "How AIVO Learning protects children's privacy under COPPA.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    claimIds: ["coppa-practices", "no-third-party-model-training"],
  },
  ferpa: {
    status: "published",
    version: "2.3",
    lastUpdated: "November 2, 2026",
    contentSha256: "0159707e741ff9165abfed5597b8f29a3d4dece498405a3e64e930e6bce906a3",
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
    contentSha256: "79e369eb17ab23c7841153703f3f98448fa50a8e260150e5f05b981ab8c49c79",
    summary: "AIVO Learning's accessibility target, tested assistive-technology combinations, and known limitations.",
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
    contentSha256: "f81b02b72733e630466a35728ed8dbaa566a3ad604e5e9d5a1f3857d3bbe2858",
    summary: "Every assurance claim AIVO Learning makes, each labeled with its real evidence status.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
    ],
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "wcag-target", "acr-vpat", "coppa-practices", "ferpa-practices", "subprocessors", "no-third-party-model-training", "no-emotion-inference", "virtual-brain-governance", "model-disclosure", "research-relationships"], // ids, never prose
  },
  "delete-account": {
    status: "published",
    version: "1.2",
    lastUpdated: "November 2, 2026",
    contentSha256: "5eaf79617f8a43113efe3a661a4b84a0c7fbddb18c8e8d7ede82b49eec3944bb",
    summary: "How to delete an AIVO Learning account and what happens to the data.",
    changeSummary: [
      "The product name is now written “Aivo” in the body text. No change to terms, rights, obligations or meaning.",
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
