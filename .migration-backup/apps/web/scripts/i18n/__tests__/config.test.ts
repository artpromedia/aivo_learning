import { describe, it, expect } from "vitest";
import { SOURCE_LOCALE, TARGET_LOCALES, ALL_LOCALES, modelForNamespace, MODEL_TONE_CRITICAL, MODEL_DEFAULT } from "../config";
import { locales as appLocales } from "@/i18n/request";

describe("config — locale parity with the app", () => {
  it("matches the runtime locale list in src/i18n/request.ts exactly", () => {
    expect([...ALL_LOCALES].sort()).toEqual([...appLocales].sort());
  });

  it("treats English as the source and never a translation target", () => {
    expect(SOURCE_LOCALE).toBe("en");
    expect(TARGET_LOCALES).not.toContain("en");
  });
});

describe("config — model selection", () => {
  it("uses the strongest model for tone-critical surfaces", () => {
    expect(modelForNamespace("learner")).toBe(MODEL_TONE_CRITICAL);
    expect(modelForNamespace("marketing")).toBe(MODEL_TONE_CRITICAL);
  });

  it("uses the default model for the long tail", () => {
    expect(modelForNamespace("admin")).toBe(MODEL_DEFAULT);
    expect(modelForNamespace("integrations")).toBe(MODEL_DEFAULT);
  });

  it("honours an explicit override", () => {
    expect(modelForNamespace("learner", "claude-haiku-4-5")).toBe("claude-haiku-4-5");
  });
});
