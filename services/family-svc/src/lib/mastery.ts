/**
 * Mastery-scale normalization for reads of shared `brain_states.mastery_levels`.
 *
 * The column is schema-less jsonb and TWO value scales are written in
 * production today:
 *   - 0..1 floats  — brain-svc clone pipeline (`_compute_mastery_from_discovery`,
 *     rounded to 3 dp), brain-svc approve/amend, mastery-svc per-session
 *     aggregate (`sync_brain_state_aggregate`), and the web BFF's brain writers.
 *   - 0..100 pcts  — learning-svc's session-completion rollup
 *     (`foldSubjectMastery`) and `packages/db` seed-demo rows.
 *
 * family-svc's dashboard reads (engagement loadMastery, teacher/therapist
 * masteryAvg) render percentages, so a 0..1 value displayed raw shows e.g.
 * 0.72 → "1%". Normalize each numeric leaf at the read boundary: values in
 * (0, 1] are fractions → ×100; anything else is already a pct (clamped to
 * 0..100). Backward compatible with existing 0..100 rows — the only ambiguity
 * is a literal 1, which we resolve as 100% (a genuine 1% is
 * indistinguishable and vanishingly rare vs. a mastered 1.0 skill).
 */
export function normalizeMasteryPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const pct = value > 0 && value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, pct));
}

// ---------------------------------------------------------------------------
// Mastery measurement: measured vs. insufficient evidence vs. stale
// ---------------------------------------------------------------------------

/**
 * How long a mastery observation stays current before a dashboard should stop
 * presenting it as the learner's present level. 45 days is a PROVISIONAL
 * default matching `DEFAULT_PROGRESS_STALE_DAYS` in ./therapy.ts — it is here
 * so "stale" is a STATED rule rather than an invisible one, and it belongs in
 * tenant policy once an owner sets it. It is not a pedagogical standard.
 */
export const MASTERY_STALE_DAYS = 45;

/**
 * What a mastery read is entitled to claim.
 *
 * This is the `RosterRowVM.mastery.status` vocabulary from design pack D03
 * (`design_handoff_aivo_production_readiness/D03 Teacher Workspace.dc.html`),
 * and it agrees with mastery-svc, the canonical authority on the distinction
 * (`services/mastery-svc/.../memory_store.py` emits `insufficient-evidence`
 * with "estimates all null, never invented"):
 *
 *   measured               — evidence exists and is current; `value` is real.
 *   stale                  — evidence exists but predates the freshness
 *                            window. `value` is the real LAST-KNOWN figure
 *                            and `ageDays` says how old, so the UI can label
 *                            it ("64% · stale — 21 days old") rather than
 *                            present it as today's level.
 *   insufficient_evidence  — nothing has been measured: either no brain-state
 *                            row at all, or one carrying no numeric mastery
 *                            leaf. `value` is null and `observationCount` 0.
 *
 * `insufficient_evidence` carrying a null value is the whole point. This read
 * used to average an empty mastery map to **0**, so a learner nobody had
 * assessed was reported at "0% mastery" — indistinguishable from a learner
 * genuinely measured at zero, and enough to trip a "below 40% mastery, needs
 * support" flag on a child with no evidence behind it. D03: "Missing evidence
 * is never a deficit."
 */
export type MasteryStatus = "measured" | "stale" | "insufficient_evidence";

export interface MasteryMeasurement {
  status: MasteryStatus;
  /** Real percentage for `measured` and `stale`; null otherwise — NEVER 0 for "unknown". */
  value: number | null;
  /** How many numeric mastery observations the value rests on (0 when none). */
  observationCount: number;
  /** When the evidence was last written, if known. */
  lastObservedAt: string | null;
  /** Age of the evidence in whole days; null when there is none to date. */
  ageDays: number | null;
}

/**
 * A learner with no brain-state row at all.
 *
 * D03 gives no separate state for "row absent" vs. "row present but empty" —
 * both mean nothing has been measured — so both resolve to
 * `insufficient_evidence`, and `observationCount` (always 0 here) is what
 * distinguishes them for any caller that needs to.
 */
export function insufficientEvidence(): MasteryMeasurement {
  return {
    status: "insufficient_evidence",
    value: null,
    observationCount: 0,
    lastObservedAt: null,
    ageDays: null,
  };
}

