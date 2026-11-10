/**
 * Pure derivation of a `LearningProfile` from the existing Discovery
 * Adventure chapter results. The strategic advice is that the baseline
 * must emit a *learning profile* — modality fit, processing speed,
 * frustration tolerance, attention pattern — not just a grade-level
 * placement. This helper closes that gap without disrupting the
 * existing assessment flow: it consumes whatever the client already
 * sends to `discovery/complete` and writes a profile row.
 *
 * No DB / IO. The caller upserts the returned object into
 * `learner_profiles`.
 */

import {
  summariseSurfaceSignals,
  type SurfaceSignal,
  type SurfaceSignalSummary,
} from "./surface-signal-analysis.js";

export type Modality = "visual" | "auditory" | "kinesthetic" | "reading";

export interface ChapterResult {
  /** Subject domain — math, ela, science, speech, sel, executive_function. */
  domain: string;
  correct: number;
  total: number;
  difficulty?: string;
  avgLatencyMs?: number;
  /**
   * Optional fraction of items in the chapter where frustration /
   * disengagement signals fired (0…1). Defaults to 0 when absent.
   */
  frustrationRate?: number;
}

export interface DerivedProfile {
  thetaPlacement: number;
  /**
   * ADR 0009 §4: chapters carry NO modality metadata, so subject→modality
   * inference is removed — a chapter's subject says nothing about how the
   * learner processes information. This stays [] unless real modality
   * telemetry exists (see surfaceSignalSummary.inputModeFit for the
   * evidence-backed input-mode equivalent).
   */
  modalityFit: Array<{ modality: Modality; accuracy: number; n: number }>;
  processingSpeedMs: number;
  frustrationRate: number;
  attentionRunLength: number;
  frustrationTolerance: "low" | "moderate" | "high";
  /**
   * True only when EXPLICIT frustration/disengagement telemetry was supplied.
   * When false, frustrationRate/attentionRunLength are neutral defaults and
   * must not be read as observations (ADR 0009 §4 — accuracy is not
   * frustration).
   */
  frustrationSignalExplicit: boolean;
  itemsAdministered: number;
  /**
   * Optional process-aware extension. Populated when the client sends
   * surface signals to `discovery/complete`. Existing callers that
   * pass only chapter results get `undefined` plus zeroed scalar
   * fields so the legacy persistence path keeps working.
   */
  surfaceSignalSummary?: SurfaceSignalSummary;
  inputModeFit: Array<{ mode: string; accuracy: number; n: number }>;
  scratchpadUseRate: number;
  hintDependenceRate: number;
  erasureRate: number;
  abandonmentRate: number;
  fineMotorDragConcern: boolean;
  selfCorrectionSignal: "low" | "moderate" | "high" | "insufficient_evidence";
  preferredInteractionModes: string[];
  supportNeeds: string[];
}

// RETIRED (ADR 0009 §4): the DOMAIN_TO_MODALITY table asserted that e.g.
// every math chapter measures "visual" processing and every science chapter
// "kinesthetic" — a hard-coded inference with no evidential basis that then
// drove visual-support levels downstream. Modality claims now require real
// telemetry (surface input-mode fit) or adult/therapist evidence, and land
// as HYPOTHESES in the synthesized profile, never as stable learning-style
// facts.

/** Minimum chapter items before a per-subject θ is trustworthy. */
const SUBJECT_THETA_MIN_ITEMS = 4;

/**
 * Label of the estimator below (bounded accuracy logit over client-reported
 * chapter counts) — stamped on the delivery levels the legacy Discovery
 * chapter route writes, so they are never mistaken for the IRT kernel's.
 */
export const DISCOVERY_ACCURACY_LOGIT_ESTIMATOR = "discovery-accuracy-logit/1";

/**
 * Per-subject θ from Discovery chapter results (Wave C, G1).
 *
 * Each chapter is a subject domain (math, ela, science, …); its accuracy
 * maps to a logit θ with the SAME bounded transform `deriveLearningProfile`
 * uses for the overall placement, so the per-subject and overall numbers
 * live on one scale. Domains with fewer than `SUBJECT_THETA_MIN_ITEMS`
 * items are omitted — consumers fall back to the overall θ. Keys are the
 * raw chapter domains; the alignment writer canonicalises them.
 */
export function deriveSubjectThetas(
  chapters: readonly ChapterResult[],
): Record<string, number> {
  const byDomain = new Map<string, { correct: number; total: number }>();
  for (const ch of chapters) {
    if (!ch.domain) continue;
    const cur = byDomain.get(ch.domain) ?? { correct: 0, total: 0 };
    cur.correct += ch.correct || 0;
    cur.total += ch.total || 0;
    byDomain.set(ch.domain, cur);
  }
  const out: Record<string, number> = {};
  for (const [domain, { correct, total }] of byDomain) {
    if (total < SUBJECT_THETA_MIN_ITEMS) continue;
    const eps = 1e-3;
    const a = Math.min(1 - eps, Math.max(eps, correct / total));
    const theta = Math.max(-2.5, Math.min(2.5, Math.log(a / (1 - a))));
    out[domain] = Math.round(theta * 10) / 10;
  }
  return out;
}

