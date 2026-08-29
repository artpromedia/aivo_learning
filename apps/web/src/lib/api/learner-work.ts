/**
 * "My work" client transport (design handoff D10, board 4b).
 *
 * The learner used to answer "what do I have to do?" from three separate
 * surfaces: synced classwork, AIVO-native homework, and quizzes. This module
 * is the ONE read behind the merged /learner/work feed. It is composition
 * only: it calls the three existing endpoints and merges their REAL rows.
 *
 * What it deliberately does NOT do:
 *
 *  · It never invents a due date. Only synced classwork carries a server
 *    deadline (external_classwork_items.dueAt, per-learner override on
 *    external_learner_assignments). AIVO homework and quizzes have no due
 *    field anywhere in the pipeline, so their rows carry dueAt: null and the
 *    renderer shows no chip at all. There is no client-side "probably today".
 *  · It never invents a submission status. `sourceStatus` is copied through
 *    exactly as integration-svc sent it, and null (the district did not grant
 *    submission read) stays null so the row can offer the honest
 *    "check in {provider}" outlink instead of an empty or guessed chip. The
 *    AIVO practice status is a SEPARATE field, as it is on the wire.
 *  · It never hides a failure behind an empty list. Each source reports its
 *    own state, so classroom sync being switched off (or unreachable) still
 *    leaves tutor homework and quizzes on screen, with a truthful line about
 *    the part that is missing.
 *
 * Tabs are FILTERS over one feed, not disjoint buckets: "needs a look" is the
 * subset the servers already flag (classwork needs-attention) plus work the
 * learner really started and left. Nothing is placed in a tab by guesswork.
 */
import type { Result } from "@/lib/contracts/types";
import type { HomeworkAssignment, LearnerQuizListItem } from "@/lib/contracts/types";
import {
  getLearnerClasswork,
  isClassroomSyncDisabled,
  type LearnerClassworkEntry,
  type LearnerClassworkTab,
  type PracticeStatus,
} from "./classroom-sync";
import { listHomework, listQuizzesForLearner } from "./index";

/** The four filters on board 4b, in render order. */
export const WORK_TABS = ["today", "upcoming", "needs-a-look", "done"] as const;
export type WorkTab = (typeof WORK_TABS)[number];

/** Where a row came from. The chip on the row says the same thing. */
export type WorkSource = "aivo_homework" | "classwork" | "quiz";

/**
 * Per-source honesty. "not_connected" is the classroom-sync feature/consent
 * state, which is NOT an error: the rest of the feed is still true.
 */
export type WorkSourceState = "ok" | "not_connected" | "unavailable";

/** What the learner's own work state is, derived from real status fields. */
export type WorkProgress = "ready" | "started" | "done" | "new";

export interface WorkRow {
  /** Stable list key. Source-prefixed, because ids are only unique per source. */
  key: string;
  source: WorkSource;
  /** Real content from the server. Never a chrome string standing in for one. */
  title: string | null;
  /** Course name (classwork) or subject key (homework/quiz). Null when unknown. */
  context: string | null;
  /** Classroom provider slug, present on synced rows only. */
  provider: string | null;
  /** Real in-app destination. Always a resolvable route. */
  href: string;
  /** Server deadline, or null. Null renders no due chip. */
  dueAt: string | null;
  /**
   * The source system's submission status, or null when the school did not
   * grant submission read. NULL IS LOAD BEARING: the renderer must offer the
   * classroom link instead of any chip.
   */
  sourceStatus: string | null;
  /** AIVO practice status. Always separate from `sourceStatus`. */
  practiceStatus: PracticeStatus | null;
  /** The learner's own progress, from a real status field. */
  progress: WorkProgress;
  /** Where to open the item at its source, when the server gave a link. */
  alternateUrl: string | null;
  /** The provider tombstoned this item. Nothing the learner did is lost. */
  removedAtSource: boolean;
  /** Question count for quiz rows; null everywhere else. */
  questionCount: number | null;
}

export interface LearnerWorkFeed {
  tab: WorkTab;
  rows: WorkRow[];
  sources: {
    classwork: WorkSourceState;
    homework: WorkSourceState;
    quizzes: WorkSourceState;
  };
}

/** Our tab vocabulary to integration-svc's. Same four filters, older spelling. */
export function classworkTabFor(tab: WorkTab): LearnerClassworkTab {
  switch (tab) {
    case "today":
      return "today";
    case "upcoming":
      return "upcoming";
    case "needs-a-look":
      return "needs-attention";
    case "done":
      return "completed";
  }
}

/** tutor-svc assignment status to the learner's own progress vocabulary. */
export function homeworkProgress(status: string | null | undefined): WorkProgress | null {
  switch (status) {
    case "READY":
      return "ready";
    case "IN_PROGRESS":
      return "started";
    case "COMPLETED":
      return "done";
    default:
      // PROCESSING and FAILED are not work the learner can act on, and an
      // unknown status is not a state to guess at. Neither becomes a row.
      return null;
  }
}

/** Which tabs an AIVO homework row belongs in, from its real status only. */
function homeworkTabs(progress: WorkProgress): WorkTab[] {
  if (progress === "done") return ["done"];
  // Started work is still today's work; it is ALSO what "needs a look" means
  // for a source that has no teacher-side attention flag.
  if (progress === "started") return ["today", "needs-a-look"];
  return ["today"];
}

/**
 * One merged feed for one tab.
 *
 * Every source is read in parallel and failures are per-source: the result is
 * an error only when all three failed, because that is the only case where
 * the screen would otherwise be an empty list that is not true.
 */
