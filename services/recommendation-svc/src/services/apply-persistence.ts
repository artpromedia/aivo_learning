/**
 * Durable, exhaustive recommendation-effect application (ADR 0011 §5).
 *
 * Every supported recommendation type applies COMPLETELY inside one
 * transaction or the recommendation returns FAILED — there is no default
 * branch and no fake success. The saga:
 *
 *   1. loads the authoritative learner row (tenant revalidation);
 *   2. verifies the base governed-profile version is still current;
 *   3. snapshots the before state;
 *   4. appends a NEW learner_adaptive_profiles revision for governed
 *      changes (revisionReason "recommendation_effect");
 *   5. updates the operational projections consumers actually read
 *      (brain_states.active_accommodations / sensory_profile /
 *      functioning_level_profile / curriculum_alignment / mastery_levels,
 *      learners.curriculum_alignment);
 *   6. records a durable notification task where the effect IS a task
 *      (teacher_review_request);
 *   7. enqueues outbox events (recommendation.applied, profile.version
 *      .created) in the SAME transaction;
 *   8. returns a typed AppliedReceipt the route persists on the row.
 *
 * mastery_adjustment intentionally does NOT write a governed profile
 * revision: mastery is OBSERVED state. It patches the mastery projection,
 * checkpoints the observed state, and cites both in the receipt — the
 * governed profile and observed state stay distinct axes (Phase 0 rule).
 */
import { desc, eq } from "drizzle-orm";
import {
  brainStates,
  enqueueAdaptiveEvent,
  learnerAdaptiveProfiles,
  learnerObservedStateCheckpoints,
  learnerProfiles,
  learners,
  notificationTasks,
  profileRecommendationSnapshots,
} from "@aivo/db";
import {
  GRADE_BANDS,
  gradeBandIndex,
  normalizeGradeBand,
  type GradeBand,
} from "@aivo/scoring";
import type { AppliedReceipt, ProfileRecommendation } from "./types.js";

const SOURCE_SERVICE = "recommendation-svc";

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

/** Structural slice of the Drizzle handle (services pass `(app as any).db`). */
export interface DbLike {
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
  insert?: (...args: never[]) => unknown;
  transaction?: (...args: never[]) => unknown;
}

export interface ApplyActor {
  actorId: string;
  actorRole: string;
  correlationId?: string;
}

export type PersistOutcome =
  | { ok: true; receipt: AppliedReceipt }
  | { ok: false; reason: string };

/** Canonical subject key carried on a per-subject proposal (Wave C, G1). */
export function proposedSubjectKey(proposed: unknown): string | null {
  if (proposed && typeof proposed === "object" && "subjectKey" in proposed) {
    const key = (proposed as { subjectKey: unknown }).subjectKey;
    return typeof key === "string" && key.length > 0 ? key : null;
  }
  return null;
}

/**
 * Resolve the target delivery band from a recommendation's proposed value:
 *   - `{ to: "4" }` (upward candidates) → that band;
 *   - `"lower"` (legacy support candidate) → one band below current;
 *   - a literal band string → that band.
 * "Current" is the SUBJECT's own band when the proposal carries a
 * subjectKey and the alignment has one (Wave C, G1), else the global
 * delivery level. Clamped to [K, grade_band+1] when the enrolled band is
 * known (a parent-approved level may stretch at most ONE band above the
 * enrolled grade).
 */
