/**
 * `ToolExecutor` — runs the closed `TOOL_REGISTRY` read-tool set (each tool
 * scoped to the session's exact learner/plan/version) under the REQUESTING
 * USER's already-resolved authority. A tool outside the mode's plan, or
 * outside the session's audience, produces a `denied` receipt rather than
 * being silently skipped; a DB failure produces `unavailable` — receipts
 * are written for every attempted tool, never only the successful ones.
 *
 * Wave 3 wires the cross-service evidence reads flagged in the wave-2
 * report: `read_assessments` (assessment_evidence), `read_brain_profile`
 * (brain_states — id/revision/updated_at ONLY, never the profile jsonb),
 * `read_parent_input` (caregiver_observations), `read_team_observations`
 * (therapy_sessions), `read_classroom_evidence` (surface_submissions), and
 * `read_curriculum_objectives` (curriculum_assignments -> curriculum_
 * version_units -> curriculum_unit_objectives, metadata only). Every one of
 * these READS another domain's tables — iep-svc may read cross-domain, it
 * only ever WRITES `sped_*` (`scripts/check-iep-canonical-plane.mjs`
 * rule A) — stays minimum-necessary (ids, labels, dates, excerpts truncated
 * to 300 chars via `truncateExcerpt`), and is tenant+learner scoped exactly
 * like every other tool here.
 *
 * Still without a DB-backed implementation this wave (`read_performance_
 * channels`, `read_access_barrier_events`, `read_implementation_acks`,
 * `read_service_delivery`, `read_learner_preferences`, `read_source_
 * document_extracts` — each needs either a cross-service read this service
 * still does not wire, or a source with no clear table yet): those return
 * an honest `empty` receipt (zero rows, never fabricated) rather than
 * blocking the turn.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { createHash } from "node:crypto";
import {
  assessmentEvidence,
  brainStates,
  caregiverObservations,
  curriculumAssignments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  learnerAdaptiveProfiles,
  spedAccommodations,
  spedComplianceResults,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedMeasurementPlans,
  spedMeetingParticipants,
  spedMeetings,
  spedNotices,
  spedProgressReports,
  spedProgressSnapshots,
  spedRecommendations,
  spedServicePrescriptions,
  spedSignatures,
  spedTasks,
  surfaceSubmissions,
  therapySessions,
  type Database,
} from "@aivo/db";
import type {
  AgentAnswerSegment,
  AgentMode,
  AgentToolName,
  AgentToolReceipt,
  AgentTurnRequest,
  ModelTurnRequest,
} from "@aivo/iep-contracts";
import { TOOL_REGISTRY } from "../domain/agent/tools.js";
import type { ToolExecutor } from "../domain/agent/orchestrator.js";
import { missingEvidenceSegments, progressReviewSegments, type GoalFacts, type MissingEvidenceFact } from "../domain/agent/deterministic.js";
import { assembleVersionContent } from "./version-content.js";

/**
 * Mode -> tool plan. Every mode also always grounds against the active
 * version. F08: the drafting modes carry the FULL set of implemented
 * cross-domain evidence readers their sections legitimately need —
 * assessments, family input, team observations, classroom evidence,
 * curriculum objectives, brain profile revision — so drafting turns run on
 * substantive evidence, not version metadata alone. STAFF-audience tools in
 * these plans are FILTERED (not attempted-then-denied) for family callers
 * via `audienceAllows`, so a parent/student turn in a shared mode never
 * flips to `access_denied` and never gains staff readers (F04 preserved).
 */
export const MODE_TOOLS: Partial<Record<AgentMode, AgentToolName[]>> = {
  progress_review: ["read_active_iep_version", "read_goal_measurement_plans", "read_goal_observations", "read_progress_snapshots"],
  missing_evidence_review: ["read_active_iep_version", "read_goal_measurement_plans", "read_goal_observations", "read_tasks_deadlines"],
  recommendation_review: ["read_active_iep_version", "compare_iep_versions"],
  compliance_check: ["read_active_iep_version", "read_meetings", "read_notices"],
  migration_review: ["read_active_iep_version"],
  learner_summary: ["read_active_iep_version", "read_goal_measurement_plans", "read_progress_snapshots", "read_accommodations", "read_service_prescriptions", "read_parent_input", "read_curriculum_objectives"],
  provider_implementation_summary: ["read_active_iep_version", "read_accommodations", "read_service_prescriptions"],
  meeting_preparation: ["read_active_iep_version", "read_meetings", "read_tasks_deadlines"],
  parent_explanation: ["read_active_iep_version", "read_accommodations", "read_notices", "read_parent_input", "read_learner_preferences"],
  goal_drafting: ["read_active_iep_version", "read_goal_measurement_plans", "read_goal_observations", "read_assessments", "read_classroom_evidence", "read_parent_input", "read_curriculum_objectives"],
  progress_report_drafting: ["read_active_iep_version", "read_progress_snapshots", "read_progress_reports", "read_team_observations", "read_classroom_evidence"],
  iep_section_drafting: ["read_active_iep_version", "read_assessments", "read_parent_input", "read_team_observations", "read_classroom_evidence", "read_curriculum_objectives", "read_brain_profile"],
  amendment_drafting: ["read_active_iep_version", "compare_iep_versions", "read_assessments", "read_parent_input"],
  pwn_drafting: ["read_active_iep_version", "read_notices"],
  transition_planning: ["read_active_iep_version", "read_curriculum_objectives", "read_parent_input"],
};

