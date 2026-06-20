/**
 * Progress monitoring + standards + decision trace (PROMPT 2). Assembles LearnerProgress with
 * REAL CBM analytics (least-squares trend, aim-line, 4-point rule, projection) computed from the
 * probe store, the standards-alignment graph, and the latest UNIFIED decision trace produced by
 * the real brain engine (never a fabricated log).
 */
import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { isReadScopedRole } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { leastSquaresSlope, aimLineValue, fourPointRule, projectGoal } from "../../brain/pedagogy";
import type { LearnerProgress, DecisionTraceStep } from "@/lib/contracts/types";

const SHORTMON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (d: Date) => `${SHORTMON[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}`;
const timeLabel = (d: Date) => `${shortDate(d)} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
const RULE_LABEL: Record<string, string> = { raise_goal: "Raise goal", revise_instruction: "Revise", continue: "Continue" };

async function canRead(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  if (!learner) return false;
  return isReadScopedRole(actor.role) ? (learner.guardianIds ?? []).includes(actor.id) : true;
}

export async function getLearnerProgress(db: Db, actor: Actor, learnerId: string): Promise<LearnerProgress | null> {
  if (!(await canRead(db, actor, learnerId))) return null;
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  const [series] = await db.select().from(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, actor.tenantId), eq(s.cbmSeries.learnerId, learnerId)));
  if (!learner || !series) return null;

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_progress", resource: "progress", subjectId: learnerId });

  const probes = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, series.id)).orderBy(asc(s.cbmProbes.week));
  const scores = probes.map((p) => p.score);
  const totalWeeks = Math.max(scores.length, 12);
  const slope = leastSquaresSlope(scores);
  const last = scores[scores.length - 1] ?? series.baseline;
  const aimAtLast = aimLineValue(series.baseline, series.goal, totalWeeks, scores.length);
  const rule = fourPointRule(scores, series.baseline, series.goal, totalWeeks);
  const proj = projectGoal(scores, series.goal, totalWeeks);
  const recent = [...probes].reverse().slice(0, 4);

  const alignments = await db.select().from(s.standardAlignments).where(and(eq(s.standardAlignments.tenantId, actor.tenantId), eq(s.standardAlignments.learnerId, learnerId)));
  const standardsCatalog = await db.select().from(s.standards).where(eq(s.standards.tenantId, actor.tenantId));
  const stdById = new Map(standardsCatalog.map((x) => [x.id, x]));
  const frameworks = Array.from(new Set(standardsCatalog.map((x) => x.framework)));

  const [trace] = await db.select().from(s.decisionTraces).where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.learnerId, learnerId))).orderBy(desc(s.decisionTraces.occurredAt)).limit(1);
  const steps: DecisionTraceStep[] = trace
    ? (["signal", "profile", "rule", "action"] as const).map((k, i) => {
        const st = trace[k] as { stage: string; kind: string; title: string; detail: string };
        return { id: `ts${i + 1}`, stage: st.stage, title: st.title, detail: st.detail, kind: st.kind as DecisionTraceStep["kind"] };
      })
    : [];

  return {
    learnerId, learnerName: `${learner.firstName} ${learner.lastName}`,
    framework: frameworks[0] ?? "CCSS", grade: learner.grade, subject: series.subject,
    frameworks: "CCSS · TEKS · state SPED · WIDA",
    monitoring: {
      trendSlope: `${slope >= 0 ? "+" : ""}${slope}/wk`,
      trendNote: last >= aimAtLast ? "Above aim line" : "Below aim line",
      probesCollected: scores.length, cadence: `${series.cadence} cadence`,
      decisionRule: RULE_LABEL[rule], decisionRuleNote: `${series.decisionRule} rule`,
      projection: proj.onPace ? "On pace" : "Behind", projectionNote: proj.onPace ? "Meets by goal week" : `Projected ${proj.projected}`,
      chartTitle: series.chartTitle,
      scores, baseline: series.baseline, goal: series.goal, weeks: scores.map((_, i) => `W${i + 1}`),
      probes: recent.map((p) => ({ id: p.id, date: shortDate(p.date), task: p.task, score: p.score })),
      method: { instrument: series.instrument, cadence: series.cadence, decisionRule: "4 consecutive points", reliability: series.reliability, normSource: series.normSource },
    },
    standards: alignments.map((a) => { const st = stdById.get(a.standardId); return { id: a.id, code: st?.code ?? "", desc: st?.description ?? "", lessons: a.lessons, pct: a.masteryPct, iep: a.iepLinked }; }),
    trace: { time: trace ? timeLabel(trace.occurredAt) : "—", decision: trace?.decision ?? "No adaptations recorded yet.", steps },
  };
}

export async function flagDecision(db: Db, actor: Actor, subjectId: string, decisionId: string): Promise<{ flagged: true }> {
  await db.update(s.decisionTraces).set({ flagged: true }).where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.id, decisionId)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "flag_decision", resource: `trace/${decisionId}`, subjectId });
  return { flagged: true };
}

export async function overrideDecision(db: Db, actor: Actor, subjectId: string, decisionId: string): Promise<{ overridden: true }> {
  await db.update(s.decisionTraces).set({ overridden: true }).where(and(eq(s.decisionTraces.tenantId, actor.tenantId), eq(s.decisionTraces.id, decisionId)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "override_decision", resource: `trace/${decisionId}`, subjectId });
  return { overridden: true };
}

export async function exportTrace(db: Db, actor: Actor, subjectId: string): Promise<{ url: string }> {
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_trace", resource: "trace", subjectId });
  return { url: `export://trace/${subjectId}.json` };
}

/** Record a CBM probe and publish PROBE_RECORDED (drives the IEP engine + egress). */
export async function recordProbe(db: Db, actor: Actor, learnerId: string, seriesId: string, task: string, score: number): Promise<{ id: string; week: number }> {
  const existing = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, seriesId));
  const week = existing.length + 1;
  const [row] = await db.insert(s.cbmProbes).values({ tenantId: actor.tenantId, seriesId, week, task, score }).returning();
  const [series] = await db.select().from(s.cbmSeries).where(eq(s.cbmSeries.id, seriesId));
  await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: actor.tenantId, subjectId: learnerId, source: "progress", payload: { learnerId, seriesId, subject: series?.subject ?? "", score, week } });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "record_probe", resource: `cbm/${seriesId}`, subjectId: learnerId });
  return { id: row.id, week };
}
