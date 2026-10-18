/**
 * Main Brain monitoring orchestrator (ADR 0011 §4, Phase 5).
 *
 * Two entry points, both durable:
 *   - `evaluateLearner` — event-driven, invoked after evidence is committed
 *     (the /candidates route awaits it; delivery to that route is
 *     outbox-retried by producers, so evaluation inherits the retry).
 *   - `registerMainBrainMonitor` — fleet-safe scheduled reconciliation
 *     (@aivo/scheduling advisory lock + run ledger) that sweeps learners
 *     with recent or stale evidence, so missed events, prolonged plateaus,
 *     baseline age, and unprocessed learners are still detected.
 *
 * The orchestrator:
 *   1. builds per-skill evidence windows from learner_skill_mastery +
 *      adaptive_mastery_evidence (distinct sessions, support split,
 *      barrier counts);
 *   2. classifies each window with the versioned deterministic rules;
 *   3. upserts canonical findings (open-state dedup; auto-resolution when
 *      evidence recovers);
 *   4. checkpoints the learner's observed state;
 *   5. feeds actionable findings into the SAME recommendation pipeline as
 *      every other signal source (source "monitor" / "regression_check"),
 *      including dedup + care-team notification.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  adaptiveMasteryEvidence,
  learnerSkillMastery,
  learners,
  mainBrainFindings,
  learnerObservedStateCheckpoints,
} from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
  type SafeCronHandle,
} from "@aivo/scheduling";
import {
  MONITOR_MODEL_VERSION,
  MONITOR_POLICY_VERSION,
  buildExplanation,
  classifySkill,
  severityFor,
  thresholdsFor,
  type MonitorClassification,
  type SkillWindow,
} from "./monitor-rules.js";
import { generateRecommendations } from "./recommendation-generator.js";
import {
  buildRebaselineCandidate,
  dedupeAgainstPending,
} from "./progression-candidates.js";
import { notifyCareTeamOfPending } from "./recommendation-notifier.js";
import { monitorAgentMode, runMonitorAgent } from "./monitor-agent.js";
import { buildSubjectRollups, loadCurriculumStandardTargets } from "./subject-rollups.js";
import type { LearnerSignal } from "./recommendation-evidence-builder.js";
import type { RecommendationStore } from "./recommendation-store.js";
import { SupportCaseService } from "./support-cases/service.js";
import { DrizzleSupportCaseStore } from "./support-cases/store.js";
import { makeDbAccessProbe } from "./support-cases/sweep.js";

/**
 * F5 — ACTIONABLE findings also raise a support-case signal (in-process,
 * same db). Repeated findings for the same (learner, category, subject,
 * skill) MERGE into the open case; a notification fans out only on case
 * creation and escalation, never per attempt.
 */
const SUPPORT_CASE_CATEGORY: Partial<Record<MonitorClassification, "access_failure" | "instructional_plateau" | "repeated_uncertainty">> = {
  access_barrier: "access_failure",
  plateau: "instructional_plateau",
  prerequisite_gap: "instructional_plateau",
  sustained_regression: "repeated_uncertainty",
};

async function raiseSupportCaseSignal(
  db: Database,
  log: LoggerLike,
  input: {
    tenantId: string;
    schoolId: string | null;
    learnerId: string;
    findingType: MonitorClassification;
    findingId: string;
    subjectKey: string;
    skillId: string;
    now: Date;
  },
): Promise<void> {
  const category = SUPPORT_CASE_CATEGORY[input.findingType];
  if (!category) return;
  try {
    const service = new SupportCaseService({
      store: new DrizzleSupportCaseStore(db),
      hasAccess: makeDbAccessProbe(db),
    });
    const result = await service.ingestSignal(
      {
        tenantId: input.tenantId,
        schoolId: input.schoolId,
        learnerId: input.learnerId,
        category,
        subjectKey: input.subjectKey,
        skillId: input.skillId,
        evidence: { findingIds: [input.findingId] },
        urgency:
          input.findingType === "sustained_regression" || input.findingType === "access_barrier"
            ? "elevated"
            : "routine",
        source: "recommendation-svc",
      },
      input.now,
    );
    log.info(
      {
        event: "support_case.signal",
        learnerId: input.learnerId,
        caseId: result.case.id,
        created: result.created,
        signalCount: result.case.signalCount,
        findingType: input.findingType,
      },
      "[main-brain-monitor] support case signal recorded",
    );
  } catch (err) {
    // The finding + recommendation stand; the case signal is retried by the
    // next evaluation of this learner (open-dedup makes that idempotent).
    log.warn(
      { err: err instanceof Error ? err.message : String(err), learnerId: input.learnerId },
      "[main-brain-monitor] support case signal failed",
    );
  }
}

