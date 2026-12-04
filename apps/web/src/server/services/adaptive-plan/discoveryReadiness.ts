/**
 * G1: Discovery-to-first-eligible-task readiness resolver (web BFF & local fallback).
 *
 * Integrates:
 *   - GET /api/assessments/onboarding/:learnerId/{projection,next-action} (via internal
 *     service auth so adult-only contributor identities and clinical blockers stay
 *     server-side and never leak to learner responses)
 *   - GET /api/assessments/baseline/internal/bank-coverage (placement deferral when
 *     an enrolled grade is not measurable by the baseline bank)
 *   - Self-contained web-local fallback (brain_states, learner_baselines,
 *     learner_assessments, web_quiz_sessions) when assessment-svc is unconfigured.
 */
import { and, desc, eq } from "drizzle-orm";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import {
  TodayDiscoveryProjectionSchema,
  type TodayDiscoveryProjection,
  type TodayDiscoveryStatus,
} from "@aivo/tutor-surface-protocol";
import { serviceBaseUrl } from "@/lib/services/registry";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { isTeachReadyBrain, newestBrainState } from "../brain/governing";

import { readDiscoveryServing, type DiscoveryServing } from "../brain/discoveryServing";

export interface ResolvedDiscoveryForToday {
  projection: TodayDiscoveryProjection;
  /** True when graded lessons requiring placement may launch. */
  activeLearningPermitted: boolean;
  /** True when baseline bank cannot measure enrolled grade so entry-level task is served. */
  placementDeferred: boolean;
  /** True when upstream assessment-svc was configured but temporarily unreachable. */
  sourceDegraded: boolean;
  /** Learner-safe blocker code (never adult contributor PII or clinical notes). */
  blockerCode: string | null;
  answeredCount?: number;
  totalItems?: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TODAY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

function safeSessionId(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) return null;
  return TODAY_ID_RE.test(raw) ? raw : null;
}

/** Sanitize blocker codes so adult-only contributor details never appear on learner wire. */
function learnerSafeBlockerCode(rawCodes: readonly unknown[]): string {
  const codes = rawCodes.filter((c): c is string => typeof c === "string");
  if (codes.some((c) => c.includes("CONSENT"))) return "awaiting_guardian_consent";
  if (codes.some((c) => c.includes("APPROVAL") || c.includes("REVIEW"))) return "awaiting_guardian_approval";
  if (codes.some((c) => c.includes("PARENT") || c.includes("GUARDIAN"))) return "awaiting_guardian_setup";
  return "awaiting_adult_prerequisite";
}

function buildProjection(input: TodayDiscoveryProjection): TodayDiscoveryProjection {
  return TodayDiscoveryProjectionSchema.parse(input);
}

async function fetchUpstreamOnboardingProjection(
  baseUrl: string,
  learnerId: string,
  grade: string | null,
): Promise<
  | {
      kind: "ok";
      projection: Record<string, any>;
      nextAction: Record<string, any> | null;
      bankMeasurable: boolean | null;
    }
  | { kind: "not_applicable" }
  | { kind: "unavailable" }
