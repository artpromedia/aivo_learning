/**
 * Pure model for the native curriculum review editor (TeacherSyllabus
 * ReviewView): the editable draft shape, edit counting, the client-side
 * comparison used when a 409 carries no server diff, and the positional
 * rebase behind "Keep mine". No React, no I/O — node-testable.
 */
import type { FieldDiff, RevisionUnit, SourceAnchor, SourceInfo } from "@mobile/lib/api/curriculumRevision";

export interface EditableStandard {
  key: string;
  code: string;
  framework: string | null;
  validationStatus: "valid" | "invalid" | "pending";
}

export interface EditableObjective {
  key: string;
  /** Server id of the saved objective; null for one added on this phone. */
  id: string | null;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  standards: EditableStandard[];
  sourceAnchor: SourceAnchor | null;
  /** null = the server sent no such field (no chip is rendered). */
  catalogueStatus: string | null;
  skillMatchStatus: string | null;
  teacherConstraints: string[];
}

export interface EditableUnit {
  key: string;
  termNumber: number;
  termLabel: string | null;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  sourceAnchor: SourceAnchor | null;
  objectives: EditableObjective[];
}

export type DraftSnapshot = { title: string; units: EditableUnit[] };

// Session-unique so keys restored from a local draft never collide with new ones.
const keyPrefix = `k${Date.now().toString(36)}`;
let keySeq = 0;
export const nextKey = () => `${keyPrefix}-${++keySeq}`;

const anchorOf = (v: unknown): SourceAnchor | null => {
  if (typeof v !== "object" || v === null) return null;
  const a = v as Record<string, unknown>;
  if (typeof a.label !== "string" || !a.label) return null;
  return {
    label: a.label,
    page: typeof a.page === "number" && Number.isFinite(a.page) ? a.page : null,
    locator: typeof a.locator === "string" ? a.locator : null,
  };
};

export function toEditable(units: RevisionUnit[]): EditableUnit[] {
  return [...units]
    .sort((a, b) => a.termNumber - b.termNumber || a.orderIndex - b.orderIndex)
    .map((u) => {
      const objectives = [...(u.objectives ?? [])]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((o): EditableObjective => ({
          key: o.id || nextKey(),
          id: o.id || null,
          text: o.text,
          requirement: o.requirement === "optional" ? "optional" : "required",
          cognitiveLevel: o.cognitiveLevel,
          standards: (o.standards ?? []).map((st): EditableStandard => ({
            key: st.id || nextKey(),
            code: st.code,
            framework: st.framework ?? null,
            validationStatus:
              st.validationStatus === "valid" || st.validationStatus === "invalid" ? st.validationStatus : "pending",
          })),
          sourceAnchor: anchorOf(o.sourceAnchor),
          catalogueStatus: typeof o.catalogueStatus === "string" ? o.catalogueStatus : null,
          skillMatchStatus: typeof o.skillMatchStatus === "string" ? o.skillMatchStatus : null,
          teacherConstraints: Array.isArray(o.teacherConstraints)
            ? o.teacherConstraints.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
            : [],
        }));
      return {
        key: u.id || nextKey(),
        termNumber: u.termNumber,
        termLabel: typeof u.termLabel === "string" && u.termLabel.trim() ? u.termLabel : null,
        title: u.title,
        durationWeeks: u.durationWeeks,
        topics: u.topics ?? [],
        vocabulary: u.vocabulary ?? [],
        pacingStart: u.pacingStart,
        pacingEnd: u.pacingEnd,
        confidence: u.confidence,
        // The unit's own anchor when the server states one; otherwise where
        // its first anchored goal sits in the file.
        sourceAnchor: anchorOf(u.sourceAnchor) ?? objectives.find((o) => o.sourceAnchor)?.sourceAnchor ?? null,
        objectives,
      };
    });
}

// ---- status → tone (unknown values are neutral, never success) --------------

export type StatusTone = "success" | "warning" | "error" | "neutral";

export function catalogueTone(status: string): StatusTone {
  return status === "valid" ? "success" : status === "invalid" ? "error" : "neutral";
}
/** Message-key suffix for a catalogue status; anything unrecognised is "Unknown". */
export function catalogueKey(status: string): "catalogueValid" | "catalogueInvalid" | "cataloguePending" | "catalogueUnknown" {
  return status === "valid" ? "catalogueValid" : status === "invalid" ? "catalogueInvalid" : status === "pending" ? "cataloguePending" : "catalogueUnknown";
}

export function skillTone(status: string): StatusTone {
  return status === "matched" ? "success" : status === "needs_review" ? "warning" : status === "unmatched" ? "error" : "neutral";
}
export function skillKey(status: string): "skillMatched" | "skillNeedsReview" | "skillUnmatched" | "skillUnknown" {
  return status === "matched" ? "skillMatched" : status === "needs_review" ? "skillNeedsReview" : status === "unmatched" ? "skillUnmatched" : "skillUnknown";
}

// ---- edit counting ----------------------------------------------------------

const unitOwn = (u: EditableUnit) =>
  JSON.stringify([u.termNumber, u.title, u.durationWeeks, u.topics, u.vocabulary, u.pacingStart, u.pacingEnd]);
const objectiveOwn = (o: EditableObjective) =>
  JSON.stringify([o.text, o.requirement, o.cognitiveLevel, o.standards.map((st) => [st.code, st.framework])]);

/**
 * How many ENTRIES differ from the saved copy — the title, each unit and each
 * objective count once however much was typed in them; an added or removed
 * entry counts once; a reorder counts once.
 */
