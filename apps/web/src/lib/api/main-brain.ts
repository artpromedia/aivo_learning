/**
 * Main Brain read/decide APIs (design handoff docs 04/21).
 *
 * Wire shapes match the services exactly:
 *   BD-01  GET /api/findings/learner/:learnerId          (recommendation-svc)
 *   BD-02  GET /api/learning/learners/:id/mastery-evidence (learning-svc)
 *   BD-12  GET /api/comms/tasks · POST /:id/read · /:id/complete (comms-svc)
 *          GET /api/admin-svc/district/:tenantId/adaptive-daily (admin-svc)
 *
 * All reads go through the BFF; every value rendered from these wires is
 * server-derived — no invented fields, no client-side identity.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

function ok<T>(data: T): Promise<Result<T>> {
  return Promise.resolve({ status: "success", data });
}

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
  | "rebaseline_due";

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

export function listFindings(
  learnerId: string,
  status: "open" | "all" = "open",
): Promise<Result<MainBrainFinding[]>> {
  return viaService<{ findings?: MainBrainFinding[] }, MainBrainFinding[]>(
    "recommendations",
    `/api/findings/learner/${encodeURIComponent(learnerId)}?status=${status}`,
    (w) => (Array.isArray(w?.findings) ? w.findings : []),
    () => ok<MainBrainFinding[]>([]),
  );
}

// ── BD-02 mastery evidence ─────────────────────────────────────────────────

export interface MasteryEvidenceRow {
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

export function listMasteryEvidence(
  learnerId: string,
  opts: { subject?: string; skill?: string; limit?: number } = {},
): Promise<Result<MasteryEvidenceRow[]>> {
  const params = new URLSearchParams();
  if (opts.subject) params.set("subject", opts.subject);
  if (opts.skill) params.set("skill", opts.skill);
  if (opts.limit) params.set("limit", String(opts.limit));
  const qs = params.toString();
  return viaService<{ evidence?: MasteryEvidenceRow[] }, MasteryEvidenceRow[]>(
    "learning",
    `/api/learning/learners/${encodeURIComponent(learnerId)}/mastery-evidence${qs ? `?${qs}` : ""}`,
    (w) => (Array.isArray(w?.evidence) ? w.evidence : []),
    () => ok<MasteryEvidenceRow[]>([]),
  );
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

export function listBrainTasks(
  status: "active" | "all" | "completed" = "active",
): Promise<Result<TaskCenter | null>> {
  return viaService<TaskCenter, TaskCenter | null>(
    "comms",
    `/api/comms/tasks?status=${status}`,
    (w) => (w && Array.isArray(w.tasks) ? w : null),
    () => ok<TaskCenter | null>(null),
  );
}

export function markBrainTaskRead(taskId: string): Promise<Result<{ id: string } | null>> {
  return viaServiceWrite<{ id?: string }, { id: string } | null>(
    "comms",
    `/api/comms/tasks/${encodeURIComponent(taskId)}/read`,
    { method: "POST", body: {} },
    (w) => (w?.id ? { id: w.id } : null),
    () => ok<{ id: string } | null>(null),
  );
}

export function completeBrainTask(taskId: string): Promise<Result<{ id: string } | null>> {
  return viaServiceWrite<{ id?: string }, { id: string } | null>(
    "comms",
    `/api/comms/tasks/${encodeURIComponent(taskId)}/complete`,
    { method: "POST", body: {} },
    (w) => (w?.id ? { id: w.id } : null),
    () => ok<{ id: string } | null>(null),
  );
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

export function getDistrictAdaptiveDaily(
  tenantId: string,
  days = 30,
): Promise<Result<DistrictAdaptiveDaily | null>> {
  return viaService<DistrictAdaptiveDaily, DistrictAdaptiveDaily | null>(
    "admin",
    `/api/admin-svc/district/${encodeURIComponent(tenantId)}/adaptive-daily?days=${days}`,
    (w) => (w && Array.isArray(w.rows) ? w : null),
    () => ok<DistrictAdaptiveDaily | null>(null),
  );
}
