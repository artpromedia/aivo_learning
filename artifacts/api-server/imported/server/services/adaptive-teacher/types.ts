/**
 * Day-One Adaptive Intelligence — teacher projection wire shapes
 * (design_handoff_aivo_day_one_intelligence slices TEACHER-CLASS-01,
 * TEACHER-QUEUE-02, TEACHER-REPORTS-07 core; contract: doc 20 "## Teacher").
 *
 * Pure types only — safe for type-only import from client components. The
 * projections these describe are DERIVED at read time from real web-local
 * stores (web_lesson_shell_sessions / _summaries, web_retention_checks,
 * web_adaptive_plan_events); nothing here is ever fabricated, and every
 * "unknown" is an explicit state, never a zero (doc 03 rule 1).
 */

/** Learner identity as the roster resolved it — id + display name + grade. */
export interface TeacherLearnerRef {
  id: string;
  name: string;
  grade: string;
}

/**
 * TEACHER-CLASS-01 attention strip. Every count is a count of LEARNERS
 * (not events) with the named signal, derived from real rows:
 *   · reviewsOverdue    — ≥1 retention check due (scheduled ≤ now) and unanswered;
 *   · fragileRetention  — ≥1 'restored' outcome recorded in the fragile window;
 *   · staleEvidence     — last completed lesson session older than the stale
 *                         window (learners with NO sessions count separately);
 *   · noEvidenceYet     — no completed lesson session recorded at all — an
 *                         unknown, kept apart from "stale" so absence of
 *                         evidence never masquerades as old evidence;
 *   · positiveSignals   — ≥1 'remembered' outcome in the recent window.
 */
export interface ClassOverviewStripVM {
  rosterCount: number;
  reviewsOverdue: number;
  fragileRetention: number;
  staleEvidence: number;
  noEvidenceYet: number;
  positiveSignals: number;
}

export type QueueRowType =
  | "review-overdue"
  | "fragile-retention"
  | "stale-evidence"
  | "support-effective";

/**
 * Deterministic urgency, derived only from evidence age + counts (see
 * projection.ts thresholds). "info" marks the positive support-effective
 * signal — never a warning tone.
 */
export type QueueUrgency = "high" | "medium" | "low" | "info";

export type QueueReasonCode =
  | "reviews-due"
  | "oldest-overdue-days"
  | "restored-recent"
  | "no-sessions-yet"
  | "last-session-days-ago"
  | "remembered-recent";

/**
 * Deep-linkable evidence: real row ids (retention check ids, learner id via
 * learnerRef) + counts + the freshest evidence timestamp the row derives from.
 * Optional numeric fields are present ONLY when that dimension genuinely
 * backs this row — absent means "not part of this row's evidence", never 0.
 */
export interface QueueEvidenceVM {
  /** Retention-check row ids backing this signal (deep link targets). */
  checkIds: string[];
  dueCount?: number;
  overdueDays?: number;
  restoredCount?: number;
  rememberedCount?: number;
  /** null = no completed sessions ever (explicit unknown, not 0 days). */
  daysSinceLastSession?: number | null;
  /** Newest underlying evidence timestamp (ISO); null when undatable. */
  freshestAt: string | null;
}

export type QueueProposedActionKey =
  | "scheduleReviewTime"
  | "planRefresher"
  | "checkIn"
  | "keepCurrentSupports";

export type QueueRowStatus = "open" | "dismissed";

export interface QueueRowVM {
  /** Stable derived id: "tq:<type>:<learnerId>". */
  id: string;
  learnerRef: TeacherLearnerRef;
  type: QueueRowType;
  urgency: QueueUrgency;
  reasonCodes: QueueReasonCode[];
  evidence: QueueEvidenceVM;
  proposedActionKey: QueueProposedActionKey;
  /**
   * "dismissed" only when a DURABLE dismissal record (web_adaptive_plan_events
   * append-only ledger) exists that is at least as new as the row's freshest
   * evidence — newer evidence reopens the row deterministically.
   */
  status: QueueRowStatus;
  /** The recorded dismissal reason, when status = dismissed. */
  dismissedReason: string | null;
}

export interface TeacherQueueVM {
  rows: QueueRowVM[];
}

/** A report dimension either has evidence or is explicitly unknown. */
export type ReportDimensionState = "known" | "no-evidence";

/** Activity = sessions completed (the doing, not the learning). */
export interface ReportActivityDim {
  state: ReportDimensionState;
  sessionsCompleted?: number;
  lastCompletedAt?: string;
}

/** Immediate success = lesson outcomes captured at completion (summaries). */
export interface ReportImmediateDim {
  state: ReportDimensionState;
  lessonsWithOutcome?: number;
  starsEarned?: number;
  independentSolo?: number;
  independentSupported?: number;
}

/**
 * Delayed retention = answered delayed-retrieval outcomes. `dueNow` is always
 * present because "how many checks are due" is a real count even when zero;
 * the outcome counts exist only once at least one check was answered.
 */
export interface ReportRetentionDim {
  state: ReportDimensionState;
  remembered?: number;
  almost?: number;
  restored?: number;
  dueNow: number;
}

export interface TeacherReportRowVM {
  learnerRef: TeacherLearnerRef;
  activity: ReportActivityDim;
  immediate: ReportImmediateDim;
  retention: ReportRetentionDim;
  /** Newest evidence timestamp across all dimensions (ISO); null = none. */
  freshestAt: string | null;
}

export interface TeacherReportVM {
  rows: TeacherReportRowVM[];
}

/** Payload for POST /api/teach/adaptive/queue/action. */
export interface QueueActionRequest {
  action: "dismiss" | "approve";
  rowId: string;
  learnerId: string;
  rowType: QueueRowType;
  /** Required for dismiss — the recorded reason. */
  reason?: string;
  clientOpId?: string;
}

/**
 * Server-side result of a queue action. Dismiss succeeds ONLY when a durable
 * append-only record was really written; approve (and dismiss without a
 * durable ledger) answers a typed `unavailable` — never a fake success
 * (doc 03 workflow rule: no optimistic success the contract can't support).
 */
export type QueueActionOutcome =
  | {
      recorded: true;
      receipt: { id: string; kind: string; actor: string; at: string };
    }
  | {
      recorded: false;
      state: "unavailable";
      reason: "platform-action-ledger" | "no-durable-ledger";
    };
