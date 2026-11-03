/**
 * Lesson-evidence monitor windows (D1).
 *
 * The Main Brain monitor classifies per-skill windows (monitor-rules.ts).
 * Historically every window came from `learner_skill_mastery`, which in
 * production (mastery model off) holds only the baseline anchor seeds
 * `baseline:<subject>` — recentP=[], trend=stable, skill ids that never
 * join to lesson evidence — so access_barrier / plateau / prerequisite_gap /
 * sustained_regression could never classify there. This module derives the
 * SAME `SkillWindow` shape from the evidence production always writes:
 * `adaptive_mastery_evidence`, one row per lesson session × skill
 * (learning-svc persistMasteryEvidence, outcome via classifyMasteryOutcome).
 *
 * It is used for a skill ONLY when `learner_skill_mastery` has no real
 * (non-seed) row for it; a real mastery-model row keeps the model window.
 * Thresholds are untouched — the rules see a window, not a source.
 *
 * ── Evidence → window mapping (lesson-evidence-window-v1) ───────────────
 *
 *   Row classes (classifyEvidenceRow):
 *     mastered_independent                 → independent SUCCESS
 *     emerging | prerequisite_gap,
 *       unsupported                        → independent NON-success
 *     mastered_with_support                → supported (excluded from p)
 *     emerging | prerequisite_gap,
 *       supported                          → supported (excluded from p)
 *     access_barrier                       → barrier   (excluded from p)
 *     not_assessed / unknown               → ignored (only dates the window)
 *   "Unsupported" mirrors classifyMasteryOutcome's own independence test:
 *   support_level (scaffold rung) ≤ 1 AND hints_used = 0. A
 *   mastered_independent row failing that test is treated as supported
 *   (defensive: other producers must not leak support into the
 *   independent series). Supported and barrier evidence therefore NEVER
 *   move the independent estimate in either direction — a supported miss is
 *   not an independent failure, a supported success is not independent
 *   mastery, and a barrier is never low ability.
 *
 *   Counts (as the rules already define them):
 *     independentObs / supportedObs / accessBarrierCount = row counts per
 *     class; nObs = their sum; distinctSessions = sessions with ≥ 1
 *     assessed row; prerequisite-gap signal = ≥ 2 prerequisite_gap rows AND
 *     (no independent estimate OR p < 0.5) — the model path's `gaps ≥ 2 &&
 *     p < 0.5`.
 *
 *   p-series (for plateau / regression / volatility):
 *     per lesson session, v = independent successes ÷ independent rows
 *     (sessions without independent rows contribute nothing); sessions in
 *     time order; recentP[i] = mean of the last K session values up to i,
 *     K = max(2, minSessions) — so one session moves the series by at most
 *     1/K; p = the last recentP value.
 *
 *   trend (replaces the model-reported trend):
 *     declining — last recentP < an earlier recentP AND ≥ 2 of the last K
 *                 independent sessions are non-successes (v < 0.5);
 *     rising    — last recentP > an earlier recentP AND ≥ 2 of the last K
 *                 sessions are successes;
 *     stable    — otherwise.
 *   A decline needs two distinct failing sessions, so a single bad session
 *   (however many rows it wrote) can never make the trend "declining" —
 *   on top of the rules' own minSessions / minObservations gates.
 *
 *   No independent session in the window ⇒ there is NO independent
 *   estimate: the window carries p = 0 only as an inert rule input (no
 *   rule can fire on it: mastery needs p ≥ threshold, regression/plateau/
 *   volatility need a series) and every persisted surface writes null via
 *   `independentEstimate`, never a fabricated zero.
 *
 *   uncertainty: null (no posterior; the rules' default applies).
 */
import type { MonitorEvidenceSource, MonitorThresholds, SkillWindow } from "./monitor-rules.js";

export type { MonitorEvidenceSource };

/** Stamped on every lesson-evidence-derived finding / checkpoint entry. */
export const LESSON_EVIDENCE_WINDOW_VERSION = "lesson-evidence-window-v1";

/** Skill-id prefix of the baseline anchor seeds (mirrors mastery-svc
 *  theta_reconciliation.BASELINE_ANCHOR_PREFIX). */
export const BASELINE_ANCHOR_PREFIX = "baseline:";

export function isBaselineAnchorSkill(skillId: string): boolean {
  return skillId.startsWith(BASELINE_ANCHOR_PREFIX);
}

/** Highest scaffold rung that still counts as independent (mirrors
 *  learning-svc classifyMasteryOutcome: `scaffoldRung <= 1`). */
export const INDEPENDENT_MAX_SUPPORT_LEVEL = 1;

export interface LessonEvidenceRow {
  id: string;
  skillId: string;
  subjectKey: string;
  sessionId: string;
  outcome: string;
  supportLevel: number;
  hintsUsed: number | null;
  createdAt: Date;
}

