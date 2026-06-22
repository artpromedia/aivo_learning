/**
 * Model-drift detection + recalibration recommendation (AI-ops). Splits each subject's logged
 * predicted-vs-actual pairs into a baseline window and a recent window, compares calibration error
 * (Brier) + predicted-distribution shift (PSI), and records a model_health snapshot with a status and
 * an actionable recommendation. Tenant-scoped + audited. Ported from legacy model-monitoring.
 */
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { brier, psi, classifyDrift, type DriftStatus } from "./stats";

const MIN_SAMPLES = 8; // below this a "drift" signal is just noise

export interface ModelHealthSnapshot {
  subject: string;
  sampleN: number;
  baselineError: number;
  recentError: number;
  psi: number;
  driftStatus: DriftStatus;
  recommendation: string;
}

/** Log one predicted-mastery → actual-outcome pair (called best-effort from the tutor turn). */
export async function recordPrediction(
  db: Db,
  p: { tenantId: string; learnerId: string; subject: string; predicted: number; actual: boolean; action?: string },
): Promise<void> {
  await db.insert(s.modelPredictions).values({
    tenantId: p.tenantId,
    learnerId: p.learnerId,
    subject: p.subject,
    predicted: Math.max(0, Math.min(1, p.predicted)),
    actual: p.actual ? 1 : 0,
    action: p.action ?? "",
  });
}

function recommend(status: DriftStatus, subject: string): string {
  if (status === "drift") return `Recalibrate the ${subject} model — recent predictions diverge from outcomes (retrain / reset priors).`;
  if (status === "warning") return `Monitor ${subject} — early drift signal; re-check after more sessions.`;
  return `${subject} model is healthy.`;
}

/** Compute + persist drift snapshots for a tenant (optionally one subject). Admin/brain:read scoped. */
export async function computeDrift(db: Db, actor: Actor, subject?: string): Promise<ModelHealthSnapshot[]> {
  const conds = [eq(s.modelPredictions.tenantId, actor.tenantId)];
  if (subject) conds.push(eq(s.modelPredictions.subject, subject));
  const rows = await db.select().from(s.modelPredictions).where(and(...conds)).orderBy(asc(s.modelPredictions.createdAt));

  const bySubject = new Map<string, s.ModelPredictionRow[]>();
  for (const r of rows) {
    const list = bySubject.get(r.subject) ?? [];
    list.push(r);
    bySubject.set(r.subject, list);
  }

  const snapshots: ModelHealthSnapshot[] = [];
  for (const [subj, series] of bySubject) {
    const half = Math.floor(series.length / 2);
    const baseline = series.slice(0, half);
    const recent = series.slice(half);
    const baselineError = brier(baseline.map((r) => r.predicted), baseline.map((r) => r.actual));
    const recentError = brier(recent.map((r) => r.predicted), recent.map((r) => r.actual));
    const psiValue = psi(baseline.map((r) => r.predicted), recent.map((r) => r.predicted));
    const status: DriftStatus = series.length < MIN_SAMPLES ? "stable" : classifyDrift(baselineError, recentError, psiValue);
    const recommendation = series.length < MIN_SAMPLES ? `Insufficient data for ${subj} (${series.length} samples).` : recommend(status, subj);

    await db.insert(s.modelHealth).values({
      tenantId: actor.tenantId, subject: subj, sampleN: series.length,
      baselineError, recentError, psi: psiValue, driftStatus: status, recommendation,
    });
    snapshots.push({ subject: subj, sampleN: series.length, baselineError, recentError, psi: psiValue, driftStatus: status, recommendation });
  }

  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "compute_model_drift", resource: "brain/health",
    details: { subjects: snapshots.length, drift: snapshots.filter((x) => x.driftStatus === "drift").length },
  });
  return snapshots.sort((a, b) => a.subject.localeCompare(b.subject));
}
