/**
 * Completion reconciler (F05): back-fills the learning effects a COMPLETED
 * lesson-shell session is supposed to leave behind but may be missing —
 * rows written by the pre-atomic completion path when a swallowed failure
 * lost them behind the COMPLETED flag, and any future gap the same shape.
 *
 * Scope is strictly the rows THIS service owns (CC-08 write-authority):
 *   - adaptive_event_outbox rows under the completion path's deterministic
 *     idempotency keys (`mastery-signals:<sessionId>`,
 *     `mastery-observations:<sessionId>:<learnerId>`,
 *     `brain-cmd:mastery-fold:<sessionId>:<subjectKey>`,
 *     `brain-cmd:scaffold:<sessionId>`), and
 *   - the lesson_session_summaries row adult dashboards read.
 * Owner tables (brain/mastery state) are never touched: the re-enqueued
 * commands travel to their owners exactly like first-time ones, and
 * scripts/reconcile-mastery-authority.mjs stays the read-only auditor.
 *
 * Every write is idempotent by construction (outbox enqueues conflict on
 * uq_adaptive_outbox_idem; the summary insert is onConflictDoNothing), so
 * re-running over an already-healthy window changes nothing. Derivations
 * re-run the same pure folds the completion route uses over the durable
 * session evidence; a fold proposal recomputed later is only this
 * service's proposal — the owner recomputes and adjudicates regardless.
 *
 * Scheduled from index.ts with the startSafeCron pattern of
 * "learning-outbox-drain"; `completionBacklog` powers the read-only
 * /internal/completion-backlog visibility endpoint.
 */
