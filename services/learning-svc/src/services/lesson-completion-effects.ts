/**
 * Completion effects shared by the Lesson Shell and Lesson Studio
 * completions (CC4: audit findings L1, I1 and S5).
 *
 * Before CC4 a Studio completion recorded adaptive_mastery_evidence, XP on the
 * session row and usage, and nothing else: no brain fold, no mastery signal for
 * recommendation-svc, no mastery-model observation, no lesson-completed event
 * and no adult summary row. A Shell completion wrote all of them. Both now go
 * through this module:
 *   - `deriveRecommendationSignalContext`: the snapshot peers, the governed
 *     ramp profile and the grade and delivery bands every mastery signal
 *     carries. Moved here unchanged from the Shell completion route.
 *   - `rewardBandsFor`: the delivery and grade bands the lesson-completed
 *     event carries for the on-grade XP rule. Moved here unchanged.
 *   - `studioCompletionRecord` and `applyStudioCompletionEffects`: the Studio
 *     side. They call the same emitters the Shell completion calls, in the
 *     caller's transaction, under the same evidence gates (a fold, a signal
 *     and observations only with scored evidence on a skill-graph skill).
 * The completion reconciler back-fills a Studio gap through the same function.
 *
 * Transfer trials are not emitted for Studio: they score a cross-domain
 * bridge planned at Shell prepare, and a Studio session has no such plan.
 */
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { adaptiveMasteryEvidence, learnerProfiles, learners, lessonSessions, lessonSessionSummaries } from "@aivo/db";
import { getTutorShell, sessionSummarySchema } from "@aivo/lesson-shell";
import { deriveCompletionId } from "@aivo/tutor-surface-protocol";
import { alignmentWithGovernedPlacements } from "./adaptive-lesson-planner.js";
import { foldSubjectMastery, proposeSessionMasteryToBrainState } from "./completion-rollup.js";
import { graphSkillRefsFor } from "./serving-subject-graphs.js";
import { lookupGoverningProfile } from "./governing-profile-lookup.js";
import {
  buildRampCurrentProfile,
  emitLessonCompletedEvent,
  emitMasteryObservations,
  emitMasterySignals,
  profileRecommendationsV2Enabled,
  type LessonCompletedEventPayload,
  type MasteryMovement,
  type MasterySnapshot,
} from "./mastery-signal-emitter.js";
import { deriveSkillEvidenceState, snapshotScoresFrom, type SkillEvidenceState } from "./skill-evidence-state.js";
import { graphsForSubject } from "./skill-sequencer.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

interface LearnerFacts {
  gradeLevel?: string | null;
  curriculumAlignment?: unknown;
}

function evidenceKey(sessionId: string, skillId: string): string {
  return `${sessionId}:${skillId}`;
}

async function recommendationEvidenceConfidence(
  db: DbLike,
  scope: { tenantId: string; learnerId: string; subjectKey?: string },
  sessionIds: string[],
): Promise<Map<string, number | undefined>> {
  const confidence = new Map<string, number | undefined>();
  if (!scope.subjectKey || sessionIds.length === 0) return confidence;

  const table = adaptiveMasteryEvidence;
  const rows = await db.select({
    sessionId: table.lessonSessionId, skillId: table.skillId, confidence: table.confidence,
    attempted: table.attempted, correct: table.correct, hintsUsed: table.hintsUsed,
    supportLevel: table.supportLevel, outcome: table.outcome,
  }).from(table).where(and(
    eq(table.tenantId, scope.tenantId), eq(table.learnerId, scope.learnerId),
    eq(table.subjectKey, scope.subjectKey), inArray(table.lessonSessionId, sessionIds),
  )).orderBy(desc(table.createdAt), desc(table.id));

  for (const row of rows) {
    const key = evidenceKey(row.sessionId, row.skillId);
    if (confidence.has(key)) continue;
    // The newest evidence wins, including a supported or otherwise
    // ineligible result. Scaffolding above rung 1 and hints do not qualify.
    const independent = row.supportLevel <= 1 && row.hintsUsed === 0 && row.attempted > 0 && row.correct > 0 &&
      (row.outcome === "mastered_independent" || row.outcome === "emerging" || row.outcome === "prerequisite_gap");
    confidence.set(key, independent ? row.confidence : undefined);
  }
  return confidence;
}

