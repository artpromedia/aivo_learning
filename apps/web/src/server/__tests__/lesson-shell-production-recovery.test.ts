import { test, expect } from "vitest";
import { assertLocalLessonRuntime } from "../services/lesson-shell/local-runtime";

test.each([{}, { NODE_ENV: "production" }, { NODE_ENV: "production", AIVO_ENABLE_ADAPTIVE_PLANNER: "false" },
  { NODE_ENV: "test", APP_ENV: "production" }, { NODE_ENV: "development", VERCEL_ENV: "preview" }])("legacy local sessions fail closed in deployments (%j)", env => {
  expect(() => assertLocalLessonRuntime(env)).toThrow("cannot serve deployed learners");
});
test.each(["test", "development"])("explicit %s permits existing local fixtures", NODE_ENV => {
  expect(() => assertLocalLessonRuntime({ NODE_ENV })).not.toThrow();
});