import { taskObservationFields } from "./task-support/runtime.js";
import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  brainStates,
  learnerProfiles,
  learners,
  lessonSessions,
  lessonSessionSummaries,
} from "@aivo/db";
import { buildSessionSummary, getTutorShell, splitIndependentEvidence, type LessonShellState } from "@aivo/lesson-shell";
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  familySubjectKey,
  foldSubjectMastery,
  projectionSubjectKeys,
  proposeSessionMasteryToBrainState,
} from "./completion-rollup.js";
import {
  masteryFoldCommandKey,
  scaffoldCommandKey,
  enqueueScaffoldEvidenceCommand,
} from "./brain-command-emitter.js";
import {
  emitMasterySignals,
  emitMasteryObservations,
  masteryModelEnabled,
  profileRecommendationsV2Enabled,
  type MasteryMovement,
} from "./mastery-signal-emitter.js";
import { applyScaffoldEvidence, type ScaffoldLevels, type SessionSkillEvidence } from "./scaffold-fading.js";
import { resolveGraphEvidenceKeying } from "./graph-evidence.js";

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
  error: (obj: object, msg?: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export interface CompletionReconcileOptions {
  /** How far back to scan COMPLETED sessions. Default 48h. */
  windowHours?: number;
  /** Max sessions per run (oldest gaps first on the next run). Default 200. */
  limit?: number;
  now?: Date;
}

export interface CompletionGap {
  sessionId: string;
  learnerId: string;
  missingSummary: boolean;
  missingKeys: string[];
}

export interface CompletionBacklog {
  windowHours: number;
  scanned: number;
  sessionsWithGaps: number;
  missingSummaries: number;
  missingOutboxRows: number;
}

export interface CompletionReconcileStats {
  scanned: number;
  sessionsWithGaps: number;
  enqueuedSignals: number;
  enqueuedObservations: number;
  enqueuedFolds: number;
  enqueuedScaffolds: number;
  summariesInserted: number;
  failed: number;
}

interface ShellSessionRow {
  id: string;
  tenantId: string;
  learnerId: string;
  subject: string;
  tutorSku: string;
  completedAt: Date | null;
  sessionData: unknown;
  contentSource: string | null;
  generationMode: string | null;
  fallbackReason: string | null;
}

interface ShellData {
  lesson: { title: string; skillCode: string; nextUp?: unknown; homeworkTie?: unknown; steps: unknown[] };
  state: LessonShellState;
  renderProfile: unknown;
  adaptation?: { masteryBySkill?: Record<string, number>; difficultyBand?: string };
  tutorSlug: string;
  mode: "lesson" | "homework";
  templateId?: string;
  /** BX01 graph annotation persisted at prepare (absent on pre-BX01 sessions). */
  graphSkillIds?: string[] | null;
  evidenceRole?: "graph" | "practice_only" | null;
  settlementSuppressedReason?: string | null;
}

function shellOf(row: { sessionData: unknown }): ShellData | null {
  const data = row.sessionData as { lessonShell?: ShellData } | null;
  return data?.lessonShell ?? null;
}

/**
 * The graded outcome slice the completion path derives every effect from —
 * the SAME independent-evidence rule the completion route applies (C03):
 * `graded` for the observation stream (each row carries `supported`),
 * `independent` (graded minus guided practice) for the mastery fold, the
 * recommendation movements and the scaffold evidence, `correct` counting
 * independent correct outcomes only.
 */
function gradedOf(state: LessonShellState) {
  const { graded, independent, correct, guided } = splitIndependentEvidence(state.outcomes);
  return { graded, independent, correct, guided };
}

/**
 * The evidence facts that decide WHICH durable effects a completion leaves
 * behind — derived identically by the completion route, this reconciler and
 * the completion receipt, so the three can never disagree about what
 * "complete" means for one session (B11).
 */
export interface CompletionEvidenceCounts {
  /** Graded outcomes (correct / incorrect / support), guided included. */
  graded: number;
  /** Graded minus guided practice — the only evidence a mastery claim may use. */
  independent: number;
  /** A practice_only template (homework frame) emits no graph-skill evidence. */
  practiceOnly: boolean;
}

/** Derive the evidence counts from a stored shell exactly as the route does. */
export function completionEvidenceCounts(shell: {
  state: LessonShellState;
  lesson: { skillCode: string; steps: unknown[] };
  templateId?: string;
  graphSkillIds?: string[] | null;
  evidenceRole?: "graph" | "practice_only" | null;
  settlementSuppressedReason?: string | null;
}): CompletionEvidenceCounts {
  if (shell.settlementSuppressedReason) {
    return { graded: 0, independent: 0, practiceOnly: true };
  }
  const { graded, independent } = splitIndependentEvidence(shell.state.outcomes);
  const keying = resolveGraphEvidenceKeying({
    lesson: shell.lesson as never,
    templateId: shell.templateId ?? "",
    graphSkillIds: shell.graphSkillIds ?? null,
    evidenceRole: shell.evidenceRole ?? null,
  });
  return { graded: graded.length, independent: independent.length, practiceOnly: keying.practiceOnly };
}

/**
 * Expected outbox keys for one completed shell session, honoring the same
 * env gates AND the same evidence gates the completion-path emitters honor:
 *   - mastery-signals   only with INDEPENDENT evidence on a graph-keyed
 *                        session (a reflection-only, all-guided or
 *                        practice_only completion moves no level);
 *   - mastery-observations only with GRADED steps on a graph-keyed session
 *                        (guided steps ride as `supported`, never as the
 *                        subject-movement proxy a zero-step batch degraded
 *                        to before B11);
 *   - brain fold + scaffold commands only with independent evidence.
 */
export function expectedOutboxKeys(
  row: { id: string; learnerId: string; subject: string },
  evidence: CompletionEvidenceCounts,
): string[] {
  const keys: string[] = [];
  if (profileRecommendationsV2Enabled() && !evidence.practiceOnly && evidence.independent > 0) keys.push(`mastery-signals:${row.id}`);
  if (masteryModelEnabled() && !evidence.practiceOnly && evidence.graded > 0) keys.push(`mastery-observations:${row.id}:${row.learnerId}`);
  if (evidence.independent > 0) {
    keys.push(masteryFoldCommandKey(row.id, projectionSubjectKeys(row.subject).projectionKey));
    keys.push(scaffoldCommandKey(row.id));
  }
  return keys;
}

async function scanGaps(
  db: DbLike,
  opts: Required<Pick<CompletionReconcileOptions, "windowHours" | "limit">> & { now: Date },
): Promise<{ scanned: number; gaps: Array<{ row: ShellSessionRow; shell: ShellData; missingSummary: boolean; missingKeys: string[] }> }> {
  const cutoff = new Date(opts.now.getTime() - opts.windowHours * 60 * 60 * 1000);
  const rows = (await db
    .select({
      id: lessonSessions.id,
      tenantId: lessonSessions.tenantId,
      learnerId: lessonSessions.learnerId,
      subject: lessonSessions.subject,
      tutorSku: lessonSessions.tutorSku,
      completedAt: lessonSessions.completedAt,
      sessionData: lessonSessions.sessionData,
      contentSource: lessonSessions.contentSource,
      generationMode: lessonSessions.generationMode,
      fallbackReason: lessonSessions.fallbackReason,
    })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.status, "COMPLETED"),
        gte(lessonSessions.completedAt, cutoff),
        sql`(${lessonSessions.sessionData} -> 'lessonShell') is not null`,
      ),
    )
    .orderBy(desc(lessonSessions.completedAt))
    .limit(opts.limit)) as ShellSessionRow[];

  if (rows.length === 0) return { scanned: 0, gaps: [] };

  const ids = rows.map((r) => r.id);
  const summaryRows = (await db
    .select({ lessonSessionId: lessonSessionSummaries.lessonSessionId })
    .from(lessonSessionSummaries)
    .where(inArray(lessonSessionSummaries.lessonSessionId, ids))) as Array<{ lessonSessionId: string }>;
  const haveSummary = new Set(summaryRows.map((r) => r.lessonSessionId));

  const expectedBySession = new Map<string, string[]>();
  const allKeys: string[] = [];
  const shells = new Map<string, ShellData>();
  for (const row of rows) {
    const shell = shellOf(row);
    if (!shell?.state?.outcomes) continue;
    shells.set(row.id, shell);
    const keys = expectedOutboxKeys(row, completionEvidenceCounts(shell));
    expectedBySession.set(row.id, keys);
    allKeys.push(...keys);
  }

  const haveKeys = new Set<string>();
  if (allKeys.length > 0) {
    const outboxRows = (await db
      .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
      .from(adaptiveEventOutbox)
      .where(inArray(adaptiveEventOutbox.idempotencyKey, allKeys))) as Array<{ idempotencyKey: string }>;
    for (const r of outboxRows) haveKeys.add(r.idempotencyKey);
  }

  const gaps: Array<{ row: ShellSessionRow; shell: ShellData; missingSummary: boolean; missingKeys: string[] }> = [];
  for (const row of rows) {
    const shell = shells.get(row.id);
    if (!shell) continue;
    const missingKeys = (expectedBySession.get(row.id) ?? []).filter((k) => !haveKeys.has(k));
    const missingSummary = !haveSummary.has(row.id);
    if (missingKeys.length > 0 || missingSummary) {
      gaps.push({ row, shell, missingSummary, missingKeys });
    }
  }
  return { scanned: rows.length, gaps };
}