/**
 * Whether `audience` (with resolved staff-ness) may run this tool at all.
 * Used to FILTER mode plans before execution: a tool outside the caller's
 * audience is not attempted (no receipt), while a tool that survives the
 * filter but still fails the in-loop check receipts `denied` — defense in
 * depth, preserving the module invariant that every ATTEMPTED tool is
 * receipted.
 */
export function audienceAllows(
  spec: { audiences: readonly string[] | "all_staff" | "all" },
  audience: string,
  staff: boolean,
): boolean {
  if (spec.audiences === "all") return true;
  if (spec.audiences === "all_staff") return staff;
  return spec.audiences.includes(audience);
}

function digestFor(tool: string, request: AgentTurnRequest): string {
  return createHash("sha256").update(`${tool}:${request.sessionId}:${request.baseVersionId}:${request.mode}`).digest("hex").slice(0, 32);
}

/** Minimum-necessary excerpt cap (wave-3 cross-domain reads) — never a raw jsonb dump. */
export const EXCERPT_MAX_LENGTH = 300;

/** Truncate to `EXCERPT_MAX_LENGTH`, ellipsis-marked, never mid-surrogate-pair unsafe for plain ASCII/latin text. */
export function truncateExcerpt(text: string, max = EXCERPT_MAX_LENGTH): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

/** One minimum-necessary evidence item — the common shape every wave-3 cross-domain mapper below produces. */
export interface CrossDomainEvidenceItem {
  id: string;
  kind: string;
  label: string;
  content: string;
}

function summarizeAssessmentFinding(val: unknown, knowledgeState?: string | null): string | null {
  if (knowledgeState) return `state=${knowledgeState}`;
  if (val === null || val === undefined) return null;
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    const s = String(val).trim();
    return s ? `finding=${s}` : null;
  }
  if (Array.isArray(val)) {
    const items = val.slice(0, 5).map((v) => String(v).trim()).filter(Boolean);
    return items.length > 0 ? `finding=${items.join(", ")}` : null;
  }
  if (typeof val === "object") {
    const rec = val as Record<string, unknown>;
    if ("value" in rec) return summarizeAssessmentFinding(rec.value);
    const pairs = Object.entries(rec)
      .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
      .slice(0, 4)
      .map(([k, v]) => `${k}=${String(v)}`);
    return pairs.length > 0 ? `finding=${pairs.join("; ")}` : null;
  }
  return null;
}

/** `read_assessments` row -> minimum-necessary evidence (id, construct/domain label, bounded finding excerpt; never a raw `value` property). */
export function mapAssessmentEvidenceRow(row: {
  id: string;
  constructId: string;
  domain: string;
  evidenceKind: string | null;
  contributorRole: string;
  scale: string | null;
  unit: string | null;
  createdAt: Date;
  value?: unknown;
  knowledgeState?: string | null;
  independenceLevel?: string | null;
  setting?: string | null;
}): CrossDomainEvidenceItem {
  const unitPart = row.scale ?? row.unit;
  const findingPart = summarizeAssessmentFinding(row.value, row.knowledgeState);
  const supportPart = row.independenceLevel ? ` [${row.independenceLevel}]` : "";
  const settingPart = row.setting ? ` in ${row.setting}` : "";
  return {
    id: row.id,
    kind: "assessment_evidence",
    label: `${row.constructId} (${row.domain})`,
    content: truncateExcerpt(
      `${row.evidenceKind ?? "evidence"} by ${row.contributorRole}${settingPart}${findingPart ? `: ${findingPart}` : ""}${supportPart}${unitPart ? `, scale=${unitPart}` : ""} on ${row.createdAt.toISOString().slice(0, 10)}`,
    ),
  };
}

/**
 * `read_brain_profile` row -> APPROVED profile revision metadata only.
 * Returns null for any non-approved row (`approvalStatus !== "approved"`)
 * — an unapproved brain state is never surfaced as the learner's profile.
 * NEVER includes the profile jsonb columns (mastery/iep/sensory/etc).
 */
export function mapBrainStateRow(row: {
  id: string;
  approvalStatus: string | null;
  version: number | null;
  learningProfileRevisionId: string | null;
  learningProfileVersion: number | null;
  updatedAt: Date;
}): CrossDomainEvidenceItem | null {
  if (row.approvalStatus !== "approved") return null;
  return {
    id: row.id,
    kind: "brain_profile_revision",
    label: `Approved Brain profile revision v${row.version ?? 1}`,
    content: truncateExcerpt(`profileRevisionId=${row.learningProfileRevisionId ?? "n/a"} profileVersion=${row.learningProfileVersion ?? "n/a"} updatedAt=${row.updatedAt.toISOString()}`),
  };
}

/**
 * `read_brain_profile` governed adaptive profile row -> bounded approved
 * placements and required accommodations summary (IEP-03). Unapproved
 * revisions (`reviewStatus !== "approved"`) are never surfaced.
 */
