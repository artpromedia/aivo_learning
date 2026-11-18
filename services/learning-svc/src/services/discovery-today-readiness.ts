/**
 * G1: Discovery-to-first-eligible-task readiness resolver for learning-svc.
 *
 * Evaluates durable onboarding, brain clone, adaptive baseline run state, and
 * placement-deferral coverage so mission and lesson-shell agree on whether
 * Discovery can launch, is paused/resumable, awaits an adult or server
 * finalization, is deferred to entry-level, or is complete.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  adaptiveBaselineSessions,
  brainCloneJobs,
  brainStates,
  learnerProfiles,
  learners,
} from "@aivo/db";
import {
  TodayDiscoveryProjectionSchema,
  type TodayDiscoveryProjection,
} from "@aivo/tutor-surface-protocol";
import {
  decideBaselineGate,
  fetchBaselineBankCoverage,
  readPlacementDeferralMarker,
} from "./placement-deferral.js";

export interface LearningDiscoveryReadinessResult {
  projection: TodayDiscoveryProjection;
  activeLearningPermitted: boolean;
  placementDeferred: boolean;
  blockerCode: string | null;
}

const TODAY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

function safeSessionId(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) return null;
  return TODAY_ID_RE.test(raw) ? raw : null;
}

export async function resolveLearningDiscoveryReadiness(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    now?: Date;
    fetchImpl?: typeof fetch;
    env?: Record<string, string | undefined>;
  },
): Promise<LearningDiscoveryReadinessResult> {
  const now = args.now ?? new Date();
  const evaluatedAt = now.toISOString();
  const [learner] = await db
    .select({
      id: learners.id,
      gradeLevel: learners.gradeLevel,
      curriculumAlignment: learners.curriculumAlignment,
    })
    .from(learners)
    .where(and(eq(learners.id, args.learnerId), eq(learners.tenantId, args.tenantId)))
    .limit(1);

  if (!learner) {
    return {
      projection: TodayDiscoveryProjectionSchema.parse({
        status: "awaiting_adult",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "ask_adult",
        evaluatedAt,
      }),
      activeLearningPermitted: false,
      placementDeferred: false,
      blockerCode: "learner_not_found",
    };
  }

  const [profile] = await db
    .select({
      id: learnerProfiles.id,
      baselineCompletedAt: learnerProfiles.baselineCompletedAt,
      rebaselineRequestedAt: learnerProfiles.rebaselineRequestedAt,
    })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, args.learnerId))
    .limit(1);

  const [brain] = await db
    .select({
      id: brainStates.id,
      approvalStatus: brainStates.approvalStatus,
    })
    .from(brainStates)
    .where(and(eq(brainStates.learnerId, args.learnerId), eq(brainStates.tenantId, args.tenantId)))
    .orderBy(desc(brainStates.updatedAt))
    .limit(1);

  const [session] = await db
    .select({
      id: adaptiveBaselineSessions.id,
      status: adaptiveBaselineSessions.status,
      state: adaptiveBaselineSessions.state,
    })
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.learnerId, args.learnerId),
        eq(adaptiveBaselineSessions.tenantId, args.tenantId),
      ),
    )
    .orderBy(desc(adaptiveBaselineSessions.startedAt))
    .limit(1);

  const brainReady =
    Boolean(brain) &&
    (brain.approvalStatus === "approved" ||
      brain.approvalStatus === "amended" ||
      brain.approvalStatus == null);

  const baselineCompleted =
    (Boolean(profile?.baselineCompletedAt) && !profile?.rebaselineRequestedAt) ||
    session?.status === "completed";

  if (baselineCompleted) {
    if (!brainReady) {
      const [pendingClone] = await db
        .select({ id: brainCloneJobs.id, status: brainCloneJobs.status })
        .from(brainCloneJobs)
        .where(eq(brainCloneJobs.learnerId, args.learnerId))
        .limit(1);
      if (pendingClone && (pendingClone.status === "queued" || pendingClone.status === "running")) {
        return {
          projection: TodayDiscoveryProjectionSchema.parse({
            status: "awaiting_server",
            sessionId: null,
            resumable: false,
            launchAllowed: false,
            recoveryAction: "retry_finalization",
            evaluatedAt,
          }),
          activeLearningPermitted: false,
          placementDeferred: false,
          blockerCode: null,
        };
      }
      return {
        projection: TodayDiscoveryProjectionSchema.parse({
          status: "awaiting_adult",
          sessionId: null,
          resumable: false,
          launchAllowed: false,
          recoveryAction: "ask_adult",
          evaluatedAt,
        }),
        activeLearningPermitted: false,
        placementDeferred: false,
        blockerCode: "awaiting_guardian_approval",
      };
    }
    return {
      projection: TodayDiscoveryProjectionSchema.parse({
        status: "complete",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "none",
        evaluatedAt,
      }),
      activeLearningPermitted: true,
      placementDeferred: false,
      blockerCode: null,
    };
  }

  if (session?.status === "awaiting_finalization") {
    return {
      projection: TodayDiscoveryProjectionSchema.parse({
        status: "awaiting_server",
        sessionId: safeSessionId(String(session.id)),
        resumable: false,
        launchAllowed: false,
        recoveryAction: "retry_finalization",
        evaluatedAt,
      }),
      activeLearningPermitted: false,
      placementDeferred: false,
      blockerCode: null,
    };
  }

  if (!brainReady) {
    return {
      projection: TodayDiscoveryProjectionSchema.parse({
        status: "awaiting_adult",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "ask_adult",
        evaluatedAt,
      }),
      activeLearningPermitted: false,
      placementDeferred: false,
      blockerCode: "awaiting_adult_prerequisite",
    };
  }

  if (session && (session.status === "in_progress" || session.status === "paused")) {
    return {
      projection: TodayDiscoveryProjectionSchema.parse({
        status: "paused_resumable",
        sessionId: safeSessionId(String(session.id)),
        resumable: true,
        launchAllowed: true,
        recoveryAction: "none",
        evaluatedAt,
      }),
      activeLearningPermitted: false,
      placementDeferred: false,
      blockerCode: null,
    };
  }

  const coverage = await fetchBaselineBankCoverage(learner.gradeLevel ?? null, {
    fetchImpl: args.fetchImpl,
    env: args.env,
  });
  const gate = decideBaselineGate({
    mode: "lesson",
    baselineCompleted: false,
    enrolledGrade: learner.gradeLevel ?? null,
    coverage,
    existingMarker: readPlacementDeferralMarker(learner.curriculumAlignment),
    now,
  });

  if (gate.kind === "placement_deferred") {
    return {
      projection: TodayDiscoveryProjectionSchema.parse({
        status: "deferred_entry_level",
        sessionId: null,
        resumable: false,
        launchAllowed: false,
        recoveryAction: "none",
        evaluatedAt,
      }),
      activeLearningPermitted: true,
      placementDeferred: true,
      blockerCode: null,
    };
  }

  return {
    projection: TodayDiscoveryProjectionSchema.parse({
      status: "learner_ready",
      sessionId: null,
      resumable: false,
      launchAllowed: true,
      recoveryAction: "none",
      evaluatedAt,
    }),
    activeLearningPermitted: false,
    placementDeferred: false,
    blockerCode: null,
  };
}
