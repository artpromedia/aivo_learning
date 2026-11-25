import { expect, test } from "@jest/globals";
import type { HomeworkWorkRecord } from "@/lib/contracts/types";
import { buildHomeworkWorkEnvelope, homeworkWorkDraftOf } from "@/components/learner/homework/homeworkWorkModel";

test("native choice selection keeps typed work notes in the same server envelope", () => {
  const value = buildHomeworkWorkEnvelope({
    selectedChoiceIndex: 2,
    answerText: "",
    notes: "I counted five equal groups",
  });

  expect(value.parts).toContainEqual({ kind: "typed_step", id: "work-notes", text: "I counted five equal groups" });
  expect(value.parts).toContainEqual({
    kind: "selection",
    id: "selected-choice",
    surfaceId: "homework-choice",
    ids: ["choice-2"],
  });
  expect(homeworkWorkDraftOf({
    workId: "work-1",
    workRevision: 2,
    itemNumber: "1",
    attemptId: "attempt-1",
    savedAt: "2026-08-25T00:00:00.000Z",
    questionId: "question-1",
    questionRevision: 3,
    current: true,
    rebindRequired: false,
    value,
    receipt: { status: "draft", reasonCode: null, revision: 2 },
    steps: [],
    rebinds: [],
  } satisfies HomeworkWorkRecord, 4)).toEqual({
    selectedChoiceIndex: 2,
    answerText: "",
    notes: "I counted five equal groups",
  });
});
