/**
 * Onboarding decision 5 — placement deferred when the bank cannot measure
 * the learner's grade (docs/onboarding/dob-grade-design.md section 6).
 *
 * The lesson gate used to answer `baseline_required` to EVERY learner without
 * a completed baseline. For a grade the approved assessment bank cannot
 * measure, that is a dead end: assessment-svc's /start refuses the grade
 * (`bank_insufficient`), so the baseline never completes and the gate never
 * opens. The approved decision: no child is left without a first activity.
 * For such a grade the gate answers `placement_deferred` instead — the lesson
 * is served at the enrolled grade's entry level, nothing claims a placement,
 * and a durable marker records the deferral so placement is retried as soon
 * as the bank covers the grade.
 *
 * What does NOT change (each is pinned by tests/placement-deferral.test.ts):
 *   - a grade the bank CAN measure still answers `baseline_required`;
 *   - no verdict (assessment-svc unconfigured, unreachable, a non-2xx, a
 *     malformed body, a dev seed, an adult band) also keeps
 *     `baseline_required`: placement is deferred ONLY on the bank's own word;
 *   - the consent / teach gates run before this one and are untouched, so a
 *     deferred lesson is never served without an approved brain;
 *   - homework mode still skips the baseline gate as before.
 *
 * THE MARKER lives with the learner's placement state, on
 * `learners.curriculum_alignment.placement_deferral` (beside
 * `delivery_levels_status`, which the baseline finalizer and the placement
 * probe write). Lifecycle:
 *   deferred      — written the first time the gate defers (idempotent:
 *                   the same grade never rewrites it, so `deferredAt` keeps
 *                   the first deferral);
 *   baseline_due  — the bank now covers the grade: the gate asks for the
 *                   baseline again (this is the retry);
 *   resolved      — a completed baseline placed the learner.
 * The gate re-asks the bank on every prepare without a baseline, so the
 * retry needs no job: the first prepare after an adequate bank is imported
 * answers `baseline_required`.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, eq, sql } from "drizzle-orm";
import { learners } from "@aivo/db";
import type { PlacementDeferral } from "@aivo/lesson-shell";
import { normalizeGradeBand } from "@aivo/scoring";

export const PLACEMENT_DEFERRAL_VERSION = "placement-deferral/1" as const;
/** The key on `learners.curriculum_alignment`. */
export const PLACEMENT_DEFERRAL_KEY = "placement_deferral" as const;
/** assessment-svc's internal coverage answer (routes/baseline-coverage.ts there). */
export const BASELINE_BANK_COVERAGE_PATH = "/api/assessments/baseline/internal/bank-coverage";
export const BASELINE_COVERAGE_VERSION = "baseline-coverage/1";
/** Coverage probe budget: prepare latency matters, and no answer keeps the gate. */
export const BASELINE_COVERAGE_TIMEOUT_MS = 1_500;

/** What the bank can measure for one grade, as assessment-svc answered it. */
export interface BaselineBankCoverage {
  /** true = a baseline can start; false = it cannot (defer); null = no verdict. */
  measurable: boolean | null;
  reason: string;
  grade: string | null;
  bank: { bankId: string; version: string } | null;
  selection: string | null;
}

export type PlacementDeferralStatus = "deferred" | "baseline_due" | "resolved";

export interface PlacementDeferralMarker {
  version: typeof PLACEMENT_DEFERRAL_VERSION;
  status: PlacementDeferralStatus;
  reason: PlacementDeferral["reason"];
  /** `learners.grade_level` when placement was deferred (the grade /start judges). */
  enrolledGrade: string;
  /** The band the lesson is delivered at: the enrolled grade's entry level. */
  entryLevel: string;
  /** The bank that could not measure the grade, when one was servable. */
  bank: { bankId: string; version: string } | null;
  selection: string | null;
  deferredAt: string;
  retry: "when_bank_covers_grade";
  /** status baseline_due: when the bank was first found to cover the grade. */
  coverageFoundAt?: string;
  /** status resolved: when a completed baseline was first seen. */
  resolvedAt?: string;
}

const STATUSES: readonly PlacementDeferralStatus[] = ["deferred", "baseline_due", "resolved"];

