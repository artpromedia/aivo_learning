/**
 * `ToolExecutor` — runs the closed `TOOL_REGISTRY` read-tool set (each tool
 * scoped to the session's exact learner/plan/version) under the REQUESTING
 * USER's already-resolved authority. A tool outside the mode's plan, or
 * outside the session's audience, produces a `denied` receipt rather than
 * being silently skipped; a DB failure produces `unavailable` — receipts
 * are written for every attempted tool, never only the successful ones.
 *
 * Not every tool in the closed vocabulary has a DB-backed implementation in
 * this wave (`read_brain_profile`, `read_assessments`,
 * `read_curriculum_objectives`, `read_classroom_evidence`,
 * `read_performance_channels`, `read_access_barrier_events`,
 * `read_implementation_acks`, `read_service_delivery`,
 * `read_team_observations`, `read_parent_input`, `read_learner_preferences`,
 * `read_source_document_extracts` — every one of these needs either a
 * cross-service read wave 1 does not yet wire, or a source this service has
 * no route for yet): those return an honest `empty` receipt (zero rows,
 * never fabricated) rather than blocking the turn. Flagged in the wave-2
 * report.
 */
import { and, desc, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import {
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

/** Mode -> tool plan. Every mode also always grounds against the active version. */
const MODE_TOOLS: Partial<Record<AgentMode, AgentToolName[]>> = {
  progress_review: ["read_active_iep_version", "read_goal_measurement_plans", "read_goal_observations", "read_progress_snapshots"],
  missing_evidence_review: ["read_active_iep_version", "read_goal_measurement_plans", "read_goal_observations", "read_tasks_deadlines"],
  recommendation_review: ["read_active_iep_version", "compare_iep_versions"],
  compliance_check: ["read_active_iep_version", "read_meetings", "read_notices"],
  migration_review: ["read_active_iep_version"],
  learner_summary: ["read_active_iep_version", "read_goal_measurement_plans", "read_progress_snapshots", "read_accommodations", "read_service_prescriptions"],
  provider_implementation_summary: ["read_active_iep_version", "read_accommodations", "read_service_prescriptions"],
  meeting_preparation: ["read_active_iep_version", "read_meetings", "read_tasks_deadlines"],
  parent_explanation: ["read_active_iep_version", "read_accommodations", "read_notices"],
  goal_drafting: ["read_active_iep_version", "read_goal_measurement_plans", "read_goal_observations"],
  progress_report_drafting: ["read_active_iep_version", "read_progress_snapshots", "read_progress_reports"],
  iep_section_drafting: ["read_active_iep_version"],
  amendment_drafting: ["read_active_iep_version", "compare_iep_versions"],
  pwn_drafting: ["read_active_iep_version", "read_notices"],
  transition_planning: ["read_active_iep_version"],
};

function digestFor(tool: string, request: AgentTurnRequest): string {
  return createHash("sha256").update(`${tool}:${request.sessionId}:${request.baseVersionId}:${request.mode}`).digest("hex").slice(0, 32);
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

async function loadActiveVersionId(db: Database, planId: string): Promise<string | null> {
  const [plan] = await db.select({ activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, planId));
  return plan?.activeVersionId ?? null;
}

async function runTool(db: Database, tool: AgentToolName, scope: AgentToolScope, request: AgentTurnRequest): Promise<ToolResult> {
  const empty: ToolResult = { ids: [], evidence: [], facts: [] };
  switch (tool) {
    case "read_active_iep_version": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const [version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
      if (!version) return empty;
      return {
        ids: [version.id],
        evidence: [{ id: version.id, kind: "iep_version", label: `Active version v${version.versionNumber}`, content: `state=${version.state} reason=${version.reason} contentHash=${version.contentHash}` }],
        facts: [{ id: `version:${version.id}`, label: "Active version number", value: String(version.versionNumber) }],
      };
    }
    case "compare_iep_versions": {
      const versions = await db.select().from(spedIepVersions).where(eq(spedIepVersions.planId, scope.planId)).orderBy(desc(spedIepVersions.versionNumber)).limit(2);
      return {
        ids: versions.map((v) => v.id),
        evidence: versions.map((v) => ({ id: v.id, kind: "iep_version", label: `v${v.versionNumber} (${v.state})`, content: `reason=${v.reason} contentHash=${v.contentHash}` })),
        facts: [{ id: "version:count", label: "Versions on plan", value: String(versions.length) }],
      };
    }
    case "read_goal_measurement_plans": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const goals = await db.select().from(spedGoals).where(eq(spedGoals.versionId, versionId));
      const plans = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.versionId, versionId));
      return {
        ids: plans.map((p) => p.id),
        evidence: plans.map((p) => ({ id: p.id, kind: "measurement_plan", label: `${p.instrument} (${p.metricType})`, content: `unit=${p.unit} direction=${p.direction} decisionRule=${p.decisionRuleKind}` })),
        facts: [{ id: "goals:count", label: "Goals on active version", value: String(goals.length) }],
      };
    }
    case "read_goal_observations": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const goals = await db.select({ id: spedGoals.id }).from(spedGoals).where(eq(spedGoals.versionId, versionId));
      const observations = goals.length
        ? await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.versionId, versionId))
        : [];
      return {
        ids: observations.map((o) => o.id),
        evidence: observations.slice(0, 25).map((o) => ({ id: o.id, kind: "goal_observation", label: `${o.observedAt.toISOString().slice(0, 10)} ${o.channel}`, content: `raw=${o.valueRaw} quality=${o.quality}${o.excludedReason ? ` excluded:${o.excludedReason}` : ""}` })),
        facts: [{ id: "observations:count", label: "Observations on active version", value: String(observations.length) }],
      };
    }
    case "read_progress_snapshots": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const goals = await db.select().from(spedGoals).where(eq(spedGoals.versionId, versionId));
      const plans = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.versionId, versionId));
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
          .where(eq(spedProgressSnapshots.goalId, goal.id))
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
      const reports = await db.select().from(spedProgressReports).where(eq(spedProgressReports.planId, scope.planId)).orderBy(desc(spedProgressReports.reportingPeriodStart)).limit(5);
      return {
        ids: reports.map((r) => r.id),
        evidence: reports.map((r) => ({ id: r.id, kind: "progress_report", label: r.reportingPeriodLabel, content: `released=${!!r.releasedAt}` })),
        facts: [{ id: "progress_reports:count", label: "Progress reports on file", value: String(reports.length) }],
      };
    }
    case "read_accommodations": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const rows = await db.select().from(spedAccommodations).where(eq(spedAccommodations.versionId, versionId));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "accommodation", label: r.name, content: r.description })),
        facts: [{ id: "accommodations:count", label: "Accommodations on active version", value: String(rows.length) }],
      };
    }
    case "read_service_prescriptions": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const rows = await db.select().from(spedServicePrescriptions).where(eq(spedServicePrescriptions.versionId, versionId));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "service_prescription", label: r.serviceType, content: `${r.frequencyCount}x/${r.frequencyPeriod}, ${r.sessionMinutes}min` })),
        facts: [{ id: "service_prescriptions:count", label: "Prescribed services", value: String(rows.length) }],
      };
    }
    case "read_meetings": {
      const rows = await db.select().from(spedMeetings).where(eq(spedMeetings.planId, scope.planId)).orderBy(desc(spedMeetings.createdAt)).limit(10);
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "meeting", label: `${r.meetingType} (${r.status})`, content: r.purpose })),
        facts: [{ id: "meetings:count", label: "Meetings on plan", value: String(rows.length) }],
      };
    }
    case "read_notices": {
      const rows = await db.select().from(spedNotices).where(eq(spedNotices.learnerId, scope.learnerId)).orderBy(desc(spedNotices.createdAt)).limit(10);
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "notice", label: r.noticeType, content: `deliveryState=${r.deliveryState}` })),
        facts: [{ id: "notices:count", label: "Notices on file", value: String(rows.length) }],
      };
    }
    case "read_signatures": {
      const versionId = (await loadActiveVersionId(db, scope.planId)) ?? request.baseVersionId;
      const rows = await db.select().from(spedSignatures).where(eq(spedSignatures.versionId, versionId));
      return {
        ids: rows.map((r) => r.id),
        evidence: rows.map((r) => ({ id: r.id, kind: "signature", label: `${r.signerRole} (${r.validity})`, content: `intent=${r.intent}` })),
        facts: [{ id: "signatures:count", label: "Signatures on active version", value: String(rows.length) }],
      };
    }
    case "read_tasks_deadlines": {
      const rows = await db.select().from(spedTasks).where(and(eq(spedTasks.learnerId, scope.learnerId), eq(spedTasks.state, "open"))).orderBy(desc(spedTasks.dueAt)).limit(25);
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
    default:
      return empty;
  }
}

export function buildAgentToolExecutor(db: Database, scope: AgentToolScope, staff: boolean): ToolExecutor {
  return {
    allowedTools(mode: AgentMode): AgentToolName[] {
      return MODE_TOOLS[mode] ?? ["read_active_iep_version"];
    },
    async gather(request: AgentTurnRequest) {
      const receipts: AgentToolReceipt[] = [];
      const evidence: ModelTurnRequest["evidence"] = [];
      const facts: ModelTurnRequest["facts"] = [];
      const deterministicSegments: AgentAnswerSegment[] = [];
      const missing: string[] = [];
      const conflicts: string[] = [];

      const plan = MODE_TOOLS[request.mode] ?? ["read_active_iep_version"];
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
        const results = await db.select().from(spedComplianceResults).where(eq(spedComplianceResults.planId, scope.planId)).orderBy(desc(spedComplianceResults.evaluatedAt)).limit(50);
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
        const recs = await db.select().from(spedRecommendations).where(eq(spedRecommendations.planId, scope.planId)).orderBy(desc(spedRecommendations.createdAt)).limit(20);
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