/** Enqueue the lesson's signals after its scored evidence is durable in the same transaction. */
export async function emitCompletionMasterySignals(
  input: Parameters<typeof emitMasterySignals>[0] & { sessionId: string },
): Promise<void> {
  if (!profileRecommendationsV2Enabled() || input.movements.length === 0) return;
  const confidence = await recommendationEvidenceConfidence(input.db, {
    tenantId: input.tenantId, learnerId: input.learnerId, subjectKey: input.movements[0]?.subjectKey,
  }, [input.sessionId]);
  const recommendationMovements = input.movements.map((movement) => ({
    ...movement, confidence: confidence.get(evidenceKey(input.sessionId, movement.skillId)),
  }));
  await emitMasterySignals({
    ...input,
    movements: recommendationMovements.map((movement) => ({
      ...movement,
      ...(movement.skillRefs?.length ? {} : { skillRefs: graphSkillRefsFor(movement.subjectId, movement.skillId) }),
    })),
    recommendationMovements,
  });
}

/* --------------------------- Shared derivation ---------------------------- */

export interface RecommendationSignalContext {
  /** Per-skill evidence from this learner's earlier COMPLETED sessions with the same tutor. */
  pastEvidence: Map<string, SkillEvidenceState>;
  snapshots: MasterySnapshot[];
  currentProfile: ReturnType<typeof buildRampCurrentProfile>;
  /** The learner's delivery band for this subject (per-subject placement, else the global band). */
  subjectDeliveryBand: string | undefined;
  /** Grade band of every skill-graph skill of the tutor's subject. */
  graphBandById: Map<string, string>;
}

/**
 * The recommendation context of one completion. `signalMovements` is
 * annotated in place with `skillGradeBand` and `deliveryBand`, as the Shell
 * completion route always did. `excludeSessionId` keeps an already COMPLETED
 * session (a reconciler back-fill) out of its own peers.
 */
