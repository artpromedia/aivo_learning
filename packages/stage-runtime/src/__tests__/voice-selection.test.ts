/** K-T3: tutor voices by instruction language. Fake voice lists only; no speech engine is touched. */
import { describe, expect, it } from "vitest";
import { LANGUAGE_SERVICE_STATES } from "@aivo/content-pack";
import { SUPPORTED_LOCALES, TTS_BCP47 } from "@aivo/i18n-contract";
import {
  TUTOR_VOICE_PREFS,
  pickVoice,
  ttsAvailability,
  tutorVoicePrefs,
  voiceLangFor,
  type VoiceLike,
} from "../voice-selection.js";

const voice = (lang: string, name = `Voice ${lang}`, localService = true): VoiceLike => ({ lang, name, localService });

describe("voiceLangFor", () => {
  it("speaks English exactly as before when the lesson is English or unknown", () => {
    expect(voiceLangFor({ instructionLanguage: "en", tutorDefault: "en-US" })).toBe("en-US");
    expect(voiceLangFor({ tutorDefault: "en-US" })).toBe("en-US");
    expect(voiceLangFor({ instructionLanguage: null, locale: undefined, tutorDefault: "en-US" })).toBe("en-US");
    expect(voiceLangFor({ instructionLanguage: "xx", tutorDefault: "en-US" })).toBe("en-US");
  });

  it("follows the lesson's instruction language, for every locale", () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(voiceLangFor({ instructionLanguage: locale, tutorDefault: "en-US" })).toBe(TTS_BCP47[locale]);
    }
    expect(voiceLangFor({ instructionLanguage: "es-MX", tutorDefault: "en-US" })).toBe("es-MX");
  });

  it("lets the instruction language win over the legacy UI-locale argument", () => {
    // A Spanish UI on an English lesson reads English words in an English voice.
    expect(voiceLangFor({ instructionLanguage: "en", locale: "es", tutorDefault: "en-US" })).toBe("en-US");
    // Without an instruction language the legacy argument still works as before.
    expect(voiceLangFor({ locale: "es", tutorDefault: "en-US" })).toBe("es-ES");
  });
});

describe("tutor pitch and rate", () => {
  it("are each tutor's own whatever the language", () => {
    expect(TUTOR_VOICE_PREFS.nova).toEqual({ pitch: 1.1, rate: 0.95, lang: "en-US" });
    expect(TUTOR_VOICE_PREFS.echo).toEqual({ pitch: 1.0, rate: 0.8, lang: "en-US" });
    expect(Object.keys(TUTOR_VOICE_PREFS)).toHaveLength(14);
    expect(tutorVoicePrefs("unknown-tutor")).toBe(TUTOR_VOICE_PREFS.nova);
  });
});

describe("pickVoice (selection order unchanged)", () => {
  const voices = [voice("en-GB"), voice("de-AT"), voice("de-DE", "Anna"), voice("de-DE", "Microsoft Katja Natural"), voice("ar")];
  it("prefers an exact Natural voice, then exact, then same language in another region", () => {
    expect(pickVoice(voices, "de-DE")?.name).toBe("Microsoft Katja Natural");
    expect(pickVoice([voice("de-DE", "Anna"), voice("de-AT")], "de-DE")?.name).toBe("Anna");
    expect(pickVoice([voice("de-AT")], "de-DE")?.lang).toBe("de-AT");
    expect(pickVoice(voices, "ar-SA")?.lang).toBe("ar");
    expect(pickVoice(voices, "hi-IN")).toBeUndefined();
  });
});

describe("ttsAvailability", () => {
  it("reports the certification record's own LanguageServiceState", () => {
    for (const lang of ["en-US", "de-DE", "hi-IN"]) {
      expect(LANGUAGE_SERVICE_STATES).toContain(ttsAvailability([voice("en-US")], lang));
    }
  });

  it("is AVAILABLE_OFFLINE for an on-device voice, AVAILABLE_LOCAL for a network voice, UNAVAILABLE otherwise", () => {
    expect(ttsAvailability([voice("de-DE", "Anna", true)], "de-DE")).toBe("AVAILABLE_OFFLINE");
    expect(ttsAvailability([voice("de-DE", "Google Deutsch", false)], "de-DE")).toBe("AVAILABLE_LOCAL");
    expect(ttsAvailability([voice("de-AT", "Anna", true)], "de-DE")).toBe("AVAILABLE_OFFLINE");
    expect(ttsAvailability([voice("en-US")], "hi-IN")).toBe("UNAVAILABLE");
    expect(ttsAvailability([], "en-US")).toBe("UNAVAILABLE");
    expect(ttsAvailability(null, "en-US")).toBe("UNAVAILABLE");
  });

  it("never counts a voice in another language that merely shares a prefix", () => {
    expect(ttsAvailability([voice("ja-JP")], "jv-ID")).toBe("UNAVAILABLE");
    expect(ttsAvailability([voice("zh-CN")], "zh-CN")).toBe("AVAILABLE_OFFLINE");
  });
});
