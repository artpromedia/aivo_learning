import { describe, it, expect } from "vitest";
import { validateTranslation } from "../validate";

describe("validate — translation gate", () => {
  it("accepts a faithful translation that keeps placeholders, emoji, and brand", () => {
    const v = validateTranslation("Hi {name}! 🌟 Welcome to AIVO Learning", "¡Hola {name}! 🌟 Bienvenido a AIVO Learning");
    expect(v.ok).toBe(true);
    expect(v.reasons).toEqual([]);
  });

  it("rejects a dropped placeholder", () => {
    const v = validateTranslation("Step {step} of {total}", "Paso {step}");
    expect(v.ok).toBe(false);
    expect(v.reasons.some((r) => r.startsWith("dropped-placeholders"))).toBe(true);
  });

  it("rejects a translated do-not-translate term", () => {
    const v = validateTranslation("Your IEP plan", "Tu plan educativo");
    expect(v.ok).toBe(false);
    expect(v.reasons.some((r) => r.startsWith("translated-do-not-translate"))).toBe(true);
  });

  it("rejects an empty candidate", () => {
    expect(validateTranslation("Take a break", "   ").ok).toBe(false);
  });

  it("rejects invalid ICU syntax", () => {
    const v = validateTranslation("Hi {name}", "Hola {name");
    expect(v.ok).toBe(false);
    expect(v.reasons).toContain("invalid-icu-syntax");
  });
});
