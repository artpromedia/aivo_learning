/**
 * Main Brain read/decide APIs (design handoff docs 04/21).
 *
 * Wire shapes match the services exactly:
 *   BD-01  GET /api/findings/learner/:learnerId          (recommendation-svc)
 *   BD-02  GET /api/learning/learners/:id/mastery-evidence (learning-svc)
 *   BD-12  GET /api/comms/tasks · POST /:id/read · /:id/complete (comms-svc)
 *          GET /api/admin-svc/district/:tenantId/adaptive-daily (admin-svc)
 *
 * This module is the TYPED CONTRACT only. The call implementations live in
 * `lib/api/index.ts` alongside every other api.* function (one audited
 * surface, one dispatch convention), and both web and mobile consume them
 * through the shared `api` namespace. All reads go through the BFF; every
 * value rendered from these wires is server-derived — no invented fields,
 * no client-side identity.
 */
// ── BD-01 findings ──────────────────────────────────────────────────────────

export type FindingType =
  | "insufficient_evidence"
  | "not_assessed"
  | "progressing"
  | "mastered_with_support"
  | "mastered_independent"
  | "plateau"
  | "volatile"
  | "access_barrier"
  | "prerequisite_gap"
  | "sustained_regression"
  | "stale_evidence"
  | "rebaseline_due"
  /** Cross-domain learning transfer: a target-verified strategy hypothesis (never mastery). */
  | "transfer_hypothesis";

/**
 * Whether progress monitoring actually runs for this deployment (ATM-08):
 * "off" → the sweep never registered (findings absent ≠ all clear);
 * "deterministic" → rules-based monitor; "model" → agent-assisted.
 */
export type MonitoringStatus = "off" | "deterministic" | "model";

export interface FindingsReport {
  findings: MainBrainFinding[];
  /** Absent on older servers — treat as unknown, never as "off". */
  monitoring?: MonitoringStatus;
}

export interface MainBrainFinding {
  id: string;
  findingType: FindingType;
  status: "open" | "resolved" | "superseded" | "expired";
  subjectKey: string;
  skillId: string | null;
  severity: "info" | "notice" | "warning" | "critical";
  confidence: number;
  evidenceSufficiency: "insufficient" | "minimal" | "adequate" | "strong";
  /** ONE audience-appropriate explanation (server-projected). */
  explanation: string;
  trend?: { series?: number[]; trend?: string; distinctSessions?: number };
  windowStart: string | null;
  windowEnd: string | null;
  iepRelevant: boolean;
  modelVersion: string;
  policyVersion: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedReason: string | null;
}


// ── BK-F2 readable skill fields (shared by the adult skill reads) ─────────

/** A standards code the catalogue aligns a skill to. */
export interface SkillFrameworkRef {
  framework: string;
  code: string;
  label?: string;
}

/**
 * The skill catalogue's readable fields, served on every adult skill row
 * (mastery evidence, adaptive-domain tiles and ledger). All five are null
 * when the skill is not in the catalogue; `frameworkRefs: []` means a known
 * skill with no standards. Optional: older servers do not send them.
 */
export interface SkillCatalogueFields {
  /** Readable skill name — show this first, never the raw skillId. */
  label?: string | null;
  /** Canonical subject id of the skill itself (e.g. "writing" inside Sage). */
  subject?: string | null;
  subDomain?: string | null;
  /** "PRE_K" | "K" | "1".."12" | "ADULT". */
  gradeBand?: string | null;
  frameworkRefs?: SkillFrameworkRef[] | null;
}

/** Whether the server could read the catalogue at all. */
export type SkillCatalogueState = "available" | "unavailable";

export type SkillSixState =
  | "mastered_independent"
  | "mastered_with_support"
  | "emerging"
  | "prerequisite_gap"
  | "access_barrier"
  | "not_assessed";

/**
 * Server-side paging / filters / search shared by the skill lists. Each
 * filter takes one value or several; `cursor` is the previous page's
 * `nextCursor`. `limit` defaults to 50 and is clamped to 1..200.
 */
export interface SkillListQuery {
  limit?: number;
  cursor?: string | null;
  subject?: string | string[];
  subDomain?: string | string[];
  grade?: string | string[];
  state?: SkillSixState | SkillSixState[];
  /** Label, standards/framework code or skill id (1–200 chars). */
  q?: string;
}

/** The filters as the server applied them (normalized). */
export interface SkillListFilters {
  subject: string[] | null;
  subDomain: string[] | null;
  grade: string[] | null;
  state: SkillSixState[] | null;
  q: string | null;
  skill: string | null;
}

// ── BD-02 mastery evidence ─────────────────────────────────────────────────

export interface MasteryEvidenceRow extends SkillCatalogueFields {
  id: string;
  subjectKey: string;
  skillId: string;
  standardCode: string | null;
  isBridgeSkill: boolean;
  targetGrade: string | null;
  supportLevel: number;
  inputMode: string | null;
  attempted: number;
  correct: number;
  hintsUsed: number;
  promptLevel: number | null;
  responseLatencyMs: number | null;
  outcome: string;
  confidence: number;
  profileVersion: number | null;
  observedStateVersion: number | null;
  sourceSurface: string | null;
  createdAt: string | null;
}

/** BK-F2: one page of mastery evidence, newest first. */
export interface MasteryEvidencePage {
  rows: MasteryEvidenceRow[];
  state: "ok" | "empty";
  reason: "no_evidence_recorded" | "no_match_for_filter" | null;
  /** Rows matching the filters across all pages. */
  matched: number;
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: string | null;
  limit: number;
  filters: SkillListFilters | null;
  skillCatalogue: SkillCatalogueState | null;
  sourceAsOf: string | null;
}


// ── BD-12 task center ──────────────────────────────────────────────────────

export interface BrainTask {
  id: string;
  kind: string;
  title: string;
  body: string;
  deepLink: { learnerId?: string; recommendationId?: string; path?: string };
  learnerId: string | null;
  findingId: string | null;
  recommendationId: string | null;
  priority: "normal" | "high";
  status: "pending" | "delivered" | "failed" | "read" | "completed" | "suppressed" | "expired";
  audienceRole: string;
  readAt: string | null;
  completedAt: string | null;
  escalatedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface TaskCenter {
  tasks: BrainTask[];
  unreadCount: number;
  escalatedCount: number;
}




// ── District adaptive read model (BD-03, served suppressed) ────────────────

export interface DistrictAdaptiveRow {
  schoolId: string | null;
  day: string;
  subjectKey: string;
  learnersTotal: number | null;
  learnersWithEvidence: number | null;
  evidenceFresh: number | null;
  evidenceStale: number | null;
  progressing: number | null;
  plateau: number | null;
  sustainedRegression: number | null;
  accessBarrier: number | null;
  prerequisiteGap: number | null;
  independentMastery: number | null;
  supportedMastery: number | null;
  recommendationsPending: number | null;
  recommendationsApplied: number | null;
  recommendationsFailed: number | null;
  recommendationsDeclined: number | null;
  rebaselineRequests: number | null;
  modelCoverage: number | null;
  suppressedCells: string[];
  generatedAt: string;
  freshness: string;
}

export interface DistrictAdaptiveDaily {
  tenantId: string;
  days: number;
  smallCellThreshold: number;
  freshness: "fresh" | "delayed" | "unavailable";
  generatedAt: string | null;
  rows: DistrictAdaptiveRow[];
}

