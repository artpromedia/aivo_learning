import {
  createRoleTaskAction,
  ROLE_TASK_ACTION_DESTINATIONS,
  type RoleTask,
  type RoleTaskAction,
  type RoleTaskActionInput,
  type RoleTaskNativeScreen,
} from "@aivo/role-tasks";

export type RegisteredNativeId = RoleTaskNativeScreen | "web-handoff";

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
      reason: "unknown_action" | "invalid_action" | "missing_record_id";
    };

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const validId = (value: unknown): string | null =>
  typeof value === "string" && idPattern.test(value) ? value : null;

function actionContract(actionId: string, task: RoleTask) {
  return Object.values(ROLE_TASK_ACTION_DESTINATIONS).find(
    (destination) => destination.actionId === actionId && destination.kind === task.kind,
  );
}

function inputFor(task: RoleTask, action: RoleTaskAction): RoleTaskActionInput | null {
  const learnerId = validId(task.learnerId);
  const subjectId = validId(task.subjectId);
  const params = action.native?.params ?? {};
  const param = (key: string) => validId(params[key]);
  if (!learnerId) return null;

  switch (action.id) {
    case "open_submission": {
      const quizId = param("quizId");
      return quizId && subjectId
        ? { id: "open_submission", quizId, submissionId: subjectId, learnerId }
        : null;
    }
    case "open_access": {
      const grantId = param("grantId") ?? subjectId;
      const role =
        task.subjectType === "learner_teacher"
          ? "teacher"
          : task.subjectType === "learner_therapist"
            ? "therapist"
            : null;
      return grantId && role ? { id: "open_access", role, learnerId, grantId } : null;
    }
    case "open_session":
    case "write_note":
    case "open_schedule":
      return subjectId ? { id: action.id, learnerId, sessionId: subjectId } : null;
    case "open_goal":
      return subjectId ? { id: "open_goal", learnerId, goalId: subjectId } : null;
    case "open_assignment":
      return subjectId ? { id: "open_assignment", learnerId, assignmentId: subjectId } : null;
    case "respond_observation":
    case "provide_iep_input":
      return subjectId ? { id: action.id, learnerId, requestId: subjectId } : null;
    default:
      return null;
  }
}

export function resolveTaskAction(task: RoleTask): ResolvedTaskAction {
  const action = task.actions.find((candidate) => candidate.primary) ?? task.actions[0];
  if (!action) return { status: "unsupported", reason: "unknown_action" };
  const contract = actionContract(action.id, task);
  if (!contract) return { status: "unsupported", reason: "unknown_action" };
  const input = inputFor(task, action);
  if (!input) return { status: "unsupported", reason: "missing_record_id" };

  try {
    const canonical = createRoleTaskAction(input);
    if (contract.native.screen) {
      return {
        status: "ok",
        actionId: action.id,
        href: canonical.href,
        native: {
          screen: contract.native.screen,
          params: canonical.native?.params ?? {},
          query: Object.fromEntries(
            Object.entries(contract.web.query ?? {}).map(([key, source]) => [
              key,
              (input as unknown as Record<string, string>)[source],
            ]),
          ),
        },
      };
    }
    return {
      status: "ok",
      actionId: action.id,
      href: canonical.href,
      native: {
        screen: "web-handoff",
        params: { path: canonical.href, learnerId: input.learnerId },
        query: {},
      },
    };
  } catch {
    return { status: "unsupported", reason: "invalid_action" };
  }
}