export function deriveLearningProfile(
  chapters: readonly ChapterResult[],
  /** Optional all-items response latencies, ms. */
  responseLatencies: readonly number[] = [],
  /** Optional per-activity surface signals from interactive surfaces. */
  surfaceSignals: readonly SurfaceSignal[] = [],
): DerivedProfile {
  const totalCorrect = chapters.reduce((s, c) => s + (c.correct || 0), 0);
  const totalItems = chapters.reduce((s, c) => s + (c.total || 0), 0);

  // ---- θ placement -----------------------------------------------------
  // Map [0,1] accuracy to a logit-like θ bounded to ±2.5.  Accuracy 0.5
  // → 0 ; 0.85 → +1.7 ; 0.15 → -1.7 .  This mirrors what a 1-PL fit
  // would yield for items at the average difficulty actually
  // administered.  An empty/no-data input returns θ=0 — we have no
  // signal to place the learner above or below average.
  let theta = 0;
  if (totalItems > 0) {
    const accuracy = totalCorrect / totalItems;
    const eps = 1e-3;
    const a = Math.min(1 - eps, Math.max(eps, accuracy));
    theta = Math.log(a / (1 - a));
    theta = Math.max(-2.5, Math.min(2.5, theta));
  }

  // ---- modality fit ----------------------------------------------------
  // No inference: chapters carry no modality metadata, so no modality claim
  // is derivable from them (ADR 0009 §4). Real input-mode evidence lives in
  // surfaceSignalSummary.inputModeFit.
  const modalityFit: Array<{ modality: Modality; accuracy: number; n: number }> = [];

  // ---- processing speed (median latency) -------------------------------
  // Prefer per-item latencies when available; fall back to the per-
  // chapter `avgLatencyMs` aggregate.
  let processingSpeedMs = 0;
  if (responseLatencies.length > 0) {
    const sorted = [...responseLatencies].sort((x, y) => x - y);
    processingSpeedMs =
      sorted.length % 2 === 1
        ? sorted[(sorted.length - 1) / 2]
        : Math.round((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2);
  } else {
    const avgs = chapters
      .map((c) => c.avgLatencyMs)
      .filter((x): x is number => typeof x === "number" && x > 0)
      .sort((a, b) => a - b);
    if (avgs.length > 0) {
      processingSpeedMs =
        avgs.length % 2 === 1
          ? avgs[(avgs.length - 1) / 2]
          : Math.round((avgs[avgs.length / 2 - 1] + avgs[avgs.length / 2]) / 2);
    }
  }

  // ---- frustration rate / attention run length -------------------------
  // EXPLICIT signals only (ADR 0009 §4): a wrong answer is a wrong answer,
  // not frustration — the old <40%-accuracy proxy converted struggling on
  // hard content into a behavioral claim. Without explicit telemetry the
  // fields stay neutral and frustrationSignalExplicit=false tells consumers
  // these are defaults, not observations.
  const explicitRates = chapters.filter((ch) => typeof ch.frustrationRate === "number");
  const frustrationSignalExplicit = explicitRates.length > 0;
  let chaptersWithFrustration = 0;
  let attentionRunLength = chapters.length;
  if (frustrationSignalExplicit) {
    for (let i = 0; i < chapters.length; i++) {
      const fr = typeof chapters[i].frustrationRate === "number" ? chapters[i].frustrationRate! : 0;
      if (fr >= 0.5) {
        chaptersWithFrustration += 1;
        if (attentionRunLength === chapters.length) attentionRunLength = i;
      }
    }
  }
  const frustrationRate = chapters.length === 0 ? 0 : chaptersWithFrustration / chapters.length;
  const frustrationTolerance: DerivedProfile["frustrationTolerance"] = !frustrationSignalExplicit
    ? "moderate"
    : frustrationRate >= 0.4
      ? "low"
      : frustrationRate >= 0.15
        ? "moderate"
        : "high";

  const surfaceSignalSummary =
    surfaceSignals.length > 0 ? summariseSurfaceSignals(surfaceSignals) : undefined;

  return {
    thetaPlacement: Math.round(theta * 10) / 10,
    modalityFit,
    processingSpeedMs,
    frustrationRate,
    attentionRunLength,
    frustrationTolerance,
    frustrationSignalExplicit,
    itemsAdministered: totalItems,
    surfaceSignalSummary,
    inputModeFit: surfaceSignalSummary?.inputModeFit ?? [],
    scratchpadUseRate: surfaceSignalSummary?.scratchpadUseRate ?? 0,
    hintDependenceRate: surfaceSignalSummary?.hintDependenceRate ?? 0,
    erasureRate: surfaceSignalSummary?.erasureRate ?? 0,
    abandonmentRate: surfaceSignalSummary?.abandonmentRate ?? 0,
    fineMotorDragConcern: surfaceSignalSummary?.fineMotorDragConcern ?? false,
    selfCorrectionSignal: surfaceSignalSummary?.selfCorrectionSignal ?? "low",
    preferredInteractionModes: surfaceSignalSummary?.preferredInteractionModes ?? [],
    supportNeeds: surfaceSignalSummary?.supportNeeds ?? [],
  };
}