/**
 * Average the numeric leaves of `brain_states.mastery_levels`, returning the
 * count the average rests on. Leaves may be 0..1 floats (brain-svc /
 * mastery-svc writers) or 0..100 pcts (completion rollup / seeds), so each is
 * normalized before averaging — see normalizeMasteryPct above.
 */
function foldLeaves(levels: unknown): { sum: number; count: number } {
  let sum = 0;
  let count = 0;
  if (!levels || typeof levels !== "object") return { sum, count };
  for (const v of Object.values(levels as Record<string, unknown>)) {
    if (typeof v === "number") {
      sum += normalizeMasteryPct(v);
      count += 1;
    } else if (v && typeof v === "object") {
      for (const x of Object.values(v as Record<string, unknown>)) {
        if (typeof x === "number") {
          sum += normalizeMasteryPct(x);
          count += 1;
        }
      }
    }
  }
  return { sum, count };
}

/**
 * Measure one learner's mastery from their brain state.
 *
 * `observedAt` is the row's own `updated_at`. Without it the evidence cannot
 * be dated, so the measurement reports `measured` with a null `ageDays`
 * rather than guessing that it is either fresh or stale — the undated case
 * stays visible instead of being silently assumed either way.
 */
export function measureMastery(
  levels: unknown,
  observedAt: Date | string | null | undefined,
  now: Date = new Date(),
  staleDays: number = MASTERY_STALE_DAYS,
): MasteryMeasurement {
  const { sum, count } = foldLeaves(levels);
  if (count === 0) {
    return { ...insufficientEvidence(), lastObservedAt: asIso(observedAt) };
  }
  const ageDays = ageInDays(observedAt, now);
  return {
    status: ageDays !== null && ageDays > staleDays ? "stale" : "measured",
    value: Math.round(sum / count),
    observationCount: count,
    lastObservedAt: asIso(observedAt),
    ageDays,
  };
}

function asIso(at: Date | string | null | undefined): string | null {
  if (!at) return null;
  const d = at instanceof Date ? at : new Date(at);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function ageInDays(at: Date | string | null | undefined, now: Date): number | null {
  const iso = asIso(at);
  if (!iso) return null;
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}

/**
 * A group average over measurements, and the denominator it rests on.
 *
 * Only learners with a real value contribute. An unmeasured learner is
 * EXCLUDED rather than counted as zero: the roster KPI used to divide the sum
 * by every learner on the roster, so one unassessed learner dragged a class
 * average down as if they had scored 0. With nothing measured the average is
 * null, not 0 — and `measured`/`total` let a caller state the denominator
 * instead of implying the average covers everyone.
 */
export function averageMastery(
  measurements: readonly MasteryMeasurement[],
): { pct: number | null; measured: number; total: number } {
  const withValue = measurements.filter((m) => m.value !== null);
  const total = measurements.length;
  if (withValue.length === 0) return { pct: null, measured: 0, total };
  const sum = withValue.reduce((a, m) => a + (m.value ?? 0), 0);
  return { pct: Math.round(sum / withValue.length), measured: withValue.length, total };
}

/**
 * The two attention lists from D03 — "Measured difficulty and missing
 * evidence are different lists — never merged."
 *
 *   measured_difficulty   — a CURRENT measurement below the threshold. This
 *                           is the one that used to fire on the 0 that "no
 *                           evidence" averaged to.
 *   needs_first_evidence  — no mastery observation exists yet. The learner
 *                           needs an assessment, NOT an intervention.
 *
 * A `stale` measurement yields neither: its age is surfaced on the mastery
 * chip itself ("re-assess suggested"), and a two-month-old low score is not
 * a present difficulty to act on.
 */
export type MasteryAttention = "measured_difficulty" | "needs_first_evidence" | null;

/** Mastery below this measured percentage is worth a teacher's attention. */
export const LOW_MASTERY_PCT = 40;

export function masteryAttention(
  m: MasteryMeasurement,
  lowPct: number = LOW_MASTERY_PCT,
): MasteryAttention {
  if (m.status === "insufficient_evidence") return "needs_first_evidence";
  if (m.status === "measured" && m.value !== null && m.value < lowPct) {
    return "measured_difficulty";
  }
  return null;
}