export function resolveDeliveryLevelTarget(
  proposed: unknown,
  currentAlignment: Record<string, unknown>,
): GradeBand | null {
  const subjectKey = proposedSubjectKey(proposed);
  const levels =
    currentAlignment.delivery_levels && typeof currentAlignment.delivery_levels === "object"
      ? (currentAlignment.delivery_levels as Record<string, unknown>)
      : null;
  const subjectBand =
    subjectKey && levels && typeof levels[subjectKey] === "string"
      ? normalizeGradeBand(levels[subjectKey] as string)
      : null;
  const currentBand =
    subjectBand ??
    normalizeGradeBand(
      typeof currentAlignment.delivery_level === "string"
        ? currentAlignment.delivery_level
        : null,
    );
  const gradeBand = normalizeGradeBand(
    typeof currentAlignment.grade_band === "string" ? currentAlignment.grade_band : null,
  );
  let target: GradeBand | null = null;
  if (proposed && typeof proposed === "object" && "to" in proposed) {
    target = normalizeGradeBand(String((proposed as { to: unknown }).to));
  } else if (proposed === "lower") {
    target = currentBand
      ? (GRADE_BANDS[Math.max(0, gradeBandIndex(currentBand) - 1)] as GradeBand)
      : null;
  } else if (typeof proposed === "string") {
    target = normalizeGradeBand(proposed);
  }
  if (!target) return null;
  if (gradeBand) {
    const cap = Math.min(gradeBandIndex(gradeBand) + 1, GRADE_BANDS.length - 1);
    if (gradeBandIndex(target) > cap) return GRADE_BANDS[cap] as GradeBand;
  }
  return target;
}

function asStringToken(proposed: unknown): string | null {
  if (typeof proposed === "string" && proposed.trim().length > 0) return proposed.trim();
  if (proposed && typeof proposed === "object" && "value" in proposed) {
    const v = (proposed as { value: unknown }).value;
    if (typeof v === "string" && v.trim().length > 0) return v.trim();
  }
  return null;
}

function asObject(proposed: unknown): Record<string, unknown> | null {
  return proposed && typeof proposed === "object" && !Array.isArray(proposed)
    ? (proposed as Record<string, unknown>)
    : null;
}

interface GovernedPatch {
  accessProfile?: Record<string, unknown>;
  cognitiveProfile?: Record<string, unknown>;
  accommodationsAdd?: string[];
  accommodationsRemove?: string[];
  academicPlacementPatch?: { subjectKey: string | null; instructionalLevel: string };
}

function appendUnique(list: unknown, value: string): string[] {
  const arr = Array.isArray(list) ? list.map(String) : [];
  return arr.includes(value) ? arr : [...arr, value];
}

function removeToken(list: unknown, value: string): string[] {
  const arr = Array.isArray(list) ? list.map(String) : [];
  return arr.filter((t) => t !== value);
}

/**
 * Apply the recommendation's durable effect. Exhaustive over every
 * ProfileRecommendationType — the switch has NO default success arm and the
 * compiler enforces coverage via the `never` check.
 */