const EVIDENCE_WINDOW_DAYS = 45;

interface LoggerLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
  error?: (obj: object, msg?: string) => void;
}

export interface MonitorFindingResult {
  learnerId: string;
  created: number;
  resolved: number;
  recommendationsCreated: number;
  checkpointVersion?: number;
}

/** Build per-skill windows for one learner from the canonical stores. */
async function buildSkillWindows(
  db: Database,
  learnerId: string,
  now: Date,
): Promise<SkillWindow[]> {
  const since = new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000);
  const skillRows = await db
    .select()
    .from(learnerSkillMastery)
    .where(eq(learnerSkillMastery.learnerId, learnerId));
  const evidenceRows = await db
    .select({
      skillId: adaptiveMasteryEvidence.skillId,
      subjectKey: adaptiveMasteryEvidence.subjectKey,
      sessionId: adaptiveMasteryEvidence.lessonSessionId,
      outcome: adaptiveMasteryEvidence.outcome,
      supportLevel: adaptiveMasteryEvidence.supportLevel,
      createdAt: adaptiveMasteryEvidence.createdAt,
    })
    .from(adaptiveMasteryEvidence)
    .where(
      and(
        eq(adaptiveMasteryEvidence.learnerId, learnerId),
        gte(adaptiveMasteryEvidence.createdAt, since),
      ),
    );

  const bySkill = new Map<
    string,
    {
      sessions: Set<string>;
      barriers: number;
      gaps: number;
      lastAt: Date | null;
      subjectKey: string | null;
    }
  >();
  for (const row of evidenceRows) {
    const entry = bySkill.get(row.skillId) ?? {
      sessions: new Set<string>(),
      barriers: 0,
      gaps: 0,
      lastAt: null,
      subjectKey: null,
    };
    entry.sessions.add(row.sessionId);
    if (row.outcome === "access_barrier") entry.barriers += 1;
    if (row.outcome === "prerequisite_gap") entry.gaps += 1;
    if (!entry.lastAt || row.createdAt > entry.lastAt) entry.lastAt = row.createdAt;
    entry.subjectKey = entry.subjectKey ?? row.subjectKey;
    bySkill.set(row.skillId, entry);
  }

  return skillRows.map((row) => {
    const ev = bySkill.get(row.skillId);
    return {
      skillId: row.skillId,
      subjectKey: row.subject,
      p: row.pMastery,
      nObs: row.nObs,
      independentObs: row.independentObs ?? 0,
      supportedObs: row.supportedObs ?? 0,
      accessBarrierCount: Math.max(row.accessBarrierCount ?? 0, ev?.barriers ?? 0),
      recentP: Array.isArray(row.recentP) ? (row.recentP as number[]) : [],
      trend: row.lastTrend,
      distinctSessions: ev?.sessions.size ?? 0,
      uncertainty: row.uncertainty ?? null,
      lastEvidenceAt: ev?.lastAt ?? row.updatedAt,
      prerequisiteGapSignal: (ev?.gaps ?? 0) >= 2 && row.pMastery < 0.5,
    } satisfies SkillWindow;
  });
}

