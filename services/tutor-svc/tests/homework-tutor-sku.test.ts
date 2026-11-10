/**
 * R08 (2026-09-17 recheck): the homework session start resolved its tutor
 * as SUBJECT_TO_SKU[detectedSubject || "OTHER"] || "ADDON_TUTOR_MATH" —
 * every unresolved subject (including companion sessions whose
 * detectedSubject was topic TEXT, or null) fell through to the MATH tutor
 * and its entitlement check. These cases pin the replacement.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_UPLOAD_SUBJECTS,
  resolveHomeworkSubjectId,
  resolveHomeworkTutorSku,
} from "../src/routes/homework.js";

test("routes a detected subject enum to its own tutor", () => {
  assert.equal(resolveHomeworkTutorSku("ELA", "math"), "ADDON_TUTOR_ELA");
  assert.equal(resolveHomeworkTutorSku("SCIENCE", null), "ADDON_TUTOR_SCIENCE");
});

test("falls back to the assignment's own subject, case-insensitively", () => {
  assert.equal(resolveHomeworkTutorSku(null, "ela"), "ADDON_TUTOR_ELA");
  assert.equal(resolveHomeworkTutorSku(undefined, "History"), "ADDON_TUTOR_HISTORY");
});

test("NEVER defaults an unresolved subject to the Math tutor", () => {
  assert.equal(resolveHomeworkTutorSku(null, null), null);
  assert.equal(resolveHomeworkTutorSku("OTHER", "other"), null);
  // The pre-fix failure shape: topic text stored as detectedSubject.
  assert.equal(resolveHomeworkTutorSku("Poetry unit week 3", "ela"), "ADDON_TUTOR_ELA");
  assert.equal(resolveHomeworkTutorSku("Poetry unit week 3", null), null);
});

test("a garbage detected subject cannot override a real assignment subject", () => {
  assert.equal(
    resolveHomeworkTutorSku("Equivalent fractions worksheet", "science"),
    "ADDON_TUTOR_SCIENCE",
  );
});

test("BH01 / HW05: all 16 canonical homework domains resolve to exact tutor SKUs and SubjectIds", () => {
  assert.equal(CANONICAL_UPLOAD_SUBJECTS.length, 16);
  const expected: Record<string, { sku: string; subjectId: string }> = {
    MATH: { sku: "ADDON_TUTOR_MATH", subjectId: "math" },
    READING: { sku: "ADDON_TUTOR_ELA", subjectId: "reading" },
    WRITING: { sku: "ADDON_TUTOR_ELA", subjectId: "writing" },
    SCIENCE: { sku: "ADDON_TUTOR_SCIENCE", subjectId: "science" },
    HISTORY: { sku: "ADDON_TUTOR_HISTORY", subjectId: "social-studies" },
    SOCIAL_STUDIES: { sku: "ADDON_TUTOR_HISTORY", subjectId: "social-studies" },
    GEOGRAPHY: { sku: "ADDON_TUTOR_SOCIAL_STUDIES", subjectId: "geography" },
    CODING: { sku: "ADDON_TUTOR_CODING", subjectId: "coding" },
    ENGINEERING: { sku: "ADDON_TUTOR_STEM_DESIGN", subjectId: "engineering" },
    ART: { sku: "ADDON_TUTOR_CREATIVE_WRITING", subjectId: "art" },
    MUSIC: { sku: "ADDON_TUTOR_ARTS", subjectId: "music" },
    SPEECH: { sku: "ADDON_TUTOR_SPEECH", subjectId: "speech" },
    WORLD_LANGUAGES: { sku: "ADDON_TUTOR_LANGUAGES", subjectId: "world-languages" },
    SEL: { sku: "ADDON_TUTOR_SEL", subjectId: "social" },
    PHYSICAL_EDUCATION: { sku: "ADDON_TUTOR_PE_HEALTH", subjectId: "physical-education" },
    LIFE_SKILLS: { sku: "ADDON_TUTOR_LIFE_SKILLS", subjectId: "life" },
    EXECUTIVE_FUNCTION: { sku: "ADDON_TUTOR_LIFE_SKILLS", subjectId: "executive-function" },
  };
  for (const [domain, { sku, subjectId }] of Object.entries(expected)) {
    assert.equal(resolveHomeworkTutorSku(domain, null), sku, `SKU mismatch for ${domain}`);
    assert.equal(resolveHomeworkSubjectId(domain, null), subjectId, `SubjectId mismatch for ${domain}`);
  }
});
