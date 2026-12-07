/**
 * Durable, exhaustive recommendation-effect application (ADR 0011 §5).
 *
 * Every supported recommendation type applies COMPLETELY inside one
 * transaction or the recommendation returns FAILED — there is no default
 * branch and no fake success. The saga:
 *
 *   1. loads the authoritative learner row (tenant revalidation);
 *   2. verifies the base governed-profile version is still current —
 *      against the GOVERNING (newest approved) revision, never a newer
 *      pending one;
 *   3. snapshots the before state;
 *   4. appends a NEW learner_adaptive_profiles revision for governed
 *      changes (revisionReason "recommendation_effect"), built on the
 *      governing revision's content — under the revision writers' shared
 *      per-learner advisory lock, carrying the base's MEASUREMENT facts
 *      verbatim (assessed_at never refreshed by an adult decision) and
 *      naming the measured revision in measured_from_revision_id. A
 *      subject-less instructional patch is an OVERRIDE, not a subject: it
 *      lands in accessProfile.instructionalOverride, never as a pseudo
 *      placement `academicPlacements.all`;
 *   5. updates the operational projections THIS service owns
 *      (learners.curriculum_alignment) and — CC-08 — sends the brain_states
 *      effect (active_accommodations / sensory_profile /
 *      functioning_level_profile / curriculum_alignment / mastery_levels)
 *      to brain-svc, the OWNER of brain_states, as a typed
 *      `brain.recommendation_effect.apply` command through the same
 *      transactional outbox (never a direct UPDATE). The command carries
 *      DELTAS (`effects[]`: list_add / list_remove / merge / mastery_nudge),
 *      never a full-column replacement computed from the brain row this
 *      transaction read: brain-svc folds each delta onto the row AS IT IS
 *      when the command lands, so two effects approved before either is
 *      delivered both survive, and a mastery nudge (±0.1, fraction scale)
 *      is bounded and applied in the scale the stored leaf uses;
 *   6. records a durable notification task where the effect IS a task
 *      (teacher_review_request);
 *   7. records the profile revision event and the pending brain receipt in
 *      the transaction. The drain worker publishes applied events when the
 *      owner confirms the effect, or records a failed recommendation.
 *
 * mastery_adjustment intentionally does NOT write a governed profile
 * revision: mastery is OBSERVED state. It proposes a bounded nudge to the
 * mastery projection's owner, checkpoints the observed state, and cites
 * both in the receipt — the governed profile and observed state stay
 * distinct axes (Phase 0 rule).
 */
import { and, desc, eq, sql } from "drizzle-orm";
import {
  OWNER_COMMAND_TARGETS,
  type Database,
  accommodationKey,
  accommodationNameOf,
  brainStates,
  canonicalAccommodationEntry,
  enqueueAdaptiveEvent,
  enqueueOwnerCommand,
  isProtectedAccommodationEntry,
  learnerAdaptiveProfiles,
  learnerObservedStateCheckpoints,
  learnerProfiles,
  learners,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  selectGoverningRevision,
} from "@aivo/db";
import {
  GRADE_BANDS,
  gradeBandIndex,
  normalizeGradeBand,
  type GradeBand,
} from "@aivo/scoring";
import { resolveRegulationSupports, sameRegulationSupport } from "./regulation-supports.js";
import type { AppliedReceipt, ProfileRecommendation } from "./types.js";

const SOURCE_SERVICE = "recommendation-svc";

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

/** Structural slice of the Drizzle handle (services pass `(app as any).db`). */

/** `obj` without `key` (a copy), or `obj` itself when `key` is null. */
function withoutKey(obj: Record<string, unknown>, key: string | null): Record<string, unknown> {
  if (key === null || !(key in obj)) return obj;
  const { [key]: _removed, ...rest } = obj;
  return rest;
}

/** Whether every subject the finalizer held for v2 consent now has its parent-approved band. */
function allHeldSubjectsApproved(shadow: unknown, sources: Record<string, unknown>): boolean {
  if (!shadow || typeof shadow !== "object") return true;
  return Object.keys(shadow as Record<string, unknown>).every(
    (subject) => sources[subject] === "parent_approved_placement_v2",
  );
}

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
  | { ok: false; reason: string; refusal?: AccommodationRemovalRefusal };

