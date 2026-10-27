import { describe, expect, it } from "vitest";
import { reviewKeyAfterEdit, reviewRecoveryFor } from "./QuizSubmissionReviewClient";

const error = (code: string, details?: Record<string, unknown>) => ({ code, message: "transport", details }) as never;

describe("quiz submission review recovery", () => {
  it.each([
    ["SVC_400", undefined, "validation"],
    ["SVC_403", undefined, "forbidden"],
    ["SVC_404", undefined, "not_found"],
    ["SVC_409", { body: { error: "idempotency_key_conflict" } }, "idempotency_conflict"],
    ["SVC_409", { body: { error: "submission_not_pending" } }, "submission_not_pending"],
    ["SVC_409", { body: { error: "question_set_changed" } }, "question_set_changed"],
    ["VERSION_CONFLICT", undefined, "version_conflict"],
    ["SVC_412", undefined, "version_conflict"],
    ["SVC_428", undefined, "version_required"],
    ["REQUEST_TIMEOUT", undefined, "uncertain"],
    ["SVC_500", undefined, "uncertain"],
  ] as const)("maps %s to %s", (code, details, expected) => {
    expect(reviewRecoveryFor(error(code, details))).toBe(expected);
  });

  it("reuses the key for an unchanged retry and rotates after an edit", () => {
    const original = "operation-key";
    expect(reviewKeyAfterEdit(original, { response: 2 }, "response", 2)).toBe(original);
    expect(reviewKeyAfterEdit(original, null, "response", 3)).toBe(original);
    expect(reviewKeyAfterEdit(original, { response: 2 }, "response", 3)).not.toBe(original);
  });
});
