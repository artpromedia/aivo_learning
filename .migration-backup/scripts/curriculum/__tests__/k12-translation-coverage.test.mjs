import assert from "node:assert/strict";
import { test } from "node:test";

import {
  TRANSLATION_LAYERS,
  classifyVariant,
  countTranslationCoverage,
  itemUnits,
  lessonUnits,
  recordMatchesCounts,
  renderTranslationCoverageMarkdown,
  skillTextUnits,
  sourceHashOf,
} from "../k12-translation-coverage.mjs";

const SUBJECTS = ["math", "reading"];

/** Synthetic registry: English source + Spanish (math REVIEW_REQUIRED, reading UNAVAILABLE). */
const registry = {
  sourceLocale: "en",
  status: "loaded",
  locales: {
    en: { translationServing: "reviewed_only", direction: "ltr", records: { math: { contentState: "CERTIFIED" }, reading: { contentState: "CERTIFIED" } } },
    es: { translationServing: "reviewed_only", direction: "ltr", records: { math: { contentState: "REVIEW_REQUIRED" }, reading: { contentState: "UNAVAILABLE" } } },
    fr: { translationServing: "reviewed_and_machine_labelled", direction: "ltr", records: { math: { contentState: "UNAVAILABLE" }, reading: { contentState: "REVIEW_REQUIRED" } } },
  },
};

const units = [
  { layer: "skill_text", subject: "math", unitId: "s1", sourceHash: "h-s1" },
  { layer: "skill_text", subject: "math", unitId: "s2", sourceHash: "h-s2" },
  { layer: "items", subject: "math", unitId: "i1", sourceHash: "h-i1" },
  { layer: "items", subject: "math", unitId: "i2", sourceHash: "h-i2-new" },
  { layer: "lessons", subject: "math", unitId: "l1", sourceHash: "h-l1" },
  { layer: "skill_text", subject: "reading", unitId: "s3", sourceHash: "h-s3" },
];

const variants = [
  { layer: "skill_text", unitId: "s1", locale: "es", sourceHash: "h-s1", status: "reviewed" },
  { layer: "skill_text", unitId: "s2", locale: "es", sourceHash: "h-s2", status: "machine_draft" },
  { layer: "items", unitId: "i1", locale: "es", sourceHash: "h-i1", status: "stale" },
  // Made from an older English source: stale by hash, whatever its status says.
  { layer: "items", unitId: "i2", locale: "es", sourceHash: "h-i2-old", status: "reviewed" },
];

test("counts missing, machine draft, stale (status or hash drift) and reviewed per locale x subject x layer", () => {
  const { targetLocales, cells, totals } = countTranslationCoverage({ registry, units, variants, subjects: SUBJECTS });
  assert.deepEqual(targetLocales, ["es", "fr"], "the source locale is not a translation target");
  const esMath = cells.es.subjects.math;
  assert.deepEqual(esMath.skill_text, { units: 2, missing: 0, machineDraft: 1, stale: 0, reviewed: 1 });
  assert.deepEqual(esMath.items, { units: 2, missing: 0, machineDraft: 0, stale: 2, reviewed: 0 });
  assert.deepEqual(esMath.lessons, { units: 1, missing: 1, machineDraft: 0, stale: 0, reviewed: 0 });
  assert.deepEqual(cells.es.subjects.reading.skill_text, { units: 1, missing: 1, machineDraft: 0, stale: 0, reviewed: 0 });
  assert.deepEqual(totals.es, { units: 6, missing: 2, machineDraft: 1, stale: 2, reviewed: 1 });
  assert.deepEqual(totals.fr, { units: 6, missing: 6, machineDraft: 0, stale: 0, reviewed: 0 });
  assert.equal(cells.fr.translationServing, "reviewed_and_machine_labelled");
  for (const layer of TRANSLATION_LAYERS) assert.ok(layer in esMath);
});

test("flags a record whose content state disagrees with what exists", () => {
  const { cells } = countTranslationCoverage({ registry, units, variants, subjects: SUBJECTS });
  assert.equal(cells.es.subjects.math.recordMatchesCounts, true, "REVIEW_REQUIRED with drafts present");
  assert.equal(cells.es.subjects.reading.recordMatchesCounts, true, "UNAVAILABLE with nothing present");
  assert.equal(cells.fr.subjects.reading.recordMatchesCounts, false, "REVIEW_REQUIRED with nothing present");
  assert.equal(recordMatchesCounts("UNAVAILABLE", 1), false, "UNAVAILABLE while a draft exists");
  assert.equal(recordMatchesCounts("CERTIFIED", 0), false, "CERTIFIED with nothing localized");
});

