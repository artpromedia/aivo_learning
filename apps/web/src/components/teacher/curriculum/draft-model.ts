/**
 * Pure draft model for the review editor (CONTRACT.md §1): the editable
 * shape, the save payload, the entry-level edit count, a client-side
 * mine/theirs comparison, and local draft persistence. No React, no network.
 */
import type {
  CurriculumContentUnitInput,
  DraftRevision,
  FieldDiff,
  SourceAnchor,
  TeacherCurriculumUnit,
} from "@/lib/api/teacher-curriculum";

export interface EditableStandard {
  key: string;
  code: string;
  validationStatus: "valid" | "invalid" | "pending";
  suggestions: string[];
}

export interface EditableObjective {
  key: string;
  /** Stored objective id; null for a line added in this session. */
  id: string | null;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  standards: EditableStandard[];
  sourceAnchor: SourceAnchor | null | undefined;
  catalogueStatus: string | undefined;
  skillMatchStatus: string | undefined;
  teacherConstraints: string[] | undefined;
}

export interface EditableUnit {
  key: string;
  id: string | null;
  termNumber: number;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  termLabel: string | null | undefined;
  startDate: string | null | undefined;
  endDate: string | null | undefined;
  objectives: EditableObjective[];
}

export interface EditableDraft {
  title: string;
  units: EditableUnit[];
}

let keySeq = 0;
export const nextKey = () => `k${++keySeq}`;

function suggestionsOf(evidence: Record<string, unknown>): string[] {
  const raw = (evidence as { suggestions?: unknown }).suggestions;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => (typeof c === "string" ? c : String((c as { code?: unknown } | null)?.code ?? "")))
    .filter(Boolean)
    .slice(0, 3);
}

/**
 * Server units → editable units. `reuse` keeps the local React keys of an
 * existing draft (matched by stored id, else by position) so a snapshot
 * replaced from a save response does not remount the inputs being typed in.
 */
export function toEditable(units: TeacherCurriculumUnit[], reuse?: EditableUnit[]): EditableUnit[] {
  const reuseById = new Map<string, EditableUnit>();
  for (const u of reuse ?? []) if (u.id) reuseById.set(u.id, u);
  const usedKeys = new Set<string>();
  const sorted = [...units].sort((a, b) => a.termNumber - b.termNumber || a.orderIndex - b.orderIndex);
  return sorted.map((u, ui) => {
    const prior = (u.id && reuseById.get(u.id)) || reuse?.[ui];
    const unitKey = prior && !usedKeys.has(prior.key) ? prior.key : u.id || nextKey();
    usedKeys.add(unitKey);
    const priorObjectives = prior?.objectives.filter((o) => o.text.trim()) ?? [];
    const priorObjById = new Map(priorObjectives.filter((o) => o.id).map((o) => [o.id as string, o]));
    return {
      key: unitKey,
      id: u.id || null,
      termNumber: u.termNumber,
      title: u.title,
      durationWeeks: u.durationWeeks,
      topics: u.topics,
      vocabulary: u.vocabulary,
      pacingStart: u.pacingStart,
      pacingEnd: u.pacingEnd,
      confidence: u.confidence,
      termLabel: u.termLabel,
      startDate: u.startDate,
      endDate: u.endDate,
      objectives: [...u.objectives]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((o, oi) => {
          const priorObj = (o.id && priorObjById.get(o.id)) || priorObjectives[oi];
          const objKey = priorObj && !usedKeys.has(priorObj.key) ? priorObj.key : o.id || nextKey();
          usedKeys.add(objKey);
          return {
            key: objKey,
            id: o.id || null,
            text: o.text,
            requirement: o.requirement,
            cognitiveLevel: o.cognitiveLevel,
            standards: o.standards.map((s) => ({
              key: s.id || nextKey(),
              code: s.code,
              validationStatus:
                s.validationStatus === "valid" || s.validationStatus === "invalid" ? s.validationStatus : "pending",
              suggestions: suggestionsOf(s.validationEvidence),
            })),
            sourceAnchor: o.sourceAnchor,
            catalogueStatus: o.catalogueStatus,
            skillMatchStatus: o.skillMatchStatus,
            teacherConstraints: o.teacherConstraints,
          };
        }),
    };
  });
}

