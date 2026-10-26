import type { RoleTask, RoleTaskAction, RoleTaskKind } from "@aivo/role-tasks";

export type RegisteredNativeId =
  | "access"
  | "assignments"
  | "goals"
  | "iep-input"
  | "notes"
  | "quizzes"
  | "sessions"
  | "tasks";

export type ResolvedTaskAction =
  | {
      status: "ok";
      actionId: string;
      href: string;
      native: {
        screen: RegisteredNativeId;
        params: Record<string, string>;
        query: Record<string, string>;
      };
    }
  | {
      status: "unsupported";
      reason: "unknown_action" | "missing_record_id";
    };

type Destination = {
  href: string;
  screen: RegisteredNativeId;
  params?: Record<string, string>;
  query?: Record<string, string>;
};

type ActionResolver = (task: RoleTask, action: RoleTaskAction) => Destination | null;

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;

function validId(value: string | null | undefined): string | null {
  return value && idPattern.test(value) ? value : null;
}

function encoded(value: string): string {
  return encodeURIComponent(value);
}

const ACTIONS_BY_KIND: Record<RoleTaskKind, Record<string, ActionResolver>> = {
  grading_due: {
    open_submission: (_task, action) => {
      const quizId = validId(action.native?.params?.quizId);
      const submissionId = validId(_task.subjectId);
      if (!quizId || !submissionId) return null;
      return {
        href: `/teacher/quizzes/${encoded(quizId)}?submission=${encoded(submissionId)}`,
        screen: "quizzes",
        params: { id: quizId },
        query: { submission: submissionId },
      };
    },
  },
  access_exception: {
    open_access: (task) => {
      const learnerId = validId(task.learnerId);
      if (!learnerId) return null;
      if (task.subjectType === "learner_teacher") {
        return {
          href: `/teacher/access?learner=${encoded(learnerId)}`,
          screen: "access",
          query: { learner: learnerId },
        };
      }
      if (task.subjectType === "learner_therapist") {
        return {
          href: `/therapist/access?learner=${encoded(learnerId)}`,
          screen: "access",
          query: { learner: learnerId },
        };
      }
      return null;
    },
  },
  session_within_hour: {
    open_session: (task) => {
      const sessionId = validId(task.subjectId);
      if (!sessionId) return null;
      return {
        href: `/therapist/sessions?session=${encoded(sessionId)}`,
        screen: "sessions",
        query: { session: sessionId },
      };
    },
  },
  session_note_due: {
    write_note: (task) => {
      const sessionId = validId(task.subjectId);
      if (!sessionId) return null;
      return {
        href: `/therapist/notes?session=${encoded(sessionId)}`,
        screen: "notes",
        query: { session: sessionId },
      };
    },
  },
  goal_review_due: {
    open_goal: (task) => {
      const learnerId = validId(task.learnerId);
      const goalId = validId(task.subjectId);
      if (!learnerId || !goalId) return null;
      return {
        href: `/therapist/goals?learner=${encoded(learnerId)}&goal=${encoded(goalId)}`,
        screen: "goals",
        query: { learner: learnerId, goal: goalId },
      };
    },
  },
  shared_assignment_today: {
    open_assignment: (task) => {
      const assignmentId = validId(task.subjectId);
      if (!assignmentId) return null;
      return {
        href: `/caregiver/assignments?assignment=${encoded(assignmentId)}`,
        screen: "assignments",
        query: { assignment: assignmentId },
      };
    },
  },
  upcoming_session: {
    open_schedule: (task) => {
      const sessionId = validId(task.subjectId);
      if (!sessionId) return null;
      return {
        href: `/caregiver/sessions?session=${encoded(sessionId)}`,
        screen: "sessions",
        query: { session: sessionId },
      };
    },
  },
  class_starting_soon: {},
  observation_requested: {
    respond_observation: (task) => {
      const requestId = validId(task.subjectId);
      if (!requestId) return null;
      return {
        href: `/caregiver/observations/respond/${encoded(requestId)}`,
        screen: "tasks",
        params: { requestId },
      };
    },
  },
  iep_input_requested: {
    provide_iep_input: (task) => {
      const requestId = validId(task.subjectId);
      if (!requestId) return null;
      return {
        href: `/therapist/iep-input/${encoded(requestId)}`,
        screen: "iep-input",
        params: { requestId },
      };
    },
  },
};

export function resolveTaskAction(task: RoleTask): ResolvedTaskAction {
  const action =
    task.actions.find((candidate) => candidate.primary) ??
    task.actions[0];
  if (!action) return { status: "unsupported", reason: "unknown_action" };

  const resolver = ACTIONS_BY_KIND[task.kind][action.id];
  if (!resolver) return { status: "unsupported", reason: "unknown_action" };

  const destination = resolver(task, action);
  if (!destination) {
    return {
      status: "unsupported",
      reason: "missing_record_id",
    };
  }

  return {
    status: "ok",
    actionId: action.id,
    href: destination.href,
    native: {
      screen: destination.screen,
      params: destination.params ?? {},
      query: destination.query ?? {},
    },
  };
}
