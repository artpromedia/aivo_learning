/**
 * IX03 item 3 (contract B.12, FX06 item 3) — "taught vs labelled": per class
 * and per student, what this week's class objective actually did for each
 * child. Pure core; the route (routes/teacher-objective-coverage.ts) does the
 * reads and the authority check.
 *
 * A cell is decided from the child's PERSISTED lesson provenance only — the
 * `curriculum_provenance.objectiveBinding` the planner wrote at prepare and
 * the `weeklyPlan` block the lesson shell pins — never from a lesson title or
 * a label the session merely carried:
 *
 *   taught           a COMPLETED session matching the objective whose binding
 *                    is `bound` (weekly plan only: a matching session with NO
 *                    binding counts as bound — the legacy rule
 *                    fetchWeeklyObjectiveEvidence applies);
 *   building_toward  else a matching completed session with binding `bridge`
 *                    (the child worked a prerequisite on the path to it, at
 *                    their own delivery level);
 *   practice_only    else any completed session in the window for the
 *                    subject (unbound practice, a break preview, another
 *                    objective);
 *   not_started      else.
 *
 * Privacy (copy rule): `deliveryBand` is set ONLY on the child's own
 * `building_toward` cell — never on a class count, never on another cell —
 * and the class aggregate carries counts with no ids or levels.
 */
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  CLASS_OBJECTIVE_STATUS_METRIC,
  CLASS_OBJECTIVE_UPDATE,
  objectiveLearningOf,
  type ClassObjectiveStatusSignalMetadata,
  type ObjectiveCoverageLearning,
} from "@aivo/aivo-intelligence-contracts";
import { mappingSteers, type MappingStatus } from "./objective-skill-mapping.js";
import type { ActiveWeeklyPlan } from "./weekly-plan-target.js";

export const OBJECTIVE_COVERAGE_STATES = ["taught", "building_toward", "practice_only", "not_started"] as const;
export type ObjectiveCoverageState = (typeof OBJECTIVE_COVERAGE_STATES)[number];

export const OBJECTIVE_COVERAGE_SOURCES = ["weekly_plan", "syllabus_unit"] as const;
export type ObjectiveCoverageSource = (typeof OBJECTIVE_COVERAGE_SOURCES)[number];

export const NO_CLASS_OBJECTIVE_THIS_WEEK = "no_class_objective_this_week" as const;