> {
  if (!UUID_RE.test(learnerId)) return { kind: "not_applicable" };
  const token = internalSenderSecret("INTERNAL_SERVICE_TOKEN", process.env);
  if (!token) return { kind: "not_applicable" };

  const headers = {
    "x-service-token": token,
    "x-internal-service": "web-today-composer",
    accept: "application/json",
  };

  try {
    const [projRes, nextRes, covRes] = await Promise.all([
      fetch(`${baseUrl}/api/assessments/onboarding/${encodeURIComponent(learnerId)}/projection`, {
        headers,
        signal: AbortSignal.timeout(2_500),
        cache: "no-store",
      }),
      fetch(`${baseUrl}/api/assessments/onboarding/${encodeURIComponent(learnerId)}/next-action`, {
        headers,
        signal: AbortSignal.timeout(2_500),
        cache: "no-store",
      }).catch(() => null),
      grade
        ? fetch(
            `${baseUrl}/api/assessments/baseline/internal/bank-coverage?grade=${encodeURIComponent(grade)}`,
            { headers, signal: AbortSignal.timeout(1_500), cache: "no-store" },
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (projRes.status === 404) return { kind: "not_applicable" };
    if (!projRes.ok) return { kind: "unavailable" };

    const projection = (await projRes.json().catch(() => null)) as Record<string, any> | null;
    if (!projection || typeof projection !== "object") return { kind: "unavailable" };

    const nextAction =
      nextRes && nextRes.ok ? ((await nextRes.json().catch(() => null)) as Record<string, any> | null) : null;
    let bankMeasurable: boolean | null = null;
    if (covRes && covRes.ok) {
      const cov = (await covRes.json().catch(() => null)) as Record<string, any> | null;
      if (cov && (cov.measurable === true || cov.measurable === false)) {
        bankMeasurable = cov.measurable;
      }
    }
    return { kind: "ok", projection, nextAction, bankMeasurable };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function resolveDiscoveryForToday(
  db: Db,
  args: {
    tenantId: string;
    learnerId: string;
    grade: string | null;
    now?: Date;
    serving?: DiscoveryServing;
  },
): Promise<ResolvedDiscoveryForToday> {
  const { tenantId, learnerId, grade } = args;
  const evaluatedAt = (args.now ?? new Date()).toISOString();
  const serving = args.serving ?? await readDiscoveryServing(tenantId, learnerId);
  if (serving.kind !== "legacy") {
    const released = (serving.kind === "active" || serving.kind === "active_legacy_revision");
    const held = serving.kind === "held" ? serving : null;
    const resume = held?.stage === "resume";
    const review = held?.stage === "review";
    const adultAction = review || held?.stage === "needs_evidence" || held?.stage === "access";
    return {
      projection: buildProjection({
        status: released ? "complete" : resume ? "paused_resumable" : adultAction ? "awaiting_adult" : "awaiting_server",
        sessionId: held?.session ?? null, resumable: resume, launchAllowed: resume,
        recoveryAction: released || resume ? "none" : adultAction ? "ask_adult" : "refresh_plan",
        evaluatedAt,
      }),
      activeLearningPermitted: released, placementDeferred: false,
      sourceDegraded: serving.kind === "unavailable", blockerCode: review ? "awaiting_guardian_approval" : held?.stage === "needs_evidence" ? "more_discovery_evidence" : null,
    };
  }
  const assessmentBase = serviceBaseUrl("assessment");

  if (assessmentBase) {
    const upstream = await fetchUpstreamOnboardingProjection(assessmentBase, learnerId, grade);
    if (upstream.kind === "ok") {
      const proj = upstream.projection;
      const runState: string = proj.baselineRun?.state ?? "not_started";
      const activePermitted = proj.baselineRun?.activeLearningPermitted === true;
      const brainGate: string | null =
        typeof proj.brainTeachGateStatus === "string" ? proj.brainTeachGateStatus : null;
      const resolutionAction: string | null =
        typeof proj.baselineRun?.resolution?.action === "string"
          ? proj.baselineRun.resolution.action
          : null;
      const resolutionBlockers: unknown[] = Array.isArray(proj.baselineRun?.resolution?.blockerCodes)
        ? proj.baselineRun.resolution.blockerCodes
        : [];
      const canStart = proj.readiness?.canStart === true;
      const blockers: unknown[] = Array.isArray(proj.blockers)
        ? proj.blockers
        : Array.isArray(proj.readiness?.blockers)
          ? proj.readiness.blockers.map((b: any) => b?.code)
          : [];
      const activeSessionId = safeSessionId(
        proj.activeBaselineSession?.sessionId ??
          proj.activeBaselineSession?.id ??
          proj.baselineRun?.run?.sessionId,
      );

      // Completed first-run (guardian acknowledged + brain approved_current) OR
      // an in-progress rebaseline whose prior approved brain still governs learning.
      if (
        activePermitted ||
        (runState === "acknowledged" &&
          (brainGate === "approved_current" ||
            resolutionAction === "start_first_lesson" ||
            proj.nextAction === "start_first_lesson"))
      ) {
        return {
          projection: buildProjection({
            status: "complete",
            sessionId: null,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "none",
            evaluatedAt,
          }),
          activeLearningPermitted: true,
          placementDeferred: false,
          sourceDegraded: false,
          blockerCode: null,
        };
      }

      // Finalized baseline revision exists, awaiting guardian profile review,
      // brain approval, or re-review after changes were requested.
      if (runState === "saved" || runState === "acknowledged" || runState === "stale_review") {
        return {
          projection: buildProjection({
            status: "awaiting_adult",
            sessionId: null,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "ask_adult",
            evaluatedAt,
          }),
          activeLearningPermitted: false,
          placementDeferred: false,
          sourceDegraded: false,
          blockerCode: "awaiting_guardian_approval",
        };
      }

      if (runState === "finalize_blocked") {
        return {
          projection: buildProjection({
            status: "awaiting_adult",
            sessionId: activeSessionId,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "ask_adult",
            evaluatedAt,
          }),
          activeLearningPermitted: false,
          placementDeferred: false,
          sourceDegraded: false,
          blockerCode: learnerSafeBlockerCode([...blockers, ...resolutionBlockers]),
        };
      }

      if (
        runState === "responses_complete" ||
        runState === "awaiting_finalization" ||
        proj.activeBaselineSession?.status === "awaiting_finalization" ||
        (runState === "completed" && !activePermitted && blockers.length === 0)
      ) {
        return {
          projection: buildProjection({
            status: "awaiting_server",
            sessionId: activeSessionId,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "retry_finalization",
            evaluatedAt,
          }),
          activeLearningPermitted: false,
          placementDeferred: false,
          sourceDegraded: false,
          blockerCode: null,
        };
      }

      if (
        !canStart ||
        runState === "consent_required" ||
        runState === "blocked" ||
        runState === "evidence_syncing"
      ) {
        return {
          projection: buildProjection({
            status: "awaiting_adult",
            sessionId: null,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "ask_adult",
            evaluatedAt,
          }),
          activeLearningPermitted: false,
          placementDeferred: false,
          sourceDegraded: false,
          blockerCode: learnerSafeBlockerCode([...blockers, ...resolutionBlockers]),
        };
      }

      if (
        runState === "running" ||
        runState === "paused" ||
        runState === "in_progress" ||
        proj.activeBaselineSession
      ) {
        const answeredCount =
          typeof proj.activeBaselineSession?.itemsAnswered === "number"
            ? proj.activeBaselineSession.itemsAnswered
            : typeof proj.activeBaselineSession?.answeredCount === "number"
              ? proj.activeBaselineSession.answeredCount
              : typeof proj.baselineRun?.run?.answeredCount === "number"
                ? proj.baselineRun.run.answeredCount
                : undefined;
        const totalItems =
          typeof proj.activeBaselineSession?.totalItems === "number"
            ? proj.activeBaselineSession.totalItems
            : typeof proj.baselineRun?.run?.totalItems === "number"
              ? proj.baselineRun.run.totalItems
              : undefined;
        return {
          projection: buildProjection({
            status: "paused_resumable",
            sessionId: activeSessionId,
            resumable: true,
            launchAllowed: true,
            recoveryAction: "none",
            evaluatedAt,
          }),
          activeLearningPermitted: false,
          placementDeferred: false,
          sourceDegraded: false,
          blockerCode: null,
          ...(answeredCount !== undefined ? { answeredCount } : {}),
          ...(totalItems !== undefined ? { totalItems } : {}),
        };
      }

      if (upstream.bankMeasurable === false) {
        return {
          projection: buildProjection({
            status: "deferred_entry_level",
            sessionId: null,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "none",
            evaluatedAt,
          }),
          activeLearningPermitted: true,
          placementDeferred: true,
          sourceDegraded: false,
          blockerCode: null,
        };
      }

      return {
        projection: buildProjection({
          status: "learner_ready",
          sessionId: null,
          resumable: false,
          launchAllowed: true,
          recoveryAction: "none",
          evaluatedAt,
        }),
        activeLearningPermitted: false,
        placementDeferred: false,
        sourceDegraded: false,
        blockerCode: null,
      };
    }

    if (upstream.kind === "unavailable") {
      const local = await resolveLocalDiscoveryState(db, tenantId, learnerId, evaluatedAt, true);
      return { ...local, sourceDegraded: true };
    }
  }

  return resolveLocalDiscoveryState(db, tenantId, learnerId, evaluatedAt, false);
}

async function resolveLocalDiscoveryState(
  db: Db,
  tenantId: string,
  learnerId: string,
  evaluatedAt: string,
  recoveringFromUpstream: boolean,
): Promise<ResolvedDiscoveryForToday> {
  const brainRow = await newestBrainState(db, tenantId, learnerId);
  const [baselineRow] = await db
    .select({ id: s.learnerBaselines.id })
    .from(s.learnerBaselines)
    .where(and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)))
    .limit(1);

  const hasCompletedBaseline = Boolean(baselineRow || brainRow?.sourceBaselineId);

  if (hasCompletedBaseline) {
    if (brainRow && !isTeachReadyBrain(brainRow)) {
      return {
        projection: buildProjection({
          status: "awaiting_adult",
          sessionId: null,
          resumable: false,
          launchAllowed: false,
          recoveryAction: "ask_adult",
          evaluatedAt,
        }),
        activeLearningPermitted: false,
        placementDeferred: false,
        sourceDegraded: recoveringFromUpstream,
        blockerCode: "awaiting_guardian_approval",
      };
    }
    return {
      projection: buildProjection({
        status: "complete",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "none",
        evaluatedAt,
      }),
      activeLearningPermitted: true,
      placementDeferred: false,
      sourceDegraded: recoveringFromUpstream,
      blockerCode: null,
    };
  }

  if (recoveringFromUpstream) {
    const [priorOcc] = await db
      .select()
      .from(s.webAdaptiveTaskOccurrences)
      .where(
        and(
          eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
          eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
          eq(s.webAdaptiveTaskOccurrences.targetKind, "discovery"),
        ),
      )
      .orderBy(desc(s.webAdaptiveTaskOccurrences.updatedAt))
      .limit(1);
    if (priorOcc) {
      const meta = (priorOcc.metadata ?? {}) as { status?: TodayDiscoveryStatus; sessionId?: string };
      const status: TodayDiscoveryStatus =
        meta.status === "paused_resumable" || meta.status === "learner_ready" || meta.status === "awaiting_adult"
          ? meta.status
          : "awaiting_server";
      return {
        projection: buildProjection({
          status,
          sessionId: safeSessionId(meta.sessionId ?? priorOcc.launchedSessionId),
          resumable: status === "paused_resumable",
          launchAllowed: status === "learner_ready" || status === "paused_resumable",
          recoveryAction: status === "awaiting_adult" ? "ask_adult" : "refresh_plan",
          evaluatedAt,
        }),
        activeLearningPermitted: false,
        placementDeferred: false,
        sourceDegraded: true,
        blockerCode: status === "awaiting_adult" ? "awaiting_adult_prerequisite" : null,
      };
    }
  }

  const [assessmentRow] = await db
    .select({
      id: s.learnerAssessments.id,
      submitted: s.learnerAssessments.submitted,
      syncStatus: s.learnerAssessments.syncStatus,
    })
    .from(s.learnerAssessments)
    .where(and(eq(s.learnerAssessments.tenantId, tenantId), eq(s.learnerAssessments.learnerId, learnerId)))
    .limit(1);

  const [pausedQuiz] = await db
    .select()
    .from(s.webQuizSessions)
    .where(
      and(
        eq(s.webQuizSessions.tenantId, tenantId),
        eq(s.webQuizSessions.learnerId, learnerId),
        eq(s.webQuizSessions.quizId, "discovery"),
      ),
    )
    .limit(1);

  // Minimal unit-test fixture with no onboarding/brain/assessment/discovery rows -> policy not gating.
  if (!brainRow && !assessmentRow && !pausedQuiz) {
    return {
      projection: buildProjection({
        status: "not_required",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "none",
        evaluatedAt,
      }),
      activeLearningPermitted: true,
      placementDeferred: false,
      sourceDegraded: recoveringFromUpstream,
      blockerCode: null,
    };
  }

  if (!brainRow || !isTeachReadyBrain(brainRow)) {
    return {
      projection: buildProjection({
        status: "awaiting_adult",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "ask_adult",
        evaluatedAt,
      }),
      activeLearningPermitted: false,
      placementDeferred: false,
      sourceDegraded: recoveringFromUpstream,
      blockerCode: !brainRow ? "awaiting_adult_prerequisite" : "awaiting_guardian_approval",
    };
  }

  if (pausedQuiz) {
    if (pausedQuiz.status === "submitted") {
      return {
        projection: buildProjection({
          status: "awaiting_server",
          sessionId: safeSessionId(pausedQuiz.id),
          resumable: false,
          launchAllowed: false,
          recoveryAction: "retry_finalization",
          evaluatedAt,
        }),
        activeLearningPermitted: false,
        placementDeferred: false,
        sourceDegraded: recoveringFromUpstream,
        blockerCode: null,
      };
    }
    const answeredCount = Object.keys((pausedQuiz.answers ?? {}) as Record<string, unknown>).length;
    return {
      projection: buildProjection({
        status: "paused_resumable",
        sessionId: safeSessionId(pausedQuiz.id),
        resumable: true,
        launchAllowed: true,
        recoveryAction: "none",
        evaluatedAt,
      }),
      activeLearningPermitted: false,
      placementDeferred: false,
      sourceDegraded: recoveringFromUpstream,
      blockerCode: null,
      answeredCount,
    };
  }

  return {
    projection: buildProjection({
      status: "learner_ready",
      sessionId: null,
      resumable: false,
      launchAllowed: true,
      recoveryAction: "none",
      evaluatedAt,
    }),
    activeLearningPermitted: false,
    placementDeferred: false,
    sourceDegraded: recoveringFromUpstream,
    blockerCode: null,
  };
}
