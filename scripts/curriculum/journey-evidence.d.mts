// Types for journey-evidence.mjs, so TypeScript callers (the e2e journey
// recorder's tests, a pilot report) can import the one verifier and the one
// set of learning-measure calculations.
export declare const RECEIPT_SCHEMA: "aivo.client-journey-receipt/2";
export declare const LEGACY_RECEIPT_SCHEMA: "aivo.client-journey-receipt/1";
export declare const CANDIDATE_SCHEMA: "aivo.journey-candidate/1";
export declare const SERVER_EVIDENCE_SCHEMA: "aivo.journey-server-evidence/1";
export declare const EVIDENCE_REPORT_SCHEMA: "aivo.journey-evidence-report/1";
export declare const SERVER_EVIDENCE_KEY_ENV: "AIVO_JOURNEY_EVIDENCE_HMAC_KEY";
export declare const PLATFORMS: readonly ["web", "ios", "android"];
export declare const GRADE_LABELS: readonly string[];
export declare const SUBJECT_IDS: readonly string[];
export declare const EXPECTED_JOURNEYS: number;
export declare const JOURNEY_STATUSES: readonly ["passed", "failed", "held", "unavailable", "untested"];
export declare const OUTCOMES: readonly ["passed", "failed", "held", "unavailable"];
export declare const SOURCE_CLASSES: readonly ["live_candidate", "fixture", "synthetic"];
export declare const DEVICE_CLASSES: readonly ["browser", "physical", "simulator"];
export declare const INPUT_MODES: readonly string[];
export declare const ACCESS_INPUT_MODES: readonly string[];
export declare const HELP_LEVELS: readonly ["none", "assistive", "instructional"];
export declare const SUPPORT_CLASSES: readonly ["instructional", "assistive", "regulation"];
export declare const UI_STAGES: readonly string[];
export declare const REQUIRED_PASSED_STAGES: readonly string[];
export declare const SERVER_RESULTS: readonly string[];
export declare const INELIGIBLE_REASONS: readonly string[];
export declare const SERVER_WORK_STATUSES: readonly string[];
export declare const SERVER_ASSISTANCE: readonly string[];
export declare const INSTRUCTIONAL_ASSISTANCE: readonly string[];
export declare const SERVING_DECISION_SCHEMA: "aivo.lesson-serving-decision/1";
export declare const OBSERVATION_KINDS: readonly string[];
export declare const REJECTION_REASONS: Readonly<Record<string, string>>;
export declare const MEASURE_DEFINITIONS: Readonly<Record<string, Record<string, string>>>;

export type JourneyStatus = (typeof JOURNEY_STATUSES)[number];

/** One reported measure. `rate` is null and `status` is "unavailable" when the denominator is zero. */
export interface Measure {
  numerator: number;
  denominator: number;
  unassessed: number;
  rate: number | null;
  status: "available" | "unavailable";
}

export interface LearningMetrics {
  assessableWorkPerEligibleIndependentCheck: Measure;
  correctedRevisionsPerFirstCueOpportunity: Measure;
  unaidedSuccessfulTransferPerFreshTransferOpportunity: Measure;
  deniedInputRecovery: Measure;
  completionAfterModeRecovery: Measure;
  falseNegativeScoring: Measure;
  unresolvedSubmissions: Measure;
  help: { unaided: number; assistiveInputOnly: number; instructionalHelp: number; independent: number; total: number };
}

export interface LearningMeasures {
  journeys: number;
  observations: number;
  overall: LearningMetrics;
  byGrade: Record<string, LearningMetrics>;
  bySubject: Record<string, LearningMetrics>;
  byPlatform: Record<string, LearningMetrics>;
  byMode: Record<string, LearningMetrics>;
  rows: ({ grade: string; subject: string; platform: string; mode: string } & LearningMetrics)[];
}

export interface MeasureEntry {
  grade: string;
  subject: string;
  platform: string;
  observations: readonly Record<string, unknown>[];
}

export type StatusCounts = Record<JourneyStatus | "total", number>;

export interface RefusedReceipt {
  source: string;
  receiptId: string | null;
  sourceClass: string | null;
  rowId: string | null;
  claimedOutcome: string | null;
  reasons: string[];
}

export interface JourneyEvidenceReport {
  schema: typeof EVIDENCE_REPORT_SCHEMA;
  verifiedAt: string;
  candidate: Record<string, unknown>;
  provenance: { serverEvidence: "verified" | "not_verified"; reason: string | null; sessions: number; syntheticExport: boolean };
  denominator: { journeys: number; expected: number; complete: boolean };
  receipts: { read: number; acceptedLive: number; refusedNonLive: number; rejected: number; passesAwarded: number };
  totals: {
    resolved: StatusCounts;
    firstAttempt: StatusCounts;
    byPlatform: { resolved: Record<string, StatusCounts>; firstAttempt: Record<string, StatusCounts> };
    byGrade: { resolved: Record<string, StatusCounts>; firstAttempt: Record<string, StatusCounts> };
    bySubject: { resolved: Record<string, StatusCounts>; firstAttempt: Record<string, StatusCounts> };
    byInputMode: Record<string, StatusCounts>;
    byAccessRoute: Record<string, StatusCounts>;
    byDeviceClass: Record<string, StatusCounts>;
    bySourceClass: Record<string, { receipts: number; claimedPassed: number; accepted: number; passesAwarded: number }>;
    retests: { cellsRetested: number; firstFailureRetained: number; passedOnRetest: number; attemptsRecorded: number };
    rejectionReasons: Record<string, number>;
  };
  cells: {
    id: string;
    cellId: string;
    grade: string;
    subject: string;
    platform: string;
    ledgerStatus: string;
    auditStatus: string;
    status: string;
    attempts: Record<string, unknown>[];
  }[];
  refusedNonLive: (RefusedReceipt & { awarded: "none" })[];
  rejected: RefusedReceipt[];
  measures: { definitions: typeof MEASURE_DEFINITIONS; resolved: LearningMeasures; firstAttempt: LearningMeasures };
  rehearsal: { notice: string; sourceClasses: string[]; measures: LearningMeasures } | null;
}

export declare function measure(numerator: number, denominator: number, unassessed: number): Measure;
export declare function computeLearningMeasures(
  entries: readonly MeasureEntry[],
  dimensions?: { grades?: readonly string[]; subjects?: readonly string[]; platforms?: readonly string[]; modes?: readonly string[] },
): LearningMeasures;
export declare function receiptShapeProblems(receipt: unknown): string[];
export declare function candidateProblems(candidate: unknown): string[];
export declare function signServerEvidence<T extends object>(body: T, key: string): T & { integrity: { sha256: string; hmac: string } };
export declare function checkServerEvidence(
  doc: unknown,
  context: { key: string | null | undefined; candidate: Record<string, unknown> },
): { verified: boolean; reason: string | null; synthetic: boolean; sessions: Map<string, Record<string, unknown>> };
export declare function serverEvidenceProblems(body: unknown): string[];
export declare function verifyJourneyEvidence(input: {
  platformRows: readonly Record<string, unknown>[];
  receipts: readonly unknown[];
  sources?: readonly string[];
  candidate: Record<string, unknown>;
  serverEvidence?: unknown;
  serverEvidenceKey?: string | null;
  now?: number;
}): JourneyEvidenceReport;
export declare function renderJourneyEvidenceMarkdown(report: JourneyEvidenceReport & { clientCertificationGate?: Record<string, unknown> }): string;