export function mapAdaptiveProfileRow(row: {
  id: string;
  reviewStatus: string;
  profileVersion: number;
  enrolledGrade: string;
  schoolingMode: string;
  academicPlacements: unknown;
  accommodations: unknown;
  reviewedAt: Date | null;
  createdAt: Date;
}): CrossDomainEvidenceItem | null {
  if (row.reviewStatus !== "approved") return null;
  const placements =
    row.academicPlacements && typeof row.academicPlacements === "object"
      ? Object.entries(row.academicPlacements as Record<string, Record<string, unknown>>)
          .slice(0, 6)
          .map(([subj, p]) => `${subj}=${String(p?.instructionalLevel ?? p?.independentLevel ?? "unmeasured")}`)
      : [];
  const requiredAccommodations = Array.isArray(row.accommodations)
    ? (row.accommodations as Array<Record<string, unknown>>)
        .filter((a) => a?.required)
        .slice(0, 8)
        .map((a) => String(a.key ?? a.type ?? "support"))
    : [];
  const parts = [
    `grade=${row.enrolledGrade}`,
    `mode=${row.schoolingMode}`,
    placements.length > 0 ? `placements(${placements.join(", ")})` : "",
    requiredAccommodations.length > 0 ? `requiredSupports(${requiredAccommodations.join(", ")})` : "",
    `reviewedAt=${(row.reviewedAt ?? row.createdAt).toISOString().slice(0, 10)}`,
  ].filter(Boolean);
  return {
    id: row.id,
    kind: "brain_profile_revision",
    label: `Approved adaptive profile v${row.profileVersion}`,
    content: truncateExcerpt(parts.join(" ")),
  };
}

/** `read_parent_input` row (caregiver_observations) -> minimum-necessary evidence. */
export function mapCaregiverObservationRow(row: { id: string; category: string; mood: string | null; notes: string; date: Date }): CrossDomainEvidenceItem {
  return {
    id: row.id,
    kind: "parent_input",
    label: `${row.category}${row.mood ? ` (${row.mood})` : ""}`,
    content: truncateExcerpt(`${row.date.toISOString().slice(0, 10)}: ${row.notes}`),
  };
}

/** `read_team_observations` row (therapy_sessions) -> minimum-necessary evidence. */
export function mapTherapySessionRow(row: { id: string; sessionDate: Date; duration: string | null; notes: string | null; goalsAddressed: unknown }): CrossDomainEvidenceItem {
  const goalCount = Array.isArray(row.goalsAddressed) ? row.goalsAddressed.length : 0;
  return {
    id: row.id,
    kind: "team_observation",
    label: `Therapy session ${row.sessionDate.toISOString().slice(0, 10)}${row.duration ? ` (${row.duration})` : ""}`,
    content: truncateExcerpt(`goalsAddressed=${goalCount}${row.notes ? `; ${row.notes}` : ""}`),
  };
}

/** `read_classroom_evidence` row (surface_submissions) -> minimum-necessary evidence. */
export function mapSurfaceSubmissionRow(row: { id: string; surface: string; description: string; correct: number; createdAt: Date }): CrossDomainEvidenceItem {
  return {
    id: row.id,
    kind: "classroom_evidence",
    label: `${row.surface} work sample (${row.createdAt.toISOString().slice(0, 10)})`,
    content: truncateExcerpt(row.description || `correct=${row.correct === -1 ? "n/a" : row.correct === 1 ? "yes" : "no"}`),
  };
}

/** `read_curriculum_objectives` row (curriculum_unit_objectives) -> minimum-necessary evidence (metadata only). */
export function mapCurriculumObjectiveRow(row: { id: string; objectiveText: string; requirement: string; cognitiveLevel: string | null }): CrossDomainEvidenceItem {
  return {
    id: row.id,
    kind: "curriculum_objective",
    label: truncateExcerpt(row.objectiveText, 80),
    content: truncateExcerpt(`requirement=${row.requirement}${row.cognitiveLevel ? ` cognitiveLevel=${row.cognitiveLevel}` : ""}`),
  };
}

export interface AgentToolScope {
  tenantId: string;
  districtId: string;
  schoolId: string;
  learnerId: string;
  planId: string;
}

interface ToolResult {
  ids: string[];
  evidence: ModelTurnRequest["evidence"];
  facts: ModelTurnRequest["facts"];
  deterministicSegments?: AgentAnswerSegment[];
  missing?: string[];
}

/**
 * The plan's active version — resolved ONLY within the session's
 * tenant+learner scope, like every read below: a poisoned plan/version id
 * (or the `?? request.baseVersionId` fallbacks) can never pull rows outside
 * the scope the route already authorized. Route-level validation binds
 * `baseVersionId` to the session's plan first; these predicates are the
 * defense-in-depth layer under it.
 */
async function loadActiveVersionId(db: Database, scope: AgentToolScope): Promise<string | null> {
  const [plan] = await db
    .select({ activeVersionId: spedIepPlans.activeVersionId })
    .from(spedIepPlans)
    .where(and(eq(spedIepPlans.id, scope.planId), eq(spedIepPlans.tenantId, scope.tenantId), eq(spedIepPlans.learnerId, scope.learnerId)));
  return plan?.activeVersionId ?? null;
}

