import type { RoleTaskAction, RoleTaskKind, RoleTaskRole } from "./index.js";

/**
 * Task destinations are a cross-client contract, not React component names.
 * A registered screen still needs to consume the record parameters below.
 * `requires_record_consumer` records that frontend work explicitly; the
 * existence of a route or screen never certifies that the workflow is done.
 */
export type TaskDestinationReadiness = "ready" | "requires_record_consumer" | "requires_route";

/** Existing native destination IDs checked against the mobile parity registry. */
export type RoleTaskNativeScreen = "access" | "sessions" | "notes" | "goals" | "assignments" | "tasks";

export interface TaskActionDestinationContract {
  readonly role: RoleTaskRole;
  readonly kind: RoleTaskKind;
  readonly actionId: RoleTaskActionInput["id"];
  readonly web: {
    /** Route shape; bracketed fields are required record path parameters. */
    readonly route: string;
    /** Web query name -> domain parameter name. */
    readonly query: Readonly<Record<string, string>>;
    readonly readiness: TaskDestinationReadiness;
  };
  readonly native: {
    /** Null means that no current native destination implements this flow. */
    readonly screen: RoleTaskNativeScreen | null;
    readonly params: readonly string[];
    readonly readiness: TaskDestinationReadiness;
  };
}

/**
 * Three workflows need new frontend routes/destinations: teacher submission
 * detail, teacher access and practitioner IEP input. Their exact web targets
 * remain declared for Devin; native is omitted until a real screen exists.
 * Existing detail containers are explicitly marked pending record consumers.
 */
export const ROLE_TASK_ACTION_DESTINATIONS = {
  submission: {
    role: "teacher", kind: "grading_due", actionId: "open_submission",
    web: {
      route: "/teacher/quizzes/[quizId]/submissions/[submissionId]",
      query: { learner: "learnerId" }, readiness: "requires_route",
    },
    native: { screen: null, params: ["quizId", "submissionId", "learnerId"], readiness: "requires_route" },
  },
  teacherAccess: {
    role: "teacher", kind: "access_exception", actionId: "open_access",
    web: { route: "/teacher/access", query: { learner: "learnerId", grant: "grantId" }, readiness: "requires_route" },
    native: { screen: null, params: ["learnerId", "grantId"], readiness: "requires_route" },
  },
  therapistAccess: {
    role: "therapist", kind: "access_exception", actionId: "open_access",
    web: { route: "/therapist/access", query: { learner: "learnerId", grant: "grantId" }, readiness: "requires_record_consumer" },
    native: { screen: "access", params: ["learnerId", "grantId"], readiness: "requires_record_consumer" },
  },
  session: {
    role: "therapist", kind: "session_within_hour", actionId: "open_session",
    web: { route: "/therapist/sessions", query: { learner: "learnerId", session: "sessionId" }, readiness: "requires_record_consumer" },
    native: { screen: "sessions", params: ["learnerId", "sessionId"], readiness: "requires_record_consumer" },
  },
  note: {
    role: "therapist", kind: "session_note_due", actionId: "write_note",
    web: { route: "/therapist/notes", query: { learner: "learnerId", session: "sessionId" }, readiness: "requires_record_consumer" },
    native: { screen: "notes", params: ["learnerId", "sessionId"], readiness: "requires_record_consumer" },
  },
  goal: {
    role: "therapist", kind: "goal_review_due", actionId: "open_goal",
    web: { route: "/therapist/goals", query: { learner: "learnerId", goal: "goalId" }, readiness: "requires_record_consumer" },
    native: { screen: "goals", params: ["learnerId", "goalId"], readiness: "requires_record_consumer" },
  },
  assignment: {
    role: "caregiver", kind: "shared_assignment_today", actionId: "open_assignment",
    web: { route: "/caregiver/assignments", query: { learner: "learnerId", assignment: "assignmentId" }, readiness: "requires_record_consumer" },
    native: { screen: "assignments", params: ["learnerId", "assignmentId"], readiness: "requires_record_consumer" },
  },
  schedule: {
    role: "caregiver", kind: "upcoming_session", actionId: "open_schedule",
    web: { route: "/caregiver/sessions", query: { learner: "learnerId", session: "sessionId" }, readiness: "requires_record_consumer" },
    native: { screen: "sessions", params: ["learnerId", "sessionId"], readiness: "requires_record_consumer" },
  },
  observation: {
    role: "caregiver", kind: "observation_requested", actionId: "respond_observation",
    web: { route: "/caregiver/observations/respond/[requestId]", query: { learner: "learnerId" }, readiness: "ready" },
    native: { screen: "tasks", params: ["learnerId", "requestId"], readiness: "ready" },
  },
  iepInput: {
    role: "therapist", kind: "iep_input_requested", actionId: "provide_iep_input",
    web: { route: "/therapist/iep-input/[requestId]", query: { learner: "learnerId" }, readiness: "requires_route" },
    native: { screen: null, params: ["learnerId", "requestId"], readiness: "requires_route" },
  },
} as const satisfies Readonly<Record<string, TaskActionDestinationContract>>;