export async function publishAppliedRecommendationEvents(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  recommendation: ProfileRecommendation,
  receipt: AppliedReceipt,
  correlationId?: string,
): Promise<void> {
  const { details = {}, observedStateVersion, outboxEventIds, profileVersionCreated, rowsTouched } = receipt;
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
      decidedBy: receipt.appliedBy,
      decidedRole: receipt.appliedRole,
    },
    sourceService: SOURCE_SERVICE,
    audience: "events",
    correlationId,
    causationId: recommendation.id,
    idempotencyKey: `recommendation.applied:${recommendation.id}`,
  });
  if (applied.id) outboxEventIds.push(applied.id);
  // BX04: an APPLIED "Raise delivery level" is the learner's level-up —
  // engagement awards the badge/XP and the frontends read it from the
  // levels endpoint. When the raise reaches the enrolled grade band, it
  // is the caught-up milestone instead. Same tx as the effect; the drain
  // worker delivers it to engagement-svc idempotently (badge identity).
  // E2: ONLY a raise. A lowered (or unchanged) band is not a level-up —
  // no badge, no learner-facing event, no "Moved up a level" message.
  // An unknown prior band keeps the historic behaviour (every pre-E2
  // delivery proposal was upward).
  if (
    recommendation.type === "delivery_level_change" &&
    typeof details.deliveryLevel === "string" &&
    (details.immediateDeliveryLevel ?? details.deliveryLevel) === details.deliveryLevel &&
    (details.deliveryDirection === "raise" || details.deliveryDirection === "unknown")
  ) {
    const [learner] = await tx.select({
      parentId: learners.parentId,
      curriculumAlignment: learners.curriculumAlignment,
      gradeLevel: learners.gradeLevel,
    }).from(learners).where(eq(learners.id, recommendation.learnerId));
    if (!learner) throw new Error("learner_not_found");
    const alignmentNow =
      learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
        ? (learner.curriculumAlignment as Record<string, unknown>)
        : {};
    const gradeBand =
      normalizeGradeBand(
        typeof alignmentNow.grade_band === "string" ? alignmentNow.grade_band : null,
      ) ?? normalizeGradeBand(learner.gradeLevel ?? null);
    const toBand = normalizeGradeBand(details.deliveryLevel);
    if (!toBand) return;
    const caughtUp =
      gradeBand !== null && gradeBandIndex(toBand) >= gradeBandIndex(gradeBand);
    const kind = caughtUp ? "caught_up" : "level_up";
    const levelEvent = await enqueueAdaptiveEvent(tx, {
      tenantId: recommendation.tenantId,
      learnerId: recommendation.learnerId,
      eventType: `learner.${kind}`,
      aggregateType: "profile_recommendation",
      aggregateId: recommendation.id,
      payload: {
        kind,
        tenantId: recommendation.tenantId,
        learnerId: recommendation.learnerId,
        subjectKey: (details.subjectKey as string | null) ?? null,
        from: (recommendation.currentValue as string | null) ?? null,
        to: details.deliveryLevel,
        recommendationId: recommendation.id,
      },
      sourceService: SOURCE_SERVICE,
      audience: "engagement-svc",
      targetPath: "/api/engagement/internal/level-event",
      correlationId,
      causationId: recommendation.id,
      idempotencyKey: `learner.${kind}:${recommendation.id}`,
    });
    if (levelEvent.id) outboxEventIds.push(levelEvent.id);
    details.levelEvent = { kind, enqueued: levelEvent.enqueued ?? true };
    if (!learner.parentId) return;
    await tx
      .insert(notificationTasks)
      .values({
        tenantId: recommendation.tenantId,
        schoolId: recommendation.schoolId ?? null,
        learnerId: recommendation.learnerId,
        audienceUserId: learner.parentId,
        audienceRole: "parent",
        kind,
        title: caughtUp ? "Caught up to grade level!" : "Moved up a level",
        body: caughtUp
          ? "Lessons in this subject now match your learner's enrolled grade."
          : `Lessons in this subject now use ${toBand === "K" ? "kindergarten" : `grade ${toBand}`} work.`,
        deepLink: { learnerId: recommendation.learnerId, recommendationId: recommendation.id },
        recommendationId: recommendation.id,
        findingId: recommendation.findingId ?? null,
        priority: "normal",
        dedupeKey: `${kind}:${recommendation.id}`,
      })
      .onConflictDoNothing();
    rowsTouched.push("notification_tasks");
  }
}

/**
 * Governed accommodation source written for an approved recommendation's
 * addition (AccommodationEntry.source in @aivo/pedagogy). Not "parent": the
 * entry is an AI proposal a guardian APPROVED, not a parent-reported
 * accommodation, and the same value already marks parent-approved placements
 * and delivery levels.
 */
export const APPROVED_RECOMMENDATION_ACCOMMODATION_SOURCE = "parent_approved_recommendation";

/** Confidence recorded when a recommendation carries no usable 0–1 confidence. */
export const APPROVED_RECOMMENDATION_DEFAULT_CONFIDENCE = 0.5;

export interface AccommodationRemovalRefusal {
  code: "accommodation_removal_refused";
  /** The accommodation the recommendation asked to remove. */
  requested: string;
  /** The governed entry that protects it (required, or IEP / school / clinical sourced). */
  protectedEntry: { accommodation: string; source: string | null; required: boolean };
}

/**
 * Typed refusal: an approved recommendation may never remove a required or
 * IEP / school-sourced accommodation (they are never removed or faded
 * automatically — they change only through their own channel). Thrown
 * inside the apply transaction so nothing it wrote survives.
 */
export class ProtectedAccommodationRemovalError extends Error {
  readonly code = "accommodation_removal_refused" as const;
  readonly refusal: AccommodationRemovalRefusal;
  constructor(requested: string, entry: Record<string, unknown>) {
    super("accommodation_removal_refused");
    this.name = "ProtectedAccommodationRemovalError";
    this.refusal = {
      code: "accommodation_removal_refused",
      requested,
      protectedEntry: {
        accommodation: accommodationNameOf(entry) ?? requested,
        source: typeof entry.source === "string" ? entry.source : null,
        required: entry.required === true,
      },
    };
  }
}

