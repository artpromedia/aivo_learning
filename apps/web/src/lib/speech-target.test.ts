import { describe, expect, it } from "vitest";
import { speechTargetOf } from "./speech-target";

describe("speechTargetOf", () => {
  it("uses an optional wire target independently of the English UI locale", () => {
    expect(speechTargetOf({ speechTarget: { lang: "es", voiceHint: "Spanish" } }, "en-US"))
      .toEqual({ lang: "es", voiceHint: "Spanish" });
  });

  it("uses the Stage targetVoice before the source language", () => {
    expect(speechTargetOf({ scene: { targetVoice: "es-ES", sources: [{ lang: "es" }] } }, "en-US"))
      .toEqual({ lang: "es-ES" });
  });

  it("uses the Stage source language when targetVoice is absent", () => {
    expect(speechTargetOf({ scene: { sources: [{ lang: "es" }] } })).toEqual({ lang: "es" });
  });

  it("falls back to the session target language and defaults when none exists", () => {
    expect(speechTargetOf({}, "es-MX")).toEqual({ lang: "es-MX" });
    expect(speechTargetOf({})).toBeNull();
  });

  it("ignores malformed optional wire targets and falls back safely", () => {
    expect(speechTargetOf({ speechTarget: { lang: "English!" } }, "es")).toEqual({ lang: "es" });
  });
});