/** Finding types that auto-resolve when the classification moves on. */
const RESOLVABLE: ReadonlySet<MonitorClassification> = new Set([
  "sustained_regression",
  "plateau",
  "access_barrier",
  "prerequisite_gap",
  "stale_evidence",
  "volatile",
]);

/** Finding types that propose action through the recommendation pipeline. */
const ACTIONABLE: ReadonlySet<MonitorClassification> = new Set([
  "sustained_regression",
  "access_barrier",
  "plateau",
  "prerequisite_gap",
]);

function dedupKeyForFinding(
  type: MonitorClassification,
  subjectKey: string,
  skillId?: string | null,
): string {
  return skillId ? `${type}:${subjectKey}:${skillId}` : `${type}:${subjectKey}`;
}

/**
 * Evaluate one learner: classify, upsert/resolve findings, checkpoint the
 * observed state, and derive recommendations. Idempotent: re-running with
 * the same evidence changes nothing (open-state dedup on findings AND
 * recommendations).
 */
export async function evaluateLearner(
  db: Database,
  store: RecommendationStore,
  log: LoggerLike,
  learnerId: string,
  now: Date = new Date(),
): Promise<MonitorFindingResult> {
  const result: MonitorFindingResult = {
    learnerId,
    created: 0,
    resolved: 0,
    recommendationsCreated: 0,
  };
  const [learner] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      schoolId: learners.schoolId,
      districtId: learners.districtId,
      gradeLevel: learners.gradeLevel,
      curriculumAlignment: learners.curriculumAlignment,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return result;

  const windows = await buildSkillWindows(db, learnerId, now);
  if (windows.length === 0) return result;

  const openFindings = await db
    .select()
    .from(mainBrainFindings)
    .where(and(eq(mainBrainFindings.learnerId, learnerId), eq(mainBrainFindings.status, "open")));
  const openByKey = new Map(openFindings.map((f) => [f.dedupKey, f]));

  const monitorSignals: LearnerSignal[] = [];
  const classifications = new Map<string, MonitorClassification>();

  for (const window of windows) {
    const t = thresholdsFor(window.subjectKey, learner.gradeLevel);
    const cls = classifySkill(window, t, now);
    classifications.set(window.skillId, cls.type);
    const key = dedupKeyForFinding(cls.type, window.subjectKey, window.skillId);

    // Auto-resolve stale open findings for this skill whose type no longer
    // matches (e.g. regression recovered, barrier removed).
    for (const [openKey, open] of openByKey) {
      if (open.skillId === window.skillId && openKey !== key && RESOLVABLE.has(open.findingType as MonitorClassification)) {
        await db
          .update(mainBrainFindings)
          .set({
            status: "resolved",
            resolvedAt: now,
            resolvedReason: `classification_changed:${cls.type}`,
            updatedAt: now,
          })
          .where(eq(mainBrainFindings.id, open.id));
        openByKey.delete(openKey);
        result.resolved += 1;
      }
    }

    // Only durable, reportable states become findings (progress milestones
    // included; transient "progressing" is reported in aggregates, not as a
    // finding row).
    const findingWorthy =
      RESOLVABLE.has(cls.type) ||
      cls.type === "mastered_independent" ||
      cls.type === "rebaseline_due";
    if (!findingWorthy) continue;
    if (openByKey.has(key)) continue; // already open — dedup

    const explanation = buildExplanation({
      type: cls.type,
      subjectKey: window.subjectKey,
      skillId: window.skillId,
      detail: cls.detail,
      confidence: cls.confidence,
      windowDays: EVIDENCE_WINDOW_DAYS,
      independentObs: window.independentObs,
      supportedObs: window.supportedObs,
      accessBarrierCount: window.accessBarrierCount,
    });
    const [inserted] = await db
      .insert(mainBrainFindings)
      .values({
        id: randomUUID(),
        tenantId: learner.tenantId,
        schoolId: learner.schoolId ?? null,
        districtId: learner.districtId ?? null,
        learnerId,
        subjectKey: window.subjectKey,
        skillId: window.skillId,
        findingType: cls.type,
        severity: severityFor(cls.type),
        confidence: cls.confidence,
        evidenceSufficiency:
          window.nObs >= 8 ? "strong" : window.nObs >= 5 ? "adequate" : "minimal",
        currentState: {
          p: window.p,
          trend: window.trend,
          independentObs: window.independentObs,
          supportedObs: window.supportedObs,
        },
        priorState: { recentP: window.recentP },
        trend: {
          series: window.recentP,
          trend: window.trend,
          distinctSessions: window.distinctSessions,
        },
        evidenceIds: [],
        contributingFactors: [],
        explanation,
        proposedAction: ACTIONABLE.has(cls.type) ? "review_recommendation" : null,
        requiredAudience: ["parent", "teacher"],
        iepRelevant: false,
        modelVersion: MONITOR_MODEL_VERSION,
        policyVersion: MONITOR_POLICY_VERSION,
        dedupKey: key,
        windowStart: new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000),
        windowEnd: now,
      })
      .onConflictDoNothing()
      .returning({ id: mainBrainFindings.id });
    if (!inserted) continue;
    result.created += 1;

    // Actionable findings feed the recommendation pipeline as monitor
    // signals — the SAME validated path all other evidence uses — and
    // raise the F5 support-case signal (one open case per learner/key).
    if (ACTIONABLE.has(cls.type)) {
      await raiseSupportCaseSignal(db, log, {
        tenantId: learner.tenantId,
        schoolId: learner.schoolId ?? null,
        learnerId,
        findingType: cls.type,
        findingId: inserted.id,
        subjectKey: window.subjectKey,
        skillId: window.skillId,
        now,
      });
      monitorSignals.push({
        source: cls.type === "sustained_regression" ? "regression_check" : "monitor",
        metric: cls.type === "sustained_regression" ? "mastery_signal" : `monitor_${cls.type}`,
        value:
          cls.type === "sustained_regression"
            ? -Math.abs((cls.detail.rel as number) ?? 0.2)
            : cls.confidence,
        summary: explanation.teacher ?? `${cls.type} for ${window.subjectKey}`,
        occurredAt: now.toISOString(),
        metadata: {
          findingId: inserted.id,
          subjectKey: window.subjectKey,
          skillId: window.skillId,
          drop: cls.detail.drop,
          previousMastery: window.recentP.length > 0 ? Math.max(...window.recentP) : null,
          currentMastery: window.p,
          nObs: window.nObs,
          trend: window.trend,
          confidence: cls.confidence,
        },
      });
    }
  }

  // Observed-state checkpoint (only when something was observed). The
  // rollup carries the FULL documented SubjectRollup shape (GL-A6-4):
  // counters from classifications, mean uncertainty + evidence age from
  // the windows, and standards-weighted fields against the learner's
  // assigned PUBLISHED curriculum version — null (with a null version
  // pin) when no such frame exists, never fabricated.
  let targetsBySubject: Awaited<ReturnType<typeof loadCurriculumStandardTargets>>;
  try {
    targetsBySubject = await loadCurriculumStandardTargets(
      db,
      { id: learnerId, schoolId: learner.schoolId, districtId: learner.districtId },
      now,
    );
  } catch (err) {
    // No frame ⇒ honest nulls. Logged so a broken curriculum read is
    // visible instead of quietly degrading every checkpoint.
    log.warn({ learnerId, err: String(err) }, "curriculum_targets_load_failed");
    targetsBySubject = new Map();
  }
  const subjectRollups = buildSubjectRollups({
    windows,
    classifications,
    targetsBySubject,
    now,
  });
  const [latestCp] = await db
    .select({ version: learnerObservedStateCheckpoints.version })
    .from(learnerObservedStateCheckpoints)
    .where(eq(learnerObservedStateCheckpoints.learnerId, learnerId))
    .orderBy(desc(learnerObservedStateCheckpoints.version))
    .limit(1);
  const cpVersion = (latestCp?.version ?? 0) + 1;
  await db.insert(learnerObservedStateCheckpoints).values({
    tenantId: learner.tenantId,
    learnerId,
    version: cpVersion,
    subjectRollups,
    skillStates: Object.fromEntries(
      windows.map((w) => [
        w.skillId,
        {
          p: w.p,
          n: w.nObs,
          independent: w.independentObs,
          supported: w.supportedObs,
          trend: w.trend,
          barrier: w.accessBarrierCount,
          uncertainty: w.uncertainty ?? null,
        },
      ]),
    ),
    evidenceWindow: {
      from: new Date(now.getTime() - EVIDENCE_WINDOW_DAYS * 86_400_000).toISOString(),
      to: now.toISOString(),
    },
    modelVersion: MONITOR_MODEL_VERSION,
    trigger: "monitor",
  });
  result.checkpointVersion = cpVersion;

  // Bounded agent synthesis (Phase 6): flag- and scorecard-gated, shadow
  // by default, NEVER authoritative — validated proposals attach as
  // annotations on the finding's explanation; an unavailable or invalid
  // agent changes nothing (the deterministic result above stands).
  if (monitorAgentMode() !== "off" && result.created > 0) {
    try {
      const currentFindings = await db
        .select()
        .from(mainBrainFindings)
        .where(
          and(eq(mainBrainFindings.learnerId, learnerId), eq(mainBrainFindings.status, "open")),
        );
      const priorRecs = await store.listByLearner(learnerId);
      const agentResult = await runMonitorAgent(db, log, {
        learnerId,
        tenantId: learner.tenantId,
        governedProfile: null,
        observedSkillStates: Object.fromEntries(
          windows.map((w) => [
            w.skillId,
            { p: w.p, n: w.nObs, trend: w.trend, barrier: w.accessBarrierCount },
          ]),
        ),
        accessPlan: null,
        activeRelationships: [],
        openFindings: currentFindings.map((f) => ({
          id: f.id,
          findingType: f.findingType,
          subjectKey: f.subjectKey,
          skillId: f.skillId,
          confidence: f.confidence,
        })),
        previousRecommendations: priorRecs
          .slice(0, 20)
          .map((r) => ({ id: r.id, type: r.type, status: r.status })),
        observations: [],
        allowedEvidenceIds: currentFindings.map((f) => f.id),
      });
      if (agentResult.mode === "active") {
        for (const proposal of agentResult.proposals) {
          const target = currentFindings.find(
            (f) =>
              f.subjectKey === proposal.subjectKey &&
              (proposal.skillId == null || f.skillId === proposal.skillId),
          );
          if (!target) continue;
          await db
            .update(mainBrainFindings)
            .set({
              explanation: {
                ...(target.explanation as Record<string, unknown>),
                agentAnnotation: {
                  findingType: proposal.findingType,
                  explanation: proposal.explanation,
                  conflicts: proposal.conflicts,
                  possibleContributingFactors: proposal.possibleContributingFactors,
                  proposedAction: proposal.proposedAction,
                  modelVersion: proposal.modelVersion,
                  promptVersion: proposal.promptVersion,
                },
              },
              promptVersion: proposal.promptVersion,
              updatedAt: now,
            })
            .where(eq(mainBrainFindings.id, target.id));
        }
      }
    } catch (err) {
      log.warn(
        { err: err instanceof Error ? err.message : String(err), learnerId },
        "[main-brain-monitor] agent synthesis failed (deterministic result stands)",
      );
    }
  }

  // Derive recommendations from actionable monitor signals + rebaseline
  // policy, deduped against open rows exactly like the /candidates route.
  if (monitorSignals.length > 0) {
    const alignment =
      learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
        ? (learner.curriculumAlignment as Record<string, unknown>)
        : {};
    const input = {
      learnerId,
      signals: monitorSignals,
      currentProfile: {
        gradeBand: typeof alignment.grade_band === "string" ? alignment.grade_band : undefined,
        deliveryLevel:
          typeof alignment.delivery_level === "string" ? alignment.delivery_level : undefined,
      },
    };
    const rebaseline = buildRebaselineCandidate(input, now);
    const candidates = [
      ...generateRecommendations(input),
      ...(rebaseline ? [rebaseline] : []),
    ].map((rec) => ({
      ...rec,
      tenantId: learner.tenantId,
      baseObservedStateVersion: cpVersion,
      modelVersion: MONITOR_MODEL_VERSION,
      policyVersion: MONITOR_POLICY_VERSION,
      findingId:
        (monitorSignals.find(
          (s) => (s.metadata as { subjectKey?: string })?.subjectKey,
        )?.metadata as { findingId?: string })?.findingId ?? null,
    }));
    const existing = await store.listByLearner(learnerId);
    const fresh = dedupeAgainstPending(candidates, existing, now);
    for (const rec of fresh) {
      try {
        const created = await store.create(rec);
        result.recommendationsCreated += 1;
        await notifyCareTeamOfPending(db, log, {
          learnerId,
          recommendations: [created],
        });
      } catch (err) {
        log.warn(
          { err: err instanceof Error ? err.message : String(err), learnerId },
          "[main-brain-monitor] recommendation persistence failed",
        );
      }
    }
  }
  return result;
}