/** The marker on a curriculum_alignment blob, or null when absent/malformed. */
export function readPlacementDeferralMarker(alignment: unknown): PlacementDeferralMarker | null {
  if (!alignment || typeof alignment !== "object") return null;
  const m = (alignment as Record<string, unknown>)[PLACEMENT_DEFERRAL_KEY];
  if (!m || typeof m !== "object") return null;
  const r = m as Record<string, unknown>;
  if (
    r.version !== PLACEMENT_DEFERRAL_VERSION ||
    !STATUSES.includes(r.status as PlacementDeferralStatus) ||
    typeof r.enrolledGrade !== "string" ||
    typeof r.entryLevel !== "string" ||
    typeof r.deferredAt !== "string"
  ) {
    return null;
  }
  return r as unknown as PlacementDeferralMarker;
}

export type BaselineGateDecision =
  /** The gate does not apply (baseline complete, or homework mode). */
  | { kind: "pass"; markerWrite: PlacementDeferralMarker | null }
  /** Ask for the baseline (the bank can measure the grade, or there is no verdict). */
  | { kind: "baseline_required"; markerWrite: PlacementDeferralMarker | null }
  /** Serve a first lesson at the entry level; placement is deferred. */
  | { kind: "placement_deferred"; marker: PlacementDeferralMarker; markerWrite: PlacementDeferralMarker | null };

/**
 * THE baseline-gate decision, shared by /prepare (the serve authority, which
 * also persists `markerWrite`) and the /tutors readiness projection (which
 * only reads the verdict). Pure.
 */
export function decideBaselineGate(input: {
  mode: "lesson" | "homework";
  baselineCompleted: boolean;
  /** `learners.grade_level` — the grade the baseline /start judges. */
  enrolledGrade: string | null;
  /** assessment-svc's answer; null when it was not asked or gave none. */
  coverage: BaselineBankCoverage | null;
  existingMarker: PlacementDeferralMarker | null;
  now: Date;
}): BaselineGateDecision {
  const at = input.now.toISOString();
  const existing = input.existingMarker;
  if (input.baselineCompleted) {
    const resolves = existing && existing.status !== "resolved";
    return { kind: "pass", markerWrite: resolves ? { ...existing, status: "resolved", resolvedAt: at } : null };
  }
  if (input.mode !== "lesson") return { kind: "pass", markerWrite: null };

  const enrolledGrade = typeof input.enrolledGrade === "string" && input.enrolledGrade.trim() ? input.enrolledGrade.trim() : null;
  const entryLevel = normalizeGradeBand(enrolledGrade);
  const coverage = input.coverage;

  if (enrolledGrade && entryLevel && coverage?.measurable === false) {
    if (existing && existing.status === "deferred" && existing.enrolledGrade === enrolledGrade) {
      return { kind: "placement_deferred", marker: existing, markerWrite: null };
    }
    const marker: PlacementDeferralMarker = {
      version: PLACEMENT_DEFERRAL_VERSION,
      status: "deferred",
      reason: coverage.reason === "no_servable_bank" ? "no_servable_bank" : "bank_cannot_measure_grade",
      enrolledGrade,
      entryLevel,
      bank: coverage.bank,
      selection: coverage.selection,
      // A grade change while deferred keeps the first deferral's time.
      deferredAt: existing?.status === "deferred" ? existing.deferredAt : at,
      retry: "when_bank_covers_grade",
    };
    return { kind: "placement_deferred", marker, markerWrite: marker };
  }

  // The bank can measure the grade — or nobody said it cannot. The retry:
  // a learner whose placement was deferred is asked for the baseline again.
  const retry = coverage?.measurable === true && existing?.status === "deferred";
  return {
    kind: "baseline_required",
    markerWrite: retry ? { ...existing!, status: "baseline_due", coverageFoundAt: at, bank: coverage!.bank } : null,
  };
}

/**
 * The alignment a deferred-placement lesson plans with: the enrolled grade's
 * entry level, and NO delivery band, per-subject band or placement status —
 * nothing measured one, so nothing may steer the level (and no subject turns
 * into a placement probe). Every other key (curriculum source, …) is kept.
 */
