import type { ServedLessonRequest, Session } from "@aivo/studio-slices/core";

jest.mock("@/lib/api/lesson-shell", () => ({
  answerLessonShellStep: jest.fn(),
  saveLessonShellTaskDraft: jest.fn(),
}));

import {
  answerLessonShellStep,
  saveLessonShellTaskDraft,
} from "@/lib/api/lesson-shell";
import {
  createServedLessonHost,
  createStudioPorts,
  StudioSliceUnavailableError,
} from "@mobile/lib/studioSlices/host";

const pins = {
  learnerKey: "learner-1",
  assignmentId: "assignment-1",
  occurrenceId: "occurrence-1",
  profileRevision: "profile-1",
  objectiveId: "objective-1",
  objectiveVersion: "objective-v1",
  rubricId: "rubric-1",
  rubricVersion: "rubric-v1",
};
const request: ServedLessonRequest = { ...pins, expectedGenerationId: "generation-1" };
const studio = {
  id: "studio-1",
  version: "1",
  grade: "4" as const,
  subject: "Science",
  slug: "science",
  skill: "objective-1",
  title: "Observe",
  goal: "Notice details",
  stimulus: ["A leaf has veins."],
  tool: "observe" as const,
  label: "What do you notice?",
  options: [],
  hint: "Look closely.",
  feedback: "Keep looking.",
  transfer: "Try another leaf.",
  access: "You can write or speak.",
};
const session = { work: {}, hintUsed: false } as Session;

function delivery(overrides: Record<string, unknown> = {}) {
  return {
    ...pins,
    generationId: "generation-1",
    studio,
    allowedModes: ["type"],
    presentation: {
      chunkSize: 1,
      readAloud: false,
      reducedMotion: false,
      focusMode: false,
      inputModes: ["type"],
    },
    ...overrides,
  };
}

function deps(
  getCurrentScope: () => string = () => "learner-1:session-1",
  scopeId = "learner-1:session-1",
) {
  return {
    scope: scopeId,
    getCurrentScope,
    sessionId: "session-1",
    stepId: "step-1",
  };
}

beforeEach(() => jest.clearAllMocks());

test("native adapter fails closed on a main-shaped prepare response", async () => {
  const host = createServedLessonHost({
    ...deps(),
    getPrepared: () => ({ status: "ready", sessionId: "session-1" }),
  });
  await expect(host.resolve(request, new AbortController().signal)).rejects.toMatchObject({
    name: StudioSliceUnavailableError.name,
    missing: expect.arrayContaining(Object.keys(pins)),
  });
});

test("native adapter preserves pins and enters package recovery for a generation mismatch", async () => {
  const host = createServedLessonHost({ ...deps(), getPrepared: () => delivery() });
  const resolved = await host.resolve(request, new AbortController().signal);
  expect(resolved).toMatchObject(pins);

  const stale = createServedLessonHost({
    ...deps(),
    getPrepared: () => delivery({ generationId: "generation-2" }),
  });
  await expect(stale.resolve(request, new AbortController().signal))
    .rejects.toThrow("This assignment could not be verified.");
});

test("native adapter applies different served presentations without changing pins", async () => {
  const first = createServedLessonHost({ ...deps(), getPrepared: () => delivery() });
  const secondScope = "learner-2:session-1";
  const second = createServedLessonHost({
    ...deps(() => secondScope, secondScope),
    getPrepared: () => delivery({
      learnerKey: "learner-2",
      profileRevision: "profile-2",
      presentation: {
        chunkSize: 2,
        readAloud: true,
        reducedMotion: true,
        focusMode: true,
        inputModes: ["aac"],
      },
      allowedModes: ["aac"],
    }),
  });
  const firstDelivery = await first.resolve(request, new AbortController().signal);
  const secondRequest = { ...request, learnerKey: "learner-2", profileRevision: "profile-2" };
  const secondDelivery = await second.resolve(secondRequest, new AbortController().signal);
  expect(firstDelivery).toMatchObject(pins);
  expect(secondDelivery).toMatchObject({
    ...pins,
    learnerKey: "learner-2",
    profileRevision: "profile-2",
  });
  expect(firstDelivery.objectiveId).toBe(secondDelivery.objectiveId);
  expect(firstDelivery.rubricId).toBe(secondDelivery.rubricId);
  expect(firstDelivery.allowedModes).not.toEqual(secondDelivery.allowedModes);
  expect(firstDelivery.presentation).not.toEqual(secondDelivery.presentation);
});

test("native ports load resume drafts and reject unacknowledged saves", async () => {
  const loaded = createStudioPorts({
    ...deps(),
    getPrepared: () => ({ resume: { drafts: { "step-1": { draft: session } } } }),
  });
  await expect(loaded.load("key")).resolves.toEqual(session);

  jest.mocked(saveLessonShellTaskDraft).mockResolvedValue({ status: "error" } as never);
  const ports = createStudioPorts({
    ...deps(),
    getPrepared: () => ({
      taskBinding: { itemKey: "item-1", itemVersion: 1, planVersion: 1 },
      resume: { drafts: { "step-1": { revision: 1 } } },
    }),
  });
  await expect(ports.save("key", session)).rejects.toThrow("Studio work could not be saved.");
});

test("native check sends the server payload and maps a non-independent receipt to review", async () => {
  jest.mocked(answerLessonShellStep).mockResolvedValue({
    status: "success",
    data: { feedback: "Keep practicing.", receipt: { eventType: "answer_correct" }, masteryDelta: 1 },
  } as never);
  const taskBinding = { itemKey: "item-1", itemVersion: 1, planVersion: 1 };
  const domainResponse = { schema: "studio-task@v1", value: {} };
  const ports = createStudioPorts({
    ...deps(),
    randomUUID: () => "event-1",
    getPrepared: () => ({ inputMode: "type", domainResponse, taskBinding }),
  });
  const result = await ports.check(studio, session.work, { key: "key", hintUsed: true });
  const [sessionId, payload, signal] = jest.mocked(answerLessonShellStep).mock.calls[0]!;
  expect(sessionId).toBe("session-1");
  expect(payload).toEqual({
    stepId: "step-1",
    response: { studioWork: session.work },
    hintsUsed: 1,
    inputMode: "type",
    clientEventId: "event-1",
    domainResponse,
    taskBinding,
  });
  expect(signal).toBeInstanceOf(AbortSignal);
  expect(result).toEqual({ status: "review", message: "Keep practicing." });
});

test("native ports drop a late check after learner scope changes", async () => {
  let current = "learner-1:session-1";
  let resolve: ((value: unknown) => void) | undefined;
  jest.mocked(answerLessonShellStep).mockReturnValue(
    new Promise((done) => { resolve = done; }) as never,
  );
  const ports = createStudioPorts({
    ...deps(() => current),
    getPrepared: () => ({
      inputMode: "type",
      domainResponse: { schema: "studio-task@v1", value: {} },
      taskBinding: { itemKey: "item-1", itemVersion: 1, planVersion: 1 },
    }),
  });
  const pending = ports.check(studio, session.work, { key: "key", hintUsed: false });
  current = "learner-2:session-2";
  ports.dispose();
  expect(jest.mocked(answerLessonShellStep).mock.calls[0]?.[2]?.aborted).toBe(true);
  resolve?.({ status: "success", data: { feedback: "late", receipt: { evidence: "independent" } } });
  await expect(pending).rejects.toThrow("Request cancelled.");
});
