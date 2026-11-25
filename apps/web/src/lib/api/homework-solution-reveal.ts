import type { HomeworkSolutionRevealResponse, ID, Result } from "../contracts/types";
import { viaServiceWrite } from "./wire/transport";

function unavailable<T>(code: string, message: string, ref: string): Promise<Result<T>> {
  return Promise.resolve({ status: "error", error: { code, message, ref } });
}

export const revealHomeworkSolution = (
  sessionId: ID,
  request: { itemNumber: string; questionRevision: number; questionId?: string; locale: string },
) =>
  viaServiceWrite<HomeworkSolutionRevealResponse, HomeworkSolutionRevealResponse>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/solution-reveal`,
    { method: "POST", body: request },
    (wire) => wire,
    () => unavailable("TUTOR_SERVICE_UNCONFIGURED", "The solution is unavailable right now.", "AIVO-TUTOR-503"),
  );
