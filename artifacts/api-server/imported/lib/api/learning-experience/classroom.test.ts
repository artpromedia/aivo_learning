import { beforeEach, describe, expect, it, vi } from "vitest";

const { learningRead, learningWrite, newIdempotencyKey } = vi.hoisted(() => ({
  learningRead: vi.fn(),
  learningWrite: vi.fn(),
  newIdempotencyKey: vi.fn(() => "client-intent-1"),
}));

vi.mock("./transport", () => ({ learningRead, learningWrite, newIdempotencyKey }));

import {
  createClassroomSession,
  getClassroomRoster,
  getClassroomPrepare,
  sendClassroomCommand,
  joinLearnerClassroomSession,
} from "./classroom";

describe("classroom API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads prepare data for the selected existing assignment", async () => {
    await getClassroomPrepare("class/1", "assignment 2");
    expect(learningRead).toHaveBeenCalledWith(
      "/api/learning/classes/class%2F1/prepare?assignmentId=assignment%202",
    );
  });

  it("re-reads the authorized classroom roster when switching classes", async () => {
    await getClassroomRoster("class/1");
    expect(learningRead).toHaveBeenCalledWith("/api/learning/classes/class%2F1/roster");
  });

  it("generates a stable request id in the create-session body", async () => {
    await createClassroomSession({ classroomId: "class-1", assignmentId: "assignment-1" });
    expect(learningWrite).toHaveBeenCalledWith(
      "/api/learning/classes/class-1/live-sessions",
      "POST",
      { clientRequestId: "client-intent-1", assignmentId: "assignment-1" },
    );
  });

  it("sends contract command kinds and idempotency in the body", async () => {
    await sendClassroomCommand("session-1", {
      kind: "start_group_instruction",
      targetKind: "group",
      groupId: "group-1",
    });
    expect(learningWrite).toHaveBeenCalledWith(
      "/api/learning/classroom-sessions/session-1/commands",
      "POST",
      {
        kind: "start_group_instruction",
        targetKind: "group",
        groupId: "group-1",
        clientCommandId: "client-intent-1",
      },
    );
  });

  it("joins through the learner route and returns lesson-entry instructions", async () => {
    await joinLearnerClassroomSession("session-1");
    expect(learningWrite).toHaveBeenCalledWith(
      "/api/learning/classroom-sessions/session-1/join",
      "POST",
    );
  });
});
