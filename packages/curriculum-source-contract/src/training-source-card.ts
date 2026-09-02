/**
 * TrainingSourceCard — the machine-verifiable rights record every
 * discovered source, document, page/item and embedded asset must carry
 * BEFORE it may be downloaded into the governed raw zone or added to a
 * training manifest (CC-11).
 *
 * Design rules (docs/aivo-model-program/TRAINING_SOURCE_CARD.md):
 *   * A card records FACTS + EVIDENCE (retrieval evidence, verbatim licence
 *     snapshot digest, rights facts as tri-states) and the automation's
 *     SUGGESTION. It never records automation as a decision.
 *   * Decisions are append-only SIGNED events by authorized rights
 *     reviewers, bound to the card digest they saw. A decision may only
 *     NARROW what the evidence allows: `TRAINING_CANDIDATE` is refused while
 *     any hard blocker or `unclear` fact exists — ambiguity is resolved by a
 *     NEW evidence version, never by an override.
 *   * Rights are hierarchical (collection → document → page/item →
 *     embedded asset) and the NARROWEST applicable licence or exclusion
 *     wins on every field; a wrapper licence can never widen an item.
 *   * The classification vocabulary is CLOSED. `REFERENCE_OR_RAG_ONLY` and
 *     `EVALUATION_ONLY` can never pass the training gate.
 *
 * Zero-dependency (no Zod, no node built-ins): the same logic is
 * restated in ml/src/aivo_ml/corpus/source_cards.py and both sides run
 * the shared fixtures under ml/tests/fixtures/source-cards/.
 */
import {
  DATA_PRESENCE_STATUSES,
  NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES,
  RIGHTS_OBLIGATION_STATUSES,
  RIGHTS_PERMISSION_STATUSES,
  RIGHTS_RESTRICTION_STATUSES,
  RIGHTS_REVIEWER_ROLES,
  SOURCE_CARD_AUTHORITY_KINDS,
  SOURCE_CARD_CLASSIFICATIONS,
  SOURCE_CARD_DECISION_KINDS,
  SOURCE_CARD_ISSUE_CODES,
  SOURCE_CARD_LEVELS,
  SOURCE_CARD_LICENCE_IDENTIFIERS,
  THIRD_PARTY_EXCLUSION_STATUSES,
  UNRESOLVED_LICENCE_IDENTIFIERS,
  type DataPresenceStatus,
  type RightsObligationStatus,
  type RightsPermissionStatus,
  type RightsRestrictionStatus,
  type SourceCardAuthorityKind,
  type SourceCardClassification,
  type SourceCardDecisionKind,
  type SourceCardIssueCode,
  type SourceCardLevel,
  type SourceCardState,
  type ThirdPartyExclusionStatus,
} from "./vocabulary.js";

/** Semantic version of the card contract (independent of the descriptor contract). */
export const TRAINING_SOURCE_CARD_CONTRACT_VERSION = "1.0.0" as const;

/** Number of DISTINCT authorized reviewers a TRAINING_CANDIDATE grant needs. */
export const TRAINING_GRANT_REQUIRED_APPROVALS = 2 as const;

/* ------------------------------- Shapes -------------------------------- */

/** Object-store reference to evidence bytes: a URI + digest, never bytes. */
export interface EvidenceObjectRef {
  /** e.g. s3://aivo-rights-evidence/cards/<sha>.html — no credentials, no data: URIs. */
  uri: string;
  /** Lowercase hex sha256 of the stored bytes. */
  sha256: string;
}

/** Immutable record of ONE retrieval of the asset the card describes. */
export interface RetrievalEvidence {
  retrievedAtUtc: string;
  httpStatus: number;
  finalUrl: string;
  etag?: string;
  lastModified?: string;
  contentSha256: string;
  contentLength?: number;
  mediaType?: string;
  evidenceObjectRef: EvidenceObjectRef;
}

export interface LicenceSnapshot {
  /** sha256 of the VERBATIM licence/terms text as retrieved. */
  sha256: string;
  retrievedAtUtc: string;
  evidenceObjectRef: EvidenceObjectRef;
}

export interface RobotsOrApiTerms {
  status: RightsRestrictionStatus;
  url?: string;
  snapshotSha256?: string;
  note?: string;
}

export interface SourceCardLicence {
  identifier: string;
  name?: string;
  url: string;
  snapshot: LicenceSnapshot;
  /** YYYY-MM-DD. */
  termsEffectiveFrom?: string;
  termsEffectiveUntil?: string;
  /** Required for `commercial-grant`. */
  agreementReference?: string;
  commercialUse: RightsPermissionStatus;
  modelTraining: RightsPermissionStatus;
  redistribution: RightsPermissionStatus;
  attribution: RightsObligationStatus;
  attributionText?: string;
  shareAlike: RightsRestrictionStatus;
  noDerivatives: RightsRestrictionStatus;
  trademarkRestrictions: RightsRestrictionStatus;
  robotsOrApiTerms: RobotsOrApiTerms;
}

export interface SourceCardPrivacy {
  childData: DataPresenceStatus;
  personalData: DataPresenceStatus;
  note?: string;
}

export interface ThirdPartyExclusion {
  description: string;
  /** Path, selector, page range, asset id — whatever names the excluded material. */
  scope?: string;
  licenceIdentifier?: string;
  status: ThirdPartyExclusionStatus;
  /**
   * The descendant source card this exclusion is about. Optional: it lets two
   * borrowed components under ONE licence identifier be told apart (the
   * normaliser links an exclusion to a descendant by `sourceId` first and by
   * `licenceIdentifier` only when exactly one descendant carries it).
   */
  sourceId?: string;
}

export interface SourceCardAutomation {
  /** Versioned extractor identity, e.g. "source-card-extractor/1". */
  extractor: string;
  extractedAtUtc: string;
  /** Mission or tool identity that discovered the source (e.g. "CC-14"). */
  discoveredBy: string;
  suggestedClassification: SourceCardClassification;
  issues: SourceCardIssueCode[];
}

export interface SourceCardReview {
  /** Opaque reviewer handle/id — never an email address. */
  reviewer?: string;
  reviewedAtUtc?: string;
  expiresAtUtc?: string;
  rationale?: string;
}

export interface DecisionSignature {
  alg: "hmac-sha256";
  keyVersion: number;
  signer: string;
  signedAt: string;
  /** `sha256:<hex>` over the canonical event payload (sign_document convention). */
  payloadSha256: string;
  signature: string;
}

