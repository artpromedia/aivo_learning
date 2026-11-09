import "server-only";

/**
 * Generated-lesson certification identity for the district console
 * (ADR 0014 Decision 6; design "District" lens → Content certification).
 *
 * The card states WHAT is serving and UNDER WHICH sealed scorecard. Every
 * identifier comes from the real serve-mode / certification configuration —
 * there is no fallback identity and nothing is invented:
 *
 *   AIVO_LESSON_SCRIPT_MODE          the serve mode in force
 *                                    (authored_only | llm_preferred | llm_required)
 *   AIVO_FEATURE_GENERATED_LESSONS   back-compat kill switch: explicitly falsy
 *                                    forces authored_only regardless of the mode
 *   LESSON_SCORECARD_PATH            the SEALED scorecard mounted at deploy time
 *                                    (never baked into an image)
 *
 * The scorecard supplies the four identity fields the console shows —
 * boundModelPolicy, promptVersion, lessonSchemaVersion, evaluatorVersion —
 * plus its status and seal time, and only when its own sha256 seal verifies.
 * When no scorecard is readable the card says "not yet certified", which is
 * the truth for every authored_only deployment: the platform default, and the
 * rollback target for any safety/correctness SLO breach.
 *
 * Resolution + verification rules live in ./lesson-certification-verify
 * (pure, unit-tested); this module only supplies env and bytes.
 */
import { readFile } from "node:fs/promises";
import type { AdminSourceResult } from "@aivo/admin-contracts";
import {
  SCORECARD_PATH_ENV,
  composeCertification,
  resolveServeMode,
  verifySealedScorecard,
  type EnvSource,
  type LessonCertificationRead,
  type ScorecardVerdict,
} from "./lesson-certification-verify";

export {
  GENERATED_LESSONS_FLAG_ENV,
  LESSON_SCRIPT_MODES,
  LESSON_SCRIPT_MODE_ENV,
  SCORECARD_PATH_ENV,
  composeCertification,
  resolveServeMode,
  verifySealedScorecard,
} from "./lesson-certification-verify";
export type {
  CertificationReason,
  EnvSource,
  LessonCertificationRead,
  LessonScriptMode,
  ScorecardIdentity,
} from "./lesson-certification-verify";

const SOURCE = "learning-svc config · AIVO_LESSON_SCRIPT_MODE + sealed lesson scorecard";

/**
 * Read the certification posture. Never throws — an unreadable scorecard
 * degrades to "not yet certified" with a machine reason, which is itself the
 * honest answer.
 */
export async function readLessonCertification(
  env: EnvSource = process.env as EnvSource,
  now: Date = new Date(),
  readText: (path: string) => Promise<string> = (p) => readFile(p, "utf8"),
): Promise<AdminSourceResult<LessonCertificationRead>> {
  const readAt = now.toISOString();
  const resolved = resolveServeMode(env);

  const path = env[SCORECARD_PATH_ENV];
  let verdict: ScorecardVerdict | null = null;
  if (path) {
    let text: string | null = null;
    try {
      text = await readText(path);
    } catch {
      text = null;
    }
    verdict = verifySealedScorecard(text);
  }

  const data = composeCertification(resolved, verdict);
  return {
    // The configuration itself always READS (env + an optional mounted file);
    // what it says — unknown mode, no scorecard — travels as data, not as a
    // read failure, so the card can state the real posture.
    state: "ok",
    data,
    source: SOURCE,
    readAt,
    ...(data.sealedAt ? { sourceAsOf: data.sealedAt } : {}),
    methodology: "lessonCertification",
  };
}