export type RoleTaskActionInput =
  | { id: "open_submission"; quizId: string; submissionId: string; learnerId: string }
  | { id: "open_access"; role: "teacher" | "therapist"; learnerId: string; grantId: string }
  | { id: "open_session" | "write_note" | "open_schedule"; learnerId: string; sessionId: string }
  | { id: "open_goal"; learnerId: string; goalId: string }
  | { id: "open_assignment"; learnerId: string; assignmentId: string }
  | { id: "respond_observation" | "provide_iep_input"; learnerId: string; requestId: string };

export interface CanonicalRoleTaskAction extends RoleTaskAction {
  id: RoleTaskActionInput["id"];
  native?: { screen: RoleTaskNativeScreen; params: Record<string, string> };
  primary: true;
}

function identifier(value: string, name: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > 256 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new TypeError(`Invalid task destination parameter: ${name}`);
  }
  return value;
}

/** Select the manifest entry for an action without accepting arbitrary routes. */
export function taskActionDestination(input: RoleTaskActionInput): TaskActionDestinationContract {
  switch (input.id) {
    case "open_submission": return ROLE_TASK_ACTION_DESTINATIONS.submission;
    case "open_access": {
      if (input.role === "teacher") return ROLE_TASK_ACTION_DESTINATIONS.teacherAccess;
      if (input.role === "therapist") return ROLE_TASK_ACTION_DESTINATIONS.therapistAccess;
      throw new TypeError("Unsupported task access role");
    }
    case "open_session": return ROLE_TASK_ACTION_DESTINATIONS.session;
    case "write_note": return ROLE_TASK_ACTION_DESTINATIONS.note;
    case "open_goal": return ROLE_TASK_ACTION_DESTINATIONS.goal;
    case "open_assignment": return ROLE_TASK_ACTION_DESTINATIONS.assignment;
    case "open_schedule": return ROLE_TASK_ACTION_DESTINATIONS.schedule;
    case "respond_observation": return ROLE_TASK_ACTION_DESTINATIONS.observation;
    case "provide_iep_input": return ROLE_TASK_ACTION_DESTINATIONS.iepInput;
    default: {
      const unsupported: never = input;
      throw new TypeError(`Unsupported task action: ${String((unsupported as { id?: unknown }).id)}`);
    }
  }
}

/**
 * Preserve the stable action IDs while encoding every identifier once. This
 * creates destinations, not authorization: each read/write must reauthorize
 * the actor, tenant, learner and record at action time.
 */
export function createRoleTaskAction(input: RoleTaskActionInput): CanonicalRoleTaskAction {
  const contract = taskActionDestination(input);
  const values: Record<string, string> = {};
  for (const key of contract.native.params) {
    values[key] = identifier((input as unknown as Record<string, string>)[key], key);
  }
  const route = contract.web.route.replace(/\[([^\]]+)\]/g, (_, key: string) => {
    const value = values[key] ?? identifier((input as unknown as Record<string, string>)[key], key);
    return encodeURIComponent(value);
  });
  const query = Object.entries(contract.web.query)
    .map(([key, valueKey]) => `${encodeURIComponent(key)}=${encodeURIComponent(values[valueKey]!)}`)
    .join("&");
  const action: CanonicalRoleTaskAction = {
    id: input.id,
    href: query ? `${route}?${query}` : route,
    primary: true,
  };
  if (contract.native.screen !== null) action.native = { screen: contract.native.screen, params: values };
  return action;
}
