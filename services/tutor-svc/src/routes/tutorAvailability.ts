/**
 * Per-tutor EFFECTIVE availability (B04/BR05).
 *
 * `GET /api/tutors/:tutorKey/availability?gradeBand=&learnerId=`
 *
 * The catalog route (`GET /api/tutors`) returns the tutor's DECLARED
 * capability list — a static claim a client must never read as readiness.
 * This route answers what is actually callable right now, computed from the
 * real authorities, each with a typed state and an honest reason:
 *
 *   content         the B02 candidate resolver (published CMS catalog +
 *                   seed registry, review/quarantine gates applied) for the
 *                   requested band — objective coverage, a starter floor,
 *                   or nothing;
 *   agenticSession  rollout flag AND evidence gate AND persisted lifecycle
 *                   stage/rollout — the same decision agent-session open
 *                   enforces;
 *   tools           the tutor's declared toolset against the persisted
 *                   per-tool kill switches the orchestrator consults;
 *   session         (only with learnerId) the per-learner entitlement and
 *                   weekly-quota gate, scope-checked exactly like a session
 *                   open.
 *
 * States follow the B04 vocabulary: available / unsupported (never declared)
 * / disabled (an operator switched it off) / unreviewed (evidence missing or
 * stale) / not_configured (no learner-facing stage) / temporarily_unavailable
 * (an authority could not be read) / quota_exhausted (learner gate).
 * Nothing here negotiates silently: a client that sees anything but
 * `available` must offer the alternative the state names or refuse honestly.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { isTutorKey } from "@aivo/billing-entitlements";
import { normalizeExtendedGradeBand, parseGradeSpan } from "@aivo/scoring";
import { getTutorDefinition } from "../modes/registry.js";
import { resolveAgenticAvailability } from "../agent/agentic-availability.js";
import {
  LEARNER_FACING_STAGES,
  getTutorLifecycleDetailed,
  listToolControlsDetailed,
} from "../agent/tutor-lifecycle.js";
import { resolvePlanContentPacksWithCms } from "./learningPlan.js";
import { checkLearnerSessionAccess, sessionDenialPayload } from "../lib/entitlements.js";
import { isServiceCaller, loadAuthorizedLearner, requireNamedServiceCaller } from "../lib/scope.js";

type ContentState = "available" | "starter_floor_only" | "unavailable" | "unsupported_band";
type AgenticState =
  | "available"
  | "disabled"
  | "unreviewed"
  | "not_configured"
  | "unsupported"
  | "temporarily_unavailable";
type ToolState = "available" | "disabled" | "temporarily_unavailable";
type SessionState = "allowed" | "quota_exhausted" | "not_entitled";

interface AvailabilityResponse {
  tutorKey: string;
  gradeBand: string | null;
  content: { state: ContentState; sources: string[] };
  agenticSession: {
    state: AgenticState;
    reason: string;
    stage: string | null;
    rolloutPercent: number | null;
  };
  tools: Array<{ toolId: string; state: ToolState; reason?: string }>;
  session?: { state: SessionState; detail?: Record<string, unknown> };
  asOf: string;
}

// Learner profiles carry the parent-facing band codes (PARENT_LEARNER_GRADE_BANDS:
// preK, k2, g35, g68, g912); tutors declare single grades.
const LEARNER_BAND_SPANS: Readonly<Record<string, string>> = {
  k2: "K-2",
  g35: "3-5",
  g68: "6-8",
  g912: "9-12",
};

/** The tutor's declared grades that a requested grade or band code covers, lowest first. */
export function declaredGradesInBand(requested: string, declared: readonly string[]): string[] {
  const single = normalizeExtendedGradeBand(requested);
  if (single) return declared.includes(single) ? [single] : [];
  const span = LEARNER_BAND_SPANS[requested.toLowerCase()];
  const bounds = span ? parseGradeSpan(span) : null;
  if (!bounds) return [];
  const grades: string[] = [];
  for (let i = bounds.lo; i <= bounds.hi; i++) grades.push(i === 0 ? "K" : String(i));
  return grades.filter((g) => declared.includes(g));
}

