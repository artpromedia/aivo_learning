/**
 * LJ WS6 subject matrix, as data: every subject of
 * packages/billing-entitlements/src/subjects.ts (16) by every band group of
 * packages/scoring GRADE_BAND_GROUPS (4). `full` is all 64 cells (nightly);
 * `sample` is one band per subject, and four consecutive rotations cover the
 * full matrix (pull-request style runs).
 *
 * No Playwright import: `node --experimental-strip-types --test` runs the
 * companion unit test without a browser.
 */
import { readFileSync } from "node:fs";
import { SUBJECT_CATALOG, type SubjectId } from "../../packages/billing-entitlements/src/subjects.ts";
import type { TutorKey } from "../../packages/billing-entitlements/src/tutors.ts";

/** Mirrors GRADE_BAND_GROUPS in packages/scoring/src/delivery-level.ts (pinned by the unit test). */
export const BAND_GROUPS = ["K-2", "3-5", "6-8", "9-12"] as const;
export type BandGroup = (typeof BAND_GROUPS)[number];

export type SubjectCell = { subject: SubjectId; tutor: TutorKey; band: BandGroup };

export const SUBJECTS: readonly { subject: SubjectId; tutor: TutorKey }[] = Object.values(SUBJECT_CATALOG).map(
  (meta) => ({ subject: meta.id, tutor: meta.tutorKey }),
);

export function subjectMatrixCells(mode: string, rotation: number): SubjectCell[] {
  if (!["sample", "full"].includes(mode) || !Number.isSafeInteger(rotation) || rotation < 0) {
    throw new Error("Use AIVO_LJ_MATRIX_MODE=sample or full and a non-negative integer AIVO_LJ_MATRIX_ROTATION.");
  }
  return SUBJECTS.flatMap(({ subject, tutor }, i) => {
    const bands = mode === "full" ? [...BAND_GROUPS] : [BAND_GROUPS[(i + rotation) % BAND_GROUPS.length]!];
    return bands.map((band) => ({ subject, tutor, band }));
  });
}

export function subjectCellKey(cell: Pick<SubjectCell, "subject" | "band">): string {
  return `${cell.subject}/${cell.band}`;
}

/**
 * One synthetic staging learner per cell. Sign-in is the learner PIN flow the
 * LS5 matrix uses. `entry` says where the lesson opens: a Today task id
 * (`today-start-<id>`) or a learner path; without it the tutor's stage.
 */
export type SubjectMatrixFixture = {
  learnerId: string;
  pin: string;
  grade: string;
  entry?: { todayTaskId: string } | { path: string };
};

const GRADE_BAND: Record<BandGroup, RegExp> = {
  "K-2": /^(K|1|2)$/,
  "3-5": /^(3|4|5)$/,
  "6-8": /^(6|7|8)$/,
  "9-12": /^(9|10|11|12)$/,
};

export function readSubjectMatrixFixtures(): Record<string, SubjectMatrixFixture> {
  const raw =
    process.env.AIVO_LJ_SUBJECT_MATRIX_JSON ??
    (process.env.AIVO_LJ_SUBJECT_MATRIX_FILE && readFileSync(process.env.AIVO_LJ_SUBJECT_MATRIX_FILE, "utf8"));
  if (!raw) {
    throw new Error("Missing synthetic subject-matrix learners. Supply AIVO_LJ_SUBJECT_MATRIX_JSON or AIVO_LJ_SUBJECT_MATRIX_FILE.");
  }
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a subject-matrix fixture map.");
  return value as Record<string, SubjectMatrixFixture>;
}

export function getSubjectFixture(fixtures: Record<string, SubjectMatrixFixture>, cell: SubjectCell): SubjectMatrixFixture {
  const key = subjectCellKey(cell);
  const item = fixtures[key];
  if (!item || !item.learnerId || !/^\d{4,6}$/.test(item.pin ?? "") || !GRADE_BAND[cell.band].test(item.grade ?? "")) {
    throw new Error(`Missing or incomplete synthetic learner for ${key} (needs learnerId, a 4-6 digit pin and a ${cell.band} grade)`);
  }
  if (item.entry && "path" in item.entry && !/^\/learner\//.test(item.entry.path)) {
    throw new Error(`The entry path for ${key} must be a learner route`);
  }
  return item;
}

export function entryPath(cell: SubjectCell, fixture: SubjectMatrixFixture): string | null {
  if (fixture.entry && "todayTaskId" in fixture.entry) return null;
  if (fixture.entry && "path" in fixture.entry) return fixture.entry.path;
  return `/learner/stage/${encodeURIComponent(cell.tutor)}`;
}
