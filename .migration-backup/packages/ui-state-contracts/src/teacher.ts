/**
 * Teacher shell contract (docs 05 + 09).
 *
 * Locale rule: states are asserted by id + role + data-*, never copy —
 * the pills/titles are i18n; the attributes are the contract.
 */
export type TeacherArea = "quizzes" | "assignments" | "gradebook";

export const TEACHER_AREA_STATES = ["loading", "ready", "empty", "unavailable", "denied"] as const;
export type TeacherAreaState = (typeof TEACHER_AREA_STATES)[number];

export type TeacherDialogState =
  | "closed"
  | "form"
  | "saving"
  | "save-failed"
  | "impact-loading"
  | "blocked"
  | "confirmable"
  | "armed"
  | "regated"
  | "forbidden"
  | "deleting";

/**
 * Typed-failure split: a 403 is denied (retrying it lies — no retry
 * affordance); 5xx/network is unavailable (retry). 409/412 never reach an
 * area root — they re-gate the dialog that sent the write (`regated`).
 */
export function areaStateForError(code: string | undefined): TeacherAreaState {
  return code === "SVC_403" ? "denied" : "unavailable";
}

export type DeleteGateMode = "blocked" | "two-stage" | "type-to-confirm";

/** The gate derives ONLY from the server impact payload — never client counts. */
export function deleteGateMode(impact: {
  canDelete: boolean;
  status: string;
  submissionCount: number;
}): DeleteGateMode {
  if (!impact.canDelete) return "blocked"; // published
  return impact.status === "archived" || impact.submissionCount > 0 ? "type-to-confirm" : "two-stage";
}

/** Two-stage auto-disarm. The armed label carries the cue ("Press again to delete") — never a countdown-only signal. */
export const ARM_DISARM_MS = 5000;

export const TEACHER_IDS = {
  rootFor: (area: TeacherArea, s: TeacherAreaState) => `teacher-${area}-root-${s}` as const,
  row: "teacher-quiz-row", // + data-id, data-status="published|draft|archived"
  rowMenu: "teacher-quiz-row-menu",
  newQuiz: "teacher-quizzes-new",
  retry: "teacher-quizzes-retry",
  deniedHome: "teacher-denied-home",
  formDialog: "teacher-quiz-form-dialog", // + data-state="form|saving|save-failed"
  formTitle: "teacher-quiz-form-title",
  formSubject: "teacher-quiz-form-subject",
  formSubmit: "teacher-quiz-form-submit",
  formCancel: "teacher-quiz-form-cancel",
  deleteDialog: "teacher-quiz-delete-dialog", // + data-state (TeacherDialogState)
  deleteConfirm: "teacher-quiz-delete-confirm",
  deleteType: "teacher-quiz-delete-type",
  deleteBlocked: "teacher-quiz-delete-blocked",
  deleteRegated: "teacher-quiz-delete-regated",
  deletedBanner: "teacher-quiz-deleted-banner", // role status · sessionStorage "aivo-teacher-quiz-deleted"
  discardDialog: "teacher-form-discard-dialog",
  discardKeep: "teacher-form-discard-keep",
  discardConfirm: "teacher-form-discard-discard",
  sheet: "teacher-sheet", // <768 container swap; inner ids unchanged
  live: "teacher-live",
} as const;
