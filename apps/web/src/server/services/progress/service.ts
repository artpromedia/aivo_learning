/**
 * Progress monitoring, standards graph & decision trace (PROMPT 2).
 *
 * Assembles the LearnerProgress contract by running REAL CBM analytics over the probe store
 * (least-squares trend, aim-line, 4-point decision rule, goal projection — pedagogy.ts), joining
 * the standards graph alignment, and surfacing the latest UNIFIED decision trace written by the
 * brain engine (never a fabricated log). RBAC + parent-scope + audit on every read.
 *
 * recordProbe() is the live edge: a new probe publishes PROBE_RECORDED onto the event spine, which
 * the Living-IEP engine subscribes to — closing the progress → proposal loop end-to-end.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { type ExportArtifact, slug, stampDate } from "../../core/export";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { aimLineValue, fourPointRule, leastSquaresSlope, projectGoal } from "../../brain/pedagogy";
import type { LearnerProgress, ProgressMonitoring, DecisionTrace, DecisionTraceStep, TraceStageKind } from "@/lib/contracts/types";

/** Fixed CBM monitoring window (weeks) — the aim line spans baseline → goal across this period. */
const DEFAULT_MONITOR_WEEKS = 15;

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtProbeDate = (d: Date) => `${MON[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}`;
const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;

function fmtTraceTime(d: Date): string {
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return sameDay ? `Today · ${h}:${m} ${ampm}` : `${fmtProbeDate(d)} · ${h}:${m} ${ampm}`;
}

const RULE_LABEL: Record<string, string> = {
  raise_goal: "Raise goal", revise_instruction: "Revise instruction", continue: "Continue",
};

/** Compute the ProgressMonitoring block from a series' raw probes — all derived, nothing echoed. */
function buildMonitoring(series: s.CbmSeries, probes: s.CbmProbe[]): ProgressMonitoring {
  const ordered = [...probes].sort((a, b) => a.week - b.week);
  const scores = ordered.map((p) => p.score);
  const weeks = ordered.map((p) => `W${p.week}`);
  const window = Math.max(DEFAULT_MONITOR_WEEKS, scores.length);

  const slope = leastSquaresSlope(scores);
  const lastScore = scores[scores.length - 1] ?? series.baseline;
  const aimNow = aimLineValue(series.baseline, series.goal, window, scores.length);
  const rule = fourPointRule(scores, series.baseline, series.goal, window);
  const proj = projectGoal(scores, series.goal, window);

  return {
    trendSlope: `${signed(slope)}/wk`,
    trendNote: lastScore >= aimNow ? "Above aim line" : "Below aim line",
    probesCollected: scores.length,
    cadence: `${series.cadence} cadence`,
    decisionRule: RULE_LABEL[rule],
    decisionRuleNote: `${series.decisionRule} rule`,
    projection: proj.onPace ? "On pace" : "Below pace",
    projectionNote: proj.onPace ? `Projected ${proj.projected} by wk ${window}` : `Projected ${proj.projected} (goal ${series.goal})`,
    chartTitle: series.chartTitle || "CBM probe chart",
    scores, baseline: series.baseline, goal: series.goal, weeks,
    probes: [...ordered].reverse().map((p) => ({ id: p.id, date: fmtProbeDate(p.date), task: p.task, score: p.score })),
    method: {
      instrument: series.instrument, cadence: series.cadence, decisionRule: series.decisionRule,
      reliability: series.reliability, normSource: series.normSource,
    },
  };
}

/** Map a stored decision trace (the real brain output) into the contract's 4-step shape. */
function buildTrace(row: s.DecisionTraceRow | undefined): DecisionTrace {
  if (!row) return { time: "—", decision: "No adaptation decisions recorded yet.", steps: [] };
  const stage = (x: unknown, n: number): DecisionTraceStep => {
    const v = (x ?? {}) as { stage?: string; kind?: string; title?: string; detail?: string };
    return { id: `ts${n}`, stage: v.stage ?? "", kind: (v.kind ?? "signal") as TraceStageKind, title: v.title ?? "", detail: v.detail ?? "" };
  };
  return {
    time: fmtTraceTime(row.occurredAt),
    decision: row.decision,
    steps: [stage(row.signal, 1), stage(row.profile, 2), stage(row.rule, 3), stage(row.action, 4)],
  };
}

