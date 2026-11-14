import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalogueKey,
  catalogueTone,
  computeFieldDiff,
  countEdits,
  handoffCounts,
  rebaseOnto,
  skillKey,
  skillTone,
  toEditable,
  type DiffLabels,
  type EditableUnit,
} from "../components/teacher-syllabus/reviewModel.ts";

/**
 * Pure model behind the native curriculum review (5a–5c): edit counting,
 * status → tone, the client-side conflict comparison and the positional
 * rebase. Wire fixtures follow CONTRACT.md §1–§2.
 */
const wireUnits = () => [
  {
    id: "u1", termNumber: 1, orderIndex: 0, title: "Fractions", durationWeeks: 3, topics: ["halves"], vocabulary: [],
    pacingStart: null, pacingEnd: null, confidence: 0.9, termLabel: "Autumn term",
    objectives: [
      {
        id: "o1", orderIndex: 0, text: "Compare fractions", requirement: "required", cognitiveLevel: null, confidence: null,
        standards: [{ id: "s1", code: "4.NF.A.2", framework: "CCSS", validationStatus: "valid", validationEvidence: {} }],
        sourceAnchor: { label: "p.3 §2", page: 3, locator: "§2" },
        catalogueStatus: "valid", skillMatchStatus: "needs_review", teacherConstraints: ["Use fraction strips"],
      },
      {
        id: "o2", orderIndex: 1, text: "Add fractions", requirement: "optional", cognitiveLevel: null, confidence: null,
        standards: [], sourceAnchor: null, catalogueStatus: "mystery", skillMatchStatus: "matched", teacherConstraints: [],
      },
    ],
  },
  {
    id: "u2", termNumber: 2, orderIndex: 0, title: "Decimals", durationWeeks: 2, topics: [], vocabulary: [],
    pacingStart: null, pacingEnd: null, confidence: null, objectives: [],
  },
];

const editable = (): EditableUnit[] => toEditable(wireUnits() as never);
const clone = (units: EditableUnit[]): EditableUnit[] => JSON.parse(JSON.stringify(units)) as EditableUnit[];

test("toEditable carries the contract's additive fields and fails closed when absent", () => {
  const [u1, u2] = editable();
  assert.equal(u1.termLabel, "Autumn term");
  assert.deepEqual(u1.sourceAnchor, { label: "p.3 §2", page: 3, locator: "§2" }, "a unit shows where its first anchored goal sits");
  assert.equal(u1.objectives[0].id, "o1");
  assert.deepEqual(u1.objectives[0].teacherConstraints, ["Use fraction strips"]);
  assert.equal(u2.termLabel, null);
  assert.equal(u2.sourceAnchor, null);
  // A legacy objective (no contract fields) gets null statuses — no chip, not a fabricated "valid".
  const legacy = toEditable([{ ...wireUnits()[1], objectives: [{ id: "x", orderIndex: 0, text: "t", requirement: "required", cognitiveLevel: null, confidence: null, standards: [] }] }] as never);
  assert.equal(legacy[0].objectives[0].catalogueStatus, null);
  assert.equal(legacy[0].objectives[0].skillMatchStatus, null);
  assert.equal(legacy[0].objectives[0].sourceAnchor, null);
});

test("unknown statuses are neutral, never success", () => {
  assert.equal(catalogueTone("valid"), "success");
  assert.equal(catalogueTone("invalid"), "error");
  assert.equal(catalogueTone("pending"), "neutral");
  assert.equal(catalogueTone("unknown"), "neutral");
  assert.equal(catalogueTone("mystery"), "neutral");
  assert.equal(catalogueKey("mystery"), "catalogueUnknown");
  assert.equal(skillTone("matched"), "success");
  assert.equal(skillTone("needs_review"), "warning", "a suggested skill is amber even when the code is valid");
  assert.equal(skillTone("unmatched"), "error");
  assert.equal(skillTone("unknown"), "neutral");
  assert.equal(skillTone("confirmed_by_magic"), "neutral");
  assert.equal(skillKey("confirmed_by_magic"), "skillUnknown");
});

test("edits are counted by entry, not by character", () => {
  const saved = { title: "Maths", units: editable() };
  const same = { title: "Maths", units: clone(saved.units) };
  assert.equal(countEdits(saved, same), 0);

  const typed = clone(saved.units);
  typed[0].objectives[0].text = "Compare and order fractions with unlike denominators";
  assert.equal(countEdits(saved, { title: "Maths", units: typed }), 1, "one goal, however much was typed");

  typed[0].title = "Fractions and more";
  assert.equal(countEdits(saved, { title: "Maths (set 2)", units: typed }), 3, "title + unit + goal");

  const structural = clone(saved.units);
  structural[0].objectives.pop(); // removed goal
  structural.reverse(); // reorder
  assert.equal(countEdits(saved, { title: "Maths", units: structural }), 2, "a removed goal and a reorder");

  const added = clone(saved.units);
  added.push({ ...clone(saved.units)[1], key: "new", title: "Percent" });
  assert.equal(countEdits(saved, { title: "Maths", units: added }), 1, "a new unit is one edit");
});

const labels: DiffLabels = {
  title: "Title",
  unitTitle: (u) => `Unit ${u} title`,
  unitWeeks: (u) => `Unit ${u} weeks`,
  unitTerm: (u) => `Unit ${u} term`,
  unitTopics: (u) => `Unit ${u} topics`,
  unitVocabulary: (u) => `Unit ${u} vocabulary`,
  goal: (u, g) => `Unit ${u} goal ${g}`,
  goalStandards: (u, g) => `Unit ${u} goal ${g} standards`,
};

test("the client-side comparison lists only the fields that differ", () => {
  const mine = { title: "Maths", units: editable() };
  const theirs = { title: "Maths 4", units: clone(mine.units) };
  theirs.units[0].objectives[0].text = "Compare fractions with models";
  theirs.units.pop();
  const rows = computeFieldDiff(mine, theirs, labels);
  assert.deepEqual(
    rows.map((r) => [r.label, r.mine, r.theirs]),
    [
      ["Title", "Maths", "Maths 4"],
      ["Unit 1 goal 1", "Compare fractions", "Compare fractions with models"],
      ["Unit 2 title", "Decimals", null],
    ],
  );
  assert.deepEqual(computeFieldDiff(mine, { title: "Maths", units: clone(mine.units) }, labels), []);
});

test("keep-mine rebases local words onto the newer revision's ids", () => {
  const mine = editable();
  mine[0].objectives[0].text = "My wording";
  const theirs = clone(editable());
  theirs[0].key = "u1-new";
  theirs[0].objectives[0] = { ...theirs[0].objectives[0], key: "o1-new", id: "o1-new" };
  const rebased = rebaseOnto(mine, theirs);
  assert.equal(rebased[0].key, "u1-new");
  assert.equal(rebased[0].objectives[0].id, "o1-new");
  assert.equal(rebased[0].objectives[0].text, "My wording", "every local word is kept");
});

test("handoff counters come from the saved copy", () => {
  const counts = handoffCounts(wireUnits() as never, {
    documentId: "d1", fileName: "plan.pdf",
    extraction: { status: "partial", origin: "ocr", coverage: { unitsRead: 4, unitsTotal: 6, unit: "page" }, omitted: [{ label: "Appendix", reason: "table" }] },
  });
  assert.deepEqual(counts, { skillsToConfirm: 1, skillsConfirmed: 1, omittedSections: 1 });
  assert.deepEqual(handoffCounts([], null), { skillsToConfirm: 0, skillsConfirmed: 0, omittedSections: 0 });
});
