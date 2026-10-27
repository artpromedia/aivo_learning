import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { RoleTask, RoleTaskKind } from "@aivo/role-tasks";
import { resolveTaskAction } from "./task-actions";

const task = (
  kind: RoleTaskKind,
  subjectId: string | null,
  actionId: string,
  options: Partial<RoleTask> = {},
): RoleTask =>
  ({
    id: `task-${kind}`,
    kind,
    learnerId: "learner-1",
    learnerName: "Learner One",
    subjectId,
    subjectType: null,
    dueAt: null,
    observedAt: "2026-10-26T10:00:00.000Z",
    source: "test",
    labelKey: "tasks.test",
    actions: [{ id: actionId, href: "/untrusted", native: { screen: "untrusted" }, primary: true }],
    ...options,
  }) as RoleTask;

describe("resolveTaskAction", () => {
  it.each([
    [
      task("grading_due", "submission-1", "open_submission", {
        actions: [{ id: "open_submission", href: "/wrong", native: { screen: "wrong", params: { quizId: "quiz-1" } } }],
      }),
      "/teacher/quizzes/quiz-1/submissions/submission-1?learner=learner-1",
      "web-handoff",
    ],
    [
      task("access_exception", "grant-1", "open_access", {
        subjectType: "learner_teacher",
        learnerId: "learner-1",
      }),
      "/teacher/access?learner=learner-1&grant=grant-1",
      "web-handoff",
    ],
    [
      task("access_exception", "grant-1", "open_access", {
        subjectType: "learner_therapist",
      }),
      "/therapist/access?learner=learner-1&grant=grant-1",
      "web-handoff",
    ],
    [task("session_within_hour", "session-1", "open_session"), "/therapist/sessions?learner=learner-1&session=session-1", "sessions"],
    [task("session_note_due", "session-1", "write_note"), "/therapist/notes?learner=learner-1&session=session-1", "notes"],
    [
      task("goal_review_due", "goal-1", "open_goal"),
      "/therapist/goals?learner=learner-1&goal=goal-1",
      "goals",
    ],
    [
      task("shared_assignment_today", "assignment-1", "open_assignment"),
      "/caregiver/assignments?learner=learner-1&assignment=assignment-1",
      "assignments",
    ],
    [task("upcoming_session", "session-1", "open_schedule"), "/caregiver/sessions?learner=learner-1&session=session-1", "sessions"],
    [
      task("observation_requested", "request-1", "respond_observation"),
      "/caregiver/observations/respond/request-1?learner=learner-1",
      "tasks",
    ],
    [task("iep_input_requested", "request-1", "provide_iep_input"), "/therapist/iep-input/request-1?learner=learner-1", "web-handoff"],
  ] as const)("maps %s to a registered exact destination", (item, href, screenId) => {
    const resolved = resolveTaskAction(item);
    expect(resolved).toMatchObject({ status: "ok", href, native: { screen: screenId } });
  });

  it("ignores producer href and screen values and URI-encodes validated record ids", () => {
    const item = task("session_within_hour", "session_1", "open_session", {
      actions: [
        { id: "open_session", href: "https://untrusted.invalid", native: { screen: "untrusted" }, primary: true },
      ],
    });
    expect(resolveTaskAction(item)).toMatchObject({
      status: "ok",
      href: "/therapist/sessions?learner=learner-1&session=session_1",
      native: { screen: "sessions", query: { session: "session_1" } },
    });
  });

  it("returns unsupported for malformed or missing IDs and unknown action IDs", () => {
    expect(resolveTaskAction(task("session_note_due", null, "write_note"))).toEqual({
      status: "unsupported",
      reason: "missing_record_id",
    });
    expect(resolveTaskAction(task("session_note_due", "../secret", "write_note"))).toEqual({
      status: "unsupported",
      reason: "missing_record_id",
    });
    expect(resolveTaskAction(task("session_note_due", "session-1", "arbitrary"))).toEqual({
      status: "unsupported",
      reason: "unknown_action",
    });
  });

  it("validates every web route and mobile role route registration", () => {
    const routes = [
      "teacher/quizzes/[quizId]/submissions/[submissionId]",
      "teacher/access",
      "therapist/access",
      "therapist/sessions",
      "therapist/notes",
      "therapist/goals",
      "therapist/iep-input/[requestId]",
      "caregiver/assignments",
      "caregiver/sessions",
      "caregiver/observations/respond/[requestId]",
    ];
    for (const route of routes) {
      expect(existsSync(resolve(process.cwd(), "src/app", route, "page.tsx")), route).toBe(true);
    }

    const parity = readFileSync(resolve(process.cwd(), "../mobile/src/routeParity.ts"), "utf8");
    for (const route of [
      '"quizzes/[id]": { mobileScreen: "quizzes"',
      'access: { mobileScreen: "access"',
      'sessions: { mobileScreen: "sessions"',
      'notes: { mobileScreen: "notes"',
      'goals: { mobileScreen: "goals"',
      'assignments: { mobileScreen: "assignments"',
      '"observations/respond/[requestId]": { mobileScreen: "tasks"',
    ]) {
      expect(parity).toContain(route);
    }
  });
});
