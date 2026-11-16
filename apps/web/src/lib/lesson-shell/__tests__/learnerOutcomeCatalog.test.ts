import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PREPARE_STATUSES, RESUME_UNAVAILABLE_REASONS, TASK_PURPOSES } from "@aivo/lesson-shell/client";
import { resolveLearnerOutcome, type LearnerOutcomeInput } from "../learnerOutcome";

const directory = path.resolve(__dirname, "../../../../../../docs/adaptive-learning/fixtures/learner-experience");
const inputs: LearnerOutcomeInput[] = readdirSync(directory).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(readFileSync(path.join(directory, name), "utf8")).input);
const reasons = ["baseline_required", "consent_required", "not_entitled", "support_not_ready", "no_inventory", "objective_unaligned", "model_unqualified", "placement_deferred", "future_reason"];
for (const state of ["ready", "practice_only", "preparing", "unavailable", "locked"] as const) {
  for (const reason of [[], ...reasons.map((r) => [r]), ["placement_deferred", "no_inventory"]]) {
    inputs.push({ readiness: { state, reasons: reason, objective: null, preparation: null, nextBasis: "fresh_start", asOf: "", etag: "" } });
  }
}
for (const prepareStatus of PREPARE_STATUSES) inputs.push({ prepareStatus });
for (const reason of RESUME_UNAVAILABLE_REASONS) inputs.push({ resume: { status: "unavailable", reason } });
for (const purpose of TASK_PURPOSES) {
  inputs.push({ step: { purpose } }, { step: { purpose }, answer: { validity: "access_barrier" } });
}
inputs.push({ sync: "syncing" }, { lessonGoal: { goal: "Energy", role: "bridge", warmUp: null, supports: [] }, step: { purpose: "teaching" } });

describe("learner outcome catalog coverage", () => {
  it.each(["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"])("every emitted key exists in %s", (locale) => {
    const messages = JSON.parse(readFileSync(path.resolve(process.cwd(), `messages/${locale}.json`), "utf8"));
    for (const input of inputs) {
      const result = resolveLearnerOutcome(input);
      for (const key of [result.learner.messageKey, result.learner.primary.labelKey, result.learner.secondary?.labelKey, result.adult.reasonKey].filter((k): k is string => !!k)) {
        const value = key.split(".").reduce((current, part) => current?.[part], messages);
        expect(typeof value, key).toBe("string");
        expect(value.length, key).toBeGreaterThan(0);
      }
    }
  });
});
