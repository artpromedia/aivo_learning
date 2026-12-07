/**
 * CBM progress monitoring (canonical port of the web BFF progress service).
 *   GET  /api/learning/progress/:learnerId        — monitoring + standards + latest decision trace
 *   POST /api/learning/progress/:learnerId/probe   — record a CBM probe (next week, scored)
 * Tenant/learner access is enforced by requireLearnerAccess (token or internal).
 * Returns null-equivalent (404) when the learner has no monitoring series so the
 * web client falls back to its local store cleanly.
 */
import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { cbmSeries, cbmProbes, learnerStandards, standardAlignments, decisionTraces } from "@aivo/db";
import { requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";
import { aimLineValue, fourPointRule, leastSquaresSlope, projectGoal } from "../lib/cbm.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtProbeDate = (d: Date) => `${MON[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}`;
const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
const RULE_LABEL: Record<string, string> = { raise_goal: "Raise goal", revise_instruction: "Revise instruction", continue: "Continue" };
const DEFAULT_MONITOR_WEEKS = 15;

function buildMonitoring(series: any, probes: any[]) {
  const ordered = [...probes].sort((a, b) => a.week - b.week);
  const scores = ordered.map((p) => p.score);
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
    scores, baseline: series.baseline, goal: series.goal, weeks: ordered.map((p) => `W${p.week}`),
    probes: [...ordered].reverse().map((p) => ({ id: p.id, date: fmtProbeDate(new Date(p.date)), task: p.task, score: p.score })),
    method: { instrument: series.instrument, cadence: series.cadence, decisionRule: series.decisionRule, reliability: series.reliability, normSource: series.normSource },
  };
}

/**
 * Special-needs CC15 (audit EC2): the frameworks this learner's progress is
 * actually aligned to, from the learner's own alignment rows only, in first-
 * seen order. Empty when nothing is aligned: no framework (CCSS, TEKS, a
 * state SPED framework, WIDA) is ever claimed by default.
 */
export function alignedFrameworksLabel(
  alignments: ReadonlyArray<{ standardId: string }>,
  standardsById: ReadonlyMap<string, { framework?: string | null }>,
): string {
  const frameworks: string[] = [];
  for (const a of alignments) {
    const framework = standardsById.get(a.standardId)?.framework?.trim();
    if (framework && !frameworks.includes(framework)) frameworks.push(framework);
  }
  return frameworks.join(" · ");
}

export function registerProgressRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/progress/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const seriesRows = await db.select().from(cbmSeries).where(and(eq(cbmSeries.tenantId, access.tenantId), eq(cbmSeries.learnerId, learnerId)));
    if (seriesRows.length === 0) return reply.code(404).send({ error: "No monitoring series" });
    const series = seriesRows[0];
    const probes = await db.select().from(cbmProbes).where(eq(cbmProbes.seriesId, series.id)).orderBy(asc(cbmProbes.week));
    const alignments = await db.select().from(standardAlignments).where(and(eq(standardAlignments.tenantId, access.tenantId), eq(standardAlignments.learnerId, learnerId)));
    const stdRows = await db.select().from(learnerStandards).where(eq(learnerStandards.tenantId, access.tenantId));
    const stdById = new Map(stdRows.map((x: any) => [x.id, x]));
    const standards = alignments
      .map((a: any) => { const std: any = stdById.get(a.standardId); return std ? { id: a.id, code: std.code, desc: std.description, lessons: a.lessons, pct: a.masteryPct, iep: a.iepLinked } : null; })
      .filter((x: any) => x !== null);
    const frameworks = Array.from(new Set(stdRows.map((x: any) => x.framework)));
    const alignedFrameworks = alignedFrameworksLabel(alignments, stdById as Map<string, { framework?: string | null }>);
    const [trace] = await db.select().from(decisionTraces).where(and(eq(decisionTraces.tenantId, access.tenantId), eq(decisionTraces.learnerId, learnerId))).orderBy(desc(decisionTraces.occurredAt)).limit(1);
    return {
      learnerId, subject: series.subject,
      monitoring: buildMonitoring(series, probes),
      framework: series.normSource.includes("national") ? "CCSS" : (frameworks[0] ?? "CCSS"),
      // CC15 (EC2): only frameworks this learner's alignments reach; never a default list.
      frameworks: alignedFrameworks,
      standards,
      trace: trace ? { decision: trace.decision } : { decision: "No adaptation decisions recorded yet.", steps: [] },
    };
  });

  app.post("/api/learning/progress/:learnerId/probe", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const body = (request.body ?? {}) as { seriesId?: string; score?: number; task?: string };
    if (!body.seriesId || typeof body.score !== "number") return reply.code(400).send({ error: "seriesId and score required" });
    const [series] = await db.select().from(cbmSeries).where(and(eq(cbmSeries.tenantId, access.tenantId), eq(cbmSeries.id, body.seriesId)));
    if (!series) return reply.code(404).send({ error: "series_not_found" });
    const existing = await db.select().from(cbmProbes).where(eq(cbmProbes.seriesId, series.id));
    const week = existing.length + 1;
    await db.insert(cbmProbes).values({ id: randomUUID(), tenantId: access.tenantId, seriesId: series.id, week, score: body.score, task: body.task ?? "CBM probe" });
    await emitLessonAudit({
      db,
      request,
      eventType: "CBM_PROBE_RECORDED",
      tenantId: access.tenantId,
      learnerId,
      sessionId: series.id,
      details: { seriesId: series.id, week, score: body.score, task: body.task ?? "CBM probe" },
    });
    return { week, score: body.score };
  });
}