export async function deriveRecommendationSignalContext(
  db: DbLike,
  input: {
    tenantId: string;
    learnerId: string;
    tutorSku: string;
    tutorSlug: string | null | undefined;
    subjectKey: string | undefined;
    sessionSkills: ReadonlySet<string>;
    signalMovements: MasteryMovement[];
    learner: LearnerFacts | null | undefined;
    now: Date;
    excludeSessionId?: string;
  },
): Promise<RecommendationSignalContext> {
  // Snapshot peers from durable session evidence: the best masteryAfter
  // each PREVIOUSLY-taught skill reached (same source the sequencer
  // trusts). Three sessions on three skills → the third completion
  // carries 1 movement + 2 snapshots = the 3 distinct skills the upward
  // rule requires.
  // WS5 (R07): snapshots carry each skill's CURRENT evidence (the
  // canonical per-skill state's latest observation), never its
  // best-ever score — a credible regression lowers the snapshot.
  const pastSessions: Array<{ id: string; masteryAfter: unknown; completedAt: Date | null }> = await db
    .select({ id: lessonSessions.id, masteryAfter: lessonSessions.masteryAfter, completedAt: lessonSessions.completedAt })
    .from(lessonSessions)
    .where(and(
      eq(lessonSessions.tenantId, input.tenantId),
      eq(lessonSessions.learnerId, input.learnerId),
      eq(lessonSessions.tutorSku, input.tutorSku),
      eq(lessonSessions.status, "COMPLETED"),
      ...(input.excludeSessionId ? [ne(lessonSessions.id, input.excludeSessionId)] : []),
    ))
    .orderBy(desc(lessonSessions.completedAt), desc(lessonSessions.id))
    .limit(25);
  const pastEvidence = deriveSkillEvidenceState(
    pastSessions as Array<{ masteryAfter: unknown; completedAt: Date | string | null }>,
    { now: input.now },
  );
  // Only REAL graph nodes ride as snapshot signals: a practice_only
  // homework frame's display key ("Guided homework support") and an
  // open-topic `open:<slug>` key are durable masteryAfter evidence, but
  // neither is a skill — lifting them here let a homework label count
  // toward the upward delivery rule's distinct-skill floor (launch
  // red-team review, confirmed P2).
  const snapshotSubject = input.tutorSlug
    ? getTutorShell(input.tutorSlug as never)?.subject ?? null
    : null;
  const subjectGraphsList = snapshotSubject ? graphsForSubject(snapshotSubject) : [];
  const subjectGraphIds = new Set(
    subjectGraphsList.flatMap((g) => g.skills.map((sk) => sk.id)),
  );
  const subjectGraphBandById = new Map<string, string>(
    subjectGraphsList.flatMap((g) => g.skills.map((sk) => [sk.id, sk.gradeBand] as const)),
  );
  for (const sm of input.signalMovements) {
    const band = subjectGraphBandById.get(sm.skillId);
    if (band) sm.skillGradeBand = band;
  }
  const peers = [...snapshotScoresFrom(pastEvidence).entries()]
    .filter(
      ([skill, score]) =>
        subjectGraphIds.has(skill) && !input.sessionSkills.has(skill) && score / 100 >= 0.65,
    )
    .map(([skillId, score]) => {
      const latestAt = pastEvidence.get(skillId)?.latestAt;
      const scoreSession = pastSessions.find(({ completedAt, masteryAfter }) => {
        const observed = (masteryAfter as Record<string, unknown> | null)?.[skillId];
        return completedAt?.toISOString() === latestAt && typeof observed === "number" && Number.isFinite(observed);
      });
      return { skillId, score, sessionId: scoreSession?.id };
    });
  const peerConfidence = await recommendationEvidenceConfidence(db, input,
    [...new Set(peers.flatMap(({ sessionId }) => sessionId ? [sessionId] : []))],
  );
  const snapshots = peers.map(({ skillId, score, sessionId }) => ({
      skillId,
      score: Math.min(1, score / 100),
      ...(sessionId ? { confidence: peerConfidence.get(evidenceKey(sessionId, skillId)) } : {}),
      ...(subjectGraphBandById.has(skillId)
        ? { skillGradeBand: subjectGraphBandById.get(skillId) }
        : {}),
  }));

  const rawAlignmentNow = (input.learner?.curriculumAlignment ?? {}) as Record<string, unknown>;
  // WS1.5: Read the SAME governed placement overlay the planner uses
  // (alignmentWithGovernedPlacements), never raw learners.curriculum_alignment alone.
  const rampProfileLookup = await lookupGoverningProfile(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
  });
  const rampGovernedPlacements =
    rampProfileLookup.status === "approved"
      ? ((rampProfileLookup.revision.academicPlacements ?? null) as Parameters<
          typeof alignmentWithGovernedPlacements
        >[1])
      : null;
  const [profileNow] = await db
    .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, input.learnerId));
  const baselineCompletedAt = profileNow?.baselineCompletedAt
    ? new Date(profileNow.baselineCompletedAt as unknown as string | Date).toISOString()
    : undefined;
  const rampCurrentProfile = buildRampCurrentProfile({
    rawAlignment: rawAlignmentNow,
    academicPlacements: rampGovernedPlacements,
    learnerGradeLevel: input.learner?.gradeLevel ?? null,
    baselineCompletedAt,
  });
  const currentSubjectDeliveryBand =
    (input.subjectKey ? rampCurrentProfile.deliveryLevels?.[input.subjectKey] : undefined) ??
    rampCurrentProfile.deliveryLevel;
  if (currentSubjectDeliveryBand) {
    for (const sm of input.signalMovements) {
      sm.deliveryBand = currentSubjectDeliveryBand;
    }
  }
  return {
    pastEvidence,
    snapshots,
    currentProfile: rampCurrentProfile,
    subjectDeliveryBand: currentSubjectDeliveryBand,
    graphBandById: subjectGraphBandById,
  };
}