export async function persistAppliedRecommendation(
  dbLike: DbLike,
  log: LogLike,
  recommendation: ProfileRecommendation,
  actor: ApplyActor,
): Promise<PersistOutcome> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const proposed = recommendation.amendedValue ?? recommendation.proposedValue;

  try {
    return await db.transaction(async (tx: any): Promise<PersistOutcome> => {
      // 1. Authoritative learner row — tenant revalidation.
      const [learner] = await tx
        .select({
          id: learners.id,
          tenantId: learners.tenantId,
          gradeLevel: learners.gradeLevel,
          curriculumAlignment: learners.curriculumAlignment,
          curriculumFramework: learners.curriculumFramework,
          schoolingMode: learners.schoolingMode,
        })
        .from(learners)
        .where(eq(learners.id, recommendation.learnerId));
      if (!learner) return { ok: false, reason: "learner_not_found" };
      if (learner.tenantId !== recommendation.tenantId) {
        return { ok: false, reason: "tenant_mismatch" };
      }

      // Latest governed profile revision (may be absent for new learners).
      const [latestProfile] = await tx
        .select()
        .from(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, recommendation.learnerId))
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);

      // 2. Base-version currency: a proposal computed against an older
      //    governed profile must be re-reviewed, not silently applied.
      const revisesProfile = ![
        "mastery_adjustment",
        "rebaseline_request",
        "teacher_review_request",
      ].includes(recommendation.type);
      if (
        revisesProfile &&
        recommendation.baseProfileVersion != null &&
        latestProfile &&
        latestProfile.profileVersion !== recommendation.baseProfileVersion
      ) {
        return { ok: false, reason: "stale_base_profile_version" };
      }

      const [brain] = await tx
        .select()
        .from(brainStates)
        .where(eq(brainStates.learnerId, recommendation.learnerId))
        .orderBy(desc(brainStates.version), desc(brainStates.createdAt))
        .limit(1);

      const rowsTouched: string[] = [];
      const outboxEventIds: string[] = [];
      const details: Record<string, unknown> = {};
      let profileVersionCreated: number | undefined;
      let observedStateVersion: number | undefined;

      // 3. Before snapshot (governed + projection).
      const beforeSnapshot = {
        governedProfile: latestProfile ?? null,
        brainState: brain
          ? {
              activeAccommodations: brain.activeAccommodations,
              functioningLevelProfile: brain.functioningLevelProfile,
              sensoryProfile: brain.sensoryProfile,
              curriculumAlignment: brain.curriculumAlignment,
              masteryLevels: brain.masteryLevels,
              version: brain.version,
            }
          : null,
        learnerAlignment: learner.curriculumAlignment ?? null,
      };

      const governed: GovernedPatch = {};
      const brainPatch: {
        activeAccommodations?: string[];
        functioningLevelProfile?: Record<string, unknown>;
        sensoryProfile?: Record<string, unknown>;
        curriculumAlignment?: Record<string, unknown>;
        masteryLevels?: Record<string, number>;
      } = {};
      let learnerAlignmentPatch: Record<string, unknown> | null = null;

      const flp =
        brain?.functioningLevelProfile && typeof brain.functioningLevelProfile === "object"
          ? { ...(brain.functioningLevelProfile as Record<string, unknown>) }
          : {};

      switch (recommendation.type) {
        case "accommodation_add": {
          const token = asStringToken(proposed);
          if (!token) return { ok: false, reason: "accommodation_token_missing" };
          governed.accommodationsAdd = [token];
          brainPatch.activeAccommodations = appendUnique(brain?.activeAccommodations, token);
          details.accommodation = token;
          break;
        }
        case "accommodation_remove": {
          const token = asStringToken(proposed);
          if (!token) return { ok: false, reason: "accommodation_token_missing" };
          governed.accommodationsRemove = [token];
          brainPatch.activeAccommodations = removeToken(brain?.activeAccommodations, token);
          details.accommodation = token;
          break;
        }
        case "functioning_level_change": {
          const level = asStringToken(proposed);
          if (!level) return { ok: false, reason: "functioning_level_missing" };
          governed.cognitiveProfile = { functioningLevel: level };
          brainPatch.functioningLevelProfile = { ...flp, functioningLevel: level };
          details.functioningLevel = level;
          break;
        }
        case "delivery_level_change": {
          const alignment: Record<string, unknown> =
            learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
              ? { ...(learner.curriculumAlignment as Record<string, unknown>) }
              : {};
          const target = resolveDeliveryLevelTarget(proposed, alignment);
          if (!target) return { ok: false, reason: "delivery_level_target_unresolvable" };
          const subjectKey = proposedSubjectKey(proposed);
          const stamp = new Date().toISOString();
          if (subjectKey) {
            const existingLevels =
              alignment.delivery_levels && typeof alignment.delivery_levels === "object"
                ? (alignment.delivery_levels as Record<string, unknown>)
                : {};
            const existingSources =
              alignment.delivery_levels_source_by_subject &&
              typeof alignment.delivery_levels_source_by_subject === "object"
                ? (alignment.delivery_levels_source_by_subject as Record<string, unknown>)
                : {};
            const mergedLevels = { ...existingLevels, [subjectKey]: target };
            learnerAlignmentPatch = {
              ...alignment,
              delivery_levels: mergedLevels,
              delivery_levels_source_by_subject: {
                ...existingSources,
                [subjectKey]: "parent_approved_recommendation",
              },
              delivery_levels_recommendation_id: recommendation.id,
              delivery_levels_updated_at: stamp,
            };
            brainPatch.functioningLevelProfile = { ...flp, deliveryLevels: mergedLevels };
          } else {
            learnerAlignmentPatch = {
              ...alignment,
              delivery_level: target,
              delivery_level_source: "parent_approved_recommendation",
              delivery_level_recommendation_id: recommendation.id,
              delivery_level_updated_at: stamp,
            };
            brainPatch.functioningLevelProfile = { ...flp, deliveryLevel: target };
          }
          brainPatch.curriculumAlignment = learnerAlignmentPatch;
          governed.academicPlacementPatch = { subjectKey, instructionalLevel: target };
          details.deliveryLevel = target;
          details.subjectKey = subjectKey ?? null;
          break;
        }
        case "mastery_adjustment": {
          const obj = asObject(proposed);
          const subjectKey = obj && typeof obj.subjectKey === "string" ? obj.subjectKey : null;
          const delta = obj && typeof obj.delta === "number" ? obj.delta : null;
          if (!subjectKey || delta == null) {
            return { ok: false, reason: "mastery_adjustment_requires_subject_and_delta" };
          }
          // Human-approved nudge, hard-clamped: AI never silently moves
          // mastery, and even an approved adjustment is bounded.
          const clamped = Math.max(-0.1, Math.min(0.1, delta));
          const levels =
            brain?.masteryLevels && typeof brain.masteryLevels === "object"
              ? { ...(brain.masteryLevels as Record<string, number>) }
              : {};
          const current = typeof levels[subjectKey] === "number" ? levels[subjectKey] : 0.5;
          levels[subjectKey] = Math.max(0, Math.min(1, current + clamped));
          brainPatch.masteryLevels = levels;
          details.subjectKey = subjectKey;
          details.delta = clamped;
          details.newLevel = levels[subjectKey];
          break;
        }
        case "preferred_surface_change": {
          const surface = asStringToken(proposed);
          if (!surface) return { ok: false, reason: "preferred_surface_missing" };
          const nextSurfaces = appendUnique(
            (flp.preferredSurfaces as unknown) ?? [],
            surface,
          );
          governed.accessProfile = { preferredSurfaces: nextSurfaces };
          brainPatch.functioningLevelProfile = { ...flp, preferredSurfaces: nextSurfaces };
          details.surface = surface;
          break;
        }
        case "tutor_strategy_change": {
          const strategy = asObject(proposed) ?? { strategy: asStringToken(proposed) };
          if (!strategy || (strategy.strategy == null && Object.keys(strategy).length === 0)) {
            return { ok: false, reason: "tutor_strategy_missing" };
          }
          const merged = {
            ...((flp.tutorStrategy as Record<string, unknown>) ?? {}),
            ...strategy,
          };
          governed.cognitiveProfile = { tutorStrategy: merged };
          brainPatch.functioningLevelProfile = { ...flp, tutorStrategy: merged };
          details.tutorStrategy = merged;
          break;
        }
        case "self_regulation_support_add": {
          const support = asStringToken(proposed) ?? "self_regulation_prompts";
          const next = appendUnique((flp.regulationSupports as unknown) ?? [], support);
          governed.accessProfile = { regulationSupports: next };
          brainPatch.functioningLevelProfile = { ...flp, regulationSupports: next };
          details.support = support;
          break;
        }
        case "sensory_setting_change": {
          const settings = asObject(proposed) ?? { preset: asStringToken(proposed) };
          if (!settings) return { ok: false, reason: "sensory_settings_missing" };
          const mergedSensory = {
            ...((brain?.sensoryProfile as Record<string, unknown>) ?? {}),
            ...settings,
          };
          governed.accessProfile = { sensorySettings: mergedSensory };
          brainPatch.sensoryProfile = mergedSensory;
          details.sensorySettings = settings;
          break;
        }
        case "language_support_change": {
          const supports = asObject(proposed) ?? { support: asStringToken(proposed) };
          if (!supports) return { ok: false, reason: "language_supports_missing" };
          const mergedLang = {
            ...((flp.languageSupports as Record<string, unknown>) ?? {}),
            ...supports,
          };
          governed.accessProfile = { languageSupports: mergedLang };
          brainPatch.functioningLevelProfile = { ...flp, languageSupports: mergedLang };
          details.languageSupports = supports;
          break;
        }
        case "rebaseline_request": {
          const result = await tx
            .update(learnerProfiles)
            .set({ rebaselineRequestedAt: new Date(), updatedAt: new Date() })
            .where(eq(learnerProfiles.learnerId, recommendation.learnerId))
            .returning({ id: learnerProfiles.id });
          if (!result || result.length === 0) {
            return { ok: false, reason: "no_learner_profile_to_rebaseline" };
          }
          rowsTouched.push("learner_profiles");
          break;
        }
        case "teacher_review_request": {
          // The durable effect IS the task record.
          const [task] = await tx
            .insert(notificationTasks)
            .values({
              tenantId: recommendation.tenantId,
              schoolId: recommendation.schoolId ?? null,
              learnerId: recommendation.learnerId,
              audienceRole: "teacher",
              kind: "teacher_review_request",
              title: recommendation.title,
              body: recommendation.teacherSummary ?? recommendation.parentSummary,
              deepLink: {
                learnerId: recommendation.learnerId,
                recommendationId: recommendation.id,
              },
              recommendationId: recommendation.id,
              findingId: recommendation.findingId ?? null,
              priority: recommendation.severity === "critical" ? "high" : "normal",
              dedupeKey: `teacher_review:${recommendation.id}`,
            })
            .onConflictDoNothing()
            .returning({ id: notificationTasks.id });
          rowsTouched.push("notification_tasks");
          details.taskId = task?.id ?? null;
          break;
        }
        default: {
          // Compile-time exhaustiveness: adding a type without an arm here
          // is a type error, and at runtime an unknown type FAILS.
          const exhaustive: never = recommendation.type;
          return { ok: false, reason: `unsupported_recommendation_type:${String(exhaustive)}` };
        }
      }

      // 4. Governed profile revision for profile-affecting types.
      const isGovernedChange =
        governed.accessProfile !== undefined ||
        governed.cognitiveProfile !== undefined ||
        governed.accommodationsAdd !== undefined ||
        governed.accommodationsRemove !== undefined ||
        governed.academicPlacementPatch !== undefined;
      if (isGovernedChange) {
        const base = latestProfile ?? null;
        const nextVersion = (base?.profileVersion ?? 0) + 1;
        const baseAccommodations: Array<Record<string, unknown>> = Array.isArray(
          base?.accommodations,
        )
          ? [...(base!.accommodations as Array<Record<string, unknown>>)]
          : [];
        let accommodations = baseAccommodations;
        for (const token of governed.accommodationsAdd ?? []) {
          if (!accommodations.some((a) => a.token === token)) {
            accommodations = [
              ...accommodations,
              {
                token,
                source: "parent_approved_recommendation",
                required: false,
                recommendationId: recommendation.id,
              },
            ];
          }
        }
        for (const token of governed.accommodationsRemove ?? []) {
          accommodations = accommodations.filter((a) => a.token !== token);
        }
        const baseAccess =
          base?.accessProfile && typeof base.accessProfile === "object"
            ? (base.accessProfile as Record<string, unknown>)
            : {};
        const baseCognitive =
          base?.cognitiveProfile && typeof base.cognitiveProfile === "object"
            ? (base.cognitiveProfile as Record<string, unknown>)
            : {};
        const basePlacements =
          base?.academicPlacements && typeof base.academicPlacements === "object"
            ? { ...(base.academicPlacements as Record<string, Record<string, unknown>>) }
            : {};
        if (governed.academicPlacementPatch) {
          const key = governed.academicPlacementPatch.subjectKey ?? "all";
          basePlacements[key] = {
            ...(basePlacements[key] ?? {}),
            currentInstructionalLevel: governed.academicPlacementPatch.instructionalLevel,
            source: "parent_approved_recommendation",
          };
        }
        const [revision] = await tx
          .insert(learnerAdaptiveProfiles)
          .values({
            tenantId: recommendation.tenantId,
            learnerId: recommendation.learnerId,
            profileVersion: nextVersion,
            enrolledGrade: base?.enrolledGrade ?? learner.gradeLevel ?? "unspecified",
            targetCurriculumGrade:
              base?.targetCurriculumGrade ?? learner.gradeLevel ?? "unspecified",
            curriculumFramework: base?.curriculumFramework ?? learner.curriculumFramework ?? "AIVO",
            schoolingMode: base?.schoolingMode ?? learner.schoolingMode ?? "in_school",
            academicPlacements: basePlacements,
            accessProfile: { ...baseAccess, ...(governed.accessProfile ?? {}) },
            cognitiveProfile: { ...baseCognitive, ...(governed.cognitiveProfile ?? {}) },
            accommodations,
            prerequisiteGaps: base?.prerequisiteGaps ?? [],
            evidenceProvenance: recommendation.evidence.map((e) => e.source),
            revisionReason: "recommendation_effect",
            fieldProvenance: {
              [`recommendation:${recommendation.type}`]: {
                recommendationId: recommendation.id,
                findingId: recommendation.findingId ?? null,
                decidedBy: actor.actorId,
                decidedRole: actor.actorRole,
              },
            },
            synthesisProfile: base?.synthesisProfile ?? {},
            reviewStatus: "approved",
            reviewedBy: actor.actorId,
            reviewedAt: new Date(),
            reviewNote: `Applied recommendation ${recommendation.id} (${recommendation.type})`,
          })
          .returning({ profileVersion: learnerAdaptiveProfiles.profileVersion });
        profileVersionCreated = revision.profileVersion;
        rowsTouched.push("learner_adaptive_profiles");
      }

      // 5. Projection updates.
      if (learnerAlignmentPatch) {
        await tx
          .update(learners)
          .set({ curriculumAlignment: learnerAlignmentPatch, updatedAt: new Date() })
          .where(eq(learners.id, recommendation.learnerId));
        rowsTouched.push("learners.curriculum_alignment");
      }
      const hasBrainPatch = Object.keys(brainPatch).length > 0;
      if (hasBrainPatch) {
        if (!brain) return { ok: false, reason: "brain_state_missing" };
        await tx
          .update(brainStates)
          .set({
            ...(brainPatch.activeAccommodations !== undefined
              ? { activeAccommodations: brainPatch.activeAccommodations }
              : {}),
            ...(brainPatch.functioningLevelProfile !== undefined
              ? { functioningLevelProfile: brainPatch.functioningLevelProfile }
              : {}),
            ...(brainPatch.sensoryProfile !== undefined
              ? { sensoryProfile: brainPatch.sensoryProfile }
              : {}),
            ...(brainPatch.curriculumAlignment !== undefined
              ? { curriculumAlignment: brainPatch.curriculumAlignment }
              : {}),
            ...(brainPatch.masteryLevels !== undefined
              ? { masteryLevels: brainPatch.masteryLevels }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(brainStates.id, brain.id));
        rowsTouched.push("brain_states");
      }

      // Observed-state checkpoint for mastery adjustments.
      if (recommendation.type === "mastery_adjustment" && brainPatch.masteryLevels) {
        const [latestCp] = await tx
          .select({ version: learnerObservedStateCheckpoints.version })
          .from(learnerObservedStateCheckpoints)
          .where(eq(learnerObservedStateCheckpoints.learnerId, recommendation.learnerId))
          .orderBy(desc(learnerObservedStateCheckpoints.version))
          .limit(1);
        const cpVersion = (latestCp?.version ?? 0) + 1;
        await tx.insert(learnerObservedStateCheckpoints).values({
          tenantId: recommendation.tenantId,
          learnerId: recommendation.learnerId,
          version: cpVersion,
          subjectRollups: {},
          skillStates: {},
          evidenceWindow: { recommendationId: recommendation.id },
          modelVersion: recommendation.modelVersion ?? "manual-adjustment",
          trigger: "recommendation_effect",
        });
        observedStateVersion = cpVersion;
        rowsTouched.push("learner_observed_state_checkpoints");
      }

      // Snapshot after state (same tx as the effect).
      await tx.insert(profileRecommendationSnapshots).values({
        recommendationId: recommendation.id,
        learnerId: recommendation.learnerId,
        beforeJson: beforeSnapshot,
        afterJson: {
          brainPatch,
          learnerAlignmentPatch,
          profileVersionCreated: profileVersionCreated ?? null,
          observedStateVersion: observedStateVersion ?? null,
        },
      });
      rowsTouched.push("profile_recommendation_snapshots");

      // 7. Outbox events — same transaction as the effect.
      const applied = await enqueueAdaptiveEvent(tx, {
        tenantId: recommendation.tenantId,
        learnerId: recommendation.learnerId,
        eventType: "recommendation.applied",
        aggregateType: "profile_recommendation",
        aggregateId: recommendation.id,
        payload: {
          recommendationId: recommendation.id,
          type: recommendation.type,
          learnerId: recommendation.learnerId,
          tenantId: recommendation.tenantId,
          profileVersionCreated: profileVersionCreated ?? null,
          observedStateVersion: observedStateVersion ?? null,
          decidedBy: actor.actorId,
          decidedRole: actor.actorRole,
        },
        sourceService: SOURCE_SERVICE,
        audience: "events",
        correlationId: actor.correlationId,
        causationId: recommendation.id,
        idempotencyKey: `recommendation.applied:${recommendation.id}`,
      });
      if (applied.id) outboxEventIds.push(applied.id);
      if (profileVersionCreated !== undefined) {
        const created = await enqueueAdaptiveEvent(tx, {
          tenantId: recommendation.tenantId,
          learnerId: recommendation.learnerId,
          eventType: "profile.version.created",
          aggregateType: "learner_adaptive_profile",
          aggregateId: `${recommendation.learnerId}:${profileVersionCreated}`,
          payload: {
            learnerId: recommendation.learnerId,
            tenantId: recommendation.tenantId,
            profileVersion: profileVersionCreated,
            revisionReason: "recommendation_effect",
            recommendationId: recommendation.id,
          },
          sourceService: SOURCE_SERVICE,
          audience: "events",
          correlationId: actor.correlationId,
          causationId: recommendation.id,
          idempotencyKey: `profile.version.created:${recommendation.learnerId}:${profileVersionCreated}`,
        });
        if (created.id) outboxEventIds.push(created.id);
      }

      const receipt: AppliedReceipt = {
        profileVersionCreated,
        observedStateVersion,
        rowsTouched,
        outboxEventIds,
        appliedBy: actor.actorId,
        appliedRole: actor.actorRole,
        details,
      };
      log.info(
        {
          event: "recommendation.effect_persisted",
          recommendationId: recommendation.id,
          learnerId: recommendation.learnerId,
          type: recommendation.type,
          rowsTouched,
          profileVersionCreated: profileVersionCreated ?? null,
        },
        "[apply-persistence] durable effect committed",
      );
      return { ok: true, receipt };
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    log.warn(
      {
        event: "recommendation.persist_failed",
        learnerId: recommendation.learnerId,
        recommendationId: recommendation.id,
        type: recommendation.type,
        err: reason,
      },
      "[apply-persistence] durable write failed",
    );
    return { ok: false, reason };
  }
}
