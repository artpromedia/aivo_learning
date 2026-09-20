/**
 * `ArtifactWriter` implementation (F09) — the ONLY pathway by which agent
 * work becomes durable entities, and every entity it creates is
 * NON-AUTHORITATIVE: a draft row, a review task, or an `origin: iep_agent`
 * recommendation entering the human decision chain. Nothing here can
 * activate a version, apply a patch, or otherwise touch the legal record —
 * recommendations go through C7's validated `createRecommendationRecord`
 * (semantic validation BEFORE any insert; idempotent on
 * tenant+idempotencyKey), and drafts/tasks land in `sped_agent_drafts` /
 * `sped_tasks` under unique keys, so a concurrent identical request commits
 * exactly one row and every retry returns the SAME stable id.
 *
 * Writes are transactional (row + outbox event commit together) and ids are
 * returned only after commit. A refusal (family caller invoking the
 * staff-only recommendation path, a staff caller without the
 * `recommendation.propose` capability, validation failure) throws
 * `AgentArtifactError` — the caller records it honestly; no id is ever
 * fabricated.
 */
import { and, eq } from "drizzle-orm";
import {
  spedAgentDrafts,
  spedIepVersions,
  spedTasks,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { AgentAnswerSegment, AgentMode, AgentProposal } from "@aivo/iep-contracts";
import type { ArtifactWriter } from "../domain/agent/orchestrator.js";
import { enqueueOutboxEvent } from "./outbox.js";
import {
  createRecommendationRecord,
  RecommendationValidationError,
} from "../routes/recommendations.js";

export class AgentArtifactError extends Error {
  constructor(
    public readonly code:
      | "staff_required"
      | "capability_required"
      | "base_version_not_found"
      | "validation_failed"
      | "write_failed",
    message: string,
    public readonly issues: string[] = [],
  ) {
    super(message);
    this.name = "AgentArtifactError";
  }
}

export interface AgentArtifactScope {
  tenantId: string;
  districtId: string;
  schoolId: string;
  learnerId: string;
  planId: string;
}

export interface AgentArtifactContext {
  sessionId: string;
  /** Idempotency key of the CREATING request (turn requestKey for in-turn writes, action requestKey for typed actions). */
  requestKey: string;
  /** The human whose authority every write runs under. */
  actorId: string;
  /** Resolved live for THIS request — never read from the stored session. */
  staff: boolean;
  /**
   * `assertIepAction("recommendation.propose")` resolved live for THIS
   * request by the route building the writer — the SAME table-driven
   * capability (case_manager/team_member only, lib/iep-actions.ts) the typed
   * artifacts endpoint and POST /plans/:planId/recommendations enforce. The
   * writer refuses recommendation submits without it, so the in-turn
   * auto-submit path can never out-privilege the typed lane.
   */
  canProposeRecommendation: boolean;
  correlationId?: string;
}

/** ArtifactWriter plus the typed-action-only draft persistence. */
export interface AgentArtifactService extends ArtifactWriter {
  saveDraft(input: {
    turnId: string;
    mode: AgentMode;
    title: string;
    segments: AgentAnswerSegment[];
    proposal: AgentProposal | null;
    baseVersionId: string;
    contentHash: string;
  }): Promise<{ id: string; created: boolean }>;
}

export function buildAgentArtifactWriter(
  db: Database,
  scope: AgentArtifactScope,
  ctx: AgentArtifactContext,
): AgentArtifactService {
  return {
    async submitRecommendation({ turnId, proposal, sufficiency, baseVersionId }) {
      // The registry binds submit_recommendation to STAFF audiences with
      // iep:recommend — enforced HERE (and again in the typed endpoint via
      // assertIepAction), never only in the UI.
      if (!ctx.staff) {
        throw new AgentArtifactError("staff_required", "Submitting a recommendation requires a staff relationship on this learner.");
      }
      // recommendation.propose is reserved to case_manager/team_member
      // (lib/iep-actions.ts) — a bare teacher/therapist/admin staff
      // relationship is refused HERE too, so a propose_patch turn can never
      // mint a recommendation the typed route would 403 for the same caller.
      if (!ctx.canProposeRecommendation) {
        throw new AgentArtifactError(
          "capability_required",
          "Submitting a recommendation requires the recommendation.propose capability (case manager or team member on this plan).",
        );
      }
      const [baseVersion] = await db
        .select({ id: spedIepVersions.id, contentHash: spedIepVersions.contentHash })
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.id, baseVersionId), eq(spedIepVersions.tenantId, scope.tenantId), eq(spedIepVersions.learnerId, scope.learnerId)));
      if (!baseVersion) {
        throw new AgentArtifactError("base_version_not_found", "The turn's base version could not be resolved in this learner's scope.");
      }
      try {
        // Row + creation event commit atomically; C7's validated path
        // refuses BEFORE persisting anything, and its (tenantId,
        // idempotencyKey) uniqueness makes concurrent identical submissions
        // land one row.
        return await db.transaction(async (tx) => {
          const result = await createRecommendationRecord(tx as unknown as Database, {
            planId: scope.planId,
            tenantId: scope.tenantId,
            districtId: scope.districtId,
            schoolId: scope.schoolId,
            learnerId: scope.learnerId,
            baseVersionId,
            baseVersionHash: baseVersion.contentHash,
            origin: "iep_agent",
            originAgentTurnId: turnId,
            title: proposal.title,
            rationale: `Agent-proposed change (human decision required). Current: ${proposal.current || "(not stated)"} | Proposed: ${proposal.proposed} | Impact: ${proposal.impact || "(not stated)"}`,
            reasonCodes: proposal.reasonCodes,
            evidence: proposal.cites,
            sufficiency,
            materiality: proposal.materiality,
            patches: proposal.patches,
            impact: proposal.impact,
            idempotencyKey: `agent:${ctx.sessionId}:${ctx.requestKey}`,
            actorId: ctx.actorId,
          });
          if (result.created) {
            await enqueueOutboxEvent(tx, {
              eventType: EVENTS.IEP_RECOMMENDATION_CREATED,
              tenantId: scope.tenantId,
              learnerId: scope.learnerId,
              correlationId: ctx.correlationId,
              payload: { recommendationId: result.row.id, planId: scope.planId, materiality: proposal.materiality, origin: "iep_agent", originAgentTurnId: turnId },
            });
          }
          return { id: result.row.id, created: result.created };
        });
      } catch (err) {
        if (err instanceof RecommendationValidationError) {
          throw new AgentArtifactError("validation_failed", "Recommendation failed validation; nothing was persisted.", err.issues);
        }
        throw err;
      }
    },

    async createTask({ turnId, title, description }) {
      const dedupeKey = `agent-task:${ctx.sessionId}:${ctx.requestKey}`;
      return await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(spedTasks)
          .values({
            tenantId: scope.tenantId,
            districtId: scope.districtId,
            schoolId: scope.schoolId,
            learnerId: scope.learnerId,
            planId: scope.planId,
            kind: "agent_followup_review",
            title,
            description,
            deepLink: `/iep/plans/${scope.planId}`,
            assigneeRole: "case_manager",
            dedupeKey,
            payload: { sessionId: ctx.sessionId, turnId, requestKey: ctx.requestKey },
            createdBy: ctx.actorId,
            source: "human_entry",
          })
          .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] })
          .returning({ id: spedTasks.id });
        if (inserted.length > 0) {
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_TASK_CREATED,
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            correlationId: ctx.correlationId,
            payload: { taskId: inserted[0]!.id, planId: scope.planId, kind: "agent_followup_review", originAgentTurnId: turnId },
          });
          return { id: inserted[0]!.id, created: true };
        }
        const [existing] = await tx
          .select({ id: spedTasks.id })
          .from(spedTasks)
          .where(and(eq(spedTasks.tenantId, scope.tenantId), eq(spedTasks.dedupeKey, dedupeKey)));
        if (!existing) throw new AgentArtifactError("write_failed", "Task dedupe row vanished mid-transaction.");
        return { id: existing.id, created: false };
      });
    },

    async saveDraft({ turnId, mode, title, segments, proposal, baseVersionId, contentHash }) {
      const inserted = await db
        .insert(spedAgentDrafts)
        .values({
          tenantId: scope.tenantId,
          districtId: scope.districtId,
          schoolId: scope.schoolId,
          learnerId: scope.learnerId,
          planId: scope.planId,
          baseVersionId,
          sessionId: ctx.sessionId,
          turnId,
          requestKey: ctx.requestKey,
          mode,
          title,
          segments,
          proposal,
          contentHash,
          state: "open",
          createdBy: ctx.actorId,
          source: "human_entry",
        })
        .onConflictDoNothing({ target: [spedAgentDrafts.sessionId, spedAgentDrafts.requestKey] })
        .returning({ id: spedAgentDrafts.id });
      if (inserted.length > 0) return { id: inserted[0]!.id, created: true };
      const [existing] = await db
        .select({ id: spedAgentDrafts.id })
        .from(spedAgentDrafts)
        .where(and(eq(spedAgentDrafts.sessionId, ctx.sessionId), eq(spedAgentDrafts.requestKey, ctx.requestKey)));
      if (!existing) throw new AgentArtifactError("write_failed", "Draft idempotency row vanished mid-write.");
      return { id: existing.id, created: false };
    },
  };
}
