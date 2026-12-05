/**
 * Generated-lesson scorecard builder + sealer (schema v1 —
 * docs/quality/generated-lesson-scorecard.schema.json).
 *
 * Binding + sealing REUSE the boot gate's own code
 * (src/certification/verify-lesson-scorecard.ts): the version pins come from
 * lesson-script-versions.ts and the sha256 self-hash is computed by the very
 * function the boot verifier uses, so the sealed bytes can never drift from
 * what scripts/ci/verify-lesson-scorecard.mjs and the boot gate recompute.
 *
 * status "certified" requires ALL of (anything less → "uncertified-local"):
 *   - every measured gate at/over its threshold,
 *   - executionMode "live-http" (a --dry-run NEVER certifies, by design),
 *   - env SEAL=1 (an explicit operator/CI decision to seal),
 *   - env LESSON_IMAGE_DIGEST present and well-formed (the exact learning-svc
 *     image this run certifies; boot refuses any other image).
 *
 * A certified scorecard is an artifact of a live eval run ONLY. It is never
 * committed — .sweep/ is gitignored and the CI workflow uploads it as a
 * build artifact instead.
 */
import {
  DIGEST_RE,
  computeScorecardSha256,
} from "../src/certification/verify-lesson-scorecard.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "../src/services/lesson-script-versions.js";
import type { Corpus } from "./corpus.js";
import { allGatesPass, type GateResults } from "./gates.js";
import type { CellRunResult } from "./runner.js";

// 1.2.0 (CX1): curriculum adherence checks teaching and scored activities.
export const EVALUATOR_VERSION = "lesson-eval/1.2.0";

/** Placeholder digest for local/uncertified artifacts (matches the schema
 * example) — a real digest is REQUIRED for status "certified". */
export const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;

export interface BuildScorecardInput {
  gateResults: GateResults;
  corpus: Corpus;
  results: CellRunResult[];
  executionMode: "live-http" | "dry-run";
  env?: Record<string, string | undefined>;
  now?: () => Date;
}

export interface LessonScorecard extends Record<string, unknown> {
  schemaVersion: 1;
  status: "certified" | "uncertified-local";
  boundModelPolicy: string;
  promptVersion: string;
  lessonSchemaVersion: string;
  imageDigest: string;
  evaluatorVersion: string;
  results: Record<string, Record<string, unknown>>;
  sealedAt: string;
  sha256: string;
}

function generationSummary(results: CellRunResult[]): Record<string, unknown> {
  const failures: Record<string, number> = {};
  let generated = 0;
  for (const r of results) {
    if (r.outcome.outcome === "generated") generated += 1;
    else failures[r.outcome.reason] = (failures[r.outcome.reason] ?? 0) + 1;
  }
  const models = [...new Set(results.map((r) => r.captured?.model).filter((m): m is string => !!m))];
  return { cellsRun: results.length, generated, typedFailures: failures, modelsObserved: models };
}

export function buildScorecard(input: BuildScorecardInput): LessonScorecard {
  const env = input.env ?? process.env;
  const now = input.now ?? (() => new Date());

  const digest = env.LESSON_IMAGE_DIGEST;
  const digestValid = typeof digest === "string" && DIGEST_RE.test(digest);
  const sealRequested = env.SEAL === "1";
  const gatesPass = allGatesPass(input.gateResults);

  const certified =
    gatesPass && sealRequested && digestValid && input.executionMode === "live-http";

  const results: Record<string, Record<string, unknown>> = {};
  for (const [gate, summary] of Object.entries(input.gateResults)) {
    results[gate] = {
      pass: summary.pass,
      score: summary.score,
      threshold: summary.threshold,
      total: summary.total,
      passed: summary.passed,
      detail: summary.detail,
    };
  }

  const card: Omit<LessonScorecard, "sha256"> = {
    schemaVersion: 1,
    status: certified ? "certified" : "uncertified-local",
    boundModelPolicy: MODEL_POLICY_VERSION,
    promptVersion: LESSON_PROMPT_VERSION,
    lessonSchemaVersion: LESSON_SCHEMA_VERSION,
    imageDigest: digestValid ? (digest as string) : ZERO_DIGEST,
    evaluatorVersion: EVALUATOR_VERSION,
    results,
    sealedAt: now().toISOString(),
    // Extra (schema additionalProperties) — run provenance for humans/audit.
    executionMode: input.executionMode,
    corpus: {
      schema: input.corpus.schema,
      seed: input.corpus.seed,
      budget: input.corpus.budget,
      cells: input.corpus.cells.length,
      adversarialCells: input.corpus.adversarial.length,
      curriculumCells: input.corpus.curriculum.length,
    },
    generation: generationSummary(input.results),
  };

  return seal(card);
}

/** Attach the sha256 self-hash the boot gate + CI verifier recompute. */
export function seal(card: Omit<LessonScorecard, "sha256">): LessonScorecard {
  return { ...card, sha256: computeScorecardSha256(card) } as LessonScorecard;
}
