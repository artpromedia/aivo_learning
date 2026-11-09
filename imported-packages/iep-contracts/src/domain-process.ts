/**
 * Process entities: meetings, participation, excusals, notices, PWN,
 * consent, signatures, team membership, implementation responsibilities,
 * recommendations, decisions, compliance results, source documents, and
 * migration receipts.
 *
 * Governance rules encoded here:
 * - A signature is never treated as consent unless the exact signed language
 *   establishes consent (`consentEstablishing` on the signature).
 * - PWN narrative may be AI-drafted ONLY from completed typed facts; a
 *   required empty field blocks release (validators enforce this).
 * - Recommendations are typed-patch PROPOSALS; only the human decision chain
 *   applies them (atomic saga in iep-svc).
 */

import type {
  CanonicalRecord,
  EvidenceRef,
  IepScope,
  IsoDate,
  IsoDateTime,
  LearnerScope,
  MigrationProvenance,
  Uuid,
} from "./scoping.js";
import type {
  AgentReasonCode,
  AttendanceStatus,
  ComplianceFindingSeverity,
  ComplianceRuleLayer,
  ConsentKind,
  ConsentState,
  DeliveryState,
  MeetingType,
  MigrationConflictKind,
  MigrationRunState,
  NoticeType,
  RecommendationDecisionOutcome,
  RecommendationMateriality,
  SignatureValidity,
  SourceDocumentState,
  TeamRole,
  TranslationState,
} from "./vocabulary.js";

/* ------------------------------- Meetings ------------------------------ */

export interface IepMeeting extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  meetingType: MeetingType;
  purpose: string;
  proposedTimes: IsoDateTime[];
  agreedTime?: IsoDateTime;
  timezone: string;
  location?: { kind: "physical" | "virtual" | "hybrid"; detail: string };
  requiredRoles: TeamRole[];
  interpreter?: { language: string; status: "not_required" | "requested" | "booked" | "confirmed" };
  parentLanguage?: string;
  communicationMode?: string;
  agenda: { item: string; decisionNeeded: boolean }[];
  documentIds: Uuid[];
  /** Human-recorded notes and decisions — the agent CANNOT write these. */
  notes?: string;
  decisions: { subject: string; decision: string; decidedAt: IsoDateTime; recordedBy: Uuid }[];
  unresolvedIssues: string[];
  followUpTaskIds: Uuid[];
  noticeIds: Uuid[];
  recordingPolicy?: string;
  resultingVersionId?: Uuid;
  pwnNoticeId?: Uuid;
  status: "proposed" | "scheduled" | "held" | "cancelled" | "rescheduled";
  migration?: MigrationProvenance;
}

export interface IepMeetingParticipant extends CanonicalRecord, LearnerScope {
  meetingId: Uuid;
  personId?: Uuid;
  displayRole: TeamRole;
  required: boolean;
  attendance: AttendanceStatus;
  /** Written pre-meeting input (required for an agreed excusal of a required role). */
  writtenInputDocumentId?: Uuid;
  migration?: MigrationProvenance;
}

/** Excusal of a required team member — needs written parent agreement. */
export interface IepExcusal extends CanonicalRecord, LearnerScope {
  meetingId: Uuid;
  participantId: Uuid;
  role: TeamRole;
  /** Whether the member's area is discussed (changes the consent requirement). */
  areaDiscussed: boolean;
  parentAgreementDocumentId?: Uuid;
  parentConsentId?: Uuid;
  writtenInputDocumentId?: Uuid;
  state: "requested" | "parent_agreed" | "denied" | "withdrawn";
  migration?: MigrationProvenance;
}

/** Documented attempt to secure parent participation (calls, notices, visits). */
export interface IepParentParticipationAttempt extends CanonicalRecord, LearnerScope {
  meetingId?: Uuid;
  method: "phone" | "email" | "mail" | "in_app" | "home_visit" | "other";
  attemptedAt: IsoDateTime;
  outcome: "reached" | "no_answer" | "declined" | "rescheduled" | "message_left";
  detail?: string;
  migration?: MigrationProvenance;
}

/* ------------------------------- Notices ------------------------------- */

