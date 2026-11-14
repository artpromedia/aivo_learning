// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { TeacherCurriculumUnit } from "@/lib/api/teacher-curriculum";
import {
  clearLocalDrafts,
  compareDrafts,
  contentSignature,
  countEdits,
  localDraftKey,
  objectiveChanged,
  readLocalDraft,
  toEditable,
  toPayload,
  writeLocalDraft,
  type EditableDraft,
} from "./draft-model";

const objective = (id: string, text: string, orderIndex: number) => ({
  id, orderIndex, text, requirement: "required", cognitiveLevel: null, confidence: null,
  standards: [{ id: `${id}-s`, code: "4.OA.A.3", framework: null, validationStatus: "valid", validationEvidence: {} }],
  sourceAnchor: { label: "p.3 §2", page: 3, locator: "§2" }, catalogueStatus: "valid", skillMatchStatus: "matched",
  teacherConstraints: ["Use a number line"],
});
const unit = (id: string, title: string, orderIndex: number, termNumber = 1): TeacherCurriculumUnit => ({
  id, termNumber, orderIndex, title, durationWeeks: 2, topics: ["a"], vocabulary: [], pacingStart: null, pacingEnd: null,
  confidence: 0.9, termLabel: "Term 1", startDate: undefined, endDate: undefined,
  objectives: [objective(`${id}-o1`, `${title} goal 1`, 0), objective(`${id}-o2`, `${title} goal 2`, 1)],
});
const SERVER = [unit("u1", "Word problems", 0), unit("u2", "Fractions", 1)];
const saved = (): EditableDraft => ({ title: "Grade 4 math", units: toEditable(SERVER) });
const clone = (d: EditableDraft): EditableDraft => JSON.parse(JSON.stringify(d)) as EditableDraft;
const REV = { id: "rev-7", number: 7, hash: "h", savedAt: "2026-11-10T10:00:00.000Z" };

describe("payload", () => {
  it("sends array order as orderIndex, drops blank goals and carries ids and constraints", () => {
    const draft = saved();
    draft.units[0].objectives.push({ ...draft.units[0].objectives[0], key: "new", id: null, text: "  " });
    const payload = toPayload(draft.units);
    expect(payload.map((u) => u.orderIndex)).toEqual([0, 1]);
    expect(payload[0].id).toBe("u1");
    expect(payload[0].termLabel).toBe("Term 1");
    expect("startDate" in payload[0]).toBe(false);
    expect(payload[0].objectives).toHaveLength(2);
    expect(payload[0].objectives[0]).toMatchObject({ id: "u1-o1", standards: ["4.OA.A.3"], teacherConstraints: ["Use a number line"] });
  });
});

describe("edit count", () => {
  it("is zero for an untouched draft and for a blank added goal", () => {
    const current = clone(saved());
    expect(countEdits(saved(), current)).toBe(0);
    current.units[0].objectives.push({ ...current.units[0].objectives[0], key: "blank", id: null, text: "" });
    expect(countEdits(saved(), current)).toBe(0);
    expect(contentSignature(saved())).toBe(contentSignature(current));
  });

  it("counts entries, not characters", () => {
    const current = clone(saved());
    current.title = "Grade 4 mathematics, revised for the spring term";
    current.units[0].objectives[0].text = "A completely different and much longer goal";
    expect(countEdits(saved(), current)).toBe(2);
  });

  it("counts added, removed and reordered entries", () => {
    const current = clone(saved());
    current.units[1].objectives.splice(0, 1); // removed goal
    current.units[0].objectives[1].standards = []; // edited goal (standard removed)
    current.units.push({ ...current.units[0], key: "new-unit", id: null, title: "New", objectives: [] }); // added unit
    expect(countEdits(saved(), current)).toBe(3);
    const moved = clone(saved());
    moved.units.reverse();
    expect(countEdits(saved(), moved)).toBe(1);
  });

  it("flags a goal whose statuses no longer describe what is on screen", () => {
    const current = clone(saved());
    expect(objectiveChanged(saved(), "u1", current.units[0].objectives[0])).toBe(false);
    current.units[0].objectives[0].text = "Changed";
    expect(objectiveChanged(saved(), "u1", current.units[0].objectives[0])).toBe(true);
  });
});

describe("snapshot replacement", () => {
  it("keeps the editor's keys when the save response carries new ids", () => {
    const before = toEditable(SERVER);
    const response = [unit("u1-new", "Word problems", 0), unit("u2-new", "Fractions", 1)];
    const after = toEditable(response, before);
    expect(after.map((u) => u.key)).toEqual(before.map((u) => u.key));
    expect(after[0].objectives.map((o) => o.key)).toEqual(before[0].objectives.map((o) => o.key));
    expect(after[0].id).toBe("u1-new");
    expect(countEdits({ title: "t", units: after }, { title: "t", units: before })).toBe(0);
  });
});

describe("mine/theirs comparison", () => {
  const labels = {
    title: "Title",
    unit: (n: number) => `Unit ${n}`,
    unitTitle: (n: number) => `Unit ${n} title`,
    unitWeeks: (n: number) => `Unit ${n} weeks`,
    unitTerm: (n: number) => `Unit ${n} term`,
    unitTopics: (n: number) => `Unit ${n} topics`,
    unitVocabulary: (n: number) => `Unit ${n} vocabulary`,
    objective: (u: number, n: number) => `Unit ${u}, goal ${n}`,
    standards: (u: number, n: number) => `Unit ${u}, goal ${n} standards`,
  };
  it("lists each differing field with both values", () => {
    const mine = clone(saved());
    mine.title = "Mine";
    mine.units[0].objectives[0].text = "My goal";
    mine.units.pop();
    const diff = compareDrafts(mine, saved(), labels);
    expect(diff).toEqual([
      { path: "title", label: "Title", mine: "Mine", theirs: "Grade 4 math" },
      { path: "units[0].objectives[0].text", label: "Unit 1, goal 1", mine: "My goal", theirs: "Word problems goal 1" },
      { path: "units[1]", label: "Unit 2", mine: null, theirs: "Fractions" },
    ]);
    expect(compareDrafts(saved(), saved(), labels)).toEqual([]);
  });
});

describe("local draft", () => {
  beforeEach(() => window.localStorage.clear());

  it("is stored under curriculum-draft:{versionId}:{revision.id} and read back", () => {
    const draft = saved();
    draft.title = "Unsaved title";
    expect(writeLocalDraft("v1", REV, draft)).toBe(true);
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).not.toBeNull();
    expect(localDraftKey("v1", "rev-7")).toBe("curriculum-draft:v1:rev-7");
    const read = readLocalDraft("v1");
    expect(read?.title).toBe("Unsaved title");
    expect(read?.baseRevision).toEqual(REV);
    expect(readLocalDraft("other")).toBeNull();
  });

  it("keeps one copy per version and clears it", () => {
    writeLocalDraft("v1", REV, saved());
    writeLocalDraft("v1", { ...REV, id: "rev-8", number: 8 }, saved());
    expect(Object.keys(window.localStorage).filter((k) => k.startsWith("curriculum-draft:v1:"))).toEqual(["curriculum-draft:v1:rev-8"]);
    clearLocalDrafts("v1");
    expect(readLocalDraft("v1")).toBeNull();
  });

  it("ignores a malformed stored value", () => {
    window.localStorage.setItem(localDraftKey("v1", "rev-7"), "{not json");
    expect(readLocalDraft("v1")).toBeNull();
  });
});
