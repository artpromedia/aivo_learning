import { beforeEach, describe, expect, it, vi } from "vitest";
const { read, write } = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("../wire/transport", () => ({ viaService: read, viaServiceWrite: write }));
import { getTeacherQuizSubmission, reviewTeacherQuizSubmission } from "../quiz-review";

describe("shared exact-submission adapter", () => {
  beforeEach(() => { read.mockReset(); write.mockReset(); });
  it("encodes both record identifiers and preserves exact read/refusal results", async () => {
    const denied = { status: "error", error: { code: "no_relationship" } };
    read.mockResolvedValue(denied);
    expect(await getTeacherQuizSubmission("quiz/a", "submission?b")).toBe(denied);
    expect(read.mock.calls[0].slice(0, 2)).toEqual(["family", "/api/family/teacher/quizzes/quiz%2Fa/submissions/submission%3Fb"]);
    const detail = { learner: { id: "B" }, submission: { id: "exact" }, version: "original" };
    expect(read.mock.calls[0][2](detail)).toBe(detail);
    expect((await read.mock.calls[0][3]()).status).toBe("error");
  });
  it("keeps explicit scores, If-Match and the same operation key across retry", async () => {
    const scores = [{ responseId: "response", pointsEarned: 0.5 }];
    const options = { version: "quiz-review-v1:digest", idempotencyKey: "stable-key" };
    const receipt = { status: "success", data: { submission: { id: "exact" }, deduped: true } };
    write.mockResolvedValue(receipt);
    for (let attempt = 0; attempt < 2; attempt++) expect(await reviewTeacherQuizSubmission("quiz", "submission", scores, options)).toBe(receipt);
    expect(write).toHaveBeenCalledTimes(2);
    for (const call of write.mock.calls) {
      expect(call.slice(0, 3)).toEqual(["family", "/api/family/teacher/quizzes/quiz/submissions/submission/review", {
        method: "POST", body: { scores }, headers: { "If-Match": options.version, "Idempotency-Key": options.idempotencyKey },
      }]);
      expect(call[3](receipt.data)).toBe(receipt.data);
      expect((await call[4]()).status).toBe("error");
    }
  });
});
