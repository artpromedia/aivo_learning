import type { RoleTask, RoleTaskFeed, RoleTaskKind } from "@aivo/role-tasks";
import type {
  CaregiverPrimaryKind,
  TeacherPrimaryKind,
  TherapistPrimaryKind,
} from "./contract";
import { resolveTaskAction, type ResolvedTaskAction } from "./task-actions";

export type PrimaryTaskPresentation<K extends string> = {
  kind: K;
  task?: RoleTask;
  action?: ResolvedTaskAction;
};

function taskFor<K extends string>(
  kind: K,
  feed: RoleTaskFeed | null | undefined,
  taskKind: RoleTaskKind,
): PrimaryTaskPresentation<K> {
  const task = feed?.tasks.find((candidate) => candidate.kind === taskKind);
  return {
    kind,
    ...(task ? { task, action: resolveTaskAction(task) } : {}),
  };
}

export function presentTeacherPrimary(
  kind: TeacherPrimaryKind,
  feed: RoleTaskFeed | null | undefined,
): PrimaryTaskPresentation<TeacherPrimaryKind> {
  switch (kind) {
    case "reviewQueue":
      return taskFor(kind, feed, "grading_due");
    case "rosterError":
    case "supportIntervention":
    case "iepTaskDue":
    case "recommendation":
    case "familyMessage":
    case "classStartingSoon":
    case "snapshotFocus":
      return { kind };
    default: {
      const exhaustive: never = kind;
      return { kind: exhaustive };
    }
  }
}

export function presentTherapistPrimary(
  kind: TherapistPrimaryKind,
  feed: RoleTaskFeed | null | undefined,
): PrimaryTaskPresentation<TherapistPrimaryKind> {
  switch (kind) {
    case "accessException":
      return taskFor(kind, feed, "access_exception");
    case "nextSession":
      return taskFor(kind, feed, "session_within_hour");
    case "notesDue":
      return taskFor(kind, feed, "session_note_due");
    case "goalReview":
      return taskFor(kind, feed, "goal_review_due");
    case "iepInput":
      return taskFor(kind, feed, "iep_input_requested");
    case "familyMessage":
    case "scheduleFocus":
      return { kind };
    default: {
      const exhaustive: never = kind;
      return { kind: exhaustive };
    }
  }
}

export function presentCaregiverPrimary(
  kind: CaregiverPrimaryKind,
  feed: RoleTaskFeed | null | undefined,
): PrimaryTaskPresentation<CaregiverPrimaryKind> {
  switch (kind) {
    case "observationRequested":
      return taskFor(kind, feed, "observation_requested");
    case "sharedAssignment":
      return taskFor(kind, feed, "shared_assignment_today");
    case "upcomingSession":
      return taskFor(kind, feed, "upcoming_session");
    case "sharedUpdate":
    case "encourage":
      return { kind };
    default: {
      const exhaustive: never = kind;
      return { kind: exhaustive };
    }
  }
}
