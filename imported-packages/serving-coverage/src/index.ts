/**
 * @aivo/serving-coverage — read-only, typed access to the serving coverage
 * matrix, the model-program truth record and the adaptive-promise release
 * evidence, for admin surfaces (Workstream 8 Admin 1/2/4).
 *
 * The JSON files under data/ are byte-for-byte copies of
 *   ml/evals/coverage/supported-matrix.json
 *   docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json
 * kept in sync by scripts/ci/check-serving-coverage-sync.mjs (CI fails on
 * drift). release-evidence.adaptive-promise.json is authored here and is
 * the ONLY place the five release labels live. Nothing in this package can
 * change a qualification state: a registry entry is not a qualification,
 * and the matrix's own state definitions are rendered verbatim.
 */
import matrixRaw from "../data/supported-matrix.json" with { type: "json" };
import truthRaw from "../data/model-program-truth.json" with { type: "json" };
import releaseRaw from "../data/release-evidence.adaptive-promise.json" with { type: "json" };

export type CoverageState = "supported" | "evaluated-limited" | "unsupported";

export interface CoverageEvidence {
  scorecardId: string;
  path: string;
  evaluatedAt: string;
  evalSuiteVersion: string;
  runtimeImageDigest: string;
  hardware: string;
  categoriesPassed: number;
  categoriesTotal: number;
  failedCategories: string[];
  servingCeilingSource: string;
}

export interface CoverageCell {
  subject: string;
  gradeBand: string;
  language: string;
  jurisdiction: string;
  curriculum: string;
  state: CoverageState;
  reason: string;
  evidence?: string[];
}

export interface CoveragePool {
  defaultState: CoverageState;
  defaultReason: string;
  modalities: Record<string, { state: CoverageState; reason: string; evidence?: string[] }>;
  cells: CoverageCell[];
}

export interface CoverageMatrix {
  kind: string;
  version: string;
  states: Record<CoverageState, string>;
  evidence: CoverageEvidence[];
  pools: Record<string, CoveragePool>;
}

export const COVERAGE_MATRIX = matrixRaw as unknown as CoverageMatrix;

export interface ModelProgramTruth {
  schemaVersion?: string;
  overallProductionDecision: string;
  servingPlaneStatus?: { status?: string; [k: string]: unknown };
  productionPromotionStatus?: { status?: string; [k: string]: unknown };
  [k: string]: unknown;
}

export const MODEL_PROGRAM_TRUTH = truthRaw as unknown as ModelProgramTruth;

export type ReleaseLabelState = "complete" | "partial" | "passing" | "hold" | "not_yet" | "not_started";

export interface ReleaseLabel {
  key: "source_implemented" | "integration_tested" | "serving_qualified" | "production_authorized" | "outcomes_measured";
  title: string;
  state: ReleaseLabelState;
  detail: string;
  owner: string;
  receipt: string;
}

export interface ReleaseEvidence {
  kind: string;
  program: string;
  candidate: { auditedBaseline: string; note: string };
  labels: ReleaseLabel[];
  dependencies: Array<{ role: string; action: string; receipt: string; state: "open" | "done" }>;
  flags: Array<{ name: string; expected: string; observed: string }>;
  handoffStatement: string;
}

export const ADAPTIVE_PROMISE_RELEASE_EVIDENCE = releaseRaw as unknown as ReleaseEvidence;

/** Subject keys the matrix uses, per canonical tutor subject key. */
const SUBJECT_KEY_TO_MATRIX: Record<string, string> = {
  math: "math",
  ela: "ela",
  reading: "ela",
  writing: "ela",
  science: "science",
  history: "social_studies",
  social_studies: "social_studies",
  coding: "coding",
  speech: "speech",
  sel: "sel",
  geography: "geography",
  music: "music",
  pe: "pe",
  languages: "languages",
  stem: "stem",
  life_skills: "life_skills",
  creative: "creative",
};

export interface TutorCoverageRow {
  tutorSlug: string;
  name: string;
  subject: string;
  /** Cells on file for this tutor's subject across every pool. */
  cells: Array<CoverageCell & { pool: string }>;
  /** Best state among the tutor's cells (supported > evaluated-limited > unsupported). */
  servingState: CoverageState;
  /** Scope on file: grade bands / languages / curricula the cells name, or none. */
  scopeOnFile: string;
  evidence: CoverageEvidence[];
  blocking: string[];
  trafficStage: "none" | "pilot_ceiling" | "authorized";
}

const STATE_RANK: Record<CoverageState, number> = { supported: 2, "evaluated-limited": 1, unsupported: 0 };