async function runTool(db: Database, tool: AgentToolName, scope: AgentToolScope, request: AgentTurnRequest): Promise<ToolResult> {
  const empty: ToolResult = { ids: [], evidence: [], facts: [] };
  switch (tool) {
    case "read_active_iep_version": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const [version] = await db
        .select()
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, scope.tenantId), eq(spedIepVersions.learnerId, scope.learnerId)));
      if (!version) return empty;
      // F08: drafting needs SUBSTANTIVE content, not a state string and a
      // hash. Load the version's typed child rows (the same assembler the
      // content hash and compliance evaluator use) and emit bounded,
      // dated, minimum-necessary excerpts — present levels, goal
      // statements, accommodations, transition plans — with every emitted
      // row id in `ids` so the citation gate accepts citations to them.
      // Row caps honor minimum-necessary; nothing is ever invented for a
      // family that has no rows (an empty family is simply absent).
      const content = await assembleVersionContent(db, version.id);
      const evidence: ModelTurnRequest["evidence"] = [
        { id: version.id, kind: "iep_version", label: `Active version v${version.versionNumber}`, content: `state=${version.state} reason=${version.reason} contentHash=${version.contentHash}` },
      ];
      const ids: string[] = [version.id];
      const dateOf = (row: Record<string, unknown>): string => {
        const d = row.updatedAt ?? row.createdAt;
        return d instanceof Date ? d.toISOString().slice(0, 10) : "undated";
      };
      for (const row of (content.presentLevels as Record<string, unknown>[]).slice(0, 10)) {
        ids.push(String(row.id));
        evidence.push({
          id: String(row.id),
          kind: "present_level",
          label: `Present levels: ${String(row.area ?? "unspecified area")}`,
          content: truncateExcerpt(`${dateOf(row)}: ${String(row.narrative ?? row.summary ?? "")}`),
        });
      }
      for (const row of (content.goals as Record<string, unknown>[]).slice(0, 10)) {
        ids.push(String(row.id));
        evidence.push({
          id: String(row.id),
          kind: "iep_goal",
          label: `Goal (${String(row.domain ?? "unspecified")})`,
          content: truncateExcerpt(`${dateOf(row)}: ${String(row.statement ?? "")} | baseline: ${String(row.baselineStatement ?? "not recorded")} | target: ${String(row.targetStatement ?? "not recorded")}`),
        });
      }
      for (const row of (content.accommodations as Record<string, unknown>[]).slice(0, 10)) {
        ids.push(String(row.id));
        evidence.push({
          id: String(row.id),
          kind: "accommodation",
          label: String(row.name ?? "Accommodation"),
          content: truncateExcerpt(`${dateOf(row)}: ${String(row.description ?? "")}`),
        });
      }
      for (const row of (content.transitionPlans as Record<string, unknown>[]).slice(0, 5)) {
        ids.push(String(row.id));
        const psGoals = Array.isArray(row.postsecondaryGoals) ? (row.postsecondaryGoals as { area?: string; goal?: string }[]) : [];
        const goalText = psGoals
          .slice(0, 3)
          .map((g) => `${g.area ?? "area"}: ${g.goal ?? ""}`.trim())
          .join("; ");
        evidence.push({
          id: String(row.id),
          kind: "transition_plan",
          label: `Transition plan (${psGoals.length} postsecondary goal(s))`,
          content: truncateExcerpt(`${dateOf(row)}: ${goalText || "no postsecondary goals recorded"}${row.learnerVoiceText ? ` | learner voice: ${String(row.learnerVoiceText)}` : ""}`),
        });
      }
      return {
        ids,
        evidence,
        facts: [
          { id: `version:${version.id}`, label: "Active version number", value: String(version.versionNumber) },
          { id: "present_levels:count", label: "Present-levels areas on active version", value: String(content.presentLevels.length) },
          { id: "goals:on_version", label: "Goals on active version", value: String(content.goals.length) },
        ],
      };
    }
    case "compare_iep_versions": {
      const versions = await db
        .select()
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.planId, scope.planId), eq(spedIepVersions.tenantId, scope.tenantId), eq(spedIepVersions.learnerId, scope.learnerId)))
        .orderBy(desc(spedIepVersions.versionNumber))
        .limit(2);
      return {
        ids: versions.map((v) => v.id),
        evidence: versions.map((v) => ({ id: v.id, kind: "iep_version", label: `v${v.versionNumber} (${v.state})`, content: `reason=${v.reason} contentHash=${v.contentHash}` })),
        facts: [{ id: "version:count", label: "Versions on plan", value: String(versions.length) }],
      };
    }
    case "read_goal_measurement_plans": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const goals = await db.select().from(spedGoals).where(and(eq(spedGoals.versionId, versionId), eq(spedGoals.tenantId, scope.tenantId), eq(spedGoals.learnerId, scope.learnerId)));
      const plans = await db.select().from(spedMeasurementPlans).where(and(eq(spedMeasurementPlans.versionId, versionId), eq(spedMeasurementPlans.tenantId, scope.tenantId), eq(spedMeasurementPlans.learnerId, scope.learnerId)));
      return {
        ids: plans.map((p) => p.id),
        evidence: plans.map((p) => ({ id: p.id, kind: "measurement_plan", label: `${p.instrument} (${p.metricType})`, content: `unit=${p.unit} direction=${p.direction} decisionRule=${p.decisionRuleKind}` })),
        facts: [{ id: "goals:count", label: "Goals on active version", value: String(goals.length) }],
      };
    }
    case "read_goal_observations": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const goals = await db.select({ id: spedGoals.id }).from(spedGoals).where(and(eq(spedGoals.versionId, versionId), eq(spedGoals.tenantId, scope.tenantId), eq(spedGoals.learnerId, scope.learnerId)));
      const observations = goals.length
        ? await db.select().from(spedGoalObservations).where(and(eq(spedGoalObservations.versionId, versionId), eq(spedGoalObservations.tenantId, scope.tenantId), eq(spedGoalObservations.learnerId, scope.learnerId)))
        : [];
      return {
        ids: observations.map((o) => o.id),
        // A NULL raw is an explicit unknown ("source reported no measurement",
        // migration 0278) — say so; never render it as a number-shaped value.
        evidence: observations.slice(0, 25).map((o) => ({ id: o.id, kind: "goal_observation", label: `${o.observedAt.toISOString().slice(0, 10)} ${o.channel}`, content: `raw=${o.valueRaw ?? "not reported"} quality=${o.quality}${o.excludedReason ? ` excluded:${o.excludedReason}` : ""}` })),
        facts: [{ id: "observations:count", label: "Observations on active version", value: String(observations.length) }],
      };
    }
    case "read_progress_snapshots": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const goals = await db.select().from(spedGoals).where(and(eq(spedGoals.versionId, versionId), eq(spedGoals.tenantId, scope.tenantId), eq(spedGoals.learnerId, scope.learnerId)));
      const plans = await db.select().from(spedMeasurementPlans).where(and(eq(spedMeasurementPlans.versionId, versionId), eq(spedMeasurementPlans.tenantId, scope.tenantId), eq(spedMeasurementPlans.learnerId, scope.learnerId)));
      const planByGoal = new Map(plans.map((p) => [p.goalId, p]));
      const facts: GoalFacts[] = [];
      const returnedIds: string[] = [];
      const evidence: ModelTurnRequest["evidence"] = [];
      for (const goal of goals) {
        const plan = planByGoal.get(goal.id);
        if (!plan) continue;
        const [snapshot] = await db
          .select()
          .from(spedProgressSnapshots)
          .where(and(eq(spedProgressSnapshots.goalId, goal.id), eq(spedProgressSnapshots.tenantId, scope.tenantId), eq(spedProgressSnapshots.learnerId, scope.learnerId)))
          .orderBy(desc(spedProgressSnapshots.computedAt))
          .limit(1);
        if (!snapshot) continue;
        const includedObservationIds = snapshot.includedObservationIds as string[];
        returnedIds.push(snapshot.id, ...includedObservationIds);
        evidence.push({ id: snapshot.id, kind: "progress_snapshot", label: `Progress for "${goal.statement.slice(0, 60)}"`, content: `status=${snapshot.status} observations=${snapshot.observationCount}` });
        facts.push({
          goalId: goal.id,
          statement: goal.statement,
          plan: plan as unknown as GoalFacts["plan"],
          computation: {
            status: snapshot.status as GoalFacts["computation"]["status"],
            currentLevel: snapshot.currentLevel as GoalFacts["computation"]["currentLevel"],
            trend: snapshot.trend as GoalFacts["computation"]["trend"],
            expectedValueNow: snapshot.expectedValueNow ?? undefined,
            sufficiency: snapshot.sufficiency,
            observationCount: snapshot.observationCount,
            includedObservationIds,
            excludedObservationIds: snapshot.excludedObservationIds as string[],
            dataFreshAsOf: snapshot.dataFreshAsOf.toISOString(),
            decisionTrace: snapshot.decisionTrace as { rule: string; fired: string[] },
          },
          // `EvidenceRef.kind` is a closed 12-member union with no
          // "progress_snapshot" member — cite the observations backing the
          // computation (a valid `goal_observation` kind) rather than the
          // snapshot row itself; falls back to an empty cite list only when
          // the decision rule had no included observations to point to
          // (e.g. insufficient_data).
          evidence: includedObservationIds.map((oid) => ({ evidenceId: oid, kind: "goal_observation" as const })),
        });
      }
      return { ids: returnedIds, evidence, facts: facts.map((f) => ({ id: `goal:${f.goalId}`, label: f.statement.slice(0, 60), value: f.computation.status })), deterministicSegments: progressReviewSegments(facts) };
    }
    case "read_progress_reports": {
      const reports = await db
        .select()
        .from(spedProgressReports)
        .where(and(eq(spedProgressReports.planId, scope.planId), eq(spedProgressReports.tenantId, scope.tenantId), eq(spedProgressReports.learnerId, scope.learnerId)))
        .orderBy(desc(spedProgressReports.reportingPeriodStart))
        .limit(5);
      return {
        ids: reports.map((r) => r.id),
        evidence: reports.map((r) => ({ id: r.id, kind: "progress_report", label: r.reportingPeriodLabel, content: `released=${!!r.releasedAt}` })),
        facts: [{ id: "progress_reports:count", label: "Progress reports on file", value: String(reports.length) }],
      };
    }
    case "read_accommodations": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const rows = await db.select().from(spedAccommodations).where(and(eq(spedAccommodations.versionId, versionId), eq(spedAccommodations.tenantId, scope.tenantId), eq(spedAccommodations.learnerId, scope.learnerId)));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "accommodation", label: r.name, content: r.description })),
        facts: [{ id: "accommodations:count", label: "Accommodations on active version", value: String(rows.length) }],
      };
    }
    case "read_service_prescriptions": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const rows = await db.select().from(spedServicePrescriptions).where(and(eq(spedServicePrescriptions.versionId, versionId), eq(spedServicePrescriptions.tenantId, scope.tenantId), eq(spedServicePrescriptions.learnerId, scope.learnerId)));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "service_prescription", label: r.serviceType, content: `${r.frequencyCount}x/${r.frequencyPeriod}, ${r.sessionMinutes}min` })),
        facts: [{ id: "service_prescriptions:count", label: "Prescribed services", value: String(rows.length) }],
      };
    }
    case "read_meetings": {
      const rows = await db
        .select()
        .from(spedMeetings)
        .where(and(eq(spedMeetings.planId, scope.planId), eq(spedMeetings.tenantId, scope.tenantId), eq(spedMeetings.learnerId, scope.learnerId)))
        .orderBy(desc(spedMeetings.createdAt))
        .limit(10);
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "meeting", label: `${r.meetingType} (${r.status})`, content: r.purpose })),
        facts: [{ id: "meetings:count", label: "Meetings on plan", value: String(rows.length) }],
      };
    }
    case "read_notices": {
      const rows = await db.select().from(spedNotices).where(and(eq(spedNotices.learnerId, scope.learnerId), eq(spedNotices.tenantId, scope.tenantId))).orderBy(desc(spedNotices.createdAt)).limit(10);
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "notice", label: r.noticeType, content: `deliveryState=${r.deliveryState}` })),
        facts: [{ id: "notices:count", label: "Notices on file", value: String(rows.length) }],
      };
    }
    case "read_signatures": {
      const versionId = (await loadActiveVersionId(db, scope)) ?? request.baseVersionId;
      const rows = await db.select().from(spedSignatures).where(and(eq(spedSignatures.versionId, versionId), eq(spedSignatures.tenantId, scope.tenantId), eq(spedSignatures.learnerId, scope.learnerId)));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "signature", label: `${r.signerRole} (${r.validity})`, content: `intent=${r.intent}` })),
        facts: [{ id: "signatures:count", label: "Signatures on active version", value: String(rows.length) }],
      };
    }
    case "read_tasks_deadlines": {
      const rows = await db.select().from(spedTasks).where(and(eq(spedTasks.learnerId, scope.learnerId), eq(spedTasks.tenantId, scope.tenantId), eq(spedTasks.state, "open"))).orderBy(desc(spedTasks.dueAt)).limit(25);
      // `EvidenceRef.kind` has no "task" member — a task documents the GAP
      // itself, so there is nothing in the closed evidence vocabulary to
      // cite (the task id is still visible via this tool's own receipt).
      const missingFacts: MissingEvidenceFact[] = rows
        .filter((r) => r.kind.includes("unlinked") || r.kind.includes("resignature") || r.kind.includes("evidence"))
        .map((r) => ({ requirement: r.title, state: "missing" as const, responsibleRole: r.assigneeRole ?? undefined, detail: r.description ?? undefined, evidence: [] }));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "task", label: r.title, content: r.description ?? "" })),
        facts: [{ id: "tasks:open_count", label: "Open tasks", value: String(rows.length) }],
        deterministicSegments: missingEvidenceSegments(missingFacts),
      };
    }
    case "validate_patch": {
      // Structural validation only — no learner data returned; this tool's
      // purpose is a yes/no + issue list, computed by the caller from a
      // proposal already in hand, so it never touches the DB itself.
      return empty;
    }
    case "read_assessments": {
      const rows = await db
        .select()
        .from(assessmentEvidence)
        .where(and(eq(assessmentEvidence.tenantId, scope.tenantId), eq(assessmentEvidence.learnerId, scope.learnerId)))
        .orderBy(desc(assessmentEvidence.createdAt))
        .limit(20);
      const items = rows.map(mapAssessmentEvidenceRow);
      return {
        ids: items.map((i) => i.id),
        evidence: items,
        facts: [{ id: "assessments:count", label: "Assessment evidence rows on file", value: String(items.length) }],
      };
    }
    case "read_brain_profile": {
      const [bsRows, profileRows] = await Promise.all([
        db
          .select()
          .from(brainStates)
          .where(and(eq(brainStates.tenantId, scope.tenantId), eq(brainStates.learnerId, scope.learnerId)))
          .orderBy(desc(brainStates.updatedAt))
          .limit(1),
        db
          .select()
          .from(learnerAdaptiveProfiles)
          .where(
            and(
              eq(learnerAdaptiveProfiles.tenantId, scope.tenantId),
              eq(learnerAdaptiveProfiles.learnerId, scope.learnerId),
              eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
            ),
          )
          .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
          .limit(1),
      ]);
      const items = [
        bsRows[0] ? mapBrainStateRow(bsRows[0]) : null,
        profileRows[0] ? mapAdaptiveProfileRow(profileRows[0]) : null,
      ].filter((i): i is CrossDomainEvidenceItem => i !== null);
      if (items.length === 0) return empty;
      return {
        ids: items.map((i) => i.id),
        evidence: items,
        facts: [{ id: "brain_profile:status", label: "Brain profile approval status", value: "approved" }],
      };
    }
    case "read_learner_preferences": {
      const [profileRow] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.tenantId, scope.tenantId),
            eq(learnerAdaptiveProfiles.learnerId, scope.learnerId),
            eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
          ),
        )
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);
      const item = profileRow ? mapAdaptiveProfileRow(profileRow) : null;
      if (!item) return empty;
      return {
        ids: [item.id],
        evidence: [{ ...item, kind: "learner_preferences" }],
        facts: [{ id: "learner_preferences:status", label: "Approved adaptive profile", value: `v${profileRow!.profileVersion}` }],
      };
    }
    case "read_parent_input": {
      const [cgRows, canonicalParentRows] = await Promise.all([
        db
          .select()
          .from(caregiverObservations)
          .where(and(eq(caregiverObservations.tenantId, scope.tenantId), eq(caregiverObservations.learnerId, scope.learnerId)))
          .orderBy(desc(caregiverObservations.date))
          .limit(15),
        db
          .select()
          .from(assessmentEvidence)
          .where(
            and(
              eq(assessmentEvidence.tenantId, scope.tenantId),
              eq(assessmentEvidence.learnerId, scope.learnerId),
              inArray(assessmentEvidence.contributorRole, ["parent", "caregiver"]),
            ),
          )
          .orderBy(desc(assessmentEvidence.createdAt))
          .limit(15),
      ]);
      const items: CrossDomainEvidenceItem[] = [
        ...cgRows.map(mapCaregiverObservationRow),
        ...canonicalParentRows.map((r) => ({ ...mapAssessmentEvidenceRow(r), kind: "parent_input" })),
      ].slice(0, 25);
      return {
        ids: items.map((i) => i.id),
        evidence: items,
        facts: [{ id: "parent_input:count", label: "Family-entered observations on file", value: String(items.length) }],
      };
    }
    case "read_team_observations": {
      const [tsRows, canonicalTeamRows] = await Promise.all([
        db
          .select()
          .from(therapySessions)
          .where(and(eq(therapySessions.tenantId, scope.tenantId), eq(therapySessions.learnerId, scope.learnerId)))
          .orderBy(desc(therapySessions.sessionDate))
          .limit(15),
        db
          .select()
          .from(assessmentEvidence)
          .where(
            and(
              eq(assessmentEvidence.tenantId, scope.tenantId),
              eq(assessmentEvidence.learnerId, scope.learnerId),
              inArray(assessmentEvidence.contributorRole, ["teacher", "therapist"]),
            ),
          )
          .orderBy(desc(assessmentEvidence.createdAt))
          .limit(15),
      ]);
      const items: CrossDomainEvidenceItem[] = [
        ...tsRows.map(mapTherapySessionRow),
        ...canonicalTeamRows.map((r) => ({ ...mapAssessmentEvidenceRow(r), kind: "team_observation" })),
      ].slice(0, 25);
      return {
        ids: items.map((i) => i.id),
        evidence: items,
        facts: [{ id: "team_observations:count", label: "Team-entered session observations on file", value: String(items.length) }],
      };
    }
    case "read_classroom_evidence": {
      const rows = await db
        .select()
        .from(surfaceSubmissions)
        .where(and(eq(surfaceSubmissions.tenantId, scope.tenantId), eq(surfaceSubmissions.learnerId, scope.learnerId)))
        .orderBy(desc(surfaceSubmissions.createdAt))
        .limit(20);
      const items = rows.map(mapSurfaceSubmissionRow);
      return {
        ids: items.map((i) => i.id),
        evidence: items,
        facts: [{ id: "classroom_evidence:count", label: "Classroom work samples on file", value: String(items.length) }],
      };
    }
    case "read_curriculum_objectives": {
      const assignments = await db
        .select({ curriculumVersionId: curriculumAssignments.curriculumVersionId })
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.tenantId, scope.tenantId),
            eq(curriculumAssignments.scopeType, "LEARNER"),
            eq(curriculumAssignments.scopeId, scope.learnerId),
            eq(curriculumAssignments.status, "active"),
          ),
        )
        .limit(5);
      if (assignments.length === 0) return empty;
      const versionIds = [...new Set(assignments.map((a) => a.curriculumVersionId))];
      const units = await db.select({ id: curriculumVersionUnits.id }).from(curriculumVersionUnits).where(inArray(curriculumVersionUnits.versionId, versionIds)).limit(25);
      if (units.length === 0) return empty;
      const unitIds = units.map((u) => u.id);
      const objectiveRows = await db
        .select({ id: curriculumUnitObjectives.id, objectiveText: curriculumUnitObjectives.objectiveText, requirement: curriculumUnitObjectives.requirement, cognitiveLevel: curriculumUnitObjectives.cognitiveLevel })
        .from(curriculumUnitObjectives)
        .where(inArray(curriculumUnitObjectives.unitId, unitIds))
        .orderBy(curriculumUnitObjectives.orderIndex)
        .limit(25);
      const items = objectiveRows.map(mapCurriculumObjectiveRow);
      return {
        ids: items.map((i) => i.id),
        evidence: items,
        facts: [{ id: "curriculum_objectives:count", label: "Assigned curriculum objectives", value: String(items.length) }],
      };
    }
    default:
      return empty;
  }
}