function recommendationConfidence(confidence: unknown): number {
  return typeof confidence === "number" && Number.isFinite(confidence) && confidence >= 0 && confidence <= 1
    ? confidence
    : APPROVED_RECOMMENDATION_DEFAULT_CONFIDENCE;
}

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
  /** Appended to synthesisProfile.regulationSupports (where pedagogy reads them). */
  regulationSupportsAdd?: string[];
}

/**
 * The base revision's measurement facts, copied verbatim onto a revision
 * that re-measures nothing (null stays null — a legacy base's unknown date
 * is never replaced by this write's), plus the revision whose placements
 * were measured: the base's own link when it carries one (a synthesis /
 * earlier recommendation revision), else the base itself.
 *
 * The governed Speech / SEL sections (migration 0300) are measurement facts of
 * the base too: a recommendation apply re-measures nothing, so it carries the
 * base's sections verbatim (P03-W2 carry-forward) — never refreshed here.
 */
export function inheritedMeasurementFacts(base: Record<string, unknown> | null): Record<string, unknown> {
  if (!base) return {};
  return {
    assessedAt: base.assessedAt ?? null,
    assessmentStartedAt: base.assessmentStartedAt ?? null,
    assessmentMethod: base.assessmentMethod ?? null,
    calibrationVersion: base.calibrationVersion ?? null,
    discoveryCoverage: base.discoveryCoverage ?? null,
    estimatorVersion: base.estimatorVersion ?? null,
    measurementLineage: base.measurementLineage ?? null,
    speechProfile: base.speechProfile ?? null,
    selProfile: base.selProfile ?? null,
    measuredFromRevisionId: (base.measuredFromRevisionId as string | null | undefined) ?? (base.id as string),
  };
}

/** The legacy pseudo-subject key a subject-less patch used to be stored under. */
const LEGACY_ALL_PLACEMENT_KEY = "all";

function appendUnique(list: unknown, value: string): string[] {
  const arr = Array.isArray(list) ? list.map(String) : [];
  return arr.includes(value) ? arr : [...arr, value];
}

/**
 * One DELTA for brain-svc's `brain.recommendation_effect.apply` inbox
 * (closed vocabulary mirrored in brain_svc/services/inbox.py). The owner
 * folds these onto the brain row it locks — this service never sends a
 * whole column value it computed from an earlier read.
 */
export type BrainEffect =
  | { kind: "list_add" | "list_remove"; field: "activeAccommodations"; token: string }
  | {
      kind: "list_add" | "list_remove";
      field: "functioningLevelProfile" | "sensoryProfile" | "curriculumAlignment";
      path: string;
      token: string;
    }
  | {
      kind: "merge";
      field: "functioningLevelProfile" | "sensoryProfile" | "curriculumAlignment";
      patch: Record<string, unknown>;
    }
  | { kind: "mastery_nudge"; subjectKey: string; delta: number };

/** Hard bound on a human-approved mastery nudge (fraction scale; brain-svc enforces the same). */
export const MASTERY_NUDGE_MAX_ABS_DELTA = 0.1;

/**
 * Apply the recommendation's durable effect. Exhaustive over every
 * ProfileRecommendationType — the switch has NO default success arm and the
 * compiler enforces coverage via the `never` check.
 */
/**
 * J4 / D2: the alignment fields an approved placement probe writes for its
 * subject — status `provisional`, reason `placement_probe`, and the pending
 * marker learning-svc left while the probe waited for consent is cleared.
 */
function placementProbeApprovedPatch(
  alignment: Record<string, unknown>,
  subjectKey: string,
): Record<string, unknown> {
  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {};
  const pending = obj(alignment.placement_probe_pending);
  delete pending[subjectKey];
  return {
    delivery_levels_status: { ...obj(alignment.delivery_levels_status), [subjectKey]: "provisional" },
    delivery_levels_reason: { ...obj(alignment.delivery_levels_reason), [subjectKey]: "placement_probe" },
    placement_probe_pending: pending,
  };
}

