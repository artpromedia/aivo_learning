import { afterEach, describe, expect, it, vi } from "vitest";

const { viaServiceWrite } = vi.hoisted(() => ({
  viaServiceWrite: vi.fn(),
}));
vi.mock("./wire/transport", () => ({ viaServiceWrite }));

import { revealHomeworkSolution } from "./homework-solution-reveal";

afterEach(() => vi.clearAllMocks());

describe("revealHomeworkSolution", () => {
  it("posts to the session reveal route with the exact revision-keyed request", async () => {
    const request = {
      itemNumber: "2",
      questionRevision: 4,
      questionId: "question-2",
      locale: "en",
    };
    viaServiceWrite.mockResolvedValue({ status: "success", data: { solutionReveal: {} } });

    await revealHomeworkSolution("session /1", request);

    expect(viaServiceWrite).toHaveBeenCalledWith(
      "tutor",
      "/api/tutors/homework/session/session%20%2F1/solution-reveal",
      { method: "POST", body: request },
      expect.any(Function),
      expect.any(Function),
    );
  });
});
