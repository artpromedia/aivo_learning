import { describe, expect, it } from "vitest";

import {
  GRADE_BANDS,
  GRADE_LEVELS,
  LEGACY_SUBJECT_ALIASES,
  SUBJECT_IDS,
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
  canonicalizeSubject,
  gradeBandForLevel,
  tutorForSubject,
} from "./vocabulary.js";
import {
  BRAIN_APPROVAL_STATUSES,
  TEACHING_APPROVAL_STATUSES,
  composeBrainRevisionId,
  parseBrainRevisionId,
} from "./refs.js";

describe("canonical tutor/subject vocabulary", () => {
  it("has exactly 14 tutors and 16 subjects", () => {
    expect(TUTOR_KEYS).toHaveLength(14);
    expect(SUBJECT_IDS).toHaveLength(16);
    expect(new Set(TUTOR_KEYS).size).toBe(14);
    expect(new Set(SUBJECT_IDS).size).toBe(16);
  });

  it("homework is not a tutor (orchestration mode, not a fifteenth tutor)", () => {
    expect(TUTOR_KEYS).not.toContain("homework");
  });

  it("matches the charter's tutor→subject table exactly", () => {
    expect(TUTOR_SUBJECTS).toEqual({
      nova: ["math"],
      sage: ["reading", "writing"],
      spark: ["science"],
      chrono: ["social-studies"],
      pixel: ["coding"],
      echo: ["speech"],
      harmony: ["social"],
      atlas: ["geography"],
      cadence: ["music"],
      vigor: ["physical-education"],
      lingua: ["world-languages"],
      forge: ["engineering"],
      compass: ["executive-function", "life"],
      muse: ["art"],
    });
  });

  it("covers every subject exactly once across all tutors", () => {
    const covered = Object.values(TUTOR_SUBJECTS).flat();
    expect(covered.slice().sort()).toEqual([...SUBJECT_IDS].sort());
    expect(covered).toHaveLength(SUBJECT_IDS.length);
  });

  it("tutorForSubject resolves every subject", () => {
    for (const subject of SUBJECT_IDS) {
      const tutor = tutorForSubject(subject);
      expect(TUTOR_SUBJECTS[tutor]).toContain(subject);
    }
  });

  it("maps every grade level into a band", () => {
    for (const level of GRADE_LEVELS) {
      expect(GRADE_BANDS).toContain(gradeBandForLevel(level));
    }
  });
});

describe("legacy subject canonicalization", () => {
  it("every alias resolves to a canonical subject id", () => {
    for (const target of Object.values(LEGACY_SUBJECT_ALIASES)) {
      expect(SUBJECT_IDS).toContain(target);
    }
  });

  it("resolves the known legacy vocabularies from main", () => {
    /* skill-graphs seeds (snake_case) */
    expect(canonicalizeSubject("ela")).toBe("reading");
    expect(canonicalizeSubject("sel")).toBe("social");
    expect(canonicalizeSubject("life_skills")).toBe("life");
    expect(canonicalizeSubject("pe_health")).toBe("physical-education");
    expect(canonicalizeSubject("world_languages")).toBe("world-languages");
    expect(canonicalizeSubject("stem_engineering")).toBe("engineering");
    expect(canonicalizeSubject("creative_arts")).toBe("art");
    /* @aivo/scoring canonicalSubjectKey emits life-skills */
    expect(canonicalizeSubject("life-skills")).toBe("life");
    /* canonical ids pass through */
    for (const subject of SUBJECT_IDS) {
      expect(canonicalizeSubject(subject)).toBe(subject);
    }
  });

  it("never invents an id for unknown subjects", () => {
    expect(canonicalizeSubject("underwater-basket-weaving")).toBeNull();
    expect(canonicalizeSubject("")).toBeNull();
    expect(canonicalizeSubject(null)).toBeNull();
  });
});

describe("brain revision identity", () => {
  it("mirrors the ADR 0042 approval vocabulary exactly", () => {
    expect(BRAIN_APPROVAL_STATUSES).toEqual([
      "pending_parent_review",
      "approved",
      "amended",
      "declined",
    ]);
    expect(TEACHING_APPROVAL_STATUSES).toEqual(["approved", "amended"]);
  });

  it("composes and parses the (brainStateId, brainVersion) pair losslessly", () => {
    const pin = composeBrainRevisionId("5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55", 7);
    expect(pin).toBe("5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55@v7");
    expect(parseBrainRevisionId(pin)).toEqual({
      brainStateId: "5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55",
      brainVersion: 7,
    });
  });

  it("rejects malformed pins", () => {
    expect(parseBrainRevisionId("no-version-marker")).toBeNull();
    expect(parseBrainRevisionId("@v3")).toBeNull();
    expect(parseBrainRevisionId("id@vNaN")).toBeNull();
    expect(() => composeBrainRevisionId("", 1)).toThrow();
    expect(() => composeBrainRevisionId("id", -1)).toThrow();
    expect(() => composeBrainRevisionId("id", 1.5)).toThrow();
  });
});

describe("policy-version registry (GL-A7-4)", () => {
  it("registers every policy literal that ships in persisted records", async () => {
    const { POLICY_VERSION_IDS, isRegisteredPolicyVersion } = await import("./policy-registry.js");
    for (const known of [
      "skill-sequencer/2",
      "adaptive-planner/1",
      "candidate-policy-v2",
      "downward-delivery-policy/1",
      "monitor-policy-v1",
      "tutor-propose-v1",
      "profile-synthesizer/1.0.0",
      "main-brain-monitor-v1",
    ]) {
      expect(POLICY_VERSION_IDS).toContain(known);
      expect(isRegisteredPolicyVersion(known)).toBe(true);
    }
    expect(isRegisteredPolicyVersion("made-up-policy")).toBe(false);
  });
});