async function writeGovernedRevision(
  tx: PlacementTransaction, learner: Pick<typeof learners.$inferSelect, "gradeLevel" | "curriculumFramework" | "schoolingMode">,
  governingProfile: Awaited<ReturnType<typeof selectGoverningRevision>>,
  recommendation: ProfileRecommendation, actor: ApplyActor, governed: GovernedPatch,
): Promise<number> {
  // Content comes from the GOVERNING revision only (tenant-scoped,
  // above). The version is allocated above every revision of any
  // status, so a newer pending synthesis keeps its own version and
  // stays pending — never copied, never rewritten. The allocation is
  // scoped exactly like the unique key it must satisfy,
  // uq_learner_adaptive_profiles_version (learner_id, profile_version):
  // a tenant-scoped max would collide with a same-learner_id row under
  // another tenant and fail the apply. Only the version NUMBER is read
  // across that boundary, never content (evidence-ledger.ts allocates
  // the same way).
  const base = governingProfile;
  const [newest] = await tx
    .select({ profileVersion: learnerAdaptiveProfiles.profileVersion })
    .from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.learnerId, recommendation.learnerId))
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  const nextVersion = (newest?.profileVersion ?? 0) + 1;
  // Base entries in the CANONICAL AccommodationEntry shape: a legacy
  // `{ token }` row (pre-D-D apply) is normalized forward onto this new
  // revision; the stored base row is never rewritten (append-only).
  const baseAccommodations: Array<Record<string, unknown>> = Array.isArray(
    base?.accommodations,
  )
    ? (base!.accommodations as unknown[])
        .map(canonicalAccommodationEntry)
        .filter((a): a is Record<string, unknown> => a !== null)
    : [];
  let accommodations = baseAccommodations;
  const names = (a: Record<string, unknown>, token: string) =>
    accommodationKey(String(a.accommodation)) === accommodationKey(token);
  for (const token of governed.accommodationsAdd ?? []) {
    if (!accommodations.some((a) => names(a, token))) {
      accommodations = [
        ...accommodations,
        {
          source: APPROVED_RECOMMENDATION_ACCOMMODATION_SOURCE,
          accommodation: token,
          required: false,
          confidence: recommendationConfidence(recommendation.confidence),
          recommendationId: recommendation.id,
        },
      ];
    }
  }
  for (const token of governed.accommodationsRemove ?? []) {
    // Protected entries were refused above; the guard is repeated so
    // this filter can never drop one.
    accommodations = accommodations.filter(
      (a) => !names(a, token) || isProtectedAccommodationEntry(a),
    );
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
  const accessProfile: Record<string, unknown> = { ...baseAccess, ...(governed.accessProfile ?? {}) };
  // A legacy base may still hold the old pseudo-placement: it moves to
  // the override slot on this new revision (history is not rewritten).
  const legacyAll = basePlacements[LEGACY_ALL_PLACEMENT_KEY];
  if (legacyAll !== undefined) {
    delete basePlacements[LEGACY_ALL_PLACEMENT_KEY];
    if (accessProfile.instructionalOverride === undefined && legacyAll && typeof legacyAll === "object") {
      accessProfile.instructionalOverride = {
        instructionalLevel: legacyAll.currentInstructionalLevel ?? null,
        source: legacyAll.source ?? "parent_approved_recommendation",
        recommendationId: null,
      };
    }
  }
  if (governed.academicPlacementPatch) {
    const { subjectKey, instructionalLevel } = governed.academicPlacementPatch;
    if (subjectKey) {
      basePlacements[subjectKey] = {
        ...(basePlacements[subjectKey] ?? {}),
        currentInstructionalLevel: instructionalLevel,
        source: "parent_approved_recommendation",
      };
    } else {
      // Subject-less (global) delivery change: an instructional
      // override for every subject, not a subject of its own.
      accessProfile.instructionalOverride = {
        instructionalLevel,
        source: "parent_approved_recommendation",
        recommendationId: recommendation.id,
      };
    }
  }
  const baseSynthesis: Record<string, unknown> =
    base?.synthesisProfile && typeof base.synthesisProfile === "object"
      ? (base.synthesisProfile as Record<string, unknown>)
      : {};
  let synthesisProfile = baseSynthesis;
  if (governed.regulationSupportsAdd) {
    const existing = Array.isArray(baseSynthesis.regulationSupports)
      ? (baseSynthesis.regulationSupports as unknown[]).filter((s): s is string => typeof s === "string")
      : [];
    const merged = [...existing];
    for (const support of governed.regulationSupportsAdd) {
      if (!merged.some((s) => sameRegulationSupport(s, support))) merged.push(support);
    }
    synthesisProfile = { ...baseSynthesis, regulationSupports: merged };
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
      accessProfile,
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
      synthesisProfile,
      reviewStatus: "approved",
      reviewedBy: actor.actorId,
      reviewedAt: new Date(),
      reviewNote: `Applied recommendation ${recommendation.id} (${recommendation.type})`,
      // Governs from now; the measurement facts are the base's, never
      // this adult decision's date.
      effectiveAt: new Date(),
      ...inheritedMeasurementFacts(base as Record<string, unknown> | null),
    })
    .returning({ profileVersion: learnerAdaptiveProfiles.profileVersion });
  return revision.profileVersion;
}

async function publishProfileRevision(
  tx: PlacementTransaction, recommendation: ProfileRecommendation, profileVersionCreated: number, correlationId?: string,
) {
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
    correlationId,
    causationId: recommendation.id,
    idempotencyKey: `profile.version.created:${recommendation.learnerId}:${profileVersionCreated}`,
  });
  return created.id;
}

const ALIGNMENT_SUBJECT_MAPS = [
  "delivery_levels", "delivery_levels_source_by_subject", "delivery_levels_status",
  "delivery_levels_reason", "delivery_level_variations", "placement_probe_pending",
];
type PlacementTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

function placementProjectionDelta(
  before: Record<string, unknown>, after: Record<string, unknown>, subjectKey: string | null,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) =>
    !ALIGNMENT_SUBJECT_MAPS.includes(key) && value !== before[key],
  ).concat(subjectKey ? ALIGNMENT_SUBJECT_MAPS.flatMap((key) => {
    const value = asObject(after[key])?.[subjectKey];
    return value !== undefined && value !== asObject(before[key])?.[subjectKey]
      ? [[key, value]] : [];
  }) : []));
}