/** Default CBM instrument metadata for a runtime-created series (real defaults, not placeholders). */
const DEFAULT_SERIES = {
  cadence: "Weekly",
  decisionRule: "4-point",
  instrument: "CBM probe",
  reliability: "",
  normSource: "",
} as const;

/**
 * Find-or-create the learner's CBM monitoring series for a subject (F-08). New learners have no series
 * until one is created; without this, getLearnerProgress returns null forever and recordProbe throws
 * series_not_found. This is the single upsert point — called on baseline finalize and on first probe —
 * so a real, learner-specific series exists and progress surfaces. Idempotent per learner+subject.
 */
export async function ensureCbmSeries(
  db: Db,
  actor: Actor,
  learnerId: string,
  opts: { subject?: string; baseline?: number; goal?: number; goalId?: string; chartTitle?: string } = {},
): Promise<s.CbmSeries> {
  const subject = (opts.subject ?? "General").trim() || "General";
  // Match on learner+subject so repeat calls (baseline re-finalize, later probes) reuse the series.
  const [existing] = await db
    .select()
    .from(s.cbmSeries)
    .where(and(eq(s.cbmSeries.tenantId, actor.tenantId), eq(s.cbmSeries.learnerId, learnerId), eq(s.cbmSeries.subject, subject)))
    .limit(1);
  if (existing) {
    // Backfill baseline/goal if the series was created empty and we now have real values.
    if ((existing.goal === 0 && (opts.goal ?? 0) > 0) || (existing.baseline === 0 && (opts.baseline ?? 0) > 0)) {
      const [updated] = await db
        .update(s.cbmSeries)
        .set({
          baseline: opts.baseline ?? existing.baseline,
          goal: opts.goal ?? existing.goal,
          ...(opts.goalId ? { goalId: opts.goalId } : {}),
        })
        .where(eq(s.cbmSeries.id, existing.id))
        .returning();
      return updated;
    }
    return existing;
  }
  const [created] = await db
    .insert(s.cbmSeries)
    .values({
      tenantId: actor.tenantId,
      learnerId,
      goalId: opts.goalId ?? "",
      subject,
      instrument: DEFAULT_SERIES.instrument,
      cadence: DEFAULT_SERIES.cadence,
      decisionRule: DEFAULT_SERIES.decisionRule,
      reliability: DEFAULT_SERIES.reliability,
      normSource: DEFAULT_SERIES.normSource,
      baseline: opts.baseline ?? 0,
      goal: opts.goal ?? 0,
      chartTitle: opts.chartTitle ?? `${subject} CBM probe chart`,
    })
    .returning();
  return created;
}

export async function getLearnerProgress(db: Db, actor: Actor, learnerId: string): Promise<LearnerProgress | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  if (!learner) return null;

  // primary monitoring series for this learner (first/most-relevant)
  const seriesRows = await db.select().from(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, actor.tenantId), eq(s.cbmSeries.learnerId, learnerId)));
  if (seriesRows.length === 0) return null;
  const series = seriesRows[0];

  // Every progress read is a child-record access → audit (Phase E).
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_progress", resource: "progress", subjectId: learnerId });

  const probes = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, series.id)).orderBy(asc(s.cbmProbes.week));

  // standards alignment (graph join)
  const alignments = await db.select().from(s.standardAlignments).where(and(eq(s.standardAlignments.tenantId, actor.tenantId), eq(s.standardAlignments.learnerId, learnerId)));
  const stdRows = await db.select().from(s.standards).where(eq(s.standards.tenantId, actor.tenantId));
  const stdById = new Map(stdRows.map((x) => [x.id, x]));
  const standards = alignments
    .map((a) => { const std = stdById.get(a.standardId); return std ? { id: a.id, code: std.code, desc: std.description, lessons: a.lessons, pct: a.masteryPct, iep: a.iepLinked } : null; })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const frameworks = Array.from(new Set(stdRows.map((x) => x.framework)));

  // latest real decision trace
  const [trace] = await db.select().from(s.decisionTraces).where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.learnerId, learnerId))).orderBy(desc(s.decisionTraces.occurredAt)).limit(1);

  return {
    learnerId, learnerName: `${learner.firstName} ${learner.lastName}`,
    monitoring: buildMonitoring(series, probes),
    framework: series.normSource.includes("national") ? "CCSS" : (frameworks[0] ?? "CCSS"),
    grade: learner.grade, subject: series.subject,
    frameworks: frameworks.length > 0 ? frameworks.join(" · ") : "CCSS · TEKS · state SPED · WIDA",
    standards,
    trace: buildTrace(trace),
  };
}

