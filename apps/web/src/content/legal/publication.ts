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
    version: "2.2",
    lastUpdated: "September 18, 2026",
    contentSha256: "2a381af887d377dd94807d7b3b8aab90494cc62c2693c77665d282d68fb1cb09",
    summary: "How AIVO Learning collects, uses, protects, and deletes personal information.",
    changeSummary: [
      "One learner-information definition and one purpose restriction now apply across Privacy, Terms, COPPA and FERPA.",
      "Removed internal-training and derivative-data exceptions; private adaptation stays with the same learner.",
      "Retention table finalized per record type; drafting notes removed.",
    ],
    claimIds: ["no-third-party-model-training", "virtual-brain-governance", "encryption", "subprocessors"],
  },
  terms: {
    status: "published",
    version: "2.2",
    lastUpdated: "September 18, 2026",
    contentSha256: "35c239233054dff67a13b98497a4ff2b534f5d4ec7194571c3aabf021ea995ef",
    summary: "The terms that govern use of AIVO Learning's services.",
    changeSummary: [
      "The user-content license now excludes shared-model training and cross-learner reuse; de-identification is no exemption.",
      "Added how adaptation works: the learner profile guides instruction, syllabus and weekly plans align topics, an LMS is optional, and no per-activity teacher approval exists.",
      "Billing aligned to the catalog: Free is a $0 subscription (no card, not a trial, no auto-conversion), paid plans are per learner with a 14-day trial, household discounts and add-ons are explained, and billing/cancellation follow your purchase origin (web, App Store, Google Play).",
      "Deleting an account is distinguished from cancelling a store-billed subscription.",
      "Billing annex finalized; the illustrative retry-day list was removed.",
    ],
    claimIds: ["pricing-trial"],
  },
  cookie: {
    status: "published",
    version: "3.1",
    lastUpdated: "September 18, 2026",
    contentSha256: "812398cbdb5fdbbb92b78dd06cf92ccd7545e328b17ef51ae803d81bce76ac61",
    summary: "The cookies and similar technologies AIVO Learning actually uses, and your choices.",
    changeSummary: [
      "The policy now describes the cookie banner the site actually shows and the choice it offers.",
      "Inventory adds aivo.marketing.consent and optional first-party marketing-page measurement (off until you accept; linked to your visit, so not called anonymous).",
    ],
    claimIds: [],
  },
  coppa: {
    status: "published",
    version: "2.2",
    lastUpdated: "September 18, 2026",
    contentSha256: "e86f202d26c0f3ac7d6105aabb81df95b013a7fce71fb8569760a0d285a57692",
    summary: "How AIVO Learning protects children's privacy under COPPA.",
    changeSummary: [
      "Consent methods now describe exactly what the product supports today, including the no-cost path.",
      "The shared-training prohibition covers our own systems and derived content, not only third parties.",
      "Retention states the purpose, business need and deletion timeframes (30 days; backup copies purged within 90).",
    ],
    claimIds: ["coppa-practices", "no-third-party-model-training"],
  },
  ferpa: {
    status: "published",
    version: "2.2",
    lastUpdated: "September 18, 2026",
    contentSha256: "7b97505939f2e9c4249f4c1b4e6019aa3b5745ff7ae270e6dc3ed56dde005b9f",
    summary: "How AIVO Learning protects student education records under FERPA.",
    changeSummary: [
      "Student records and derived content are excluded from shared training and cross-learner reuse; de-identification is no exemption.",
      "Record access is checked against the particular records and current authority, never a role alone.",
    ],
    claimIds: ["ferpa-practices"],
  },
  accessibility: {
    status: "published",
    version: "3.0",
    lastUpdated: "August 15, 2026",
    contentSha256: "02bdbefe878fbd98c0e9ea02aa1fe6f2ecda2df88aba43679837f06dc378d26c",
    summary: "AIVO Learning's accessibility target, tested assistive-technology combinations, and known limitations.",
    changeSummary: [],
    claimIds: ["wcag-target", "acr-vpat", "accessibility-at-support"],
  },
  security: {
    status: "published",
    version: "3.0",
    lastUpdated: "August 15, 2026",
    contentSha256: "ee9b357150e1050e00fa0f56279f2aa8b58281641a57b36cc8e468cacde385b1",
    summary: "The security safeguards protecting learner and family data, and what is still in progress.",
    changeSummary: [],
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "encryption", "mfa", "rbac", "backups", "restore-testing", "no-third-party-model-training", "model-disclosure"], // ids, never prose
  },
  trust: {
    status: "published",
    version: "3.1",
    lastUpdated: "September 18, 2026",
    contentSha256: "017b9d94bd9eab0c6ae6da7c366f0273a8acbdfc896824b8d3f718bae481c793",
    summary: "Every assurance claim AIVO Learning makes, each labeled with its real evidence status.",
    changeSummary: [
      "The engine is named the Aivo Adaptive Learning Engine in public copy.",
      "Added the learner-confidentiality commitment to AI and data governance.",
    ],
    // registry ids only — never rendered as prose
    claimIds: ["soc2-status", "penetration-testing", "wcag-target", "acr-vpat", "coppa-practices", "ferpa-practices", "subprocessors", "no-third-party-model-training", "no-emotion-inference", "virtual-brain-governance", "model-disclosure", "research-relationships"], // ids, never prose
  },
  "delete-account": {
    status: "published",
    version: "1.1",
    lastUpdated: "August 15, 2026",
    contentSha256: "689d92d9cdf0c374ea101b17f70d93fe630ff14e7f5bca488780c988d75dd5cb",
    summary: "How to delete an AIVO Learning account and what happens to the data.",
    changeSummary: [],
    claimIds: [],
  },
};

/**
 * The runtime draft-marker guard lives in `@/lib/legal-publication-guard` —
 * NOT here. This module is scanned by `scripts/check-public-claims.mjs` as
 * publishable content, so it must contain only publication metadata; a
 * pattern registry's regex literals would self-trigger the auditor.
 */