export function countEdits(saved: DraftSnapshot, current: DraftSnapshot): number {
  let n = saved.title === current.title ? 0 : 1;
  const savedUnits = new Map(saved.units.map((u) => [u.key, u]));
  const currentKeys = new Set(current.units.map((u) => u.key));
  for (const u of current.units) {
    const before = savedUnits.get(u.key);
    if (!before) {
      n += 1; // a new unit is one edit, its goals included
      continue;
    }
    if (unitOwn(before) !== unitOwn(u)) n += 1;
    const beforeObjectives = new Map(before.objectives.map((o) => [o.key, o]));
    const nowKeys = new Set(u.objectives.map((o) => o.key));
    for (const o of u.objectives) {
      const prev = beforeObjectives.get(o.key);
      if (!prev || objectiveOwn(prev) !== objectiveOwn(o)) n += 1;
    }
    for (const o of before.objectives) if (!nowKeys.has(o.key)) n += 1;
  }
  for (const u of saved.units) if (!currentKeys.has(u.key)) n += 1;
  const common = (list: EditableUnit[], other: { has(key: string): boolean }) =>
    list.filter((u) => other.has(u.key)).map((u) => u.key).join("|");
  if (common(saved.units, currentKeys) !== common(current.units, savedUnits)) n += 1;
  return n;
}

// ---- conflict comparison ----------------------------------------------------

export type DiffLabels = {
  title: string;
  unitTitle: (unit: number) => string;
  unitWeeks: (unit: number) => string;
  unitTerm: (unit: number) => string;
  unitTopics: (unit: number) => string;
  unitVocabulary: (unit: number) => string;
  goal: (unit: number, goal: number) => string;
  goalStandards: (unit: number, goal: number) => string;
};

/**
 * Field-by-field comparison of this phone's draft against the stored content,
 * by position (a save re-creates unit and objective ids, so position is the
 * only stable pairing). Used when the 409 carried no diff of its own.
 */
export function computeFieldDiff(mine: DraftSnapshot, theirs: DraftSnapshot, labels: DiffLabels): FieldDiff[] {
  const rows: FieldDiff[] = [];
  const push = (path: string, label: string, a: string | null, b: string | null) => {
    if ((a ?? null) !== (b ?? null)) rows.push({ path, label, mine: a, theirs: b });
  };
  push("title", labels.title, mine.title, theirs.title);
  const unitCount = Math.max(mine.units.length, theirs.units.length);
  for (let i = 0; i < unitCount; i++) {
    const a = mine.units[i];
    const b = theirs.units[i];
    const base = `units[${i}]`;
    push(`${base}.title`, labels.unitTitle(i + 1), a ? a.title : null, b ? b.title : null);
    if (a && b) {
      push(`${base}.termNumber`, labels.unitTerm(i + 1), String(a.termNumber), String(b.termNumber));
      push(`${base}.durationWeeks`, labels.unitWeeks(i + 1), String(a.durationWeeks), String(b.durationWeeks));
      push(`${base}.topics`, labels.unitTopics(i + 1), a.topics.join(", "), b.topics.join(", "));
      push(`${base}.vocabulary`, labels.unitVocabulary(i + 1), a.vocabulary.join(", "), b.vocabulary.join(", "));
    }
    const ao = a ? a.objectives.filter((o) => o.text.trim()) : [];
    const bo = b ? b.objectives.filter((o) => o.text.trim()) : [];
    const objectiveCount = Math.max(ao.length, bo.length);
    for (let j = 0; j < objectiveCount; j++) {
      const x = ao[j];
      const y = bo[j];
      push(`${base}.objectives[${j}].text`, labels.goal(i + 1, j + 1), x ? x.text : null, y ? y.text : null);
      if (x && y) {
        push(
          `${base}.objectives[${j}].standards`,
          labels.goalStandards(i + 1, j + 1),
          x.standards.map((st) => st.code).join(", "),
          y.standards.map((st) => st.code).join(", "),
        );
      }
    }
  }
  return rows;
}

/**
 * "Keep mine on top of rev n": the local draft keeps every word, re-keyed by
 * position onto the newer revision's units and goals so the next save is a
 * change against THAT revision (and server-side decisions that follow an
 * objective id keep following it).
 */
export function rebaseOnto(mine: EditableUnit[], theirs: EditableUnit[]): EditableUnit[] {
  return mine.map((u, i) => {
    const target = theirs[i];
    if (!target) return u;
    return {
      ...u,
      key: target.key,
      objectives: u.objectives.map((o, j) => {
        const to = target.objectives[j];
        return to ? { ...o, key: to.key, id: to.id } : { ...o, id: null };
      }),
    };
  });
}

// ---- web handoff counters ---------------------------------------------------

export type HandoffCounts = { skillsToConfirm: number; skillsConfirmed: number; omittedSections: number };

/** What still needs the web, counted from the SAVED copy (never the unsaved draft). */
export function handoffCounts(units: RevisionUnit[], source: SourceInfo | null): HandoffCounts {
  let skillsToConfirm = 0;
  let skillsConfirmed = 0;
  for (const u of units) {
    for (const o of u.objectives ?? []) {
      if (o.skillMatchStatus === "needs_review") skillsToConfirm += 1;
      else if (o.skillMatchStatus === "matched") skillsConfirmed += 1;
    }
  }
  return { skillsToConfirm, skillsConfirmed, omittedSections: source?.extraction.omitted.length ?? 0 };
}