/**
 * BX04: the delivery and grade bands the lesson-completed event carries, from
 * the learner's raw alignment (engagement-svc's on-grade rule compares them).
 */
export function rewardBandsFor(
  learner: LearnerFacts | null | undefined,
  subjectKey: string | undefined,
): { deliveryBand: string | null; gradeBand: string | null } {
  const alignmentForRewards = (learner?.curriculumAlignment ?? {}) as Record<string, unknown>;
  const rewardDeliveryBand =
    (subjectKey &&
      alignmentForRewards.delivery_levels &&
      typeof alignmentForRewards.delivery_levels === "object" &&
      typeof (alignmentForRewards.delivery_levels as Record<string, unknown>)[subjectKey] === "string"
        ? ((alignmentForRewards.delivery_levels as Record<string, unknown>)[subjectKey] as string)
        : null) ??
    (typeof alignmentForRewards.delivery_level === "string" ? alignmentForRewards.delivery_level : null);
  const rewardGradeBand =
    (typeof alignmentForRewards.grade_band === "string" ? alignmentForRewards.grade_band : null) ??
    (learner?.gradeLevel ?? null);
  return { deliveryBand: rewardDeliveryBand, gradeBand: rewardGradeBand };
}

/* ------------------------------- Studio side ------------------------------ */

/** One Studio step whose current work has a verdict from a real scorer. */
export interface StudioScoredStep {
  occurrenceId: string;
  /** Receipt status: independent | supported | submitted (criteria not met). */
  status: string;
  counts: boolean;
  hintUsed: boolean;
}

/**
 * What a Studio completion established, persisted in
 * `session_data.studio.completion` so the reconciler re-applies a lost effect
 * with the same numbers. Percent scale, like `mastery_after`.
 */
export interface StudioCompletionRecord {
  version: 1;
  /** The key `mastery_after` uses: the graph skill, else the objective id. */
  skillId: string;
  /** Set only when the objective names a skill of the tutor's subject graph. */
  graphSkillId: string | null;
  skillGradeBand: string | null;
  lessonTitle: string;
  scored: number;
  counted: number;
  supported: number;
  hinted: number;
  /** Steps with a checked attempt (every step of a completed journey has one). */
  attempted: number;
  scoredSteps: StudioScoredStep[];
  movement: { beforePct: number; afterPct: number };
  /** No earlier durable evidence on the graph skill. */
  firstTimeSkill: boolean;
}

/** Neutral start when the learner has no evidence on the skill (the Shell's masteryStart default). */
const NEUTRAL_START_PCT = 50;

/**
 * Independent correct = counted and not supported. A supported step is an
 * attempt that needed help: attempted, never correct (the Shell's `support`
 * result). The fold and the movement use independentCorrect / scored.
 */
export function studioIndependentCorrect(record: Pick<StudioCompletionRecord, "counted" | "supported">): number {
  return Math.max(0, record.counted - record.supported);
}