export function coverageRowsForTutors(
  tutors: ReadonlyArray<{ slug: string; name: string; subject: string; subjectKey: string | null }>,
  matrix: CoverageMatrix = COVERAGE_MATRIX,
): TutorCoverageRow[] {
  const evidenceByPath = new Map(matrix.evidence.map((e) => [e.path, e]));
  return tutors.map((t) => {
    const matrixSubject = t.subjectKey ? SUBJECT_KEY_TO_MATRIX[t.subjectKey] ?? t.subjectKey : null;
    const cells: TutorCoverageRow["cells"] = [];
    for (const [pool, p] of Object.entries(matrix.pools)) {
      for (const c of p.cells) if (matrixSubject && c.subject === matrixSubject) cells.push({ ...c, pool });
    }
    const servingState = cells.reduce<CoverageState>((best, c) => (STATE_RANK[c.state] > STATE_RANK[best] ? c.state : best), "unsupported");
    const evidence = cells.flatMap((c) => (c.evidence ?? []).map((p) => evidenceByPath.get(p)).filter((e): e is CoverageEvidence => !!e));
    const blocking = cells.filter((c) => c.state !== "supported").map((c) => c.reason);
    const scope = cells.length
      ? [...new Set(cells.map((c) => `${c.gradeBand} · ${c.language} · ${c.curriculum}`))].join("; ")
      : "no serving scope on file";
    return {
      tutorSlug: t.slug,
      name: t.name,
      subject: t.subject,
      cells,
      servingState,
      scopeOnFile: scope,
      evidence: [...new Map(evidence.map((e) => [e.scorecardId, e])).values()],
      blocking: blocking.length ? blocking : [matrix.pools["aivo-tutor"]?.defaultReason ?? "No serving-path evaluation evidence for this scope."],
      trafficStage: (servingState === "supported" ? "authorized" : servingState === "evaluated-limited" ? "pilot_ceiling" : "none") as TutorCoverageRow["trafficStage"],
    };
  }).sort((a, b) => STATE_RANK[b.servingState] - STATE_RANK[a.servingState]);
}

/** Matrix-wide counts for the legend. */
export function coverageCounts(matrix: CoverageMatrix = COVERAGE_MATRIX): Record<CoverageState, number> {
  const counts: Record<CoverageState, number> = { supported: 0, "evaluated-limited": 0, unsupported: 0 };
  for (const p of Object.values(matrix.pools)) for (const c of p.cells) counts[c.state] += 1;
  return counts;
}

/** Grade band the matrix uses for a single enrolled/target grade. */
export function matrixGradeBandFor(grade: string | null | undefined): string | null {
  if (!grade) return null;
  const g = grade.trim().toUpperCase();
  if (g === "K" || g === "PRE_K" || g === "PRE-K") return "K-2";
  const n = Number(g.split("-")[0]);
  if (!Number.isInteger(n)) return null;
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  if (n <= 12) return "9-12";
  return null;
}

export interface CoverageScope {
  pool: string;
  /** Canonical tutor subject key (@aivo/scoring), e.g. "science". */
  subjectKey: string | null;
  /** Target grade of the objective (not the delivery band). */
  targetGrade: string | null;
  /** Instruction language, e.g. "en". */
  language: string;
  /** Modality of the served content ("text" for the lesson shell). */
  modality: string;
  jurisdiction?: string | null;
  curriculum?: string | null;
}

export interface CoverageCellDecision {
  matrixVersion: string;
  /** The cell's state, or the pool default when no cell covers the scope. */
  cellState: CoverageState;
  /** `<pool>/<subject>/<band>/<language>/<jurisdiction>/<curriculum>` or null when no cell matched. */
  cellRef: string | null;
  modalityState: CoverageState;
  reason: string;
  matched: boolean;
}

/**
 * Read the ONE matrix cell covering a serving scope (Child-Profile Adaptive
 * Teaching pack — A02). A scope no cell names reads the pool default, never
 * an optimistic guess; a jurisdiction/curriculum the caller does not know is
 * NOT assumed to match a cell that names one, so an unknown curriculum can
 * never inherit another curriculum's qualification. The effective state is
 * the weaker of the cell and the modality.
 */
export function coverageCellFor(scope: CoverageScope, matrix: CoverageMatrix = COVERAGE_MATRIX): CoverageCellDecision {
  const pool = matrix.pools[scope.pool];
  if (!pool) {
    return { matrixVersion: matrix.version, cellState: "unsupported", cellRef: null, modalityState: "unsupported", reason: `pool "${scope.pool}" is not in the coverage matrix`, matched: false };
  }
  const modality = pool.modalities[scope.modality];
  const modalityState: CoverageState = modality?.state ?? "unsupported";
  const subject = scope.subjectKey ? SUBJECT_KEY_TO_MATRIX[scope.subjectKey] ?? scope.subjectKey : null;
  const band = matrixGradeBandFor(scope.targetGrade);
  const cell = subject && band
    ? pool.cells.find(
        (c) =>
          c.subject === subject &&
          c.gradeBand === band &&
          c.language === scope.language &&
          scope.jurisdiction != null && c.jurisdiction === scope.jurisdiction &&
          scope.curriculum != null && c.curriculum === scope.curriculum,
      )
    : undefined;
  if (!cell) {
    return {
      matrixVersion: matrix.version,
      cellState: pool.defaultState,
      cellRef: null,
      modalityState,
      reason: `no coverage cell names ${subject ?? "an unknown subject"} / ${band ?? "an unknown band"} / ${scope.language} / ${scope.jurisdiction ?? "unknown jurisdiction"} / ${scope.curriculum ?? "unknown curriculum"}: ${pool.defaultReason}`,
      matched: false,
    };
  }
  const weaker = STATE_RANK[modalityState] < STATE_RANK[cell.state] ? modalityState : cell.state;
  return {
    matrixVersion: matrix.version,
    cellState: weaker,
    cellRef: `${scope.pool}/${cell.subject}/${cell.gradeBand}/${cell.language}/${cell.jurisdiction}/${cell.curriculum}`,
    modalityState,
    reason: weaker === cell.state ? cell.reason : (modality?.reason ?? cell.reason),
    matched: true,
  };
}