export function placementFreeAlignment(
  alignment: Record<string, unknown>,
  marker: PlacementDeferralMarker,
): Record<string, unknown> {
  const {
    delivery_level: _deliveryLevel,
    delivery_levels: _deliveryLevels,
    delivery_levels_status: _deliveryLevelsStatus,
    ...rest
  } = alignment;
  return { ...rest, grade_band: marker.entryLevel };
}

/** The learner-safe wire block for a `placement_deferred` prepare. */
export function placementDeferralWire(marker: PlacementDeferralMarker): PlacementDeferral {
  return {
    state: "deferred",
    reason: marker.reason,
    enrolledGrade: marker.enrolledGrade,
    entryLevel: marker.entryLevel,
    retry: marker.retry,
    deferredAt: marker.deferredAt,
  };
}

/**
 * Persist a marker transition on `learners.curriculum_alignment` — ONLY that
 * key (jsonb_set), so a concurrent placement write to another key is never
 * clobbered, and ONLY when the stored (status, enrolledGrade) differs from
 * the new one, so two racing prepares write it once and a repeat is a no-op.
 * Returns whether a row changed.
 */
export async function writePlacementDeferralMarker(
  db: any,
  learnerId: string,
  marker: PlacementDeferralMarker,
): Promise<boolean> {
  const stored = sql`${learners.curriculumAlignment} -> ${PLACEMENT_DEFERRAL_KEY}`;
  const rows = await db
    .update(learners)
    .set({
      curriculumAlignment: sql`jsonb_set(coalesce(${learners.curriculumAlignment}, '{}'::jsonb), ${`{${PLACEMENT_DEFERRAL_KEY}}`}::text[], ${JSON.stringify(marker)}::jsonb, true)`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(learners.id, learnerId),
        sql`(coalesce(${stored} ->> 'status', '') <> ${marker.status} OR coalesce(${stored} ->> 'enrolledGrade', '') <> ${marker.enrolledGrade})`,
      ),
    )
    .returning({ id: learners.id });
  return Array.isArray(rows) && rows.length > 0;
}

/**
 * Ask assessment-svc whether the bank can measure `grade`.
 *
 * HONEST-FAILURE CONTRACT (same as agentic-discovery.ts): an unconfigured
 * ASSESSMENT_SVC_URL, a missing service token, a non-2xx, a timeout or a
 * malformed body all resolve to null — never a thrown error, and never an
 * invented `measurable: false`. Null keeps the `baseline_required` gate.
 */
export async function fetchBaselineBankCoverage(
  grade: string | null,
  deps: { fetchImpl?: typeof fetch; env?: Record<string, string | undefined> } = {},
): Promise<BaselineBankCoverage | null> {
  const env = deps.env ?? process.env;
  const doFetch = deps.fetchImpl ?? fetch;
  const g = typeof grade === "string" && grade.trim() ? grade.trim() : null;
  // staging/production load ASSESSMENT_SVC_URL from the aivo-svc-urls ConfigMap.
  const base = (env.ASSESSMENT_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
  // The platform's server→service auth: x-service-token, with the shared
  // dev default outside production (assessment-svc refuses any token when
  // it has none configured, so the dev default never opens it by itself).
  const token = internalSenderSecret("INTERNAL_SERVICE_TOKEN", env);
  if (!g || !base || !token) return null;
  try {
    const res = await doFetch(`${base}${BASELINE_BANK_COVERAGE_PATH}?grade=${encodeURIComponent(g)}`, {
      headers: { "x-service-token": token, "x-internal-service": "learning-svc", accept: "application/json" },
      signal: AbortSignal.timeout(BASELINE_COVERAGE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || body.version !== BASELINE_COVERAGE_VERSION) return null;
    const measurable = body.measurable;
    if (measurable !== true && measurable !== false && measurable !== null) return null;
    const bank =
      body.bank && typeof body.bank === "object" &&
      typeof (body.bank as Record<string, unknown>).bankId === "string" &&
      typeof (body.bank as Record<string, unknown>).version === "string"
        ? { bankId: (body.bank as { bankId: string }).bankId, version: (body.bank as { version: string }).version }
        : null;
    return {
      measurable,
      reason: typeof body.reason === "string" ? body.reason : "unknown",
      grade: typeof body.grade === "string" ? body.grade : g,
      bank,
      selection: typeof body.selection === "string" ? body.selection : null,
    };
  } catch {
    return null;
  }
}