/**
 * Record a CBM probe and publish PROBE_RECORDED — the live edge that drives the 4-point rule and,
 * via the event spine, the Living-IEP dynamic-update engine. Staff-only (progress:write).
 */
export async function recordProbe(db: Db, actor: Actor, learnerId: string, input: { seriesId?: string; subject?: string; score: number; task?: string }): Promise<{ week: number; score: number; seriesId: string }> {
  // Learner-scope check: probes drive the Living-IEP update engine, so a staff
  // token must actually be linked to THIS learner, not just share the tenant.
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  // Resolve the target series. A brand-new learner has none, so recordProbe self-heals by creating one
  // (F-08) — either the caller passes a `subject` to open the right series, or we default. This keeps
  // the live edge working from a learner's very first probe instead of throwing series_not_found.
  let series: s.CbmSeries | undefined;
  if (input.seriesId) {
    [series] = await db.select().from(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, actor.tenantId), eq(s.cbmSeries.id, input.seriesId)));
  }
  if (!series) series = await ensureCbmSeries(db, actor, learnerId, { subject: input.subject });
  const existing = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, series.id));
  const week = existing.length + 1;
  await db.insert(s.cbmProbes).values({ tenantId: actor.tenantId, seriesId: series.id, week, score: input.score, task: input.task ?? "CBM probe" });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "record_probe", resource: `progress/${series.id}`, subjectId: learnerId });
  await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: actor.tenantId, subjectId: learnerId, source: "progress", payload: { learnerId, seriesId: series.id, subject: series.subject, score: input.score, week } });
  return { week, score: input.score, seriesId: series.id };
}

/** Educator flag on a decision trace (human-in-the-loop transparency). */
export async function flagDecision(db: Db, actor: Actor, learnerId: string, traceId: string): Promise<{ flagged: true }> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  await db.update(s.decisionTraces).set({ flagged: true }).where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.id, traceId)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "flag_decision", resource: `trace/${traceId}`, subjectId: learnerId });
  return { flagged: true };
}

/** Educator override on a decision trace — recorded for audit + model feedback. */
export async function overrideDecision(db: Db, actor: Actor, learnerId: string, traceId: string): Promise<{ overridden: true }> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  await db.update(s.decisionTraces).set({ overridden: true }).where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.id, traceId)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "override_decision", resource: `trace/${traceId}`, subjectId: learnerId, outcome: "Blocked" });
  return { overridden: true };
}

/**
 * Export the learner's decision traces as a REAL downloadable JSON artifact —
 * only authorized, redacted trace content (the four reasoning stages + outcome),
 * NOT internal source-event correlation ids — and never an `export://`
 * placeholder. Access is re-checked (assertCanReadLearner) and the export is
 * audited after the artifact is built.
 */
export async function exportTrace(db: Db, actor: Actor, learnerId: string): Promise<ExportArtifact> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const rows = await db
    .select()
    .from(s.decisionTraces)
    .where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.learnerId, learnerId)))
    .orderBy(desc(s.decisionTraces.occurredAt))
    .limit(500);
  const doc = {
    schema: "aivo.decision-trace.export.v1",
    tenantId: actor.tenantId,
    learnerId,
    generatedAt: new Date().toISOString(),
    count: rows.length,
    traces: rows.map((r) => ({
      id: r.id,
      subject: r.subject,
      decision: r.decision,
      confidence: r.confidence,
      occurredAt: r.occurredAt instanceof Date ? r.occurredAt.toISOString() : String(r.occurredAt),
      flagged: r.flagged,
      overridden: r.overridden,
      // The four authorized reasoning stages + the outcome. `sourceEventIds`
      // (internal event-spine correlation ids) are intentionally omitted.
      stages: { signal: r.signal, profile: r.profile, rule: r.rule, action: r.action },
      outcome: r.outcome,
    })),
  };
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_trace", resource: "progress/trace", subjectId: learnerId, details: { traces: rows.length } });
  return { filename: `decision-trace-${slug(learnerId)}-${stampDate()}.json`, contentType: "application/json; charset=utf-8", body: JSON.stringify(doc, null, 2) };
}