/** The completion record, from the scored steps and the learner's earlier evidence. */
export function studioCompletionRecord(input: {
  skillId: string;
  graphSkillId: string | null;
  lessonTitle: string;
  attempted: number;
  scoredSteps: StudioScoredStep[];
  context: Pick<RecommendationSignalContext, "pastEvidence" | "graphBandById">;
}): StudioCompletionRecord {
  const graphSkillId = input.graphSkillId && input.context.graphBandById.has(input.graphSkillId) ? input.graphSkillId : null;
  const scored = input.scoredSteps.length;
  const counted = input.scoredSteps.filter((s) => s.counts).length;
  const supported = input.scoredSteps.filter((s) => s.counts && s.status === "supported").length;
  const hinted = input.scoredSteps.filter((s) => s.hintUsed).length;
  const prior = input.context.pastEvidence.get(input.skillId)?.latestScore;
  const beforePct = typeof prior === "number" ? prior : NEUTRAL_START_PCT;
  const afterPct = scored > 0 ? foldSubjectMastery(beforePct, studioIndependentCorrect({ counted, supported }) / scored) : beforePct;
  return {
    version: 1,
    skillId: input.skillId,
    graphSkillId,
    skillGradeBand: graphSkillId ? input.context.graphBandById.get(graphSkillId) ?? null : null,
    lessonTitle: input.lessonTitle.slice(0, 200),
    scored,
    counted,
    supported,
    hinted,
    attempted: input.attempted,
    scoredSteps: input.scoredSteps,
    movement: { beforePct, afterPct },
    firstTimeSkill: graphSkillId !== null && !input.context.pastEvidence.has(graphSkillId),
  };
}

/**
 * The governed outcome a Studio completion can honestly claim. Studio has no
 * objective-level mastery criterion, so it never claims `mastered`: scored
 * independent work is `progress`, supported-only work `supported_practice`,
 * and a sequence with nothing scored `participation_only`.
 */
export function studioEvidenceOutcome(record: Pick<StudioCompletionRecord, "scored" | "counted" | "supported">): {
  evidenceOutcome: NonNullable<LessonCompletedEventPayload["evidenceOutcome"]>;
  masteryStatus: NonNullable<LessonCompletedEventPayload["masteryStatus"]>;
} {
  if (record.scored === 0) return { evidenceOutcome: "participation_only", masteryStatus: "practice-completed" };
  if (studioIndependentCorrect(record) === 0) return { evidenceOutcome: "supported_practice", masteryStatus: "practice-completed" };
  return { evidenceOutcome: "progress", masteryStatus: "practice-completed" };
}

export interface StudioCompletionSession {
  id: string;
  tenantId: string;
  learnerId: string;
  subject: string;
  tutorSku: string;
  tutorSlug: string;
  startedAt: Date | string | null;
  completedAt: Date;
  contentSource: string | null;
  generationMode: string | null;
  taskOccurrenceId: string | null;
  curriculumUnitId: string | null;
  curriculumProvenance: Record<string, unknown> | null;
}

export type StudioCompletionEffect = "fold" | "signals" | "observations" | "completed_event" | "summary";

/** The completion facts of a Studio `lesson_sessions` row. */
export function studioCompletionSessionOf(
  row: {
    id: string;
    tenantId: string;
    learnerId: string;
    subject: string;
    tutorSku: string;
    startedAt?: Date | string | null;
    completedAt?: Date | string | null;
    contentSource?: string | null;
    generationMode?: string | null;
    taskOccurrenceId?: string | null;
    curriculumUnitId?: string | null;
    curriculumProvenance?: unknown;
  },
  tutorSlug: string,
  completedAt: Date,
): StudioCompletionSession {
  const provenance = row.curriculumProvenance;
  return {
    id: row.id,
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    subject: row.subject,
    tutorSku: row.tutorSku,
    tutorSlug,
    startedAt: row.startedAt ?? null,
    completedAt,
    contentSource: row.contentSource ?? null,
    generationMode: row.generationMode ?? null,
    taskOccurrenceId: row.taskOccurrenceId ?? null,
    curriculumUnitId: row.curriculumUnitId ?? null,
    curriculumProvenance: provenance && typeof provenance === "object" && !Array.isArray(provenance) ? (provenance as Record<string, unknown>) : null,
  };
}