export async function finalizeConfirmedPlacement(
  tx: PlacementTransaction, recommendation: ProfileRecommendation, receipt: AppliedReceipt, correlationId?: string,
): Promise<void> {
  const details = receipt.details;
  if (!details) return;
  const placement = details.pendingPlacement as {
    academic: NonNullable<GovernedPatch["academicPlacementPatch"]>;
    projection: Record<string, unknown>;
  } | undefined;
  if (!placement) return;

  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`adaptive_profile:${recommendation.learnerId}`}))`);
  const [learner] = await tx.select().from(learners).where(and(
    eq(learners.id, recommendation.learnerId), eq(learners.tenantId, recommendation.tenantId),
  )).for("update");
  if (!learner) throw new Error("placement_learner_not_found");
  const governingProfile = await selectGoverningRevision(tx, {
    tenantId: learner.tenantId, learnerId: learner.id,
  });
  const alignment = { ...asObject(learner.curriculumAlignment) };
  const { subjectKey } = placement.academic;
  for (const [key, value] of Object.entries(placement.projection)) {
    alignment[key] = subjectKey && ALIGNMENT_SUBJECT_MAPS.includes(key)
      ? { ...asObject(alignment[key]), [subjectKey]: value } : value;
  }
  if (placement.projection.delivery_levels_reason === "placement_probe" && subjectKey) {
    const pending = { ...asObject(alignment.placement_probe_pending) };
    delete pending[subjectKey];
    alignment.placement_probe_pending = pending;
  }
  if (details.policyVersion === "delivery-policy/2") {
    if (!subjectKey) delete alignment.delivery_level_v2_pending_consent;
    else if (allHeldSubjectsApproved(alignment.delivery_levels_shadow, asObject(alignment.delivery_levels_source_by_subject) ?? {})) {
      delete alignment.delivery_levels_v2_pending_consent;
    }
  }

  const version = await writeGovernedRevision(tx, learner, governingProfile, recommendation,
    { actorId: receipt.appliedBy, actorRole: receipt.appliedRole }, { academicPlacementPatch: placement.academic });
  await tx.update(learners).set({ curriculumAlignment: alignment, updatedAt: new Date() }).where(eq(learners.id, learner.id));
  receipt.profileVersionCreated = version;
  receipt.rowsTouched.push("learner_adaptive_profiles", "learners.curriculum_alignment");
  const eventId = await publishProfileRevision(tx, recommendation, version, correlationId);
  if (eventId) receipt.outboxEventIds.push(eventId);
  delete details.pendingPlacement;
}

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
      // 0. The revision writers' shared per-learner lock (the baseline
      //    finalizer and the evidence synthesis take the same key), FIRST —
      //    the governing read, the stale check and the version allocation
      //    below all happen under it, so no concurrent revision can land in
      //    between.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`adaptive_profile:${recommendation.learnerId}`}))`,
      );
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

      // The GOVERNING profile revision (newest approved, tenant-scoped; may
      // be absent for new learners). It is the only legitimate base for a
      // recommendation effect: a newer pending_review synthesis has had no
      // SPED review, and copying it into an approved recommendation_effect
      // row would promote it to governing without one.
      const governingProfile = await selectGoverningRevision(tx, {
        tenantId: learner.tenantId,
        learnerId: recommendation.learnerId,
      });

      // 2. Base-version currency: a proposal computed against an older
      //    governed profile must be re-reviewed, not silently applied. A
      //    newer non-approved revision governs nothing, so it never makes a
      //    proposal stale.
      const revisesProfile = ![
        "mastery_adjustment",
        "rebaseline_request",
        "teacher_review_request",
      ].includes(recommendation.type);
      if (
        revisesProfile &&
        recommendation.baseProfileVersion != null &&
        governingProfile &&
        governingProfile.profileVersion !== recommendation.baseProfileVersion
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
        governedProfile: governingProfile,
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
      // CC-08: the brain effect is a list of DELTAS for the owner to fold
      // (see BrainEffect). `flp` below is read only to compute this
      // service's OWN governed-profile revision, never to build a brain value.
      const brainEffects: BrainEffect[] = [];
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
          brainEffects.push({ kind: "list_add", field: "activeAccommodations", token });
          details.accommodation = token;
          break;
        }
        case "accommodation_remove": {
          const token = asStringToken(proposed);
          if (!token) return { ok: false, reason: "accommodation_token_missing" };
          // A required or IEP / school-sourced entry is never removed by a
          // recommendation — refuse the whole apply (governed AND brain).
          const governingEntries = Array.isArray(governingProfile?.accommodations)
            ? (governingProfile!.accommodations as unknown[])
            : [];
          const protectedMatch = governingEntries.find((a) => {
            const name = accommodationNameOf(a);
            return (
              name !== null &&
              accommodationKey(name) === accommodationKey(token) &&
              isProtectedAccommodationEntry(a)
            );
          });
          if (protectedMatch) {
            throw new ProtectedAccommodationRemovalError(token, protectedMatch as Record<string, unknown>);
          }
          governed.accommodationsRemove = [token];
          brainEffects.push({ kind: "list_remove", field: "activeAccommodations", token });
          details.accommodation = token;
          break;
        }
        case "functioning_level_change": {
          const level = asStringToken(proposed);
          if (!level) return { ok: false, reason: "functioning_level_missing" };
          // LM5: the level is a presentation hint on the brain, never a
          // cognitive fact on the learner profile. Every brain reader takes functioning_level_profile.LEVEL
          // (learning-svc lesson-shell/adaptive/sessions, brain-svc
          // adaptation_profile/master_brain/routes/curriculum, ai-svc
          // homework_adapter); nothing reads a `functioningLevel` key there.
          brainEffects.push({
            kind: "merge",
            field: "functioningLevelProfile",
            patch: { level },
          });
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
          // The band in force BEFORE this write (subject's own, else global,
          // else what the proposal said it moved from) — decides whether the
          // change is a raise (level-up milestone below) or a lowering
          // (E2: never presented to anyone as a level-up).
          const levelsBefore =
            alignment.delivery_levels && typeof alignment.delivery_levels === "object"
              ? (alignment.delivery_levels as Record<string, unknown>)
              : {};
          const fromBand =
            (subjectKey && typeof levelsBefore[subjectKey] === "string"
              ? normalizeGradeBand(levelsBefore[subjectKey] as string)
              : null) ??
            normalizeGradeBand(
              typeof alignment.delivery_level === "string" ? alignment.delivery_level : null,
            ) ??
            (proposed && typeof proposed === "object" && "from" in proposed
              ? normalizeGradeBand(String((proposed as { from: unknown }).from))
              : null);
          const proposedObj =
            proposed && typeof proposed === "object"
              ? (proposed as Record<string, unknown>)
              : null;
          const isPlacementV2Consent =
            recommendation.policyVersion === "delivery-policy/2" ||
            proposedObj?.changeKind === "baseline_placement_v2_consent" ||
            proposedObj?.policyVersion === "delivery-policy/2";
          const variation =
            proposedObj?.variation && typeof proposedObj.variation === "object"
              ? (proposedObj.variation as Record<string, unknown>)
              : null;
          const structuredSupports = Array.isArray(proposedObj?.structuredSupports)
            ? proposedObj.structuredSupports.filter((s): s is string => typeof s === "string")
            : [];
          // J4 / D2: an approved placement probe keeps its honest label — a
          // coarse, provisional band sourced from the probe lesson.
          const isPlacementProbeConsent = proposedObj?.changeKind === "placement_probe_consent";
          const applySource = isPlacementProbeConsent
            ? "placement_probe"
            : isPlacementV2Consent
              ? "parent_approved_placement_v2"
              : "parent_approved_recommendation";

          // D3 later_start / smaller_step / same_level_with_supports: when a
          // variation defers the band move or keeps the current band with
          // scaffold/presentation changes, preserve `fromBand` immediately and
          // record the pending variation schedule for the lesson planner.
          const defersBandChange =
            variation !== null &&
            (variation.kind === "later_start" ||
              variation.kind === "smaller_step" ||
              variation.kind === "same_level_with_supports");
          const immediateTarget = defersBandChange && fromBand ? fromBand : target;

          details.fromDeliveryLevel = fromBand;
          details.beforeBand = fromBand;
          details.afterBand = target;
          details.immediateDeliveryLevel = immediateTarget;
          if (isPlacementProbeConsent) {
            details.consentRecordedAt = stamp;
            details.consentActorRole = actor.actorRole;
            details.consentActorId = actor.actorId;
          }
          if (isPlacementV2Consent) {
            details.policyVersion = "delivery-policy/2";
            details.consentRecordedAt = stamp;
            details.consentActorRole = actor.actorRole;
            details.consentActorId = actor.actorId;
          }
          if (variation) {
            details.variation = variation;
          }
          if (structuredSupports.length > 0) {
            details.structuredSupports = structuredSupports;
          }
          details.deliveryDirection =
            fromBand === null
              ? "unknown"
              : gradeBandIndex(target) > gradeBandIndex(fromBand)
                ? "raise"
                : gradeBandIndex(target) < gradeBandIndex(fromBand)
                  ? "lower"
                  : "unchanged";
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
            const existingStatuses =
              alignment.delivery_levels_status &&
              typeof alignment.delivery_levels_status === "object"
                ? (alignment.delivery_levels_status as Record<string, unknown>)
                : {};
            const existingVariations =
              alignment.delivery_level_variations &&
              typeof alignment.delivery_level_variations === "object"
                ? (alignment.delivery_level_variations as Record<string, unknown>)
                : {};
            const mergedLevels = { ...existingLevels, [subjectKey]: immediateTarget };
            const variationEntry =
              variation || structuredSupports.length > 0
                ? {
                    ...(variation ?? {}),
                    targetBand: target,
                    fromBand,
                    structuredSupports,
                    recommendationId: recommendation.id,
                    recordedAt: stamp,
                  }
                : null;
            const mergedSources = { ...existingSources, [subjectKey]: applySource };
            // D-05: the per-subject hold is one flag for every subject the
            // finalizer held for consent; it clears once each held subject
            // (the shadow map's keys) has its parent-approved v2 band.
            const clearsSubjectHold =
              isPlacementV2Consent &&
              alignment.delivery_levels_v2_pending_consent === true &&
              allHeldSubjectsApproved(alignment.delivery_levels_shadow, mergedSources);
            learnerAlignmentPatch = {
              ...withoutKey(alignment, clearsSubjectHold ? "delivery_levels_v2_pending_consent" : null),
              delivery_levels: mergedLevels,
              delivery_levels_source_by_subject: mergedSources,
              ...(isPlacementV2Consent
                ? {
                    delivery_policy_version: "delivery-policy/2",
                    delivery_levels_status: {
                      ...existingStatuses,
                      [subjectKey]: "sufficient",
                    },
                  }
                : {}),
              ...(isPlacementProbeConsent ? placementProbeApprovedPatch(alignment, subjectKey) : {}),
              ...(variationEntry
                ? {
                    delivery_level_variations: {
                      ...existingVariations,
                      [subjectKey]: variationEntry,
                    },
                  }
                : {}),
              delivery_levels_recommendation_id: recommendation.id,
              delivery_levels_updated_at: stamp,
            };
            // Only THIS subject's placement travels to the owner (deep merge).
            brainEffects.push(
              {
                kind: "merge",
                field: "functioningLevelProfile",
                patch: {
                  deliveryLevels: { [subjectKey]: immediateTarget },
                  ...(structuredSupports.length > 0
                    ? { structuredGenerationSupports: structuredSupports }
                    : {}),
                },
              },
              {
                kind: "merge",
                field: "curriculumAlignment",
                patch: {
                  delivery_levels: { [subjectKey]: immediateTarget },
                  delivery_levels_source_by_subject: {
                    [subjectKey]: applySource,
                  },
                  ...(isPlacementV2Consent
                    ? {
                        delivery_policy_version: "delivery-policy/2",
                        delivery_levels_status: { [subjectKey]: "sufficient" },
                      }
                    : {}),
                  ...(clearsSubjectHold ? { delivery_levels_v2_pending_consent: false } : {}),
                  ...(isPlacementProbeConsent
                    ? {
                        delivery_levels_status: { [subjectKey]: "provisional" },
                        delivery_levels_reason: { [subjectKey]: "placement_probe" },
                      }
                    : {}),
                  ...(variationEntry
                    ? { delivery_level_variations: { [subjectKey]: variationEntry } }
                    : {}),
                  delivery_levels_recommendation_id: recommendation.id,
                  delivery_levels_updated_at: stamp,
                },
              },
            );
          } else {
            // D-05: the parent approved the global v2 band; it is no longer held.
            learnerAlignmentPatch = {
              ...withoutKey(alignment, isPlacementV2Consent ? "delivery_level_v2_pending_consent" : null),
              delivery_level: immediateTarget,
              delivery_level_source: applySource,
              ...(isPlacementV2Consent ? { delivery_policy_version: "delivery-policy/2" } : {}),
              delivery_level_recommendation_id: recommendation.id,
              delivery_level_updated_at: stamp,
            };
            brainEffects.push(
              {
                kind: "merge",
                field: "functioningLevelProfile",
                patch: {
                  deliveryLevel: immediateTarget,
                  ...(structuredSupports.length > 0
                    ? { structuredGenerationSupports: structuredSupports }
                    : {}),
                },
              },
              {
                kind: "merge",
                field: "curriculumAlignment",
                patch: {
                  delivery_level: immediateTarget,
                  delivery_level_source: applySource,
                  ...(isPlacementV2Consent
                    ? { delivery_policy_version: "delivery-policy/2", delivery_level_v2_pending_consent: false }
                    : {}),
                  delivery_level_recommendation_id: recommendation.id,
                  delivery_level_updated_at: stamp,
                },
              },
            );
          }
          governed.academicPlacementPatch = { subjectKey, instructionalLevel: immediateTarget };
          details.deliveryLevel = immediateTarget;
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
          // mastery, and even an approved adjustment is bounded. The DELTA
          // goes to the owner; the new level is computed there, in the
          // scale the stored leaf uses (never here from a stale read).
          const clamped = Math.max(
            -MASTERY_NUDGE_MAX_ABS_DELTA,
            Math.min(MASTERY_NUDGE_MAX_ABS_DELTA, delta),
          );
          brainEffects.push({ kind: "mastery_nudge", subjectKey, delta: clamped });
          details.subjectKey = subjectKey;
          details.delta = clamped;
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
          brainEffects.push({
            kind: "list_add",
            field: "functioningLevelProfile",
            path: "preferredSurfaces",
            token: surface,
          });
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
          brainEffects.push({
            kind: "merge",
            field: "functioningLevelProfile",
            patch: { tutorStrategy: strategy },
          });
          details.tutorStrategy = merged;
          break;
        }
        case "self_regulation_support_add": {
          // D-F: concrete supports in the synthesizer's regulation vocabulary
          // (a legacy placeholder "on" resolves to the default), written to
          // the governing revision's synthesisProfile.regulationSupports —
          // the list @aivo/pedagogy's instructional context reads — and the
          // same supports to the brain as one list_add each.
          const supports = resolveRegulationSupports(proposed);
          if (!supports) return { ok: false, reason: "regulation_support_missing" };
          governed.regulationSupportsAdd = supports;
          for (const support of supports) {
            brainEffects.push({
              kind: "list_add",
              field: "functioningLevelProfile",
              path: "regulationSupports",
              token: support,
            });
          }
          details.supports = supports;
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
          brainEffects.push({ kind: "merge", field: "sensoryProfile", patch: settings });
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
          brainEffects.push({
            kind: "merge",
            field: "functioningLevelProfile",
            patch: { languageSupports: supports },
          });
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
        case "class_objective_update":
        case "curriculum_setup_needed":
          return { ok: false, reason: "informational_recommendation_has_no_apply_effect" };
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
        governed.academicPlacementPatch !== undefined ||
        governed.regulationSupportsAdd !== undefined;
      if (governed.academicPlacementPatch && learnerAlignmentPatch) {
        details.pendingPlacement = {
          academic: governed.academicPlacementPatch,
          projection: placementProjectionDelta(asObject(learner.curriculumAlignment) ?? {}, learnerAlignmentPatch,
            governed.academicPlacementPatch.subjectKey),
        };
      } else if (isGovernedChange) {
        profileVersionCreated = await writeGovernedRevision(tx, learner, governingProfile, recommendation, actor, governed);
        rowsTouched.push("learner_adaptive_profiles");
      }

      const hasBrainEffect = brainEffects.length > 0;
      if (hasBrainEffect) {
        if (!brain) return { ok: false, reason: "brain_state_missing" };
        // CC-08: brain-svc OWNS brain_states. The human-approved effect is a
        // typed command in THIS transaction (outbox) carrying DELTAS;
        // brain-svc adjudicates it (closed effect vocabulary, bounded
        // mastery nudge applied in the row's scale, idempotent on the
        // recommendation id, monotonic state_seq) and folds it onto the row
        // it locks — so nothing this transaction read can overwrite a
        // concurrent effect. No expectedStateSeq pin: deltas make the pin
        // unnecessary, and learning folds may legitimately move state_seq
        // between proposal and approval.
        const brainCommand = await enqueueOwnerCommand(tx, {
          target: OWNER_COMMAND_TARGETS.brainStateCommands,
          commandType: "brain.recommendation_effect.apply",
          tenantId: recommendation.tenantId,
          learnerId: recommendation.learnerId,
          sourceService: SOURCE_SERVICE,
          sourceEventId: recommendation.id,
          observedAt: new Date(),
          payload: {
            recommendationId: recommendation.id,
            recommendationType: recommendation.type,
            brainStateId: brain.id,
            effects: brainEffects,
            decidedBy: actor.actorId,
            decidedRole: actor.actorRole,
          },
          idempotencyKey: `brain-cmd:recommendation-effect:${recommendation.id}`,
          correlationId: actor.correlationId,
        });
        if (brainCommand.id) outboxEventIds.push(brainCommand.id);
        rowsTouched.push("brain_state_commands");
        details.brainCommandKey = brainCommand.idempotencyKey;
        // Not green yet: the owner has not adjudicated. The drain worker
        // flips this to applied/refused (brain-command-delivery.ts).
        details.brainEffect = {
          status: "pending",
          commandKey: brainCommand.idempotencyKey,
          effects: brainEffects,
        };
      }

      // Observed-state checkpoint for mastery adjustments.
      if (
        recommendation.type === "mastery_adjustment" &&
        brainEffects.some((e) => e.kind === "mastery_nudge")
      ) {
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
          brainEffects,
          learnerAlignmentPatch,
          profileVersionCreated: profileVersionCreated ?? null,
          observedStateVersion: observedStateVersion ?? null,
        },
      });
      rowsTouched.push("profile_recommendation_snapshots");

      // Profile revisions are already persisted; the recommendation effect
      // itself is not applied until the brain owner confirms the command.
      if (profileVersionCreated !== undefined) {
        const eventId = await publishProfileRevision(tx, recommendation, profileVersionCreated, actor.correlationId);
        if (eventId) outboxEventIds.push(eventId);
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
      if (hasBrainEffect) {
        await tx.update(profileRecommendationsV2)
          .set({ appliedReceipt: receipt, updatedAt: new Date() })
          .where(and(
            eq(profileRecommendationsV2.id, recommendation.id),
            eq(profileRecommendationsV2.status, "APPLYING"),
          ));
      } else {
        await publishAppliedRecommendationEvents(tx, recommendation, receipt, actor.correlationId);
      }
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
    if (err instanceof ProtectedAccommodationRemovalError) {
      log.warn(
        {
          event: "recommendation.accommodation_removal_refused",
          learnerId: recommendation.learnerId,
          recommendationId: recommendation.id,
          // The refusal's code and kind only: the accommodation's name next
          // to a learner id would put that learner's accommodation in the log.
          refusalCode: err.refusal.code,
          protectedSource: err.refusal.protectedEntry.source,
          protectedRequired: err.refusal.protectedEntry.required,
        },
        "[apply-persistence] refused to remove a protected accommodation",
      );
      return { ok: false, reason: err.code, refusal: err.refusal };
    }
    const reason = err instanceof Error ? err.message : String(err);
    log.warn(
      {
        event: "recommendation.persist_failed",
        learnerId: recommendation.learnerId,
        recommendationId: recommendation.id,
        type: recommendation.type,
        err,
      },
      "[apply-persistence] durable write failed",
    );
    return { ok: false, reason };
  }
}