export function buildAgentToolExecutor(db: Database, scope: AgentToolScope, staff: boolean): ToolExecutor {
  // The EXECUTED plan is audience-filtered: STAFF-scoped readers added to a
  // shared mode's plan (F08) are simply not part of a family caller's plan
  // — never attempted, no denied receipt, no access_denied flip — and a
  // family audience can never gain a staff reader (F04). The in-loop check
  // below stays as defense in depth for anything that survives the filter.
  return {
    allowedTools(mode: AgentMode, audience: AgentTurnRequest["audience"]): AgentToolName[] {
      return (MODE_TOOLS[mode] ?? ["read_active_iep_version"]).filter((tool) => audienceAllows(TOOL_REGISTRY[tool], audience, staff));
    },
    async gather(request: AgentTurnRequest) {
      const receipts: AgentToolReceipt[] = [];
      const evidence: ModelTurnRequest["evidence"] = [];
      const facts: ModelTurnRequest["facts"] = [];
      const deterministicSegments: AgentAnswerSegment[] = [];
      const missing: string[] = [];
      const conflicts: string[] = [];

      const plan = (MODE_TOOLS[request.mode] ?? ["read_active_iep_version"]).filter((tool) =>
        audienceAllows(TOOL_REGISTRY[tool], request.audience, staff),
      );
      for (const tool of plan) {
        const spec = TOOL_REGISTRY[tool];
        const startedAt = new Date().toISOString();
        const started = Date.now();
        const audienceOk =
          spec.audiences === "all" ||
          (spec.audiences === "all_staff" && staff) ||
          (Array.isArray(spec.audiences) && (spec.audiences as readonly string[]).includes(request.audience));
        if (!audienceOk || (spec.audiences === "all_staff" && !staff)) {
          receipts.push({ tool, inputDigest: digestFor(tool, request), status: "denied", returnedEvidenceIds: [], startedAt, durationMs: Date.now() - started });
          continue;
        }
        try {
          const result = await runTool(db, tool, scope, request);
          receipts.push({
            tool,
            inputDigest: digestFor(tool, request),
            status: result.ids.length > 0 ? "ok" : "empty",
            returnedEvidenceIds: result.ids,
            startedAt,
            durationMs: Date.now() - started,
          });
          evidence.push(...result.evidence);
          facts.push(...result.facts);
          if (result.deterministicSegments) deterministicSegments.push(...result.deterministicSegments);
          if (result.missing) missing.push(...result.missing);
        } catch (err) {
          receipts.push({ tool, inputDigest: digestFor(tool, request), status: "unavailable", statusCode: err instanceof Error ? err.name : "unknown", returnedEvidenceIds: [], startedAt, durationMs: Date.now() - started });
        }
      }

      // Compliance findings + recommendation counts feed the two remaining
      // deterministic-capable modes not covered by a single tool above.
      // `EvidenceRef.kind` has no "compliance_result"/"recommendation"
      // member, so these two segments carry no formal citation — the
      // referenced rows are named by id in the text itself instead.
      if (request.mode === "compliance_check") {
        const results = await db
          .select()
          .from(spedComplianceResults)
          .where(and(eq(spedComplianceResults.planId, scope.planId), eq(spedComplianceResults.tenantId, scope.tenantId), eq(spedComplianceResults.learnerId, scope.learnerId)))
          .orderBy(desc(spedComplianceResults.evaluatedAt))
          .limit(50);
        const failing = results.filter((r) => !r.passed);
        deterministicSegments.push({
          text: failing.length === 0
            ? "No open compliance findings against the active policy pack for this plan."
            : `${failing.length} open compliance finding(s): ${failing.slice(0, 5).map((f) => f.ruleId).join(", ")}${failing.length > 5 ? ", …" : ""}.`,
          label: "verified",
          cites: [],
          material: false,
        });
      }
      if (request.mode === "recommendation_review") {
        const recs = await db
          .select()
          .from(spedRecommendations)
          .where(and(eq(spedRecommendations.planId, scope.planId), eq(spedRecommendations.tenantId, scope.tenantId), eq(spedRecommendations.learnerId, scope.learnerId)))
          .orderBy(desc(spedRecommendations.createdAt))
          .limit(20);
        const open = recs.filter((r) => r.state === "open" || r.state === "in_review" || r.state === "decided");
        deterministicSegments.push({
          text: open.length === 0
            ? "No open recommendations on this plan."
            : `${open.length} recommendation(s) awaiting completion: ${open.slice(0, 5).map((r) => r.title).join("; ")}.`,
          label: "verified",
          cites: [],
          material: false,
        });
      }
      if (request.mode === "migration_review") {
        deterministicSegments.push({
          text: "No migration run is bound to this agent session — migration data is reviewed via the migration-run routes directly.",
          label: "verified",
          cites: [],
          material: false,
        });
      }

      return { receipts, evidence, facts, deterministicSegments, missing, conflicts };
    },
  };
}
