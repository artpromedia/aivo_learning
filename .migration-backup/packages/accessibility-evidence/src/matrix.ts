/**
 * AIVO Evidence Program — accessibility test MATRIX (EVIDENCE-A11Y-MATRIX §1/§4).
 *
 * The legacy store (index.ts / results.json) is the public-ACR journey evidence.
 * THIS module is the release-gating matrix: the (AT configuration × surface)
 * grid, where every recorded result binds the EXACT build it was tested on —
 * app version, Git SHA, signed build id, OS/device/browser, AT + version,
 * journey, result, issue references, evaluator, date, and an evidence reference.
 *
 * Two invariants make the matrix un-gameable, and they are the whole point:
 *
 *  1. AN UNTESTED COMBINATION REMAINS UNTESTED. Coverage is computed for a
 *     specific release SHA; a required (config × surface) with no
 *     binding-complete, non-stale, passing/partial result AT THAT SHA is
 *     `untested`. Absence is never a pass.
 *
 *  2. A PASS REQUIRES THE FULL BINDING. A passes/partial row missing any of
 *     appVersion / gitSha / signedBuildId / evaluator / evaluatedAt / evidenceRef
 *     is a store problem AND is treated as untested for coverage. You cannot
 *     claim a cell green with half its provenance.
 *
 * results.json ships EMPTY, so at any real release SHA every required combo is
 * untested and the launch gate fails closed until real matrix evidence lands.
 */
import rawMatrix from "./matrix.json" with { type: "json" };
import type { A11yResultValue } from "./index.js";

/** AT configurations (EVIDENCE-A11Y-MATRIX §1 rows A1-A15). */
export const MATRIX_CONFIGS = [
  "voiceover",
  "talkback",
  "nvda",
  "jaws",
  "switch_os",
  "switch_hid",
  "keyboard",
  "magnification",
  "text_scaling",
  "high_contrast",
  "reduced_motion",
  "captions",
  "aac_companion",
  "eye_gaze",
  "head_pointer",
] as const;
export type MatrixConfig = (typeof MATRIX_CONFIGS)[number];

/** Surfaces (EVIDENCE-A11Y-MATRIX §1 columns S1-S9). */
export const MATRIX_SURFACES = [
  "s1_onboarding",
  "s2_learner_home",
  "s3_lesson_shell",
  "s4_help_ladder",
  "s5_break_calm",
  "s6_rewards",
  "s7_focus_chrome",
  "s8_parent_dashboard",
  "s9_teacher_iep",
] as const;
export type MatrixSurface = (typeof MATRIX_SURFACES)[number];

/** Per-cell coverage status. "untested" and "stale" are never a pass. */
export type MatrixCoverage = "tested" | "partial" | "stale" | "untested";

/** Weeks after which a matrix cell is stale and must be re-run (§1 discipline). */
export const MATRIX_STALE_WEEKS = 6;

/**
 * A fully-bound matrix result. Every field of the exact build the result was
 * observed on is present, so an ACR can name the build it evidences (§4.1).
 */
export interface MatrixResult {
  config: MatrixConfig;
  surface: MatrixSurface;
  product: "web" | "mobile";
  os: string;
  device: string;
  browser: string | null;
  assistiveTechnology: string;
  atVersion: string | null;
  journey: string;
  appVersion: string;
  /** The exact Git SHA the result was observed on. */
  gitSha: string;
  /** The signed build id (mobile) or build fingerprint (web). */
  signedBuildId: string;
  result: A11yResultValue;
  issueRefs: string[];
  evaluator: string;
  /** YYYY-MM-DD. */
  evaluatedAt: string | null;
  /** A human-verifiable reference to the recorded evidence (report id / clip). */
  evidenceRef: string | null;
}

export interface MatrixStore {
  note: string;
  results: MatrixResult[];
}

export const A11Y_MATRIX = rawMatrix as unknown as MatrixStore;

export function matrixResults(): MatrixResult[] {
  return A11Y_MATRIX.results;
}

/**
 * The learner-critical AT configurations a release must cover, and the
 * learner-critical surfaces (S2-S7). Their cross product is the required-combo
 * set the launch gate checks: an external third-party audit of exactly these
 * surfaces is required to publish a "supports" claim (§4.3).
 */
export const REQUIRED_CONFIGS: readonly MatrixConfig[] = [
  "voiceover",
  "talkback",
  "nvda",
  "switch_os",
  "keyboard",
  "aac_companion",
];
export const REQUIRED_SURFACES: readonly MatrixSurface[] = [
  "s2_learner_home",
  "s3_lesson_shell",
  "s4_help_ladder",
  "s5_break_calm",
  "s6_rewards",
  "s7_focus_chrome",
];

/** The required (config × surface) combos, computed from the two rosters. */
export function requiredCombos(): { config: MatrixConfig; surface: MatrixSurface }[] {
  const out: { config: MatrixConfig; surface: MatrixSurface }[] = [];
  for (const config of REQUIRED_CONFIGS) for (const surface of REQUIRED_SURFACES) out.push({ config, surface });
  return out;
}