/** Read-only visibility for /internal/completion-backlog. */
export async function completionBacklog(
  db: DbLike,
  opts: CompletionReconcileOptions = {},
): Promise<CompletionBacklog> {
  const windowHours = opts.windowHours ?? 48;
  const { scanned, gaps } = await scanGaps(db, {
    windowHours,
    limit: opts.limit ?? 200,
    now: opts.now ?? new Date(),
  });
  return {
    windowHours,
    scanned,
    sessionsWithGaps: gaps.length,
    missingSummaries: gaps.filter((g) => g.missingSummary).length,
    missingOutboxRows: gaps.reduce((acc, g) => acc + g.missingKeys.length, 0),
  };
}

/**
 * One reconcile pass: find COMPLETED shell sessions in the window missing
 * expected outbox rows or their summary, re-run the pure derivations over
 * the durable session evidence and re-enqueue / re-insert ONLY what is
 * missing. Safe to run concurrently with live completions — every write
 * conflicts away against the same idempotency keys.
 */
export async function reconcileCompletedSessionsOnce(
  db: DbLike,
  log: LogLike,
  opts: CompletionReconcileOptions = {},
): Promise<CompletionReconcileStats> {
  const now = opts.now ?? new Date();
  const stats: CompletionReconcileStats = {
    scanned: 0,
    sessionsWithGaps: 0,
    enqueuedSignals: 0,
    enqueuedObservations: 0,
    enqueuedFolds: 0,
    enqueuedScaffolds: 0,
    summariesInserted: 0,
    failed: 0,
  };
  const { scanned, gaps } = await scanGaps(db, {
    windowHours: opts.windowHours ?? 48,
    limit: opts.limit ?? 200,
    now,
  });
  stats.scanned = scanned;
  stats.sessionsWithGaps = gaps.length;

  for (const gap of gaps) {
    try {
      const applied = await backfillSession(db, log, gap);
      stats.enqueuedSignals += applied.signals;
      stats.enqueuedObservations += applied.observations;
      stats.enqueuedFolds += applied.folds;
      stats.enqueuedScaffolds += applied.scaffolds;
      stats.summariesInserted += applied.summaries;
    } catch (err) {
      stats.failed += 1;
      log.error(
        { event: "completion_reconcile.session_failed", sessionId: gap.row.id, err },
        "completion back-fill failed for one session (retried next run)",
      );
    }
  }

  log.info(
    { event: "completion_reconcile.run", ...stats },
    "completion reconciler pass finished",
  );
  return stats;
}