/** Learners due for reconciliation: recent evidence first, then stalest. */
async function learnersDueForSweep(db: Database, limit: number): Promise<string[]> {
  const rows = await db
    .select({ learnerId: learnerSkillMastery.learnerId })
    .from(learnerSkillMastery)
    .groupBy(learnerSkillMastery.learnerId)
    .orderBy(desc(sql`MAX(${learnerSkillMastery.updatedAt})`))
    .limit(limit);
  return rows.map((r) => r.learnerId);
}

export interface MonitorRegistration {
  (): void;
}

/**
 * Register the scheduled reconciliation sweep (fleet-safe: advisory lock +
 * run ledger). Returns a stop function.
 */
export function registerMainBrainMonitor(opts: {
  db: Database;
  store: RecommendationStore;
  logger: {
    info: (obj: object | string, msg?: string | object) => void;
    warn: (obj: object | string, msg?: string | object) => void;
    error: (obj: object | string | unknown, msg?: string | object) => void;
  };
  periodMs?: number;
  batchSize?: number;
}): MonitorRegistration {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = opts.db as any;
  const lock = createDrizzleAdvisoryLock(dbAny);
  const ledger = createDrizzleLedger(dbAny);
  const batchSize = opts.batchSize ?? 200;
  const log = {
    info: (o: object, m?: string) => opts.logger.info(o, m),
    warn: (o: object, m?: string) => opts.logger.warn(o, m),
  };
  const handles: SafeCronHandle[] = [];
  handles.push(
    startSafeCron({
      jobName: "main-brain-monitor-sweep",
      periodMs: opts.periodMs ?? 60 * 60 * 1000, // hourly reconciliation
      tickIntervalMs: 5 * 60 * 1000,
      lock,
      ledger,
      log: opts.logger as never,
      run: async () => {
        const learnerIds = await learnersDueForSweep(opts.db, batchSize);
        let ok = 0;
        let failed = 0;
        for (const learnerId of learnerIds) {
          try {
            await evaluateLearner(opts.db, opts.store, log, learnerId);
            ok += 1;
          } catch (err) {
            failed += 1;
            opts.logger.error(
              { err: err instanceof Error ? err.message : String(err), learnerId },
              "[main-brain-monitor] sweep evaluation failed",
            );
          }
        }
        return { status: failed === 0 ? "ok" : "partial", sent: ok, failed };
      },
    }),
  );
  return () => {
    for (const handle of handles) handle.stop();
  };
}
