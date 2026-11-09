import { beforeEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  id: vi.fn(() => "stable-intent-id"),
}));

vi.mock("./transport", () => ({
  learningRead: transport.read,
  learningWrite: transport.write,
  newIdempotencyKey: transport.id,
}));

import {
  acceptCoLearningOffer,
  createCoLearningInvitation,
  endCoLearning,
  getAdultLiveLesson,
  getCoLearningCoach,
  getCoLearningDebrief,
  getCoLearningSession,
  heartbeatCoLearning,
  joinCoLearning,
  leaveCoLearning,
  recordCoLearningObservation,
  rotateCoLearningInviteCode,
  sendCoLearningAction,
} from "./co-learning";

describe("co-learning API client", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uses backend request names and reuses the supplied create intent id", async () => {
    await createCoLearningInvitation("lesson-1", "shared_device", "request-1");
    expect(transport.write).toHaveBeenCalledWith("/api/learning/co-learning/sessions", "POST", {
      clientRequestId: "request-1",
      lessonSessionId: "lesson-1",
      mode: "shared_device",
    });
  });

  it("rotates the learner code and joins with the eight-character code", async () => {
    await rotateCoLearningInviteCode("co-1");
    await joinCoLearning("AB12CD34");
    expect(transport.write).toHaveBeenNthCalledWith(
      1,
      "/api/learning/co-learning/sessions/co-1/invite-code",
      "POST",
    );
    expect(transport.write).toHaveBeenNthCalledWith(
      2,
      "/api/learning/co-learning/join",
      "POST",
      { code: "AB12CD34" },
    );
  });

  it("uses learner decision events and keeps the event id in each request body", async () => {
    await acceptCoLearningOffer("co-1", "accept-event-1");
    expect(transport.write).toHaveBeenCalledWith(
      "/api/learning/co-learning/sessions/co-1/accept",
      "POST",
      { clientEventId: "accept-event-1" },
    );
    transport.write.mockClear();
    await sendCoLearningAction("co-1", {
      action: "offer_hint",
      stepId: "step-1",
      expectedVersion: 9,
    }, "action-event-1");
    expect(transport.write).toHaveBeenCalledWith(
      "/api/learning/co-learning/sessions/co-1/actions",
      "POST",
      {
        action: "offer_hint",
        stepId: "step-1",
        expectedVersion: 9,
        clientEventId: "action-event-1",
      },
    );
  });

  it("writes actual observation enums with a stable client event id", async () => {
    await recordCoLearningObservation("co-1", {
      stepId: "step-1",
      observation: "partial",
      helpGiven: ["read_aloud"],
    }, "observation-event-1");
    expect(transport.write).toHaveBeenCalledWith(
      "/api/learning/co-learning/sessions/co-1/observations",
      "POST",
      {
        stepId: "step-1",
        observation: "partial",
        helpGiven: ["read_aloud"],
        clientEventId: "observation-event-1",
      },
    );
  });

  it("uses the existing /end contract for leave and finish without a fabricated reason", async () => {
    await leaveCoLearning("co-1");
    await endCoLearning("co-1");
    expect(transport.write).toHaveBeenNthCalledWith(
      1,
      "/api/learning/co-learning/sessions/co-1/end",
      "POST",
    );
    expect(transport.write).toHaveBeenNthCalledWith(
      2,
      "/api/learning/co-learning/sessions/co-1/end",
      "POST",
    );
  });

  it("reads session, coach, debrief, heartbeat, and adult live lesson through their real routes", async () => {
    await getCoLearningSession("co-1");
    await getCoLearningCoach("co-1");
    await getCoLearningDebrief("co-1");
    await heartbeatCoLearning("co-1");
    await getAdultLiveLesson("learner/1");
    expect(transport.read).toHaveBeenNthCalledWith(1, "/api/learning/co-learning/sessions/co-1");
    expect(transport.read).toHaveBeenNthCalledWith(2, "/api/learning/co-learning/sessions/co-1/coach");
    expect(transport.read).toHaveBeenNthCalledWith(3, "/api/learning/co-learning/sessions/co-1/debrief");
    expect(transport.write).toHaveBeenCalledWith(
      "/api/learning/co-learning/sessions/co-1/heartbeat",
      "POST",
    );
    expect(transport.read).toHaveBeenNthCalledWith(
      4,
      "/api/learning/co-learning/learners/learner%2F1/live",
    );
  });
});