export interface IepNotice extends CanonicalRecord, LearnerScope {
  planId?: Uuid;
  noticeType: NoticeType;
  meetingId?: Uuid;
  language: string;
  translation: TranslationState;
  deliveryState: DeliveryState;
  issuedBy?: Uuid;
  issuedAt?: IsoDateTime;
  deliveredAt?: IsoDateTime;
  viewedAt?: IsoDateTime;
  deliveryMethod?: string;
  deliveryReceiptId?: Uuid;
  documentId?: Uuid;
  migration?: MigrationProvenance;
}

/**
 * Typed Prior Written Notice. AI may draft `narrative` ONLY from these typed
 * fields; every `required` field empty blocks release (see schema validator
 * `validatePwnReadyForIssuance`).
 */
export interface IepPriorWrittenNotice extends CanonicalRecord, LearnerScope {
  noticeId: Uuid;
  planId?: Uuid;
  linkedVersionId?: Uuid;
  linkedRecommendationId?: Uuid;
  /** proposed | refused, plus the action description. */
  action: { kind: "proposed" | "refused"; description: string };
  explanation: string;
  evidenceReliedUpon: EvidenceRef[];
  proceduralSafeguardsStatement: string;
  assistanceResources: string[];
  optionsConsidered: { option: string; rejectedReason: string }[];
  otherRelevantFactors?: string;
  effectiveDate?: IsoDate;
  issuingAgency: string;
  language: string;
  translationEvidence?: { state: TranslationState; reviewerId?: Uuid };
  narrative?: { text: string; provenance: "ai_summary" | "team"; draftedAt: IsoDateTime };
  authorId: Uuid;
  reviewerId?: Uuid;
  reviewerCountersignedAt?: IsoDateTime;
  migration?: MigrationProvenance;
}

/* --------------------------- Consent & signatures ----------------------- */

export interface IepConsent extends CanonicalRecord, LearnerScope {
  planId?: Uuid;
  versionId?: Uuid;
  kind: ConsentKind;
  state: ConsentState;
  /** The EXACT consent language presented and agreed/declined. */
  consentText: string;
  requestedAt: IsoDateTime;
  requestedBy: Uuid;
  /** Guardian-only (or eligible student after rights transfer). */
  decidedByPersonId?: Uuid;
  decidedAt?: IsoDateTime;
  decisionMethod?: string;
  language: string;
  revokedAt?: IsoDateTime;
  revocationReason?: string;
  linkedSignatureId?: Uuid;
  migration?: MigrationProvenance;
}

export interface IepSignature extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  /** The EXACT immutable version this signature binds to. */
  versionId: Uuid;
  versionHash: string;
  signerPersonId: Uuid;
  signerRole: TeamRole;
  /** Authority basis (relationship id / meeting appointment) — not role-name-derived. */
  authorityBasis: string;
  intent: "agreement" | "attendance" | "receipt" | "consent";
  /** True only when the signed language itself establishes consent. */
  consentEstablishing: boolean;
  signedText: string;
  signatureKind: "typed" | "drawn" | "external_esign";
  typedName?: string;
  drawnSignatureDocumentId?: Uuid;
  externalEnvelopeId?: string;
  signedAt: IsoDateTime;
  ipHash?: string;
  userAgentHash?: string;
  stepUpVerified: boolean;
  deliveryEvidenceId?: Uuid;
  validity: SignatureValidity;
  voidedReason?: string;
  voidedAt?: IsoDateTime;
  migration?: MigrationProvenance;
}

/* ------------------------ Team & implementation ------------------------- */

/** Standing team membership — separate from any one meeting's attendance. */
export interface IepTeamMembership extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  personId: Uuid;
  role: TeamRole;
  /** ACTIVE relationship basis (relationship id in identity/family domain). */
  relationshipBasis: string;
  authority: {
    canReview: boolean;
    canApprove: boolean;
    canConsent: boolean;
    signatureRequired: boolean;
    advisory: boolean;
  };
  /** Time-boxed for invited specialists. */
  expiresAt?: IsoDateTime;
  state: "active" | "revoked" | "expired";
  migration?: MigrationProvenance;
}

/** A named staff member's implementation duty on the ACTIVE version. */
export interface IepImplementationResponsibility extends CanonicalRecord, IepScope {
  personId: Uuid;
  staffRole: string;
  /** What they implement: goal, accommodation, modification, aid, service, support. */
  subject: { kind: string; id: Uuid; summary: string };
  classContext?: string;
  acknowledgedAt?: IsoDateTime;
  acknowledgementNote?: string;
  migration?: MigrationProvenance;
}

