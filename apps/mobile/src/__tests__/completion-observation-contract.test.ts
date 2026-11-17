import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * CC-08 — mobile completion contract.
 *
 * What mobile actually does: `TutorStage.tsx` completes a lesson through the
 * Lesson Shell machine (`useLessonSession` → `completeLessonShellSession`),
 * i.e. `POST /api/learning/lesson-shell/:id/complete` with an EMPTY body.
 * Every step answer was already graded SERVER-side by the shell's `answer`
 * route, so the completion call carries no correctness, no counts and no
 * mastery — there is nothing on it a client could escalate. Mobile does NOT
 * use the stage runtime (`useBeatRunner` / `completeLessonStageSession`),
 * so the v2 `LessonCompletionObservation` contract is NOT_APPLICABLE to the
 * mobile path today; the shared stage client is pinned below only so that
 * IF mobile adopts the stage runtime it inherits the same observation-only
 * call.
 *
 * These are source-pinned proofs (the mobile tree is not built in this
 * repo's node test runner): they fail the moment a mobile-only completion
 * call, a body on the shell completion, or a mastery key on the shared
 * clients appears.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const FORBIDDEN = [
  "masteryUpdates",
  "masteryAfter",
  "masteryBefore",
  "masteryScore",
  "masteryLevels",
  "scaffoldLevels",
  "activeAccommodations",
  "correctAnswers",
  "attemptedAnswers",
];

function fnSource(src: string, signature: string): string {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, `${signature} must exist`);
  return src.slice(start, src.indexOf("\n}\n", start));
}

test("mobile completes lessons through the server-graded lesson-shell path (not the stage runtime)", () => {
  const tsconfig = JSON.parse(read("apps/mobile/tsconfig.json")) as {
    compilerOptions: { paths: Record<string, string[]> };
  };
  assert.deepEqual(tsconfig.compilerOptions.paths["@/*"], ["../../apps/web/src/*"]);
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(stage, /from "@\/lib\/lesson-shell\/useLessonSession"/);
  assert.ok(!stage.includes("useBeatRunner"), "mobile stage does not use the beat runner");
  assert.ok(!stage.includes("completeLessonStageSession"), "mobile stage does not call the stage completion");
  // The shell machine is the ONLY completion writer mobile reaches.
  const machine = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(machine, /completeLessonShellSession\(/);
});

test("the lesson-shell completion call carries no body at all — grading happened server-side per step", () => {
  const api = read("apps/web/src/lib/api/lesson-shell.ts");
  const fn = fnSource(api, "export async function completeLessonShellSession(");
  // Signature takes only the session id; the dual-transport call sends `{}`.
  assert.match(fn, /completeLessonShellSession\(\s*sessionId: string,?\s*\)/);
  assert.match(fn, /\/complete`, \{\}\)/);
  for (const key of FORBIDDEN) {
    assert.ok(!fn.includes(key), `completeLessonShellSession must not send ${key}`);
  }
});

test("the shared stage completion client (if mobile ever adopts it) submits observations only", () => {
  const api = read("apps/web/src/lib/api/index.ts");
  const fn = fnSource(api, "export async function completeLessonStageSession(");
  for (const key of FORBIDDEN.filter((k) => k !== "correctAnswers" && k !== "attemptedAnswers")) {
    assert.ok(!fn.includes(key), `completeLessonStageSession must not send ${key}`);
  }
  assert.match(fn, /LessonCompletionObservation/);
  assert.match(fn, /buildCompletionRequestBody\(stats, observation\)/);

  const builder = read("apps/web/src/lib/tutor-stage/completionObservation.ts");
  for (const key of FORBIDDEN.filter((k) => k !== "correctAnswers" && k !== "attemptedAnswers")) {
    assert.ok(!builder.includes(key), `completion builder must not reference ${key}`);
  }
  assert.match(builder, /computeObservationEvidenceHash/);
  assert.match(builder, /contractVersion: LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION/);
  // With an observation present the client-claimed counts are stripped.
  assert.match(builder, /const \{ correctAnswers: _correct, attemptedAnswers: _attempted, \.\.\.counts \} = stats;/);
});

test("no mobile-only completion call bypasses the shared clients", () => {
  const hits = execSync(
    'grep -rn "learning/sessions/.*complete\\|lesson-shell/.*complete\\|masteryUpdates" apps/mobile/src --include=*.ts --include=*.tsx || true',
    { cwd: repo, encoding: "utf8" },
  )
    .split("\n")
    .filter((l) => l && !l.includes("__tests__"));
  assert.deepEqual(hits, []);
});
