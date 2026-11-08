import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  EMPTY_WORK,
  canSubmit,
  completionSaveKey,
  feedbackFor,
  independentCorrectCount,
  submissionFor,
  voicePathFor,
  type KStep,
} from "../components/kindergarten/kModel.ts";

const step: KStep = {
  stepId: "s1", taskId: "math-k-form-01", taskVersion: 1, phase: "formative_check", interaction: "multiple_choice",
  functioningLevel: "STANDARD", prompt: "How many?", supports: [], assets: [], choices: [{ id: "c1", label: "5" }],
};

test("native K model keeps the web rules: no wrong state, no reveal on summatives", () => {
  assert.equal(feedbackFor("formative_check", "incorrect"), "tryTogether");
  assert.equal(feedbackFor("summative", "correct"), "teacherWillCheck");
  assert.equal(canSubmit(step, EMPTY_WORK), false);
  assert.equal(canSubmit(step, { ...EMPTY_WORK, selectedChoiceId: "c1" }), true);
  assert.equal(voicePathFor("unavailable"), "tap");
  assert.equal(completionSaveKey("pending"), "saving");
  assert.equal(independentCorrectCount([{ stepId: "a", phase: "guided_practice", result: "correct", supported: false }]), 0);
  assert.equal("correct" in submissionFor(step, { ...EMPTY_WORK, selectedChoiceId: "c1" }), false);
});

test("native kModel is the web kModel (only the provenance comment differs)", () => {
  const strip = (p: string) => readFileSync(p, "utf8").replace(/^ \* Mirrored .*$/m, "");
  const here = import.meta.dirname;
  assert.equal(
    strip(join(here, "../components/kindergarten/kModel.ts")),
    strip(join(here, "../../../web/src/components/learner/kindergarten/kModel.ts")),
  );
});

test("every mobile locale carries the K catalog with the English key set", () => {
  const dir = join(import.meta.dirname, "../messages");
  const keys = (o: Record<string, unknown>, p = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]));
  const en = keys(JSON.parse(readFileSync(join(dir, "en.json"), "utf8")).learner.kindergarten).sort();
  for (const l of ["ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const k = JSON.parse(readFileSync(join(dir, `${l}.json`), "utf8")).learner.kindergarten;
    assert.deepEqual(keys(k).sort(), en, l);
  }
});