/** One append-only, signed, attributable decision event. */
export interface SourceCardDecisionEvent {
  eventId: string;
  kind: SourceCardDecisionKind;
  sourceId: string;
  version: string;
  /** `sha256:<hex>` of the card facts the decider saw (see canonicalCardPayload). */
  cardDigest: string;
  classification?: SourceCardClassification;
  /** Opaque user id (uuid) of the human who decided. */
  decidedBy: string;
  decidedByRole: string;
  decidedAtUtc: string;
  rationale: string;
  expiresAtUtc?: string;
  signature: DecisionSignature;
}

export interface TrainingSourceCard {
  cardContractVersion: string;
  /** Stable machine id, lowercase, e.g. "gb-dfe-nc-2014-maths-ks1". */
  sourceId: string;
  /** Exact edition/version label of the source, e.g. "2014-09-01" or "v3.2". */
  version: string;
  level: SourceCardLevel;
  parentSourceId?: string;
  parentVersion?: string;
  title: string;
  authority: { name: string; kind: SourceCardAuthorityKind };
  rightsOwner: string;
  /** Jurisdiction path, broadest first: ["GB", "ENG"], ["US", "US-CA"]. */
  jurisdictionPath: string[];
  /** Primary BCP-47 language of the content. */
  language: string;
  additionalLanguages?: string[];
  sourceUrl: string;
  /** Exact retrievable asset; required below collection level. */
  assetUrl?: string;
  retrievalEvidence: RetrievalEvidence;
  licence: SourceCardLicence;
  privacy: SourceCardPrivacy;
  thirdPartyExclusions: ThirdPartyExclusion[];
  automation: SourceCardAutomation;
  review: SourceCardReview;
  decisions: SourceCardDecisionEvent[];
}

/* ----------------------------- Validation ------------------------------ */

