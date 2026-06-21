import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { runTutorTurn } from "../brain/orchestrator";
import {
  normalizeLocale, resolveLocale, resolveLocaleOpt, effectiveLocale,
  localeFromLanguageProfile, buildLanguageDirective, isLanguageMismatch, DEFAULT_LOCALE,
} from "../brain/language";
import { cannedUtterance } from "../brain/canned";
import { AGENT_ACTIONS } from "../brain/tutors";

describe("brain/language — locale resolution", () => {
  it("normalises region codes / casing to a supported base locale", () => {
    expect(normalizeLocale("de-DE")).toBe("de");
    expect(normalizeLocale(" FR_ca ")).toBe("fr");
    expect(normalizeLocale("zz")).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale(null)).toBe(DEFAULT_LOCALE);
  });

  it("resolves BOTH BCP-47 codes and free-text language names", () => {
    expect(resolveLocale("de")).toBe("de");
    expect(resolveLocale("German")).toBe("de");
    expect(resolveLocale("Deutsch")).toBe("de");
    expect(resolveLocale("Mandarin")).toBe("zh");
    // an unrecognised value resolves to null so callers can fall through
    expect(resolveLocaleOpt("not-a-language")).toBeNull();
  });

  it("applies precedence: explicit override > profile > cascade default > English", () => {
    expect(effectiveLocale({ explicit: "de" })).toBe("de");
    // a non-empty typo must NOT silently win — fall through to the stored profile
    expect(effectiveLocale({ explicit: "qzz", languageProfile: { primaryLanguage: "German" } })).toBe("de");
    // preferred instruction language beats primary
    expect(effectiveLocale({ languageProfile: { preferredInstructionLanguage: "French", primaryLanguage: "German" } })).toBe("fr");
    // family/tenant cascade only when nothing more specific is set
    expect(effectiveLocale({ defaults: [null, "de"] })).toBe("de");
    expect(effectiveLocale({})).toBe(DEFAULT_LOCALE);
  });

  it("reads the instruction language from a brain-svc snake_case profile too", () => {
    expect(localeFromLanguageProfile({ preferred_instruction_language: "Spanish" })).toBe("es");
    expect(localeFromLanguageProfile({})).toBeNull();
  });
});

describe("brain/language — response-language directive", () => {
  it("always pins the language, even for English (no drift on mid-session switch)", () => {
    expect(buildLanguageDirective("en")).toContain("Respond entirely in English");
  });
  it("names the chosen language and adds a gloss instruction for non-English", () => {
    const d = buildLanguageDirective("de");
    expect(d).toContain("Respond entirely in German");
    expect(d).toMatch(/gloss subject-specific vocabulary/i);
  });
});

describe("brain/language — language-match safety net", () => {
  it("flags clearly-English text on a non-English turn", () => {
    expect(isLanguageMismatch("Keep going, you're doing great!", "de")).toBe(true);
    expect(isLanguageMismatch("Let's take a quick movement break and come back fresh.", "de")).toBe(true);
  });
  it("accepts in-language text (expected-language cues present)", () => {
    expect(isLanguageMismatch("Weiter so, du machst das großartig.", "de")).toBe(false);
    expect(isLanguageMismatch("¡Sigue así, lo estás haciendo muy bien!", "es")).toBe(false);
  });
  it("never flags when English is expected, and ignores very short text", () => {
    expect(isLanguageMismatch("Keep going, you're doing great!", "en")).toBe(false);
    expect(isLanguageMismatch("ok", "de")).toBe(false);
  });
});

describe("brain/canned — localized deterministic utterances", () => {
  it("returns German canned text for a German locale", () => {
    expect(cannedUtterance("de", "offer_break", "Mia")).toContain("Bewegungspause");
    expect(cannedUtterance("de", "advance", "Mia")).toContain("Mia");
  });
  it("keeps English as the source-of-truth fallback", () => {
    expect(cannedUtterance("en", "offer_break", "Mia")).toContain("movement break");
    // an unpopulated locale falls back to English canned (the LLM directive still
    // drives free-text generation in-language)
    expect(cannedUtterance("xx", "advance", "Mia")).toBe(cannedUtterance("en", "advance", "Mia"));
  });
  it("covers every agent action in German", () => {
    for (const a of AGENT_ACTIONS) {
      expect(cannedUtterance("de", a, "Mia").length).toBeGreaterThan(0);
    }
  });
});

describe("orchestrator — the Brain Clone speaks the learner's chosen language", () => {
  let db: Db;
  beforeAll(async () => { db = await createTestDb(); await seed(db); });

  const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
  // a frustration signal deterministically yields `offer_break` (no model needed)
  const frustrated = { isCorrect: false, attemptsOnBeat: 3, recentMissStreak: 2, hintsUsed: 1, secondsOnBeat: 40, frustration: true };

  it("delivers the deterministic utterance in German when the learner's profile is German", async () => {
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal,
      observation: frustrated,
      languageProfile: { primaryLanguage: "German" },
    });
    expect(d.action).toBe("offer_break");
    expect(d.utterance).toContain("Bewegungspause");            // German
    expect(d.utterance).not.toContain("movement break");
  });

  it("honours an explicit UI locale override (BCP-47)", async () => {
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal,
      observation: frustrated,
      locale: "de-DE",
    });
    expect(d.utterance).toContain("Bewegungspause");
  });

  it("defaults to English when no language is set (back-compat)", async () => {
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal,
      observation: frustrated,
    });
    expect(d.action).toBe("offer_break");
    expect(d.utterance).toContain("movement break");
  });
});