/** Session statuses that count as a lesson under way (contract B.12). */
const OPEN_STATUSES = new Set(["STARTED", "IN_PROGRESS"]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-31). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** The ISO week (Monday–Sunday) containing `date` (YYYY-MM-DD). */
export function isoWeekContaining(date: string): { start: string; end: string } {
  const d = new Date(`${date}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(d.getTime() - offset * 864e5);
  const end = new Date(start.getTime() + 6 * 864e5);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

/** One objective the coverage view reports on (identity + mapping verdict). */
export interface CoverageObjective {
  /** `wp:<planId>:<orderIndex>` for a weekly plan; the objective uuid for a syllabus unit. */
  objectiveKey: string;
  objectiveId: string | null;
  text: string;
  mappingStatus: MappingStatus | null;
  steering: boolean;
  /** Weekly plan: the persisted `weeklyPlan.objectiveIndex` this objective answers to. */
  planObjectiveIndex: number | null;
}

/** "This week's objective" as the route resolved it. */
export interface ClassObjectiveWeek {
  source: ObjectiveCoverageSource | null;
  window: { start: string; end: string };
  /** The weekly plan id (weekly_plan source only). */
  planId: string | null;
  objectives: CoverageObjective[];
}

/** The plan's objectives in orderIndex order, keyed the way the lesson shell persists them. */
export function weeklyPlanObjectives(plan: ActiveWeeklyPlan, proposedMappingsSteer: boolean): CoverageObjective[] {
  return [...plan.objectives]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((o) => {
      const status = o.mappingStatus ?? null;
      return {
        objectiveKey: `wp:${plan.id}:${o.orderIndex}`,
        objectiveId: o.syllabusObjectiveId ?? null,
        text: o.text,
        mappingStatus: status,
        steering: mappingSteers(status, proposedMappingsSteer),
        planObjectiveIndex: o.orderIndex,
      };
    });
}

/** A syllabus unit's objectives (rows already ordered by order_index). */
export function syllabusUnitObjectives(
  rows: ReadonlyArray<{ id: string; objectiveText: string; mappingStatus: string | null }>,
  proposedMappingsSteer: boolean,
): CoverageObjective[] {
  return rows.map((r) => {
    const status = r.mappingStatus === "proposed" || r.mappingStatus === "confirmed" || r.mappingStatus === "unmapped"
      ? r.mappingStatus
      : null;
    return {
      objectiveKey: r.id,
      objectiveId: r.id,
      text: r.objectiveText,
      mappingStatus: status,
      steering: mappingSteers(status, proposedMappingsSteer),
      planObjectiveIndex: null,
    };
  });
}

/** The fields of one lesson_sessions row the cell rules read. */
export interface CoverageSessionRow {
  learnerId: string;
  subject: string;
  status: string | null;
  deliveryLevel: string | null;
  weeklyPlanId: string | null;
  weeklyPlanObjectiveIndex: string | null;
  bindingState: string | null;
  bindingObjectiveId: string | null;
  curriculumObjectiveIds: unknown;
  learningEvidence?: { gradedAttempts: number; independentCorrect: number };
  /** When the lesson finished (completed) or started (open); ISO or Date. */
  at: Date | string | null;
}

export interface CoverageCell {
  objectiveKey: string;
  state: ObjectiveCoverageState;
  /** The child's own delivery band — ONLY on a building_toward cell. */
  deliveryBand: string | null;
  inProgress: boolean;
  lastSessionAt: string | null;
  learning?: ObjectiveCoverageLearning;
}

function iso(at: Date | string | null): string | null {
  if (at == null) return null;
  const d = at instanceof Date ? at : new Date(at);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function newest(rows: CoverageSessionRow[]): CoverageSessionRow | null {
  let best: CoverageSessionRow | null = null;
  for (const r of rows) {
    if (!best || (iso(r.at) ?? "") > (iso(best.at) ?? "")) best = r;
  }
  return best;
}

function objectiveIdsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function withLearning(cell: CoverageCell, sessions: CoverageSessionRow[]): CoverageCell {
  const evidence = sessions.flatMap((session) => session.learningEvidence ? [session.learningEvidence] : []);
  if (evidence.length === 0) return cell;
  return {
    ...cell,
    learning: objectiveLearningOf(
      evidence.reduce((total, row) => total + row.gradedAttempts, 0),
      evidence.reduce((total, row) => total + row.independentCorrect, 0),
    ),
  };
}

/**
 * Does this session's persisted provenance pin `objective` (contract B.12 match rule)?
 *
 * Syllabus unit: the binding's own `objectiveId` decides — it is the ONE
 * objective the planner bound (or bridged) the walk to. `curriculum_objective_ids`
 * is the resolver's whole-unit list (every objective of the active unit), so
 * it only stands in when the binding names no objective AND the list names
 * exactly one; otherwise a lesson bound to one objective would read as
 * "taught" on every objective of its unit — the labelled-not-taught case
 * this view exists to expose.
 */
export function sessionMatchesObjective(
  row: CoverageSessionRow,
  objective: CoverageObjective,
  week: Pick<ClassObjectiveWeek, "source" | "planId">,
): boolean {
  if (week.source === "weekly_plan") {
    return (
      week.planId !== null &&
      row.weeklyPlanId === week.planId &&
      objective.planObjectiveIndex !== null &&
      row.weeklyPlanObjectiveIndex !== null &&
      Number(row.weeklyPlanObjectiveIndex) === objective.planObjectiveIndex
    );
  }
  if (week.source === "syllabus_unit" && objective.objectiveId) {
    if (row.bindingObjectiveId) return row.bindingObjectiveId === objective.objectiveId;
    const ids = objectiveIdsOf(row.curriculumObjectiveIds);
    return ids.length === 1 && ids[0] === objective.objectiveId;
  }
  return false;
}

/**
 * One child's cell for one objective, from that child's sessions in the
 * window for the subject (any status — the rules pick COMPLETED ones; the
 * open ones only set `inProgress`).
 */
export function coverageCell(
  sessions: CoverageSessionRow[],
  objective: CoverageObjective,
  week: Pick<ClassObjectiveWeek, "source" | "planId">,
): CoverageCell {
  const completed = sessions.filter((s) => s.status === "COMPLETED");
  const inProgress = sessions.some((s) => OPEN_STATUSES.has(String(s.status)));
  const matching = completed.filter((s) => sessionMatchesObjective(s, objective, week));
  const legacyBound = week.source === "weekly_plan";
  const taught = matching.filter((s) => s.bindingState === "bound" || (legacyBound && s.bindingState === null));
  if (taught.length) {
    return withLearning(
      { objectiveKey: objective.objectiveKey, state: "taught", deliveryBand: null, inProgress, lastSessionAt: iso(newest(taught)!.at) },
      taught,
    );
  }
  const bridge = matching.filter((s) => s.bindingState === "bridge");
  if (bridge.length) {
    const latest = newest(bridge)!;
    return withLearning({
      objectiveKey: objective.objectiveKey,
      state: "building_toward",
      deliveryBand: latest.deliveryLevel ?? null,
      inProgress,
      lastSessionAt: iso(latest.at),
    }, bridge);
  }
  if (completed.length) {
    return withLearning(
      { objectiveKey: objective.objectiveKey, state: "practice_only", deliveryBand: null, inProgress, lastSessionAt: iso(newest(completed)!.at) },
      completed,
    );
  }
  return { objectiveKey: objective.objectiveKey, state: "not_started", deliveryBand: null, inProgress, lastSessionAt: null };
}

export interface CoverageRosterLearner {
  learnerId: string;
  displayName: string;
}

export interface ObjectiveCoveragePayload {
  classroomId: string;
  subject: string;
  week: { start: string; end: string; timezone: string };
  objectiveSource: ObjectiveCoverageSource | null;
  reason: typeof NO_CLASS_OBJECTIVE_THIS_WEEK | null;
  objectives: Array<{
    objectiveKey: string;
    objectiveId: string | null;
    text: string;
    mappingStatus: MappingStatus | null;
    steering: boolean;
    counts: Record<ObjectiveCoverageState, number>;
  }>;
  studentRowsVisible: boolean;
  students: Array<{ learnerId: string; displayName: string; cells: CoverageCell[] }> | null;
}

/**
 * Fold roster × objectives × sessions into the wire payload. Sessions are
 * filtered to the subject here (canonical key on both sides) so a caller
 * may hand over every session the roster had in the window. Student rows
 * are built only when `includeStudents` — the class aggregate never needs
 * them on the wire.
 */
export function buildObjectiveCoverage(input: {
  classroomId: string;
  subject: string;
  timezone: string;
  week: ClassObjectiveWeek;
  roster: CoverageRosterLearner[];
  sessions: CoverageSessionRow[];
  includeStudents: boolean;
}): ObjectiveCoveragePayload {
  const subjectKey = canonicalSubjectKey(input.subject) ?? input.subject;
  const bySubject = input.sessions.filter((s) => (canonicalSubjectKey(s.subject) ?? s.subject) === subjectKey);
  const byLearner = new Map<string, CoverageSessionRow[]>();
  for (const s of bySubject) {
    const list = byLearner.get(s.learnerId) ?? [];
    list.push(s);
    byLearner.set(s.learnerId, list);
  }
  const noObjective = input.week.source === null || input.week.objectives.length === 0;
  const envelope = {
    classroomId: input.classroomId,
    subject: subjectKey,
    week: { start: input.week.window.start, end: input.week.window.end, timezone: input.timezone },
  };
  if (noObjective) {
    return {
      ...envelope,
      objectiveSource: null,
      reason: NO_CLASS_OBJECTIVE_THIS_WEEK,
      objectives: [],
      studentRowsVisible: false,
      students: null,
    };
  }
  const rows = input.roster.map((learner) => ({
    learnerId: learner.learnerId,
    displayName: learner.displayName,
    cells: input.week.objectives.map((o) => coverageCell(byLearner.get(learner.learnerId) ?? [], o, input.week)),
  }));
  const objectives = input.week.objectives.map((o, i) => {
    const counts: Record<ObjectiveCoverageState, number> = { taught: 0, building_toward: 0, practice_only: 0, not_started: 0 };
    for (const row of rows) counts[row.cells[i]!.state] += 1;
    return {
      objectiveKey: o.objectiveKey,
      objectiveId: o.objectiveId,
      text: o.text,
      mappingStatus: o.mappingStatus,
      steering: o.steering,
      counts,
    };
  });
  return {
    ...envelope,
    objectiveSource: input.week.source,
    reason: null,
    objectives,
    studentRowsVisible: input.includeStudents,
    students: input.includeStudents ? rows : null,
  };
}

export interface ClassObjectiveStatusSignal {
  source: "lesson";
  metric: typeof CLASS_OBJECTIVE_STATUS_METRIC;
  value: ObjectiveCoverageState;
  summary: string;
  occurredAt: string;
  metadata: ClassObjectiveStatusSignalMetadata;
}

export interface ClassObjectiveStatusSignalBatch {
  learnerId: string;
  signals: ClassObjectiveStatusSignal[];
}

export function classObjectiveStatusSignalIdempotencyKey(
  learnerId: string,
  metadata: ClassObjectiveStatusSignalMetadata,
): string {
  return `${CLASS_OBJECTIVE_UPDATE}:${learnerId}:${metadata.subjectKey}:${metadata.objectiveId}:${metadata.weekOf}`;
}

function plainObjectiveText(value: string, privateNames: string[]): string | null {
  let text = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(
      /\b(?:[\w.-]+\/)*[\w.-]+\.(?:pdf|docx?|pptx?|xlsx?|csv|png|jpe?g|txt|md|json|rtf|html?|xml|ya?ml|zip|gif|webp|mp[34])\b/gi,
      " ",
    )
    .replace(/\b(?:CCSS|NGSS|TEKS|OBJ(?:ECTIVE)?)(?:[._:-][A-Z0-9-]+)+\b/gi, " ")
    .replace(/\b[A-Z]{2,}(?:[._:-][A-Z0-9]+){2,}\b/gi, " ")
    .replace(/\b\d+(?:[._:-][A-Z0-9]+){2,}\b/g, " ")
    .replace(/\bOBJ(?:ECTIVE)?\s*(?:ID|#)?\s*[:#-]?\s*\d+[A-Z]?\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !text ||
    /\b(?:IEP|individualized education program|special needs|special education|diagnos(?:is|tic)|disorder|syndrome|disability|autism|autistic|ADHD|dyslexia|dysgraphia|dyscalculia|ASD|OCD|PTSD|Tourette(?:'s)?)\b/i.test(
      text,
    ) ||
    /\bADD\b/.test(text)
  ) {
    return null;
  }

  for (const name of [...privateNames].sort((a, b) => b.length - a.length)) {
    const candidate = name.trim();
    if (candidate.length < 3) continue;
    const escaped = candidate
      .split(/\s+/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+");
    text = text.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu"),
      " ",
    );
  }
  text = text.replace(/\s+/g, " ").trim();
  if (!text || /^[A-Z0-9._:-]+$/.test(text)) return null;
  return text.slice(0, 180).trim() || null;
}

/**
 * Create the learner-scoped recommendation batches from the exact DV10
 * cells. Display names and delivery bands never enter the signal.
 */
export function buildClassObjectiveStatusSignalBatches(
  coverage: ObjectiveCoveragePayload,
): ClassObjectiveStatusSignalBatch[] {
  if (!coverage.objectiveSource || !coverage.students?.length || !coverage.objectives.length) return [];

  const weekOf = isoWeekContaining(coverage.week.start).start;
  const occurredAt = new Date(`${isoWeekContaining(weekOf).end}T23:59:59.000Z`).toISOString();
  const privateNames = coverage.students.map((student) => student.displayName);
  const batches: ClassObjectiveStatusSignalBatch[] = [];

  for (const student of coverage.students) {
    const signals: ClassObjectiveStatusSignal[] = [];
    for (const [index, objective] of coverage.objectives.entries()) {
      const cell = student.cells[index];
      if (!cell || cell.state === "not_started") continue;
      const objectiveText = plainObjectiveText(objective.text, privateNames);
      if (!objectiveText) continue;

      const metadata: ClassObjectiveStatusSignalMetadata = {
        subjectKey: coverage.subject,
        objectiveId: objective.objectiveId ?? objective.objectiveKey,
        objectiveText,
        weekOf,
        coverageState: cell.state,
        learningStatus: cell.learning?.learningStatus ?? "insufficient_evidence",
        coverageSource: coverage.objectiveSource,
      };
      signals.push({
        source: "lesson",
        metric: CLASS_OBJECTIVE_STATUS_METRIC,
        value: cell.state,
        summary: `The class worked on “${objectiveText}” this week.`,
        occurredAt,
        metadata,
      });
    }
    if (signals.length > 0) {
      batches.push({
        learnerId: student.learnerId,
        signals,
      });
    }
  }

  return batches;
}