export function registerTutorAvailabilityRoutes(app: FastifyInstance, db: any): void {
  app.get<{
    Params: { tutorKey: string };
    Querystring: { gradeBand?: string; learnerId?: string };
  }>(
    "/api/tutors/:tutorKey/availability",
    async (
      req: FastifyRequest<{
        Params: { tutorKey: string };
        Querystring: { gradeBand?: string; learnerId?: string };
      }>,
      reply: FastifyReply,
    ) => {
      const { tutorKey } = req.params;
      const def = getTutorDefinition(tutorKey);
      if (!def) return reply.code(404).send({ error: `unknown tutor "${tutorKey}"` });
      const gradeBand = req.query.gradeBand?.trim() || undefined;
      const learnerId = req.query.learnerId?.trim() || undefined;

      // Learner-scoped answers carry entitlement facts, so the caller must
      // be authorized for THAT learner exactly as on a session open.
      let learnerTenantId: string | null = null;
      if (learnerId) {
        if (isServiceCaller(req)) {
          if (!requireNamedServiceCaller(req, reply, learnerId)) return;
          const authed = await loadAuthorizedLearner(db, req, reply, learnerId);
          if (!authed) return;
          learnerTenantId = authed.tenantId;
        } else {
          const authed = await loadAuthorizedLearner(db, req, reply, learnerId);
          if (!authed) return;
          learnerTenantId = authed.tenantId;
        }
      }

      // ── Content (the planner's own resolver — B02 authority). ───────────
      let content: AvailabilityResponse["content"];
      const coveredGrades = gradeBand ? declaredGradesInBand(gradeBand, def.gradeBands) : [];
      if (gradeBand && coveredGrades.length === 0) {
        content = { state: "unsupported_band", sources: [] };
      } else {
        try {
          const candidates = await resolvePlanContentPacksWithCms(
            db,
            learnerTenantId,
            tutorKey,
            undefined,
            coveredGrades[0],
          );
          const real = candidates.filter((c) => c.source !== "starter");
          content =
            real.length > 0
              ? { state: "available", sources: real.map((c) => c.source) }
              : candidates.length > 0
                ? { state: "starter_floor_only", sources: candidates.map((c) => c.source) }
                : { state: "unavailable", sources: [] };
        } catch {
          content = { state: "unavailable", sources: [] };
        }
      }

      // ── Agentic session (flag AND evidence gate AND lifecycle stage). ───
      let agentic: AvailabilityResponse["agenticSession"];
      if (!def.toolset || !def.actionPolicy) {
        agentic = {
          state: "unsupported",
          reason: "this tutor ships no agent toolset/action policy",
          stage: null,
          rolloutPercent: null,
        };
      } else {
        const availability = resolveAgenticAvailability();
        const lifecycleRead = await getTutorLifecycleDetailed(db, tutorKey);
        const lifecycle = lifecycleRead.row;
        const stage = lifecycle?.stage ?? null;
        const rolloutPercent = lifecycle?.rolloutPercent ?? null;
        if (!availability.flagOn) {
          agentic = { state: "disabled", reason: availability.reason, stage, rolloutPercent };
        } else if (lifecycleRead.state === "unavailable") {
          // P1 (BR05): an unreadable lifecycle authority is a DEGRADED read,
          // never "no persisted row → available".
          agentic = {
            state: "temporarily_unavailable",
            reason: "the tutor lifecycle authority could not be read",
            stage: null,
            rolloutPercent: null,
          };
        } else if (!availability.available) {
          // Evidence gate withheld: missing/stale/sha-mismatched scorecard.
          agentic = { state: "unreviewed", reason: availability.reason, stage, rolloutPercent };
        } else if (lifecycle && !LEARNER_FACING_STAGES.has(lifecycle.stage)) {
          agentic = {
            state: "not_configured",
            reason:
              lifecycle.reason ||
              `lifecycle stage "${lifecycle.stage}" serves no learner-facing traffic`,
            stage,
            rolloutPercent,
          };
        } else {
          agentic = { state: "available", reason: availability.reason, stage, rolloutPercent };
        }
      }

      // ── Tools (declared toolset × persisted kill switches). P1 (BR05): a
      // failed kill-switch register read must never publish every tool as
      // available — the whole list degrades to temporarily_unavailable. ────
      const controlsRead = await listToolControlsDetailed(db);
      let tools: Array<{ toolId: string; state: ToolState; reason?: string }>;
      if (controlsRead.state === "unavailable") {
        tools = (def.toolset ?? []).map((toolId) => ({
          toolId,
          state: "temporarily_unavailable" as const,
          reason: "the tool kill-switch register could not be read",
        }));
      } else {
        const disabledById = new Map(
          controlsRead.rows
            .filter((c) => c.tutorKey === tutorKey && c.disabled)
            .map((c) => [c.toolId, c]),
        );
        tools = (def.toolset ?? []).map((toolId) => {
          const control = disabledById.get(toolId);
          return control
            ? { toolId, state: "disabled" as const, reason: control.reason || "operator kill switch" }
            : { toolId, state: "available" as const };
        });
      }

      const response: AvailabilityResponse = {
        tutorKey,
        gradeBand: gradeBand ?? null,
        content,
        agenticSession: agentic,
        tools,
        asOf: new Date().toISOString(),
      };

      // ── Per-learner entitlement/quota (same gate as session open). ──────
      if (learnerId && learnerTenantId && isTutorKey(tutorKey)) {
        const gate = await checkLearnerSessionAccess({
          db,
          learnerId,
          tenantId: learnerTenantId,
          tutorKey,
        });
        if (!gate || gate.access.allowed) {
          response.session = { state: "allowed" };
        } else {
          response.session = {
            state:
              gate.access.denialReason === "quota_exhausted" ? "quota_exhausted" : "not_entitled",
            detail: sessionDenialPayload(gate.access),
          };
        }
      }

      return response;
    },
  );
}
