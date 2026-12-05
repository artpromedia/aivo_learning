/**
 * AG2 (I2) — Teacher objective coverage client for
 * GET /api/learning/teacher/classes/:classroomId/objective-coverage.
 *
 * Privacy contract (services/learning-svc/src/services/objective-coverage.ts):
 * - Class-level aggregates carry counts only (never student IDs or delivery bands).
 * - Student rows are requested ONLY when the teacher opens the per-student view
 *   (`include=students`).
 * - `visibleDeliveryBand(cell)` enforces that a child's `deliveryBand` is shown
 *   ONLY on their own `building_toward` cell — never on any other state or count.
 */
import type { ObjectiveCoverageLearning, ObjectiveLearningStatus } from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

export type ObjectiveCoverageState = "taught" | "building_toward" | "practice_only" | "not_started";
export type ObjectiveCoverageSource = "weekly_plan" | "syllabus_unit";

export interface ObjectiveCoverageCell {
  objectiveKey: string;
  state: ObjectiveCoverageState;
  deliveryBand: string | null;
  inProgress: boolean;
  lastSessionAt: string | null;
  /** DV10 learning evidence — omitted when no graded evidence exists for this cell. */
  learning?: ObjectiveCoverageLearning;
}

export interface ObjectiveCoverageRow {
  objectiveKey: string;
  objectiveId: string | null;
  text: string;
  mappingStatus: string | null;
  steering: boolean;
  counts: Record<ObjectiveCoverageState, number>;
}

export interface ObjectiveCoverageStudent {
  learnerId: string;
  displayName: string;
  cells: ObjectiveCoverageCell[];
}

export interface ObjectiveCoveragePayload {
  classroomId: string;
  subject: string;
  week: { start: string; end: string; timezone: string };
  objectiveSource: ObjectiveCoverageSource | null;
  reason: string | null;
  objectives: ObjectiveCoverageRow[];
  studentRowsVisible: boolean;
  students: ObjectiveCoverageStudent[] | null;
}

type Wire = Record<string, unknown>;
const isObj = (v: unknown): v is Wire => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const VALID_STATES: ReadonlySet<string> = new Set([
  "taught",
  "building_toward",
  "practice_only",
  "not_started",
]);

const VALID_LEARNING_STATUSES: ReadonlySet<string> = new Set([
  "secure",
  "developing",
  "insufficient_evidence",
]);

function parseLearning(v: unknown): ObjectiveCoverageLearning | undefined {
  if (!isObj(v)) return undefined;
  const status = str(v.learningStatus);
  if (!status || !VALID_LEARNING_STATUSES.has(status)) return undefined;
  return {
    gradedAttempts: Math.max(0, Math.floor(num(v.gradedAttempts))),
    independentCorrect: Math.max(0, Math.floor(num(v.independentCorrect))),
    learningStatus: status as ObjectiveLearningStatus,
  };
}

function parseCell(v: unknown): ObjectiveCoverageCell | null {
  if (!isObj(v)) return null;
  const objectiveKey = str(v.objectiveKey);
  const rawState = str(v.state);
  if (!objectiveKey || !rawState || !VALID_STATES.has(rawState)) return null;
  const state = rawState as ObjectiveCoverageState;
  const learning = parseLearning(v.learning);
  return {
    objectiveKey,
    state,
    // Privacy invariant: drop deliveryBand for any state other than building_toward.
    deliveryBand: state === "building_toward" ? str(v.deliveryBand) : null,
    inProgress: v.inProgress === true,
    lastSessionAt: str(v.lastSessionAt),
    ...(learning ? { learning } : {}),
  };
}

/**
 * Privacy gate for UI rendering: a child's delivery band may ONLY appear on
 * their own `building_toward` cell.
 */
export function visibleDeliveryBand(cell: Pick<ObjectiveCoverageCell, "state" | "deliveryBand">): string | null {
  return cell.state === "building_toward" && cell.deliveryBand ? cell.deliveryBand : null;
}

export function parseObjectiveCoverage(w: unknown): ObjectiveCoveragePayload | null {
  if (!isObj(w) || !str(w.classroomId) || !isObj(w.week)) return null;
  const weekStart = str(w.week.start);
  const weekEnd = str(w.week.end);
  if (!weekStart || !weekEnd) return null;
  const rawSource = str(w.objectiveSource);
  const objectiveSource: ObjectiveCoverageSource | null =
    rawSource === "weekly_plan" || rawSource === "syllabus_unit" ? rawSource : null;
  const objectives: ObjectiveCoverageRow[] = (Array.isArray(w.objectives) ? w.objectives : [])
    .filter(isObj)
    .map((o) => {
      const c = isObj(o.counts) ? o.counts : {};
      return {
        objectiveKey: String(o.objectiveKey ?? ""),
        objectiveId: str(o.objectiveId),
        text: String(o.text ?? ""),
        mappingStatus: str(o.mappingStatus),
        steering: o.steering === true,
        counts: {
          taught: Math.max(0, Math.floor(num(c.taught))),
          building_toward: Math.max(0, Math.floor(num(c.building_toward))),
          practice_only: Math.max(0, Math.floor(num(c.practice_only))),
          not_started: Math.max(0, Math.floor(num(c.not_started))),
        },
      };
    })
    .filter((o) => o.objectiveKey.length > 0);
  const studentRowsVisible = w.studentRowsVisible === true;
  const students: ObjectiveCoverageStudent[] | null =
    studentRowsVisible && Array.isArray(w.students)
      ? w.students
          .filter(isObj)
          .map((s) => ({
            learnerId: String(s.learnerId ?? ""),
            displayName: String(s.displayName ?? ""),
            cells: (Array.isArray(s.cells) ? s.cells : [])
              .map(parseCell)
              .filter((c): c is ObjectiveCoverageCell => c !== null),
          }))
          .filter((s) => s.learnerId.length > 0)
      : null;

  return {
    classroomId: String(w.classroomId),
    subject: String(w.subject ?? ""),
    week: {
      start: weekStart,
      end: weekEnd,
      timezone: str(w.week.timezone) ?? "UTC",
    },
    objectiveSource,
    reason: str(w.reason),
    objectives,
    studentRowsVisible,
    students,
  };
}

export interface ObjectiveCoverageQuery {
  classroomId: string;
  subject?: string;
  week?: string;
  includeStudents?: boolean;
}

export function getClassroomObjectiveCoverage(
  query: ObjectiveCoverageQuery,
): Promise<Result<ObjectiveCoveragePayload | null>> {
  const params = new URLSearchParams();
  if (query.subject) params.set("subject", query.subject);
  if (query.week) params.set("week", query.week);
  if (query.includeStudents) params.set("include", "students");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return viaService<unknown, ObjectiveCoveragePayload | null>(
    "learning",
    `/api/learning/teacher/classes/${encodeURIComponent(query.classroomId)}/objective-coverage${qs}`,
    parseObjectiveCoverage,
    async () => ({
      status: "error",
      error: {
        code: "LEARNING_SERVICE_UNAVAILABLE",
        message: "Objective coverage is unavailable right now.",
        ref: "AIVO-COV-503",
      },
    }),
  );
}