export type EvidenceRowClass =
  | "independent_success"
  | "independent_non_success"
  | "supported"
  | "access_barrier"
  | "ignored";

function unsupported(row: Pick<LessonEvidenceRow, "supportLevel" | "hintsUsed">): boolean {
  return row.supportLevel <= INDEPENDENT_MAX_SUPPORT_LEVEL && (row.hintsUsed ?? 0) === 0;
}

export function classifyEvidenceRow(
  row: Pick<LessonEvidenceRow, "outcome" | "supportLevel" | "hintsUsed">,
): EvidenceRowClass {
  switch (row.outcome) {
    case "mastered_independent":
      return unsupported(row) ? "independent_success" : "supported";
    case "emerging":
    case "prerequisite_gap":
      return unsupported(row) ? "independent_non_success" : "supported";
    case "mastered_with_support":
      return "supported";
    case "access_barrier":
      return "access_barrier";
    default:
      return "ignored";
  }
}

export interface LessonEvidenceWindow {
  window: SkillWindow;
  /** Assessed evidence row ids the window was built from (finding citations). */
  evidenceIds: string[];
  /** Per-session independent-success values, oldest → newest. */
  sessionValues: number[];
}

const round4 = (x: number): number => Math.round(x * 10_000) / 10_000;

/**
 * Build one skill's monitor window from its lesson evidence rows (any
 * order; all for the same learner × skill, already limited to the monitor
 * window). Pure.
 */
export function deriveLessonEvidenceWindow(
  skillId: string,
  rows: readonly LessonEvidenceRow[],
  t: Pick<MonitorThresholds, "minSessions">,
): LessonEvidenceWindow {
  const ordered = [...rows].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );
  const k = Math.max(2, t.minSessions);

  let independentObs = 0;
  let supportedObs = 0;
  let accessBarrierCount = 0;
  let prerequisiteGaps = 0;
  let lastEvidenceAt: Date | null = null;
  const evidenceIds: string[] = [];
  const assessedSessions = new Set<string>();
  // Insertion order of the Map = first-seen order = chronological.
  const independentBySession = new Map<string, { n: number; success: number }>();

  for (const row of ordered) {
    if (!lastEvidenceAt || row.createdAt > lastEvidenceAt) lastEvidenceAt = row.createdAt;
    const cls = classifyEvidenceRow(row);
    if (cls === "ignored") continue;
    evidenceIds.push(row.id);
    assessedSessions.add(row.sessionId);
    if (row.outcome === "prerequisite_gap") prerequisiteGaps += 1;
    if (cls === "supported") supportedObs += 1;
    else if (cls === "access_barrier") accessBarrierCount += 1;
    else {
      independentObs += 1;
      const s = independentBySession.get(row.sessionId) ?? { n: 0, success: 0 };
      s.n += 1;
      if (cls === "independent_success") s.success += 1;
      independentBySession.set(row.sessionId, s);
    }
  }

  const sessionValues = [...independentBySession.values()].map((s) => s.success / s.n);
  const recentP = sessionValues.map((_, i) => {
    const slice = sessionValues.slice(Math.max(0, i - k + 1), i + 1);
    return round4(slice.reduce((a, b) => a + b, 0) / slice.length);
  });
  const hasEstimate = recentP.length > 0;
  const p = hasEstimate ? recentP[recentP.length - 1] : 0;

  let trend: "rising" | "stable" | "declining" = "stable";
  if (recentP.length >= 2) {
    const earlier = recentP.slice(0, -1);
    const tail = sessionValues.slice(-k);
    const failures = tail.filter((v) => v < 0.5).length;
    const successes = tail.length - failures;
    if (p < Math.max(...earlier) && failures >= 2) trend = "declining";
    else if (p > Math.min(...earlier) && successes >= 2) trend = "rising";
  }

  const subjectKey = ordered[0]?.subjectKey ?? "unknown";
  return {
    window: {
      skillId,
      subjectKey,
      p,
      nObs: independentObs + supportedObs + accessBarrierCount,
      independentObs,
      supportedObs,
      accessBarrierCount,
      recentP,
      trend,
      distinctSessions: assessedSessions.size,
      uncertainty: null,
      lastEvidenceAt,
      prerequisiteGapSignal: prerequisiteGaps >= 2 && (!hasEstimate || p < 0.5),
      evidenceSource: "lesson_evidence",
      independentSessions: sessionValues.length,
    },
    evidenceIds,
    sessionValues,
  };
}

/**
 * The independent estimate a window may PUBLISH (findings, checkpoints,
 * signals): null when a lesson-evidence window has no independent session —
 * supported or barrier-only evidence is not an ability of zero.
 */
export function independentEstimate(window: SkillWindow): number | null {
  if (window.evidenceSource === "lesson_evidence" && (window.independentSessions ?? 0) === 0) {
    return null;
  }
  return window.p;
}