/** The exact units the save sends: array order is the order, blank goals are dropped. */
export function toPayload(units: EditableUnit[]): CurriculumContentUnitInput[] {
  return units.map((u, i) => ({
    ...(u.id ? { id: u.id } : {}),
    termNumber: u.termNumber,
    orderIndex: i,
    title: u.title,
    durationWeeks: u.durationWeeks,
    topics: u.topics,
    vocabulary: u.vocabulary,
    pacingStart: u.pacingStart,
    pacingEnd: u.pacingEnd,
    confidence: u.confidence,
    ...(u.termLabel !== undefined ? { termLabel: u.termLabel } : {}),
    ...(u.startDate !== undefined ? { startDate: u.startDate } : {}),
    ...(u.endDate !== undefined ? { endDate: u.endDate } : {}),
    objectives: u.objectives
      .filter((o) => o.text.trim())
      .map((o) => ({
        ...(o.id ? { id: o.id } : {}),
        text: o.text,
        requirement: o.requirement,
        cognitiveLevel: o.cognitiveLevel,
        standards: o.standards.map((s) => s.code),
        ...(o.teacherConstraints !== undefined ? { teacherConstraints: o.teacherConstraints } : {}),
      })),
  }));
}

/* ------------------------------- edit count ------------------------------ */

const objectiveContent = (o: EditableObjective) =>
  JSON.stringify([o.text, o.requirement, o.cognitiveLevel, o.standards.map((s) => s.code)]);

const unitContent = (u: EditableUnit) =>
  JSON.stringify([u.title, u.termNumber, u.durationWeeks, u.topics, u.vocabulary, u.pacingStart, u.pacingEnd]);

/** What the server would store: the comparison that decides "dirty". */
export const contentSignature = (draft: EditableDraft): string =>
  JSON.stringify([
    draft.title.trim(),
    draft.units.map((u) => [unitContent(u), u.objectives.filter((o) => o.text.trim()).map(objectiveContent)]),
  ]);

/**
 * Number of changed ENTRIES between the saved copy and the editor: the title,
 * each unit (added, removed, edited), each goal (added, removed, edited) and
 * the unit order. Never characters. Zero exactly when nothing would change
 * on the server.
 */
export function countEdits(saved: EditableDraft, current: EditableDraft): number {
  if (contentSignature(saved) === contentSignature(current)) return 0;
  let edits = 0;
  if (saved.title.trim() !== current.title.trim()) edits += 1;

  const savedUnits = new Map(saved.units.map((u) => [u.key, u]));
  const currentKeys = new Set(current.units.map((u) => u.key));
  for (const u of saved.units) if (!currentKeys.has(u.key)) edits += 1;

  for (const u of current.units) {
    const before = savedUnits.get(u.key);
    const goals = u.objectives.filter((o) => o.text.trim());
    if (!before) {
      edits += 1 + goals.length;
      continue;
    }
    if (unitContent(before) !== unitContent(u)) edits += 1;
    const beforeGoals = new Map(before.objectives.filter((o) => o.text.trim()).map((o) => [o.key, o]));
    const goalKeys = new Set(goals.map((o) => o.key));
    for (const o of beforeGoals.values()) if (!goalKeys.has(o.key)) edits += 1;
    for (const o of goals) {
      const beforeGoal = beforeGoals.get(o.key);
      if (!beforeGoal || objectiveContent(beforeGoal) !== objectiveContent(o)) edits += 1;
    }
  }

  const common = (units: EditableUnit[], other: Set<string>) =>
    units.filter((u) => other.has(u.key)).map((u) => u.key).join("|");
  if (common(saved.units, currentKeys) !== common(current.units, new Set(savedUnits.keys()))) edits += 1;

  // The signature differs, so at least one entry changed even if none of the
  // entry rules above caught it.
  return Math.max(edits, 1);
}

/** True when the goal on screen is not the stored goal its statuses describe. */
export function objectiveChanged(saved: EditableDraft, unitKey: string, objective: EditableObjective): boolean {
  const before = saved.units.find((u) => u.key === unitKey)?.objectives.find((o) => o.key === objective.key);
  return !before || objectiveContent(before) !== objectiveContent(objective);
}

/* --------------------------- mine/theirs comparison ---------------------- */