/** The learner facts the Studio effects read (name for the summary, alignment for bands and profile). */
export async function studioLearnerFacts(db: DbLike, learnerId: string): Promise<{ name: string | null; gradeLevel: string | null; curriculumAlignment: unknown } | null> {
  const [row] = await db
    .select({ name: learners.name, gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row ?? null;
}

/** The adult summary row of a Studio completion: the same one-payload SessionSummary Shell lessons write. */
export function buildStudioSessionSummary(input: {
  session: StudioCompletionSession;
  learnerName: string;
  record: StudioCompletionRecord;
}): Record<string, unknown> {
  const { session, record } = input;
  const started = session.startedAt ? new Date(session.startedAt as string | Date).getTime() : NaN;
  const mins = Number.isFinite(started) ? Math.max(0, Math.round((session.completedAt.getTime() - started) / 60000)) : 0;
  const independentCorrect = studioIndependentCorrect(record);
  const core = sessionSummarySchema.parse({
    learnerId: session.learnerId,
    learner: input.learnerName,
    tutorSlug: session.tutorSlug,
    tutorName: getTutorShell(session.tutorSlug as never)?.name ?? session.tutorSlug,
    subject: session.subject,
    lesson: record.lessonTitle,
    skillCode: record.skillId,
    completed: true,
    date: session.completedAt.toISOString(),
    mins,
    hintsUsed: record.hinted,
    // Studio has no break control; none were taken.
    breaks: 0,
    stars: record.counted,
    masteryFrom: Math.round(record.movement.beforePct),
    masteryTo: Math.round(record.movement.afterPct),
    confidence: {},
    flagsUsed: [],
    supportsActive: [],
    // Studio names no next lesson; the parent card renders nothing for "".
    nextUp: "",
    homeworkTie: null,
    scored: record.scored > 0,
    ...(record.scored > 0 ? { independent: { solo: independentCorrect, supported: record.supported } } : {}),
    attempted: record.attempted,
  });
  return {
    ...core,
    lessonSurface: "lesson_studio",
    ...(session.contentSource ? { contentSource: session.contentSource } : {}),
    ...(session.generationMode ? { generationMode: session.generationMode } : {}),
  };
}

/** The class objective the session's provenance binds it to, when the binding allows a class claim. */
function boundObjectiveId(provenance: Record<string, unknown> | null): string | null {
  const binding = (provenance?.objectiveBinding ?? null) as { state?: string; objectiveId?: string | null; classClaimAllowed?: boolean } | null;
  return binding?.state === "bound" && binding.classClaimAllowed === true && typeof binding.objectiveId === "string" ? binding.objectiveId : null;
}

/**
 * The learning effects of one Studio completion, in the caller's transaction:
 * brain fold, mastery signals, mastery observations, lesson-completed event
 * and adult summary row. Every write is idempotent (outbox keys, summary
 * onConflictDoNothing). `only` restricts a reconciler back-fill to the
 * effects found missing; the live completion applies all of them.
 */
export async function applyStudioCompletionEffects(
  tx: DbLike,
  log: LogLike,
  input: {
    session: StudioCompletionSession;
    learner: (LearnerFacts & { name?: string | null }) | null | undefined;
    record: StudioCompletionRecord;
    /** Snapshots and current profile; required for the signals effect. */
    context: Pick<RecommendationSignalContext, "snapshots" | "currentProfile" | "subjectDeliveryBand"> | null;
    subjectKey: string | undefined;
    only?: ReadonlySet<StudioCompletionEffect>;
  },
): Promise<Record<StudioCompletionEffect, boolean>> {
  const { session, record, subjectKey } = input;
  const wants = (effect: StudioCompletionEffect) => !input.only || input.only.has(effect);
  const applied: Record<StudioCompletionEffect, boolean> = { fold: false, signals: false, observations: false, completed_event: false, summary: false };
  const independentCorrect = studioIndependentCorrect(record);
  // Evidence gate: scored work on a skill-graph skill. Without a graph skill
  // there is no skill to move (the Shell's practice_only rule).
  const graphEvidence = record.graphSkillId !== null && record.scored > 0;
  const movement: MasteryMovement = {
    skillId: record.graphSkillId ?? record.skillId,
    subjectId: session.subject,
    subjectKey,
    ...(record.skillGradeBand ? { skillGradeBand: record.skillGradeBand } : {}),
    ...(input.context?.subjectDeliveryBand ? { deliveryBand: input.context.subjectDeliveryBand } : {}),
    before: record.movement.beforePct / 100,
    after: record.movement.afterPct / 100,
  };

  if (graphEvidence && wants("fold")) {
    const fold = await proposeSessionMasteryToBrainState(tx, log, {
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId: session.id,
      subject: session.subject,
      topic: record.lessonTitle,
      correctness: { correct: independentCorrect, attempted: record.scored, ratio: independentCorrect / record.scored, source: "server_verified" },
      observedAt: session.completedAt,
    });
    applied.fold = Boolean(fold?.command.enqueued);
  }

  if (graphEvidence && wants("signals") && input.context) {
    await emitCompletionMasterySignals({
      db: tx,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId: session.id,
      movements: [movement],
      snapshots: input.context.snapshots,
      currentProfile: input.context.currentProfile,
    });
    applied.signals = true;
  }

  if (graphEvidence && wants("observations")) {
    const res = await emitMasteryObservations({
      db: tx,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId: session.id,
      movements: [movement],
      subject: subjectKey ?? session.subject,
      steps: record.scoredSteps.map((s) => ({
        stepId: s.occurrenceId,
        skillId: record.graphSkillId!,
        correct: s.counts && s.status === "independent",
        supported: s.status === "supported",
      })),
    });
    applied.observations = res.enqueued;
  }

  if (wants("completed_event")) {
    const outcome = studioEvidenceOutcome(record);
    const bands = rewardBandsFor(input.learner, subjectKey);
    const solo = record.scoredSteps.filter((s) => s.counts && s.status === "independent" && !s.hintUsed).length;
    await emitLessonCompletedEvent({
      db: tx,
      payload: {
        completionId: deriveCompletionId(session.tenantId, session.learnerId, session.id),
        masteryStatus: outcome.masteryStatus,
        evidenceOutcome: outcome.evidenceOutcome,
        objectiveId: boundObjectiveId(session.curriculumProvenance),
        targetSkillIds: record.graphSkillId ? [record.graphSkillId] : [],
        taskOccurrenceId: session.taskOccurrenceId,
        sessionId: session.id,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        tutorSlug: session.tutorSlug,
        subjectKey: subjectKey ?? null,
        mode: "lesson",
        independentCorrect,
        supportedSteps: record.supported,
        graphSkillIds: record.graphSkillId ? [record.graphSkillId] : [],
        firstTimeSkill: record.firstTimeSkill,
        servedRole: null,
        deliveryBand: bands.deliveryBand,
        gradeBand: bands.gradeBand,
        stars: record.counted,
      },
      lms: {
        occurredAt: session.completedAt,
        unitId: session.curriculumUnitId,
        lmsAssignmentId: null,
        // Solo accuracy (independent, no hint) over the scored steps, as the
        // Shell passes for a skill without its own prior evidence.
        sessionSkillMastery: graphEvidence ? { [record.graphSkillId!]: solo / record.scored } : null,
      },
    });
    applied.completed_event = true;
  }

  if (wants("summary")) {
    const summary = buildStudioSessionSummary({ session, learnerName: input.learner?.name ?? "Learner", record });
    const inserted = (await tx
      .insert(lessonSessionSummaries)
      .values({
        lessonSessionId: session.id,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        tutorSlug: session.tutorSlug,
        subject: session.subject,
        skillCode: record.skillId,
        completed: true,
        summary,
      })
      .onConflictDoNothing()
      .returning({ id: lessonSessionSummaries.id })) as Array<{ id: string }>;
    applied.summary = inserted.length > 0;
  }

  log.info(
    { event: "lesson_studio.completion_effects", sessionId: session.id, learnerId: session.learnerId, graphEvidence, ...applied },
    "studio completion effects applied",
  );
  return applied;
}