/** A passes/partial result is bindable only with its full exact-build provenance. */
export function bindingComplete(r: Omit<MatrixResult, "surface">): boolean {
  if (r.result !== "passes" && r.result !== "partial") return false;
  return (
    [r.appVersion, r.signedBuildId, r.evaluator, r.evidenceRef, r.os, r.device, r.assistiveTechnology, r.journey].every(nonEmpty) &&
    /^[0-9a-f]{40}$/i.test(r.gitSha) &&
    validTestDate(r.evaluatedAt) &&
    Array.isArray(r.issueRefs) &&
    (r.result !== "partial" || r.issueRefs.some(nonEmpty))
  );
}

const nonEmpty = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

function validTestDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

/** True when a result's test date is older than the staleness window. */
export function isStale(r: Pick<MatrixResult, "evaluatedAt">, asOfIso: string): boolean {
  if (!validTestDate(r.evaluatedAt)) return true;
  const evaluated = Date.parse(`${r.evaluatedAt}T00:00:00Z`);
  const asOf = Date.parse(asOfIso);
  if (Number.isNaN(evaluated) || Number.isNaN(asOf)) return true;
  return evaluated > asOf || asOf - evaluated > MATRIX_STALE_WEEKS * 7 * 86_400_000;
}

/**
 * Coverage for one (config × surface) at a specific release SHA. Only a
 * binding-complete, same-SHA, non-stale row counts; a `fails` row or any
 * absence is `untested`. `partial` (with issue refs) is reported as `partial`,
 * never rounded up to tested.
 */
export function cellCoverage(
  config: MatrixConfig,
  surface: MatrixSurface,
  sha: string,
  asOfIso: string,
  rows: MatrixResult[] = matrixResults(),
): MatrixCoverage {
  const matching = rows.filter((r) => r.config === config && r.surface === surface && r.gitSha === sha);
  // An older pass cannot erase a failed or malformed observation of the same candidate.
  if (matching.some((r) => r.result === "fails" || (r.result !== "not_yet_tested" && !bindingComplete(r)))) return "untested";
  const candidates = matching.filter(bindingComplete);
  if (candidates.length === 0) return "untested";
  const fresh = candidates.filter((r) => !isStale(r, asOfIso));
  if (fresh.length === 0) return "stale";
  if (fresh.some((r) => r.result === "partial")) return "partial";
  return "tested";
}

export interface MatrixCoverageReport {
  sha: string;
  total: number;
  satisfied: number;
  /** Combos that are not `tested` at this SHA, with their status. */
  unsatisfied: { config: MatrixConfig; surface: MatrixSurface; status: MatrixCoverage }[];
  complete: boolean;
}

/**
 * Coverage across every required combo at a release SHA. `complete` is true only
 * when EVERY required combo is `tested` (partial, stale and untested all leave
 * it false). This is the launch gate's accessibility input.
 */
export function matrixCoverageForSha(
  sha: string,
  asOfIso: string,
  rows: MatrixResult[] = matrixResults(),
  combos: { config: MatrixConfig; surface: MatrixSurface }[] = requiredCombos(),
): MatrixCoverageReport {
  const unsatisfied: MatrixCoverageReport["unsatisfied"] = [];
  let satisfied = 0;
  for (const c of combos) {
    const status = cellCoverage(c.config, c.surface, sha, asOfIso, rows);
    if (status === "tested") satisfied += 1;
    else unsatisfied.push({ config: c.config, surface: c.surface, status });
  }
  return { sha, total: combos.length, satisfied, unsatisfied, complete: unsatisfied.length === 0 };
}

/** Structural honesty problems in the matrix store (mirrors storeProblems). */
export function matrixProblems(rows: MatrixResult[] = matrixResults()): string[] {
  const problems: string[] = [];
  for (const r of rows) {
    const id = `${r.config}/${r.surface}`;
    if (!(MATRIX_CONFIGS as readonly string[]).includes(r.config)) problems.push(`${id}: unknown config`);
    if (!(MATRIX_SURFACES as readonly string[]).includes(r.surface)) problems.push(`${id}: unknown surface`);
    // An untested row must never carry a date or claim provenance.
    if (r.result === "not_yet_tested" && r.evaluatedAt !== null) {
      problems.push(`${id}: not_yet_tested must not carry evaluatedAt`);
    }
    // A passes/partial row must be fully bound to its exact build.
    if ((r.result === "passes" || r.result === "partial") && !bindingComplete(r)) {
      problems.push(`${id}: ${r.result} result missing full exact-build binding (appVersion/gitSha/signedBuildId/evaluator/evaluatedAt/evidenceRef${r.result === "partial" ? "/issueRefs" : ""})`);
    }
  }
  return problems;
}