async function backfillSession(
  db: DbLike,
  log: LogLike,
  gap: { row: ShellSessionRow; shell: ShellData; missingSummary: boolean; missingKeys: string[] },
): Promise<{ signals: number; observations: number; folds: number; scaffolds: number; summaries: number }> {
  const { row, shell } = gap;
  const state = shell.state;
  const { graded, independent, correct } = gradedOf(state);
  const familyKey = familySubjectKey(row.subject);
  const subjectKey = canonicalSubjectKey(row.subject) ?? undefined;
  const completedAt = row.completedAt ?? new Date();
  const missing = new Set(gap.missingKeys);
  const applied = { signals: 0, observations: 0, folds: 0, scaffolds: 0, summaries: 0 };

  // Same fallback fold the completion route applies when the owner's
  // projection is unavailable: durable INDEPENDENT evidence only, never
  // invented, never a guided pass (C03). B11: with NO independent evidence
  // the subject stays where it started — a reflection-only or all-guided
  // completion is not a half-right one.
  const masteryUpdates: Record<string, number> = {
    // Percent in, percent out (same scale as the owner's subjectAfter).
    [familyKey]: independent.length ? foldSubjectMastery(state.masteryStart, correct / independent.length) : state.masteryStart,
  };
  const movements: MasteryMovement[] = Object.entries(masteryUpdates).map(([skill, after]) => ({
    skillId: skill,
    subjectId: row.subject,
    before: state.masteryStart / 100,
    after: (after as number) / 100,
  }));

  // BX01/B11: the SAME graph-skill keying the completion route applies, so
  // a back-filled observation or scaffold row carries the evidence identity
  // the sequencer and the model read — never a display code the route would
  // not have written.
  const keying = resolveGraphEvidenceKeying({
    lesson: shell.lesson as never,
    templateId: shell.templateId ?? "",
    graphSkillIds: shell.graphSkillIds ?? null,
    evidenceRole: shell.evidenceRole ?? null,
  });
  const savedMastery = (shell.adaptation?.masteryBySkill ?? {}) as Record<string, number>;
  const perSkill = new Map<string, { correct: number; n: number; guided: number }>();
  for (const o of graded) {
    const key = keying.keyOf(o);
    const cur = perSkill.get(key) ?? { correct: 0, n: 0, guided: 0 };
    if (o.practice === "guided") {
      cur.guided += 1; // scaffolded work: counted, never credited
    } else {
      cur.n += 1;
      if (o.result === "correct") cur.correct += 1;
    }
    perSkill.set(key, cur);
  }

  if (missing.has(`mastery-signals:${row.id}`)) {
    const signalMovements: MasteryMovement[] = [...perSkill.entries()].filter(([, s]) => s.n > 0).map(([skill, s]) => {
      // One scale (0-1) on both sides; foldSubjectMastery works in percent.
      const beforePct = savedMastery[skill] ?? state.masteryStart;
      return {
        skillId: skill,
        subjectId: row.subject,
        subjectKey,
        before: beforePct / 100,
        after: foldSubjectMastery(beforePct, s.correct / s.n) / 100,
      };
    });
    const sessionSkills = new Set(perSkill.keys());
    const pastSessions = (await db
      .select({ masteryAfter: lessonSessions.masteryAfter })
      .from(lessonSessions)
      .where(
        and(
          eq(lessonSessions.learnerId, row.learnerId),
          eq(lessonSessions.tutorSku, row.tutorSku),
          eq(lessonSessions.status, "COMPLETED"),
          ne(lessonSessions.id, row.id),
        ),
      )
      .orderBy(desc(lessonSessions.completedAt))
      .limit(25)) as Array<{ masteryAfter: unknown }>;
    const bestBySkill = new Map<string, number>();
    for (const p of pastSessions) {
      for (const [skill, score] of Object.entries((p.masteryAfter ?? {}) as Record<string, number>)) {
        if (typeof score === "number") bestBySkill.set(skill, Math.max(bestBySkill.get(skill) ?? 0, score));
      }
    }
    const snapshots = [...bestBySkill.entries()]
      .filter(([skill, score]) => !sessionSkills.has(skill) && score / 100 >= 0.65)
      .map(([skillId, score]) => ({ skillId, score: Math.min(1, score / 100) }));

    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, row.learnerId));
    const [profileRow] = await db
      .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
      .from(learnerProfiles)
      .where(eq(learnerProfiles.learnerId, row.learnerId));
    const alignment = (learnerRow?.curriculumAlignment ?? {}) as Record<string, unknown>;
    await emitMasterySignals({
      db,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      sessionId: row.id,
      movements:
        signalMovements.length > 0 ? signalMovements : movements.map((m) => ({ ...m, subjectKey })),
      snapshots,
      currentProfile: {
        gradeBand:
          typeof alignment.grade_band === "string"
            ? alignment.grade_band
            : (learnerRow?.gradeLevel ?? undefined),
        deliveryLevel:
          typeof alignment.delivery_level === "string" ? alignment.delivery_level : undefined,
        deliveryLevels:
          alignment.delivery_levels && typeof alignment.delivery_levels === "object"
            ? (alignment.delivery_levels as Record<string, string>)
            : undefined,
        ...(profileRow?.baselineCompletedAt
          ? { baselineCompletedAt: new Date(profileRow.baselineCompletedAt as unknown as string | Date).toISOString() }
          : {}),
      },
    });
    applied.signals += 1;
  }

  if (missing.has(`mastery-observations:${row.id}:${row.learnerId}`)) {
    await emitMasteryObservations({
      db,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      sessionId: row.id,
      movements: movements.map((m) => ({ ...m, subjectKey })),
      subject: subjectKey ?? row.subject,
      steps: graded.map((o) => ({
        stepId: o.stepId,
        skillId: keying.keyOf(o),
        correct: o.result === "correct",
        // C03: guided practice (the explainer narrated this step's answer)
        // is emitted as supported, never as fresh independent mastery.
        supported: o.result === "support" || o.practice === "guided",
        // task-support@v1: same demand-aware fields as the completion route.
        ...taskObservationFields(o),
      })),
    });
    applied.observations += 1;
  }

  if (independent.length > 0 && missing.has(masteryFoldCommandKey(row.id, projectionSubjectKeys(row.subject).projectionKey))) {
    const fold = await proposeSessionMasteryToBrainState(db, log, {
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      sessionId: row.id,
      subject: row.subject,
      topic: shell.lesson.title,
      correctness: { correct, attempted: independent.length, ratio: correct / independent.length, source: "lesson_shell" },
      observedAt: completedAt,
    });
    if (fold?.command.enqueued) applied.folds += 1;
  }

  if (independent.length > 0 && missing.has(scaffoldCommandKey(row.id))) {
    const [brainNow] = await db
      .select({ id: brainStates.id, scaffoldLevels: brainStates.scaffoldLevels })
      .from(brainStates)
      .where(eq(brainStates.learnerId, row.learnerId))
      .orderBy(desc(brainStates.version))
      .limit(1);
    if (brainNow) {
      const scaffoldEvidence: SessionSkillEvidence[] = [...perSkill.entries()].map(([skillCode, s]) => ({
        skillCode,
        attempted: s.n,
        correct: s.correct,
        supports: independent.filter(
          (o) => keying.keyOf(o) === skillCode && o.result === "support",
        ).length,
        guided: s.guided,
      }));
      const { next } = applyScaffoldEvidence(
        (brainNow.scaffoldLevels ?? {}) as ScaffoldLevels,
        scaffoldEvidence,
        { difficultyBand: (shell.adaptation?.difficultyBand as string) ?? "on_grade", now: completedAt },
      );
      const receipt = await enqueueScaffoldEvidenceCommand(db, {
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        sessionId: row.id,
        difficultyBand: (shell.adaptation?.difficultyBand as string) ?? "on_grade",
        evidence: scaffoldEvidence,
        proposedNext: next,
        observedAt: completedAt,
      });
      if (receipt.enqueued) applied.scaffolds += 1;
    }
  }

  if (gap.missingSummary) {
    const shellDef = getTutorShell(shell.mode === "homework" ? "homework" : (shell.tutorSlug as never));
    if (shellDef) {
      const identityShell =
        shell.mode === "homework"
          ? { ...shellDef, name: getTutorShell(shell.tutorSlug as never)?.name ?? shellDef.name, slug: shell.tutorSlug }
          : shellDef;
      const [learnerRow] = await db
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, row.learnerId));
      // Same one-payload summary the route persists. The best-effort
      // enrichments (agent provenance, explainer rollup) are optional
      // fields whose absence renders as nothing — honest, never invented.
      const summary = buildSessionSummary({
        learnerId: row.learnerId,
        learnerName: learnerRow?.name ?? "Learner",
        shell: identityShell as never,
        lesson: shell.lesson as never,
        state,
        renderProfile: shell.renderProfile as never,
        now: completedAt,
        completed: true,
        templateId: shell.templateId,
      });
      const inserted = (await db
        .insert(lessonSessionSummaries)
        .values({
          lessonSessionId: row.id,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          tutorSlug: shell.tutorSlug,
          subject: row.subject,
          skillCode: shell.lesson.skillCode,
          completed: true,
          summary: {
            ...summary,
            ...(row.contentSource ? { contentSource: row.contentSource } : {}),
            ...(row.generationMode ? { generationMode: row.generationMode } : {}),
            ...(row.fallbackReason ? { fallbackReason: row.fallbackReason } : {}),
          },
        })
        .onConflictDoNothing()
        .returning({ id: lessonSessionSummaries.id })) as Array<{ id: string }>;
      if (inserted.length > 0) applied.summaries += 1;
    }
  }

  log.info(
    {
      event: "completion_reconcile.backfilled",
      sessionId: row.id,
      learnerId: row.learnerId,
      ...applied,
    },
    "completion effects back-filled for a COMPLETED session",
  );
  return applied;
}
