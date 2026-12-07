import { describe, expect, it } from "vitest";
import {
  canonicalCacheKeyInput,
  canonicalProfileFingerprintInput,
  deriveExplainerProfile,
  explainerProfileClass,
  normalizeLocale,
} from "../src/profile.js";
import { explainerProfileSchema } from "../src/schema.js";
import { neutralProfile } from "./fixtures.js";

const RENDER_PROFILE = {
  readAloudAuto: true,
  chunking: true,
  reducedChoices: false,
  largeText: false,
  visualsFirst: true,
  simplifiedCopy: false,
  confidenceGoal: true,
  extraWaitTime: false,
};

describe("deriveExplainerProfile", () => {
  it("accepts only allowlisted fields — extra input is dropped", () => {
    const dirty = {
      ...RENDER_PROFILE,
      // Simulated leak attempts: these fields must never survive derivation.
      learnerId: "learner-123",
      diagnosis: "adhd",
      masteryBySkill: { "3.NF.d": 41 },
    } as never;
    const profile = deriveExplainerProfile({
      renderProfile: dirty,
      pacing: "slow",
      locale: "EN",
      tutorSlug: "nova",
    });
    expect(explainerProfileSchema.safeParse(profile).success).toBe(true);
    expect(JSON.stringify(profile)).not.toContain("learner-123");
    expect(JSON.stringify(profile)).not.toContain("adhd");
    expect(JSON.stringify(profile)).not.toContain("mastery");
  });

  it("normalizes pacing and locale", () => {
    const profile = deriveExplainerProfile({
      renderProfile: RENDER_PROFILE,
      pacing: "warp" as never,
      locale: "ES-mx",
      tutorSlug: "nova",
    });
    expect(profile.pacing).toBe("moderate");
    expect(profile.locale).toBe("es-mx");
    expect(normalizeLocale("!!bad!!")).toBe("en");
  });

  it("captions default ON; the pref locks them on", () => {
    const profile = deriveExplainerProfile({
      renderProfile: RENDER_PROFILE,
      pacing: "moderate",
      locale: "en",
      tutorSlug: "nova",
    });
    expect(profile.captionsPreferred).toBe(true);
  });

  it("rejects interest themes that are not on the approved list", () => {
    const profile = deriveExplainerProfile({
      renderProfile: RENDER_PROFILE,
      pacing: "moderate",
      locale: "en",
      tutorSlug: "nova",
      approvedInterestTheme: "my-diagnosis-theme",
    });
    expect(profile.interestTheme).toBeUndefined();
    const approved = deriveExplainerProfile({
      renderProfile: RENDER_PROFILE,
      pacing: "moderate",
      locale: "en",
      tutorSlug: "nova",
      approvedInterestTheme: "space",
    });
    expect(approved.interestTheme).toBe("space");
  });
});

describe("personalization classes", () => {
  it("maps flags to P0–P3 (highest wins)", () => {
    expect(explainerProfileClass(neutralProfile())).toBe("P0");
    expect(explainerProfileClass(neutralProfile({ pacing: "slow" }))).toBe("P1");
    expect(explainerProfileClass(neutralProfile({ simplifiedCopy: true }))).toBe("P2");
    expect(explainerProfileClass(neutralProfile({ reducedMotion: true }))).toBe("P3");
    expect(explainerProfileClass(neutralProfile({ simplifiedCopy: true, aacMode: true }))).toBe("P3");
  });
});

describe("cache identity", () => {
  it("fingerprint input is canonical and deterministic", () => {
    const a = canonicalProfileFingerprintInput(neutralProfile());
    const b = canonicalProfileFingerprintInput(neutralProfile());
    expect(a).toBe(b);
    expect(a).toContain("explainer-composer/1");
  });

  it("fingerprint input contains NO learner identity fields", () => {
    const input = canonicalProfileFingerprintInput(neutralProfile());
    for (const forbidden of ["learner", "email", "name", "tenant", "diagnos", "iep", "assessment", "school", "mastery"]) {
      expect(input.toLowerCase()).not.toContain(forbidden);
    }
  });

  it("cache key input carries only content hash + fingerprint + locale + tutor + versions", () => {
    const key = canonicalCacheKeyInput({
      lessonContentHash: "sha256:abc",
      profileFingerprint: "fp-123",
      locale: "en",
      tutorSlug: "nova",
    });
    expect(key).toBe("lesson-explainer/1|explainer-composer/1|sha256:abc|fp-123|en|nova");
    for (const forbidden of ["learner", "email", "tenant", "school"]) {
      expect(key.toLowerCase()).not.toContain(forbidden);
    }
  });

  it("different safe flags produce different fingerprints (content differs)", () => {
    const a = canonicalProfileFingerprintInput(neutralProfile());
    const b = canonicalProfileFingerprintInput(neutralProfile({ simplifiedCopy: true }));
    expect(a).not.toBe(b);
  });

  it("both cache inputs separate delivery and reading bands and reject private level metadata", () => {
    const profile = neutralProfile();
    const level = { deliveryLevel: "6", readingDemand: "2", source: "lesson_cell" } as const;
    const args = { lessonContentHash: "sha256:abc", profileFingerprint: "fp-123", locale: "en", tutorSlug: "nova" };
    const fingerprint = (overviewLevel: Parameters<typeof canonicalProfileFingerprintInput>[1]) =>
      canonicalProfileFingerprintInput(profile, overviewLevel);
    const cacheKey = (overviewLevel: Parameters<typeof canonicalProfileFingerprintInput>[1]) =>
      canonicalCacheKeyInput({ ...args, overviewLevel });
    for (const keyOf of [fingerprint, cacheKey]) {
      expect(keyOf({ source: "lesson_cell", readingDemand: "2", deliveryLevel: "6" })).toBe(keyOf(level));
      expect(keyOf({ ...level, deliveryLevel: "5" })).not.toBe(keyOf(level));
      expect(keyOf({ ...level, readingDemand: "3" })).not.toBe(keyOf(level));
      for (const key of ["learnerId", "masteryTrend", "functioning_level", "diagnosis"]) {
        expect(() => keyOf({ ...level, [key]: "private" })).toThrow("identity_leak");
      }
      expect(() => keyOf({ ...level, readingDemand: "private" } as never)).toThrow();
    }
  });
});