export interface DiffLabels {
  title: string;
  unit: (n: number) => string;
  unitTitle: (n: number) => string;
  objective: (unit: number, n: number) => string;
  standards: (unit: number, n: number) => string;
}

/**
 * Field comparison between the editor ("mine") and the stored revision
 * ("theirs"), by position. Used when a 409 carries no `diff` and when a
 * local draft is offered back on top of a newer revision.
 */
export function compareDrafts(mine: EditableDraft, theirs: EditableDraft, labels: DiffLabels): FieldDiff[] {
  const out: FieldDiff[] = [];
  const push = (path: string, label: string, a: string | null, b: string | null) => {
    if ((a ?? "") !== (b ?? "")) out.push({ path, label, mine: a, theirs: b });
  };
  push("title", labels.title, mine.title.trim() || null, theirs.title.trim() || null);
  const unitCount = Math.max(mine.units.length, theirs.units.length);
  for (let i = 0; i < unitCount; i++) {
    const a = mine.units[i];
    const b = theirs.units[i];
    if (!a || !b) {
      push(`units[${i}]`, labels.unit(i + 1), a ? a.title : null, b ? b.title : null);
      continue;
    }
    push(`units[${i}].title`, labels.unitTitle(i + 1), a.title, b.title);
    const ag = a.objectives.filter((o) => o.text.trim());
    const bg = b.objectives.filter((o) => o.text.trim());
    const goalCount = Math.max(ag.length, bg.length);
    for (let j = 0; j < goalCount; j++) {
      const path = `units[${i}].objectives[${j}]`;
      push(`${path}.text`, labels.objective(i + 1, j + 1), ag[j]?.text ?? null, bg[j]?.text ?? null);
      if (ag[j] && bg[j]) {
        push(
          `${path}.standards`,
          labels.standards(i + 1, j + 1),
          ag[j].standards.map((s) => s.code).join(", ") || null,
          bg[j].standards.map((s) => s.code).join(", ") || null,
        );
      }
    }
  }
  return out;
}

/* --------------------------- local draft persistence --------------------- */

export interface LocalDraft {
  v: 1;
  versionId: string;
  baseRevision: DraftRevision;
  storedAt: string;
  title: string;
  units: EditableUnit[];
}

export const localDraftKey = (versionId: string, revisionId: string) =>
  `curriculum-draft:${versionId}:${revisionId}`;

const localDraftPrefix = (versionId: string) => `curriculum-draft:${versionId}:`;

function store(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isLocalDraft(v: unknown, versionId: string): v is LocalDraft {
  const d = v as Partial<LocalDraft> | null;
  return (
    !!d &&
    d.v === 1 &&
    d.versionId === versionId &&
    typeof d.title === "string" &&
    Array.isArray(d.units) &&
    !!d.baseRevision &&
    typeof d.baseRevision.id === "string" &&
    typeof d.baseRevision.number === "number"
  );
}

/** Returns false when the copy could not be kept (private mode, quota). */
export function writeLocalDraft(versionId: string, baseRevision: DraftRevision, draft: EditableDraft): boolean {
  const s = store();
  if (!s) return false;
  try {
    clearLocalDrafts(versionId);
    const record: LocalDraft = {
      v: 1,
      versionId,
      baseRevision,
      storedAt: new Date().toISOString(),
      title: draft.title,
      units: draft.units,
    };
    s.setItem(localDraftKey(versionId, baseRevision.id), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/** The newest local copy for this version, on whichever revision it was based. */
export function readLocalDraft(versionId: string): LocalDraft | null {
  const s = store();
  if (!s) return null;
  let newest: LocalDraft | null = null;
  try {
    for (let i = 0; i < s.length; i++) {
      const key = s.key(i);
      if (!key || !key.startsWith(localDraftPrefix(versionId))) continue;
      const parsed: unknown = JSON.parse(s.getItem(key) ?? "null");
      if (isLocalDraft(parsed, versionId) && (!newest || parsed.storedAt > newest.storedAt)) newest = parsed;
    }
  } catch {
    return null;
  }
  return newest;
}

export function clearLocalDrafts(versionId: string): void {
  const s = store();
  if (!s) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const key = s.key(i);
      if (key && key.startsWith(localDraftPrefix(versionId))) keys.push(key);
    }
    for (const key of keys) s.removeItem(key);
  } catch {
    /* nothing to clear */
  }
}