const SOURCE_ID_RE = /^[a-z0-9][a-z0-9._:-]{2,63}$/;
const JURISDICTION_SEGMENT_RE = /^[A-Z0-9][A-Z0-9_-]{1,15}$/;
const LOCALE_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const VERSIONED_COMPONENT_RE = /^[a-z][a-z0-9-]*\/[0-9]+(\.[0-9]+){0,2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RFC3339_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
/** Object-store / file URI: scheme://... with no userinfo and no query token. */
const OBJECT_URI_RE = /^[a-z][a-z0-9+.-]*:\/\/[^\s@?#]+$/;
const EVENT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{3,127}$/;

function pushIf(issues: string[], cond: boolean, issue: string): void {
  if (cond) issues.push(issue);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function matches(re: RegExp, v: unknown): boolean {
  return typeof v === "string" && re.test(v);
}

function inVocab(vocab: readonly string[], v: unknown): boolean {
  return typeof v === "string" && vocab.includes(v);
}

function validateHttpsUrl(issues: string[], field: string, v: unknown, required: boolean): void {
  if (v === undefined) {
    pushIf(issues, required, `${field}:required`);
    return;
  }
  if (!isNonEmptyString(v)) {
    issues.push(`${field}:required`);
    return;
  }
  let parsed: URL | null = null;
  try {
    parsed = new URL(v);
  } catch {
    issues.push(`${field}:unparseable`);
    return;
  }
  pushIf(issues, parsed.protocol !== "https:", `${field}:not-https`);
  pushIf(issues, parsed.username !== "" || parsed.password !== "", `${field}:credentials-forbidden`);
  pushIf(issues, v.length > 2000, `${field}:too-long`);
}

function validateEvidenceRef(issues: string[], field: string, ref: unknown): void {
  if (!ref || typeof ref !== "object") {
    issues.push(`${field}:required`);
    return;
  }
  const r = ref as Partial<EvidenceObjectRef>;
  if (!matches(OBJECT_URI_RE, r.uri)) {
    issues.push(`${field}.uri:invalid-object-uri (scheme://bucket/key, no credentials, no query)`);
  } else if (String(r.uri).startsWith("data:")) {
    issues.push(`${field}.uri:bytes-forbidden (reference the object store, never inline bytes)`);
  }
  pushIf(issues, !matches(SHA256_HEX_RE, r.sha256), `${field}.sha256:invalid-sha256-hex`);
}

/**
 * Validate a card. Returns EVERY problem as `field:reason` codes; an empty
 * array means the card is structurally valid. Structural validity is NOT
 * training eligibility — see `trainingInclusionBlockers`.
 */
export function validateTrainingSourceCard(card: TrainingSourceCard): string[] {
  const issues: string[] = [];
  if (!card || typeof card !== "object") return ["card:not-an-object"];

  pushIf(
    issues,
    card.cardContractVersion !== TRAINING_SOURCE_CARD_CONTRACT_VERSION,
    `cardContractVersion:unsupported:${String(card.cardContractVersion)} (expected ${TRAINING_SOURCE_CARD_CONTRACT_VERSION})`,
  );
  pushIf(
    issues,
    !matches(SOURCE_ID_RE, card.sourceId),
    "sourceId:invalid-format (lowercase slug ^[a-z0-9][a-z0-9._:-]{2,63}$)",
  );
  pushIf(
    issues,
    !isNonEmptyString(card.version) || card.version.length > 128,
    "version:required (exact edition/version label, 1-128 chars)",
  );
  pushIf(issues, !inVocab(SOURCE_CARD_LEVELS, card.level), `level:unknown:${String(card.level)}`);
  if (card.parentSourceId !== undefined) {
    pushIf(issues, !matches(SOURCE_ID_RE, card.parentSourceId), "parentSourceId:invalid-format");
    pushIf(issues, card.parentSourceId === card.sourceId, "parentSourceId:self-reference");
  }
  if (card.parentVersion !== undefined) {
    pushIf(issues, !isNonEmptyString(card.parentVersion), "parentVersion:empty");
    pushIf(issues, card.parentSourceId === undefined, "parentVersion:without-parentSourceId");
  }
  pushIf(issues, card.level === "collection" && card.parentSourceId !== undefined, "level:collection-cannot-have-parent");
  pushIf(issues, !isNonEmptyString(card.title) || card.title.length > 500, "title:required");

  const auth = card.authority;
  if (!auth || typeof auth !== "object") {
    issues.push("authority:required");
  } else {
    pushIf(issues, !isNonEmptyString(auth.name) || auth.name.length > 255, "authority.name:required");
    pushIf(
      issues,
      !inVocab(SOURCE_CARD_AUTHORITY_KINDS, auth.kind),
      `authority.kind:unknown:${String(auth.kind)}`,
    );
  }
  pushIf(issues, !isNonEmptyString(card.rightsOwner) || card.rightsOwner.length > 255, "rightsOwner:required");

  const path = Array.isArray(card.jurisdictionPath) ? card.jurisdictionPath : [];
  pushIf(issues, path.length === 0, "jurisdictionPath:empty (broadest first, e.g. [\"GB\",\"ENG\"])");
  for (const seg of path) {
    pushIf(issues, !matches(JURISDICTION_SEGMENT_RE, seg), `jurisdictionPath:invalid-segment:${String(seg)}`);
  }
  pushIf(issues, !matches(LOCALE_RE, card.language), "language:invalid-bcp47");
  if (card.additionalLanguages !== undefined) {
    const extra = Array.isArray(card.additionalLanguages) ? card.additionalLanguages : [];
    for (const l of extra) pushIf(issues, !matches(LOCALE_RE, l), `additionalLanguages:invalid:${String(l)}`);
  }

  validateHttpsUrl(issues, "sourceUrl", card.sourceUrl, true);
  validateHttpsUrl(issues, "assetUrl", card.assetUrl, card.level !== "collection");

  // --- Retrieval evidence (immutable) --------------------------------------
  const ev = card.retrievalEvidence;
  if (!ev || typeof ev !== "object") {
    issues.push("retrievalEvidence:required");
  } else {
    pushIf(issues, !matches(RFC3339_RE, ev.retrievedAtUtc), "retrievalEvidence.retrievedAtUtc:invalid-rfc3339");
    pushIf(
      issues,
      !Number.isInteger(ev.httpStatus) || ev.httpStatus < 100 || ev.httpStatus > 599,
      "retrievalEvidence.httpStatus:invalid",
    );
    validateHttpsUrl(issues, "retrievalEvidence.finalUrl", ev.finalUrl, true);
    pushIf(issues, !matches(SHA256_HEX_RE, ev.contentSha256), "retrievalEvidence.contentSha256:invalid-sha256-hex");
    if (ev.contentLength !== undefined) {
      pushIf(
        issues,
        !Number.isInteger(ev.contentLength) || ev.contentLength < 0,
        "retrievalEvidence.contentLength:not-a-non-negative-integer",
      );
    }
    if (ev.etag !== undefined) pushIf(issues, !isNonEmptyString(ev.etag), "retrievalEvidence.etag:empty");
    if (ev.lastModified !== undefined) {
      pushIf(issues, !isNonEmptyString(ev.lastModified), "retrievalEvidence.lastModified:empty");
    }
    validateEvidenceRef(issues, "retrievalEvidence.evidenceObjectRef", ev.evidenceObjectRef);
  }

  // --- Licence ---------------------------------------------------------------
  const lic = card.licence;
  if (!lic || typeof lic !== "object") {
    issues.push("licence:required");
  } else {
    pushIf(
      issues,
      !inVocab(SOURCE_CARD_LICENCE_IDENTIFIERS, lic.identifier),
      `licence.identifier:unknown:${String(lic.identifier)} (use a listed SPDX id, custom-terms, rights-not-established or unknown)`,
    );
    validateHttpsUrl(issues, "licence.url", lic.url, true);
    const snap = lic.snapshot;
    if (!snap || typeof snap !== "object") {
      issues.push("licence.snapshot:required (verbatim licence text digest + object ref)");
    } else {
      pushIf(issues, !matches(SHA256_HEX_RE, snap.sha256), "licence.snapshot.sha256:invalid-sha256-hex");
      pushIf(issues, !matches(RFC3339_RE, snap.retrievedAtUtc), "licence.snapshot.retrievedAtUtc:invalid-rfc3339");
      validateEvidenceRef(issues, "licence.snapshot.evidenceObjectRef", snap.evidenceObjectRef);
    }
    if (lic.termsEffectiveFrom !== undefined) {
      pushIf(issues, !matches(DATE_RE, lic.termsEffectiveFrom), "licence.termsEffectiveFrom:invalid-date");
    }
    if (lic.termsEffectiveUntil !== undefined) {
      pushIf(issues, !matches(DATE_RE, lic.termsEffectiveUntil), "licence.termsEffectiveUntil:invalid-date");
      pushIf(
        issues,
        matches(DATE_RE, lic.termsEffectiveFrom) &&
          matches(DATE_RE, lic.termsEffectiveUntil) &&
          (lic.termsEffectiveUntil as string) <= (lic.termsEffectiveFrom as string),
        "licence.termsEffectiveUntil:not-after-effectiveFrom",
      );
    }
    pushIf(
      issues,
      lic.identifier === "commercial-grant" && !isNonEmptyString(lic.agreementReference),
      "licence.agreementReference:required-for-commercial-grant",
    );
    for (const key of ["commercialUse", "modelTraining", "redistribution"] as const) {
      pushIf(issues, !inVocab(RIGHTS_PERMISSION_STATUSES, lic[key]), `licence.${key}:unknown:${String(lic[key])}`);
    }
    pushIf(issues, !inVocab(RIGHTS_OBLIGATION_STATUSES, lic.attribution), `licence.attribution:unknown:${String(lic.attribution)}`);
    if (lic.attributionText !== undefined) {
      pushIf(issues, !isNonEmptyString(lic.attributionText), "licence.attributionText:empty");
    }
    for (const key of ["shareAlike", "noDerivatives", "trademarkRestrictions"] as const) {
      pushIf(issues, !inVocab(RIGHTS_RESTRICTION_STATUSES, lic[key]), `licence.${key}:unknown:${String(lic[key])}`);
    }
    const robots = lic.robotsOrApiTerms;
    if (!robots || typeof robots !== "object") {
      issues.push("licence.robotsOrApiTerms:required");
    } else {
      pushIf(
        issues,
        !inVocab(RIGHTS_RESTRICTION_STATUSES, robots.status),
        `licence.robotsOrApiTerms.status:unknown:${String(robots.status)}`,
      );
      if (robots.url !== undefined) validateHttpsUrl(issues, "licence.robotsOrApiTerms.url", robots.url, false);
      if (robots.snapshotSha256 !== undefined) {
        pushIf(issues, !matches(SHA256_HEX_RE, robots.snapshotSha256), "licence.robotsOrApiTerms.snapshotSha256:invalid-sha256-hex");
      }
    }
    // Contradictions between the identifier and the typed facts fail closed:
    // an NC licence cannot permit commercial use or model training for a
    // commercial product; an ND licence cannot permit model training
    // (training produces derivatives) and must carry noDerivatives=applies.
    if ((NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES as readonly string[]).includes(lic.identifier)) {
      if (lic.identifier.includes("-NC")) {
        pushIf(
          issues,
          lic.modelTraining === "permitted" || lic.commercialUse === "permitted",
          `licence:contradiction:${lic.identifier}-cannot-permit-commercial-use-or-model-training`,
        );
      }
      if (lic.identifier.includes("-ND")) {
        pushIf(
          issues,
          lic.modelTraining === "permitted",
          `licence:contradiction:${lic.identifier}-cannot-permit-model-training`,
        );
        pushIf(
          issues,
          lic.noDerivatives !== "applies",
          `licence:contradiction:${lic.identifier}-requires-noDerivatives-applies`,
        );
      }
    }
    if ((UNRESOLVED_LICENCE_IDENTIFIERS as readonly string[]).includes(lic.identifier)) {
      pushIf(
        issues,
        lic.modelTraining === "permitted",
        `licence:contradiction:${lic.identifier}-cannot-permit-model-training`,
      );
    }
  }

  // --- Privacy + third-party -------------------------------------------------
  const priv = card.privacy;
  if (!priv || typeof priv !== "object") {
    issues.push("privacy:required");
  } else {
    pushIf(issues, !inVocab(DATA_PRESENCE_STATUSES, priv.childData), `privacy.childData:unknown:${String(priv.childData)}`);
    pushIf(issues, !inVocab(DATA_PRESENCE_STATUSES, priv.personalData), `privacy.personalData:unknown:${String(priv.personalData)}`);
  }
  if (!Array.isArray(card.thirdPartyExclusions)) {
    issues.push("thirdPartyExclusions:not-array (use [] when none were found)");
  } else {
    card.thirdPartyExclusions.forEach((x, i) => {
      if (!x || typeof x !== "object") {
        issues.push(`thirdPartyExclusions[${i}]:invalid-entry`);
        return;
      }
      pushIf(issues, !isNonEmptyString(x.description), `thirdPartyExclusions[${i}].description:required`);
      pushIf(
        issues,
        !inVocab(THIRD_PARTY_EXCLUSION_STATUSES, x.status),
        `thirdPartyExclusions[${i}].status:unknown:${String(x.status)}`,
      );
      pushIf(
        issues,
        x.sourceId !== undefined && !matches(SOURCE_ID_RE, x.sourceId),
        `thirdPartyExclusions[${i}].sourceId:invalid-format`,
      );
    });
  }

  // --- Automation (suggestion only) ------------------------------------------
  const auto = card.automation;
  if (!auto || typeof auto !== "object") {
    issues.push("automation:required");
  } else {
    pushIf(issues, !matches(VERSIONED_COMPONENT_RE, auto.extractor), "automation.extractor:invalid-format (name/version)");
    pushIf(issues, !matches(RFC3339_RE, auto.extractedAtUtc), "automation.extractedAtUtc:invalid-rfc3339");
    pushIf(issues, !isNonEmptyString(auto.discoveredBy), "automation.discoveredBy:required");
    pushIf(
      issues,
      !inVocab(SOURCE_CARD_CLASSIFICATIONS, auto.suggestedClassification),
      `automation.suggestedClassification:unknown:${String(auto.suggestedClassification)}`,
    );
    if (!Array.isArray(auto.issues)) {
      issues.push("automation.issues:not-array");
    } else {
      for (const code of auto.issues) {
        pushIf(issues, !inVocab(SOURCE_CARD_ISSUE_CODES, code), `automation.issues:unknown-code:${String(code)}`);
      }
    }
  }

  // --- Review posture ----------------------------------------------------------
  const review = card.review;
  if (!review || typeof review !== "object") {
    issues.push("review:required (use {} before any human review)");
  } else {
    if (review.reviewer !== undefined) {
      pushIf(issues, !isNonEmptyString(review.reviewer), "review.reviewer:empty");
      pushIf(issues, EMAIL_RE.test(String(review.reviewer)), "review.reviewer:email-forbidden (use an opaque id)");
    }
    if (review.reviewedAtUtc !== undefined) {
      pushIf(issues, !matches(RFC3339_RE, review.reviewedAtUtc), "review.reviewedAtUtc:invalid-rfc3339");
    }
    if (review.expiresAtUtc !== undefined) {
      pushIf(issues, !matches(RFC3339_RE, review.expiresAtUtc), "review.expiresAtUtc:invalid-rfc3339");
    }
  }

  // --- Decisions (append-only signed events) ----------------------------------
  if (!Array.isArray(card.decisions)) {
    issues.push("decisions:not-array (use [] on discovery output)");
  } else {
    card.decisions.forEach((d, i) => {
      issues.push(...validateDecisionEvent(d, `decisions[${i}]`));
      if (d && typeof d === "object") {
        pushIf(issues, d.sourceId !== card.sourceId, `decisions[${i}].sourceId:does-not-match-card`);
        pushIf(issues, d.version !== card.version, `decisions[${i}].version:does-not-match-card`);
      }
    });
  }
  return issues;
}

/** Validate one decision event (shape only; signature verification lives with the keyring holder). */
export function validateDecisionEvent(d: SourceCardDecisionEvent, where = "decision"): string[] {
  const issues: string[] = [];
  if (!d || typeof d !== "object") return [`${where}:invalid-entry`];
  pushIf(issues, !matches(EVENT_ID_RE, d.eventId), `${where}.eventId:invalid-format`);
  pushIf(issues, !inVocab(SOURCE_CARD_DECISION_KINDS, d.kind), `${where}.kind:unknown:${String(d.kind)}`);
  pushIf(issues, !matches(SOURCE_ID_RE, d.sourceId), `${where}.sourceId:invalid-format`);
  pushIf(issues, !isNonEmptyString(d.version), `${where}.version:required`);
  pushIf(issues, !matches(DIGEST_RE, d.cardDigest), `${where}.cardDigest:invalid-digest (sha256:<hex>)`);
  if (d.kind === "classify") {
    pushIf(
      issues,
      !inVocab(SOURCE_CARD_CLASSIFICATIONS, d.classification),
      `${where}.classification:unknown:${String(d.classification)}`,
    );
  } else if (d.kind === "revoke") {
    pushIf(issues, d.classification !== undefined, `${where}.classification:forbidden-on-revoke`);
  }
  pushIf(issues, !isNonEmptyString(d.decidedBy), `${where}.decidedBy:required`);
  pushIf(issues, EMAIL_RE.test(String(d.decidedBy)), `${where}.decidedBy:email-forbidden`);
  pushIf(issues, !isNonEmptyString(d.decidedByRole), `${where}.decidedByRole:required`);
  pushIf(issues, !matches(RFC3339_RE, d.decidedAtUtc), `${where}.decidedAtUtc:invalid-rfc3339`);
  pushIf(issues, !isNonEmptyString(d.rationale), `${where}.rationale:required`);
  if (d.expiresAtUtc !== undefined) {
    pushIf(issues, !matches(RFC3339_RE, d.expiresAtUtc), `${where}.expiresAtUtc:invalid-rfc3339`);
  }
  const sig = d.signature;
  if (!sig || typeof sig !== "object") {
    issues.push(`${where}.signature:required (an unsigned decision is not a decision)`);
  } else {
    pushIf(issues, sig.alg !== "hmac-sha256", `${where}.signature.alg:unsupported:${String(sig.alg)}`);
    pushIf(issues, !Number.isInteger(sig.keyVersion) || sig.keyVersion < 1, `${where}.signature.keyVersion:invalid`);
    pushIf(issues, !isNonEmptyString(sig.signer), `${where}.signature.signer:required`);
    pushIf(issues, !matches(RFC3339_RE, sig.signedAt), `${where}.signature.signedAt:invalid-rfc3339`);
    pushIf(issues, !matches(DIGEST_RE, sig.payloadSha256), `${where}.signature.payloadSha256:invalid-digest (sha256:<hex>)`);
    pushIf(issues, !matches(SHA256_HEX_RE, sig.signature), `${where}.signature.signature:invalid-hmac-hex`);
  }
  return issues;
}

export function isValidTrainingSourceCard(card: TrainingSourceCard): boolean {
  return validateTrainingSourceCard(card).length === 0;
}

/* --------------------------- Canonical payloads ------------------------- */

/**
 * Key-order-independent compact JSON (matches Python
 * `json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)`).
 * Undefined values are dropped, like JSON.stringify.
 */
export function canonicalize(value: unknown): string {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v as Record<string, unknown>).sort()) {
        const inner = (v as Record<string, unknown>)[key];
        if (inner !== undefined) out[key] = walk(inner);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(walk(value));
}

/**
 * The FACTS a decision binds to: everything except `review` (human
 * posture) and `decisions` (the events themselves). Its sha256 is the
 * card digest; a decision naming a different digest is stale.
 */
export function canonicalCardPayload(card: TrainingSourceCard): string {
  const { review: _review, decisions: _decisions, ...facts } = card;
  void _review;
  void _decisions;
  return canonicalize(facts);
}

/**
 * The EVIDENCE identity used as the idempotent import key together with
 * (sourceId, version): new bytes or new terms ⇒ a new evidence digest ⇒ a
 * new card revision that re-opens review.
 */
export function canonicalEvidencePayload(card: TrainingSourceCard): string {
  return canonicalize({
    contentSha256: card.retrievalEvidence?.contentSha256,
    licenceSnapshotSha256: card.licence?.snapshot?.sha256,
    robotsSnapshotSha256: card.licence?.robotsOrApiTerms?.snapshotSha256 ?? null,
    termsEffectiveFrom: card.licence?.termsEffectiveFrom ?? null,
    termsEffectiveUntil: card.licence?.termsEffectiveUntil ?? null,
    licenceIdentifier: card.licence?.identifier,
  });
}

/** The signed portion of a decision event: everything but `signature`. */
export function decisionEventPayload(event: SourceCardDecisionEvent): Record<string, unknown> {
  const { signature: _signature, ...payload } = event;
  void _signature;
  return payload;
}

/* ------------------------- Hierarchy: narrowest wins -------------------- */

const PERMISSION_RANK: Record<RightsPermissionStatus, number> = { prohibited: 0, unclear: 1, permitted: 2 };
const OBLIGATION_RANK: Record<RightsObligationStatus, number> = { required: 0, unclear: 1, not_required: 2 };
const RESTRICTION_RANK: Record<RightsRestrictionStatus, number> = { applies: 0, unclear: 1, does_not_apply: 2 };
const PRESENCE_RANK: Record<DataPresenceStatus, number> = { present: 0, possible: 1, none: 2 };

/** Classification narrowness, narrowest first. Used ONLY to pick the narrowest along a chain. */
export const CLASSIFICATION_NARROWNESS: readonly SourceCardClassification[] = [
  "REJECTED",
  "HOLD_RIGHTS_UNCLEAR",
  "EVALUATION_ONLY",
  "REFERENCE_OR_RAG_ONLY",
  "KT_POLICY_RESEARCH_CANDIDATE",
  "TRAINING_CANDIDATE",
];

function narrowest<T extends string>(rank: Record<T, number>, values: T[]): T {
  return values.reduce((acc, v) => (rank[v] < rank[acc] ? v : acc));
}

export interface EffectiveRights {
  commercialUse: RightsPermissionStatus;
  modelTraining: RightsPermissionStatus;
  redistribution: RightsPermissionStatus;
  attribution: RightsObligationStatus;
  shareAlike: RightsRestrictionStatus;
  noDerivatives: RightsRestrictionStatus;
  trademarkRestrictions: RightsRestrictionStatus;
  robotsOrApiTerms: RightsRestrictionStatus;
  childData: DataPresenceStatus;
  personalData: DataPresenceStatus;
  /** Source ids with unresolved third-party material anywhere in the chain. */
  unresolvedThirdParty: string[];
  /** Any card in the chain revoked. */
  revoked: boolean;
  /** Narrowest EFFECTIVE classification across the chain (undecided ⇒ undefined). */
  effectiveClassification?: SourceCardClassification;
  /** Every card along the chain, item first. */
  chain: string[];
}

/**
 * Narrowest-wins rights across a card and its ancestors (item first, root
 * last). A wrapper licence can never widen an item; an ancestor's
 * exclusion or revocation reaches every descendant.
 */
export function effectiveRights(
  card: TrainingSourceCard,
  ancestors: readonly TrainingSourceCard[],
  nowIso?: string,
): EffectiveRights {
  const chain = [card, ...ancestors];
  const pick = <K extends keyof SourceCardLicence>(key: K) =>
    chain.map((c) => c.licence[key] as unknown as string);
  const effectiveClassifications = chain
    .map((c) => derivedCardState(c, nowIso).effectiveClassification)
    .filter((c): c is SourceCardClassification => c !== undefined);
  const anyUndecided = chain.some((c) => derivedCardState(c, nowIso).effectiveClassification === undefined);
  return {
    commercialUse: narrowest(PERMISSION_RANK, pick("commercialUse") as RightsPermissionStatus[]),
    modelTraining: narrowest(PERMISSION_RANK, pick("modelTraining") as RightsPermissionStatus[]),
    redistribution: narrowest(PERMISSION_RANK, pick("redistribution") as RightsPermissionStatus[]),
    attribution: narrowest(OBLIGATION_RANK, pick("attribution") as RightsObligationStatus[]),
    shareAlike: narrowest(RESTRICTION_RANK, pick("shareAlike") as RightsRestrictionStatus[]),
    noDerivatives: narrowest(RESTRICTION_RANK, pick("noDerivatives") as RightsRestrictionStatus[]),
    trademarkRestrictions: narrowest(RESTRICTION_RANK, pick("trademarkRestrictions") as RightsRestrictionStatus[]),
    robotsOrApiTerms: narrowest(
      RESTRICTION_RANK,
      chain.map((c) => c.licence.robotsOrApiTerms.status),
    ),
    childData: narrowest(PRESENCE_RANK, chain.map((c) => c.privacy.childData)),
    personalData: narrowest(PRESENCE_RANK, chain.map((c) => c.privacy.personalData)),
    unresolvedThirdParty: chain
      .filter((c) => c.thirdPartyExclusions.some((x) => x.status === "unresolved"))
      .map((c) => c.sourceId),
    revoked: chain.some((c) => derivedCardState(c, nowIso).state === "revoked"),
    effectiveClassification: anyUndecided
      ? undefined
      : effectiveClassifications.reduce((acc, c) =>
          CLASSIFICATION_NARROWNESS.indexOf(c) < CLASSIFICATION_NARROWNESS.indexOf(acc) ? c : acc,
        ),
    chain: chain.map((c) => c.sourceId),
  };
}

/* ------------------------- Automation: suggestion ---------------------- */

function dateOf(nowIso: string): string {
  return nowIso.slice(0, 10);
}

/**
 * Evidence-derived issues for ONE card (no ancestors). Deterministic,
 * closed-vocabulary. This is what an extractor must write into
 * `automation.issues`; `suggestClassification` derives the suggestion
 * from the same list, so suggestion and issues can never disagree.
 */
export function cardIssues(card: TrainingSourceCard, nowIso: string): SourceCardIssueCode[] {
  const out = new Set<SourceCardIssueCode>();
  const lic = card.licence;
  const ev = card.retrievalEvidence;
  if (!ev || !matches(SHA256_HEX_RE, ev.contentSha256)) out.add("evidence.retrieval_missing");
  else if (ev.httpStatus < 200 || ev.httpStatus >= 300) out.add("evidence.http_not_ok");
  if (!lic?.snapshot || !matches(SHA256_HEX_RE, lic.snapshot.sha256)) out.add("evidence.licence_snapshot_missing");
  if (!lic) return [...out];

  if (lic.identifier === "rights-not-established") out.add("licence.rights_not_established");
  else if ((UNRESOLVED_LICENCE_IDENTIFIERS as readonly string[]).includes(lic.identifier)) {
    out.add("licence.identifier_unresolved");
  }
  if ((NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES as readonly string[]).includes(lic.identifier)) {
    if (lic.identifier.includes("-NC")) out.add("licence.noncommercial");
    if (lic.identifier.includes("-ND")) out.add("licence.no_derivatives");
  }
  if (lic.modelTraining === "prohibited") out.add("licence.model_training_prohibited");
  if (lic.modelTraining === "unclear") out.add("licence.model_training_unclear");
  if (lic.commercialUse === "prohibited") out.add("licence.noncommercial");
  if (lic.commercialUse === "unclear") out.add("licence.commercial_unclear");
  if (lic.redistribution === "prohibited") out.add("licence.redistribution_prohibited");
  if (lic.redistribution === "unclear") out.add("licence.redistribution_unclear");
  if (lic.noDerivatives === "applies") out.add("licence.no_derivatives");
  if (lic.shareAlike === "applies") out.add("licence.share_alike");
  if (lic.trademarkRestrictions === "applies") out.add("licence.trademark_restricted");
  if (lic.trademarkRestrictions === "unclear") out.add("licence.trademark_unclear");
  if (lic.attribution === "required") out.add("licence.attribution_required");
  if (
    lic.noDerivatives === "unclear" ||
    lic.shareAlike === "unclear" ||
    lic.attribution === "unclear"
  ) {
    out.add("licence.ambiguous");
  }
  const today = dateOf(nowIso);
  if (lic.termsEffectiveFrom === undefined) out.add("terms.no_effective_from");
  else if (today < lic.termsEffectiveFrom) out.add("terms.not_yet_effective");
  if (lic.termsEffectiveUntil !== undefined && today > lic.termsEffectiveUntil) out.add("terms.expired");
  const robots = lic.robotsOrApiTerms?.status;
  if (robots === "applies") out.add("robots.disallows");
  if (robots === "unclear") out.add("robots.unclear");

  const priv = card.privacy;
  if (priv?.childData === "present") out.add("privacy.child_data_present");
  if (priv?.childData === "possible") out.add("privacy.child_data_possible");
  if (priv?.personalData === "present") out.add("privacy.personal_data_present");
  if (priv?.personalData === "possible") out.add("privacy.personal_data_possible");

  for (const x of card.thirdPartyExclusions ?? []) {
    out.add(x.status === "unresolved" ? "third_party.unresolved" : "third_party.excluded");
  }
  return [...out].sort();
}

/**
 * Issue codes that make a source unusable for commercial model training on
 * this evidence. Redistribution/attribution/share-alike are OBLIGATIONS the
 * manifest carries forward (a licence may permit training but forbid
 * redistributing the corpus) — they are surfaced, never silently dropped,
 * but they do not block training.
 */
export const HARD_BLOCKER_ISSUE_CODES: readonly SourceCardIssueCode[] = [
  "evidence.retrieval_missing",
  "evidence.licence_snapshot_missing",
  "evidence.http_not_ok",
  "licence.rights_not_established",
  "licence.identifier_unresolved",
  "licence.model_training_prohibited",
  "licence.noncommercial",
  "licence.no_derivatives",
  "terms.expired",
  "terms.not_yet_effective",
  "privacy.personal_data_present",
  "third_party.unresolved",
  "robots.disallows",
];

/** Issue codes that leave rights UNCLEAR — never permitted, resolvable only by new evidence. */
export const UNCLEAR_ISSUE_CODES: readonly SourceCardIssueCode[] = [
  "licence.model_training_unclear",
  "licence.commercial_unclear",
  "licence.redistribution_unclear",
  "licence.ambiguous",
  "licence.trademark_restricted",
  "licence.trademark_unclear",
  "terms.no_effective_from",
  "privacy.child_data_present",
  "privacy.child_data_possible",
  "privacy.personal_data_possible",
  "robots.unclear",
];

/**
 * Automation's SUGGESTION — never a decision. Deterministic over
 * `cardIssues`: any hard blocker ⇒ REJECTED (except rights-not-established
 * / unresolved identifiers / expiry, which are HOLD because new evidence
 * could resolve them); any unclear fact ⇒ HOLD_RIGHTS_UNCLEAR; otherwise
 * TRAINING_CANDIDATE. Automation never suggests REFERENCE_OR_RAG_ONLY,
 * KT_POLICY_RESEARCH_CANDIDATE or EVALUATION_ONLY — those are PURPOSE
 * decisions only a human can make.
 */
export function suggestClassification(card: TrainingSourceCard, nowIso: string): SourceCardClassification {
  const issues = new Set(cardIssues(card, nowIso));
  const holdable: SourceCardIssueCode[] = [
    "licence.rights_not_established",
    "licence.identifier_unresolved",
    "terms.expired",
    "terms.not_yet_effective",
    "evidence.retrieval_missing",
    "evidence.licence_snapshot_missing",
    "evidence.http_not_ok",
    "third_party.unresolved",
  ];
  const rejecting = HARD_BLOCKER_ISSUE_CODES.filter((c) => issues.has(c) && !holdable.includes(c));
  if (rejecting.length > 0) return "REJECTED";
  if (holdable.some((c) => issues.has(c))) return "HOLD_RIGHTS_UNCLEAR";
  if (UNCLEAR_ISSUE_CODES.some((c) => issues.has(c))) return "HOLD_RIGHTS_UNCLEAR";
  return "TRAINING_CANDIDATE";
}

/* ---------------------------- State derivation ------------------------- */

export interface DerivedCardState {
  state: SourceCardState;
  /** The classification currently in force (undefined while awaiting review). */
  effectiveClassification?: SourceCardClassification;
  trainingEligible: boolean;
  /** Distinct authorized approvers behind a TRAINING_CANDIDATE grant. */
  approvers: string[];
  /** Why the card is not (yet) decided/eligible. */
  notes: string[];
}

function isEffective(d: SourceCardDecisionEvent, cardDigest: string | undefined, nowIso?: string): boolean {
  if (cardDigest !== undefined && d.cardDigest !== cardDigest) return false;
  if (nowIso !== undefined && d.expiresAtUtc !== undefined) {
    const exp = Date.parse(d.expiresAtUtc);
    const now = Date.parse(nowIso);
    if (Number.isNaN(exp) || Number.isNaN(now) || now > exp) return false;
  }
  return true;
}

/**
 * Derive a card's registry state from its append-only decision events.
 * `cardDigest` (when known) pins decisions to the facts they saw — a
 * decision over different facts is stale and ignored. Latest effective
 * classify event wins; a revoke event is terminal.
 */
export function derivedCardState(
  card: TrainingSourceCard,
  nowIso?: string,
  cardDigest?: string,
): DerivedCardState {
  const notes: string[] = [];
  const decisions = Array.isArray(card.decisions) ? card.decisions : [];
  if (decisions.some((d) => d.kind === "revoke")) {
    return { state: "revoked", trainingEligible: false, approvers: [], notes: ["revoked"] };
  }
  const classify = decisions
    .filter((d) => d.kind === "classify" && d.classification !== undefined)
    .filter((d) => {
      const ok = isEffective(d, cardDigest, nowIso);
      if (!ok) notes.push(`decision-not-effective:${d.eventId}`);
      return ok;
    })
    .sort((a, b) => a.decidedAtUtc.localeCompare(b.decidedAtUtc));
  if (classify.length === 0) {
    return { state: "awaiting_review", trainingEligible: false, approvers: [], notes };
  }
  const latest = classify[classify.length - 1];
  const classification = latest.classification as SourceCardClassification;
  if (classification !== "TRAINING_CANDIDATE") {
    return { state: "decided", effectiveClassification: classification, trainingEligible: false, approvers: [], notes };
  }
  // Two distinct AUTHORIZED reviewers must concur since the latest non-training decision.
  let lastOther = -1;
  classify.forEach((d, i) => {
    if (d.classification !== "TRAINING_CANDIDATE") lastOther = i;
  });
  const run = classify.slice(lastOther + 1);
  const approvers = [
    ...new Set(
      run
        .filter((d) => (RIGHTS_REVIEWER_ROLES as readonly string[]).includes(d.decidedByRole))
        .map((d) => d.decidedBy),
    ),
  ];
  if (approvers.length >= TRAINING_GRANT_REQUIRED_APPROVALS) {
    return { state: "decided", effectiveClassification: "TRAINING_CANDIDATE", trainingEligible: true, approvers, notes };
  }
  notes.push(`training-grant-needs-${TRAINING_GRANT_REQUIRED_APPROVALS}-distinct-authorized-approvals:${approvers.length}`);
  return { state: "pending_second_approval", trainingEligible: false, approvers, notes };
}

/* ---------------------------- Training gate ---------------------------- */

export const TRAINING_PURPOSES = ["generative_training", "kt_policy_research"] as const;
export type TrainingPurpose = (typeof TRAINING_PURPOSES)[number];

/** Classifications that may pass the training gate, per purpose. Everything else never can. */
export const GATE_PASSING_CLASSIFICATIONS: Readonly<Record<TrainingPurpose, readonly SourceCardClassification[]>> = {
  generative_training: ["TRAINING_CANDIDATE"],
  kt_policy_research: ["TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"],
};

export interface TrainingGateContext {
  nowIso: string;
  purpose?: TrainingPurpose;
  /** Ancestors, nearest first. Missing ancestors for a card with a parent are a blocker. */
  ancestors?: readonly TrainingSourceCard[];
  /** Direct + indirect descendants that exist in the registry (collection laundering check). */
  descendants?: readonly TrainingSourceCard[];
  /** Descendant source ids the manifest EXPLICITLY excludes at extraction. */
  excludedSourceIds?: readonly string[];
}

/**
 * Why a card's declared hierarchy is NOT resolved: a card that names a
 * parent must be evaluated against that parent (nearest ancestor first), at
 * the declared edition when one is named. Without the parent, "narrowest
 * applicable licence wins" cannot be evaluated, so the hierarchy is a
 * blocker — for the training gate AND for every grant-like decision. An
 * unresolved (or ambiguous) parent is reported as missing: fail closed.
 */
export function hierarchyBlockers(card: TrainingSourceCard, ancestors: readonly TrainingSourceCard[]): string[] {
  if (card.parentSourceId === undefined) return [];
  const parent = ancestors[0];
  if (!parent || parent.sourceId !== card.parentSourceId) {
    return [`hierarchy:parent-missing:${card.parentSourceId}`];
  }
  if (card.parentVersion !== undefined && parent.version !== card.parentVersion) {
    return [`hierarchy:parent-version-mismatch:${card.parentSourceId}@${card.parentVersion}`];
  }
  return [];
}

/**
 * Why this card may NOT enter a training manifest / the governed raw
 * zone right now. Empty ⇒ eligible for `purpose`. Every reason at once.
 */
export function trainingInclusionBlockers(card: TrainingSourceCard, ctx: TrainingGateContext): string[] {
  const purpose = ctx.purpose ?? "generative_training";
  const blockers: string[] = [];
  const structural = validateTrainingSourceCard(card);
  if (structural.length > 0) {
    blockers.push(...structural.map((i) => `card-invalid:${i}`));
    return blockers;
  }
  const ancestors = ctx.ancestors ?? [];
  blockers.push(...hierarchyBlockers(card, ancestors));
  const chain = [card, ...ancestors];
  for (const member of chain) {
    const derived = derivedCardState(member, ctx.nowIso);
    const who = member === card ? "self" : `ancestor:${member.sourceId}`;
    if (derived.state === "revoked") blockers.push(`${who}:revoked`);
    else if (derived.state === "awaiting_review") blockers.push(`${who}:no-decision`);
    else if (derived.state === "pending_second_approval") blockers.push(`${who}:pending-second-approval`);
    else if (
      derived.effectiveClassification !== undefined &&
      !GATE_PASSING_CLASSIFICATIONS[purpose].includes(derived.effectiveClassification)
    ) {
      blockers.push(`${who}:classification-never-passes-training-gate:${derived.effectiveClassification}`);
    }
    const hard = cardIssues(member, ctx.nowIso).filter((c) => HARD_BLOCKER_ISSUE_CODES.includes(c));
    for (const code of hard) blockers.push(`${who}:${code}`);
  }
  const eff = effectiveRights(card, ancestors, ctx.nowIso);
  if (eff.modelTraining !== "permitted") blockers.push(`effective:model-training-${eff.modelTraining}`);
  if (eff.commercialUse !== "permitted") blockers.push(`effective:commercial-use-${eff.commercialUse}`);
  if (eff.noDerivatives !== "does_not_apply") blockers.push(`effective:no-derivatives-${eff.noDerivatives}`);
  if (eff.personalData !== "none") blockers.push(`effective:personal-data-${eff.personalData}`);
  // Child data blocks GENERATIVE training outright; a KT/policy research
  // decision explicitly covers the de-identification basis in its rationale.
  if (purpose === "generative_training" && eff.childData !== "none") {
    blockers.push(`effective:child-data-${eff.childData}`);
  }
  if (eff.trademarkRestrictions === "unclear") blockers.push("effective:trademark-unclear");
  if (eff.robotsOrApiTerms !== "does_not_apply") blockers.push(`effective:robots-or-api-terms-${eff.robotsOrApiTerms}`);
  for (const sid of eff.unresolvedThirdParty) blockers.push(`effective:third-party-unresolved:${sid}`);

  // A collection cannot launder an ineligible item: every known descendant
  // must itself pass, or be EXPLICITLY excluded by id.
  const excluded = new Set(ctx.excludedSourceIds ?? []);
  for (const child of ctx.descendants ?? []) {
    if (excluded.has(child.sourceId)) continue;
    const childBlockers = trainingInclusionBlockers(child, {
      nowIso: ctx.nowIso,
      purpose,
      ancestors: [card, ...ancestors],
    });
    if (childBlockers.length > 0) {
      blockers.push(`descendant-ineligible-not-excluded:${child.sourceId}:${childBlockers[0]}`);
    }
  }
  return [...new Set(blockers)];
}

/**
 * Why a proposed classify decision must be REFUSED. A decision may only
 * narrow: TRAINING_CANDIDATE (and KT_POLICY_RESEARCH_CANDIDATE) are refused
 * while the evidence carries any hard blocker or unclear fact, or while the
 * card's declared parent is unresolved; self-approval and unauthorized roles
 * are refused for every grant-like decision. Narrowing decisions (REJECTED,
 * HOLD, REFERENCE, EVALUATION) never need the parent.
 */
export function decisionBlockers(
  card: TrainingSourceCard,
  proposal: {
    classification: SourceCardClassification;
    decidedBy: string;
    decidedByRole: string;
    cardDigestSeen: string;
    nowIso: string;
    /** Registry-side identities that may not approve: discoverer + importer. */
    conflictedActors?: readonly string[];
    ancestors?: readonly TrainingSourceCard[];
  },
  currentCardDigest: string,
): string[] {
  const blockers: string[] = [];
  if (!(SOURCE_CARD_CLASSIFICATIONS as readonly string[]).includes(proposal.classification)) {
    blockers.push(`classification:unknown:${String(proposal.classification)}`);
  }
  if (proposal.cardDigestSeen !== currentCardDigest) blockers.push("card-digest-seen-mismatch");
  const conflicted = new Set([card.automation.discoveredBy, ...(proposal.conflictedActors ?? [])]);
  if (conflicted.has(proposal.decidedBy)) blockers.push("self-approval-refused:discoverer-or-importer-cannot-decide");
  const grantLike = proposal.classification === "TRAINING_CANDIDATE" || proposal.classification === "KT_POLICY_RESEARCH_CANDIDATE";
  if (grantLike && !(RIGHTS_REVIEWER_ROLES as readonly string[]).includes(proposal.decidedByRole)) {
    blockers.push(`role-not-authorized-for-training-grant:${proposal.decidedByRole}`);
  }
  const derived = derivedCardState(card, proposal.nowIso, currentCardDigest);
  if (derived.state === "revoked") blockers.push("card-revoked");
  if (grantLike) {
    // A grant needs the whole chain: a card naming a parent that is not
    // resolved (never imported, ambiguous, wrong edition) cannot be granted
    // — narrowest-wins cannot be evaluated against a parent nobody has seen.
    blockers.push(...hierarchyBlockers(card, proposal.ancestors ?? []));
    const issues = cardIssues(card, proposal.nowIso);
    const childDataCodes: readonly SourceCardIssueCode[] = ["privacy.child_data_present", "privacy.child_data_possible"];
    for (const code of issues) {
      // A KT/policy research grant explicitly covers de-identified learner
      // interaction data (child data by nature) in its rationale; every
      // other unclear or hard-blocking fact still refuses the grant.
      if (proposal.classification === "KT_POLICY_RESEARCH_CANDIDATE" && childDataCodes.includes(code)) continue;
      if (HARD_BLOCKER_ISSUE_CODES.includes(code) || UNCLEAR_ISSUE_CODES.includes(code)) {
        blockers.push(`decision-contradicts-evidence:${code}`);
      }
    }
    const eff = effectiveRights(card, proposal.ancestors ?? []);
    if (eff.revoked) blockers.push("ancestor-revoked");
    if (eff.modelTraining !== "permitted") blockers.push(`effective:model-training-${eff.modelTraining}`);
    if (eff.commercialUse !== "permitted") blockers.push(`effective:commercial-use-${eff.commercialUse}`);
    if (eff.noDerivatives !== "does_not_apply") blockers.push(`effective:no-derivatives-${eff.noDerivatives}`);
    // Same reviewer cannot supply both approvals.
    if (derived.approvers.includes(proposal.decidedBy)) blockers.push("duplicate-approver:second-approval-must-differ");
  }
  return [...new Set(blockers)];
}
