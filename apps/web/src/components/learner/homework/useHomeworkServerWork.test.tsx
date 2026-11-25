// @vitest-environment jsdom

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeworkProblem, HomeworkWorkRecord, HomeworkWorkView } from "@/lib/contracts/types";
import type { HomeworkSessionStateSnapshot } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  getHomeworkSessionState: vi.fn(),
  getHomeworkWork: vi.fn(),
  rebindHomeworkWork: vi.fn(),
  saveHomeworkWork: vi.fn(),
}));

import * as api from "@/lib/api";
import { useHomeworkServerWork } from "./useHomeworkServerWork";

const problem: HomeworkProblem = {
  problem_number: 1,
  questionId: "question-1",
  questionRevision: 2,
  adapted: "What is one half of six?",
};
const sessionWork: HomeworkWorkView = {
  adapter: "homework-step/v1",
  contract: "learner-work/v1",
  attemptId: "attempt-1",
  items: {},
};

function record(workRevision: number, overrides: Partial<HomeworkWorkRecord> = {}): HomeworkWorkRecord {
  return {
    workId: `work-${workRevision}`,
    workRevision,
    itemNumber: "1",
    attemptId: "attempt-1",
    savedAt: "2026-08-25T00:00:00.000Z",
    questionId: "question-1",
    questionRevision: 2,
    current: true,
    rebindRequired: false,
    value: { contractVersion: "learner-work/v1", disposition: "response", parts: [] },
    receipt: { status: "draft", reasonCode: null, revision: workRevision },
    steps: [],
    rebinds: [],
    ...overrides,
  };
}

let root: Root | null = null;
let host: HTMLElement;
let current: ReturnType<typeof useHomeworkServerWork>;

function Harness({ onSessionState }: { onSessionState?: (value: HomeworkSessionStateSnapshot) => void }) {
  current = useHomeworkServerWork({
    sessionId: "session-1",
    sessionWork,
    assignmentId: "assignment-1",
    learnerId: "learner-1",
    problems: [problem],
    onSessionState,
  });
  return null;
}

async function mount(onSessionState?: (value: HomeworkSessionStateSnapshot) => void) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<Harness onSessionState={onSessionState} />));
  await act(async () => {});
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.getHomeworkWork).mockResolvedValue({ status: "success", data: { items: {} } } as never);
  vi.mocked(api.getHomeworkSessionState).mockResolvedValue({ status: "success", data: { sessionId: "session-1" } } as never);
  vi.mocked(api.saveHomeworkWork).mockImplementation(async (_sessionId, input) => ({
    status: "success",
    data: { work: record(input.baseRevision + 1, { value: input.value }) },
  }) as never);
  vi.mocked(api.rebindHomeworkWork).mockImplementation(async (_sessionId, input) => ({
    status: "success",
    data: { work: record(input.baseRevision + 1, { questionId: input.questionId, questionRevision: input.questionRevision }) },
  }) as never);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe("useHomeworkServerWork", () => {
  it("serializes same-item saves and advances baseRevision only from acknowledgements", async () => {
    await mount();
    const first = {
      selectedChoiceIndex: 1,
      answerText: "three",
      notes: "six divided into two equal groups",
    };
    await act(async () => {
      current.schedule(problem, 0, first, true);
      await current.flushItem(problem, 0);
    });
    await act(async () => {
      current.schedule(problem, 0, { ...first, notes: "I split six evenly" }, true);
      await current.flushItem(problem, 0);
    });

    const calls = vi.mocked(api.saveHomeworkWork).mock.calls;
    expect(calls.map(([, input]) => input.baseRevision)).toEqual([0, 1]);
    expect(calls[0]?.[1].value.parts).toContainEqual({
      kind: "typed_step",
      id: "work-notes",
      text: "six divided into two equal groups",
    });
    expect(calls[0]?.[1].value.parts).toContainEqual({
      kind: "selection",
      id: "selected-choice",
      surfaceId: "homework-choice",
      ids: ["choice-1"],
    });
  });

  it("reloads stale work and retries the learner's draft against the acknowledged saved revision", async () => {
    await mount();
    vi.mocked(api.saveHomeworkWork)
      .mockResolvedValueOnce({ status: "error", error: { code: "stale_work_revision" } } as never)
      .mockResolvedValueOnce({ status: "success", data: { work: record(5) } } as never);
    vi.mocked(api.getHomeworkWork).mockResolvedValue({
      status: "success",
      data: { items: { "1": record(4) } },
    } as never);
    const draft = { selectedChoiceIndex: null, answerText: "three", notes: "split six in half" };

    await act(async () => {
      current.schedule(problem, 0, draft, true);
      await current.flushItem(problem, 0);
    });
    expect(current.conflicts["1"]?.workRevision).toBe(4);

    await act(async () => {
      await current.retryMine(problem, 0, draft);
    });
    expect(vi.mocked(api.saveHomeworkWork).mock.calls[1]?.[1].baseRevision).toBe(4);
    expect(current.conflicts["1"]).toBeUndefined();
  });

  it("rebinds only against the corrected question identity and latest work revision", async () => {
    const oldRecord = record(7, {
      questionId: "question-old",
      questionRevision: 1,
      current: false,
      rebindRequired: true,
    });
    const withOldWork = { ...sessionWork, items: { "1": oldRecord } };
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root!.render(
      <RebindHarness sessionWork={withOldWork} />,
    ));
    await act(async () => {});

    await act(async () => {
      await current.rebind({ ...problem, questionId: "question-new", questionRevision: 3 }, 0);
    });
    expect(api.rebindHomeworkWork).toHaveBeenCalledWith("session-1", {
      itemNumber: "1",
      questionRevision: 3,
      questionId: "question-new",
      baseRevision: 7,
    });
  });

  it("passes the refreshed session snapshot to its owner after a stale question revision", async () => {
    const onSessionState = vi.fn();
    await mount(onSessionState);
    vi.mocked(api.saveHomeworkWork).mockResolvedValue({
      status: "error",
      error: { code: "stale_question_revision" },
    } as never);
    const updated = {
      sessionId: "session-1",
      adaptedProblems: [{ ...problem, adapted: "A corrected prompt" }],
      work: sessionWork,
    };
    vi.mocked(api.getHomeworkSessionState).mockResolvedValue({ status: "success", data: updated } as never);

    await act(async () => {
      current.schedule(problem, 0, { selectedChoiceIndex: null, answerText: "try", notes: "" }, true);
      await current.flushItem(problem, 0);
    });
    expect(onSessionState).toHaveBeenCalledWith(updated);
  });
});

function RebindHarness({ sessionWork: initialWork }: { sessionWork: HomeworkWorkView }) {
  current = useHomeworkServerWork({
    sessionId: "session-1",
    sessionWork: initialWork,
    assignmentId: "assignment-1",
    learnerId: "learner-1",
    problems: [{ ...problem, questionId: "question-new", questionRevision: 3 }],
  });
  return null;
}