/* -------------------------- Recommendations ----------------------------- */

/**
 * Typed-patch proposal. The patch vocabulary is a closed discriminated union
 * (schema.ts) — arbitrary field paths are structurally impossible. Exact
 * `from` values bind to the base version; staleness is a validation failure.
 */
export interface IepRecommendation extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  baseVersionId: Uuid;
  baseVersionHash: string;
  origin: "iep_agent" | "brain_engine" | "team_member" | "parent_request";
  originAgentTurnId?: Uuid;
  title: string;
  rationale: string;
  reasonCodes: AgentReasonCode[];
  evidence: EvidenceRef[];
  /** Worded sufficiency, never a bare score. */
  sufficiency: string;
  materiality: RecommendationMateriality;
  patches: unknown[]; // IepPatch[] — typed in schema.ts; kept opaque here to stay zero-dep
  /** Policy-resolved requirements chain (amendment / meeting / consent / signature). */
  requiredChain: { step: string; satisfied: boolean; satisfiedBy?: Uuid; at?: IsoDateTime }[];
  impact: string;
  expiresAt?: IsoDateTime;
  state: "open" | "in_review" | "decided" | "applied" | "expired" | "withdrawn";
  idempotencyKey: string;
  migration?: MigrationProvenance;
}

export interface IepRecommendationDecision extends CanonicalRecord, LearnerScope {
  recommendationId: Uuid;
  outcome: RecommendationDecisionOutcome;
  decidedBy: Uuid;
  decidedByRole: TeamRole;
  authorityBasis: string;
  reason: string;
  /** Present when outcome is `modified` — the modified patch set. */
  modifiedPatches?: unknown[];
  decidedAt: IsoDateTime;
  /** The apply saga id once an approved decision executes atomically. */
  applySagaId?: Uuid;
  resultingVersionId?: Uuid;
  migration?: MigrationProvenance;
}

/* ---------------------------- Compliance -------------------------------- */

/** One rule evaluation against a plan/version under a compliance pack. */
export interface IepComplianceResult extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  versionId?: Uuid;
  compliancePackId: Uuid;
  compliancePackVersion: string;
  ruleId: string;
  ruleLayer: ComplianceRuleLayer;
  severity: ComplianceFindingSeverity;
  passed: boolean;
  finding?: string;
  evaluatedAt: IsoDateTime;
  /** Never a legal-compliance verdict — findings feed human remediation. */
  remediationTaskId?: Uuid;
}

/* ------------------------- Source documents ----------------------------- */

/** Imported/original document (scan, vendor export, signed PDF). */
export interface IepSourceDocument extends CanonicalRecord, LearnerScope {
  planId?: Uuid;
  state: SourceDocumentState;
  fileName: string;
  mediaType: string;
  /** Encrypted object-storage pointer; originals are never mutated. */
  storageRef: string;
  sha256: string;
  malwareScan: { status: "pending" | "clean" | "infected" | "failed"; scannedAt?: IsoDateTime };
  pageCount?: number;
  classifiedForm?: { jurisdiction: string; formId: string; formVersion: string; confidence: number };
  extractionRuns: {
    runId: Uuid;
    extractedAt: IsoDateTime;
    ocr: boolean;
    /** Item-by-item human review required; never auto-activates. */
    reviewState: "pending" | "in_review" | "complete";
  }[];
  migration?: MigrationProvenance;
}

/* ------------------------- Migration receipts --------------------------- */

export interface IepMigrationReceipt extends CanonicalRecord {
  tenantId: Uuid;
  districtId?: Uuid;
  runId: Uuid;
  runState: MigrationRunState;
  sourceSystem: string;
  sourceFiles: { name: string; sha256: string; rows: number }[];
  tallies: {
    inventoried: number;
    mapped: number;
    imported: number;
    rejected: number;
    conflicts: number;
    reconciled: number;
  };
  conflictSummary: Partial<Record<MigrationConflictKind, number>>;
  dryRun: boolean;
  reconciliationReportRef?: string;
  signedBy?: Uuid;
  signedAt?: IsoDateTime;
  /** Rollback anchor: the pre-apply snapshot reference. */
  rollbackRef?: string;
}