export async function getLearnerWork(
  learnerId: string,
  tab: WorkTab,
): Promise<Result<LearnerWorkFeed>> {
  const [classwork, homework, quizzes] = await Promise.all([
    getLearnerClasswork(learnerId, classworkTabFor(tab)),
    listHomework(learnerId),
    listQuizzesForLearner(),
  ]);

  const classworkState: WorkSourceState =
    classwork.status === "success"
      ? "ok"
      : isClassroomSyncDisabled(classwork)
        ? "not_connected"
        : "unavailable";
  const homeworkState: WorkSourceState = homework.status === "success" ? "ok" : "unavailable";
  const quizzesState: WorkSourceState = quizzes.status === "success" ? "ok" : "unavailable";

  if (
    classworkState === "unavailable" &&
    homeworkState === "unavailable" &&
    quizzesState === "unavailable"
  ) {
    // Nothing could be read. Say so, rather than render "nothing to do".
    return classwork.status === "error"
      ? { status: "error", error: classwork.error }
      : { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Work is unavailable right now.", ref: "AIVO-WORK-503" } };
  }

  const rows: WorkRow[] = [
    ...classworkRows(classwork.status === "success" ? (classwork.data ?? []) : []),
    ...homeworkRows(homework.status === "success" ? (homework.data ?? []) : [], tab),
    ...quizRows(quizzes.status === "success" ? (quizzes.data ?? []) : [], tab),
  ];

  return {
    status: "success",
    data: {
      tab,
      rows: sortRows(rows),
      sources: { classwork: classworkState, homework: homeworkState, quizzes: quizzesState },
    },
  };
}

/**
 * Synced classwork. The server already applied the tab, so these rows are
 * passed through: title, course, due date, source status and practice status
 * all stay exactly as integration-svc mirrored them from the provider.
 */
function classworkRows(entries: readonly LearnerClassworkEntry[]): WorkRow[] {
  const rows: WorkRow[] = [];
  for (const entry of entries) {
    const item = entry.item;
    const id = item?.id ?? entry.id;
    if (!id) continue;
    rows.push({
      key: `classwork-${id}`,
      source: "classwork",
      title: item?.title ?? null,
      context: entry.course?.name ?? null,
      provider: entry.course?.provider ?? null,
      href: item ? `/learner/classwork/${encodeURIComponent(item.id)}` : "/learner/work",
      dueAt: entry.dueAt ?? item?.dueAt ?? null,
      // Straight through. A null here means "the school did not grant
      // submission read", and it must survive all the way to the row.
      sourceStatus: entry.sourceStatus,
      practiceStatus: entry.practiceStatus,
      progress: entry.practiceStatus === "COMPLETE" ? "done" : entry.practiceStatus === "IN_PROGRESS" ? "started" : "ready",
      alternateUrl: item?.alternateUrl ?? entry.course?.alternateUrl ?? null,
      removedAtSource: item?.deletedAt != null,
      questionCount: null,
    });
  }
  return rows;
}

/**
 * AIVO-native homework. No due date exists for these anywhere in the
 * pipeline, so `dueAt` is null and no chip renders; `sourceStatus` is null
 * because there is no external source to have a status with, and the row
 * carries the Aivo chip instead of a provider chip.
 */
function homeworkRows(assignments: readonly HomeworkAssignment[], tab: WorkTab): WorkRow[] {
  const rows: WorkRow[] = [];
  for (const a of assignments) {
    const progress = homeworkProgress(a.status);
    if (!progress) continue;
    if (!homeworkTabs(progress).includes(tab)) continue;
    rows.push({
      key: `homework-${a.id}`,
      source: "aivo_homework",
      // The wire has no title for an uploaded worksheet; the subject is the
      // real thing it knows, and the renderer words it.
      title: null,
      context: a.subject ?? null,
      provider: null,
      href: `/learner/homework/${encodeURIComponent(a.id)}`,
      dueAt: null,
      sourceStatus: null,
      practiceStatus: null,
      progress,
      alternateUrl: null,
      removedAtSource: false,
      questionCount: null,
    });
  }
  return rows;
}

/**
 * Teacher quizzes. `submitted` is the only real state family-svc reports, so
 * a quiz is either done or waiting; there is no due date and no third state.
 */
function quizRows(quizzes: readonly LearnerQuizListItem[], tab: WorkTab): WorkRow[] {
  const rows: WorkRow[] = [];
  for (const q of quizzes) {
    const done = q.submitted === true;
    if (done ? tab !== "done" : tab !== "today") continue;
    rows.push({
      key: `quiz-${q.id}`,
      source: "quiz",
      title: q.title ?? null,
      context: q.subject ?? null,
      provider: null,
      href: `/quiz/${encodeURIComponent(q.id)}`,
      dueAt: null,
      sourceStatus: null,
      practiceStatus: null,
      progress: done ? "done" : "new",
      alternateUrl: null,
      removedAtSource: false,
      questionCount: typeof q.questionCount === "number" ? q.questionCount : null,
    });
  }
  return rows;
}

/**
 * Dated work first, soonest deadline leading, then undated work in the order
 * its own service returned it. Nothing is invented to break a tie, and an
 * unparseable date is treated as no date rather than as "now".
 */
function sortRows(rows: WorkRow[]): WorkRow[] {
  const at = (row: WorkRow): number | null => {
    if (!row.dueAt) return null;
    const ms = Date.parse(row.dueAt);
    return Number.isFinite(ms) ? ms : null;
  };
  return rows
    .map((row, index) => ({ row, index, due: at(row) }))
    .sort((a, b) => {
      if (a.due !== null && b.due !== null) return a.due - b.due || a.index - b.index;
      if (a.due !== null) return -1;
      if (b.due !== null) return 1;
      return a.index - b.index;
    })
    .map((entry) => entry.row);
}