test("classifyVariant: missing, stale by status, stale by hash, machine draft, reviewed", () => {
  const unit = { sourceHash: "h" };
  assert.equal(classifyVariant(unit, undefined), "missing");
  assert.equal(classifyVariant(unit, { sourceHash: "h", status: "stale" }), "stale");
  assert.equal(classifyVariant(unit, { sourceHash: "old", status: "reviewed" }), "stale");
  assert.equal(classifyVariant(unit, { sourceHash: "h", status: "machine_draft" }), "machineDraft");
  assert.equal(classifyVariant(unit, { sourceHash: "h", status: "reviewed" }), "reviewed");
});

test("unit extraction: skills, deduplicated bank items with legacy subjects, lessons via graph skills", () => {
  const skills = [
    { id: "k.math.1", subject: "math", label: "Count", summary: "I can count", evidenceStatements: ["counts to 10"] },
    { id: "k.read.1", subject: "reading", label: "Read", summary: "I can read" },
    { id: "k.write.1", subject: "writing", label: "Write", summary: "I can write" },
    { id: "x.other", subject: "not-a-subject", label: "?", summary: "?" },
  ];
  const skillsById = new Map(skills.map((s) => [s.id, s]));
  const subjects = ["math", "reading", "writing", "social-studies"];
  assert.deepEqual(skillTextUnits(skills, subjects).map((u) => u.unitId), ["k.math.1", "k.read.1", "k.write.1"]);

  const canonicalize = (raw) => ({ math: "math", ela: "reading", social_studies: "social-studies" })[raw] ?? null;
  const items = itemUnits(
    [
      { items: [{ itemKey: "a", subject: "math", prompt: "1+1?", choices: [{ label: "2" }] }] },
      {
        items: [
          { itemKey: "a", subject: "math", prompt: "1+1 = ?", choices: [{ label: "2" }] },
          { itemKey: "b", subject: "social_studies", prompt: "Map?" },
          { itemKey: "c", skillId: "k.read.1", prompt: "Read?" },
          { itemKey: "d", prompt: "No subject" },
        ],
      },
    ],
    { canonicalize, skillsById, subjects },
  );
  assert.deepEqual(items.units.map((u) => [u.unitId, u.subject]), [["a", "math"], ["b", "social-studies"], ["c", "reading"]]);
  assert.equal(items.unattributed, 1);
  assert.equal(items.units[0].sourceHash, sourceHashOf({ prompt: "1+1 = ?", choices: ["2"], hints: [], feedback: null, accessibleAlternatives: null }), "the later bank's copy wins");

  const lessons = lessonUnits(
    [
      { id: "sage.write", tutorSlug: "sage", graphSkillIds: ["k.write.1"], lesson: { title: "W" } },
      { id: "sage.plain", tutorSlug: "sage", lesson: { title: "R" } },
      { id: "hw.frame", tutorSlug: "homework", lesson: { title: "H" } },
    ],
    { skillsById, tutorSubjects: { sage: ["reading", "writing"] } },
  );
  assert.deepEqual(lessons.units.map((u) => [u.unitId, u.subject]), [["sage.plain", "reading"], ["sage.write", "writing"]]);
  assert.equal(lessons.unattributed, 1);
});

test("source hashes are canonical: key order does not matter, text does", () => {
  assert.equal(sourceHashOf({ a: 1, b: ["x"] }), sourceHashOf({ b: ["x"], a: 1 }));
  assert.notEqual(sourceHashOf({ a: "one" }), sourceHashOf({ a: "One" }));
  assert.match(sourceHashOf("x"), /^sha256:[0-9a-f]{64}$/);
});

test("the markdown section is deterministic and lists every target locale", () => {
  const counted = countTranslationCoverage({ registry, units, variants, subjects: SUBJECTS });
  const section = {
    sourceLocale: "en",
    variantStore: "synthetic",
    sourceUnits: { skill_text: 3, items: 2, lessons: 1 },
    unattributed: { items: 0, lessons: 0 },
    ...counted,
  };
  const once = renderTranslationCoverageMarkdown(section).join("\n");
  assert.equal(once, renderTranslationCoverageMarkdown(section).join("\n"));
  assert.match(once, /## Translation coverage \(K-T0\)/);
  assert.match(once, /\| es \| reviewed_only \| 2 \| 1 \| 2 \| 1 \| 6 \| 0 \|/);
  assert.match(once, /\| fr \| reviewed_and_machine_labelled \| 6 \| 0 \| 0 \| 0 \| 6 \| 1 \|/);
  assert.match(once, /\| reading \| REVIEW_REQUIRED \(mismatch\) \|/);
});
