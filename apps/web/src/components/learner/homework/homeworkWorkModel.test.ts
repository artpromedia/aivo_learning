import { describe, expect, it } from "vitest";
import type { HomeworkWorkRecord } from "@/lib/contracts/types";
import { buildHomeworkWorkEnvelope, homeworkWorkDraftOf } from "./homeworkWorkModel";

describe("homeworkWorkModel", () => {
  it("keeps a selected choice, typed answer, and work notes in one learner-work envelope", () => {
    const envelope = buildHomeworkWorkEnvelope({
      selectedChoiceIndex: 1,
      answerText: "one quarter",
      notes: "I divided the pizza into four equal parts",
    });

    expect(envelope).toEqual({
      contractVersion: "learner-work/v1",
      disposition: "response",
      responseMode: "type",
      parts: [
        { kind: "typed_step", id: "answer", text: "one quarter" },
        { kind: "typed_step", id: "work-notes", text: "I divided the pizza into four equal parts" },
        {
          kind: "selection",
          id: "selected-choice",
          surfaceId: "homework-choice",
          ids: ["choice-1"],
        },
      ],
    });
  });

  it("hydrates selection, answer, and notes without replacing one another", () => {
    const record = {
      value: {
        contractVersion: "learner-work/v1",
        disposition: "response",
        responseMode: "type",
        parts: [
          { kind: "typed_step", id: "answer", text: "one quarter" },
          { kind: "typed_step", id: "work-notes", text: "four equal parts" },
          { kind: "selection", id: "selected-choice", ids: ["choice-1"] },
        ],
      },
    } as unknown as HomeworkWorkRecord;

    expect(homeworkWorkDraftOf(record, 3)).toEqual({
      selectedChoiceIndex: 1,
      answerText: "one quarter",
      notes: "four equal parts",
    });
  });
});
