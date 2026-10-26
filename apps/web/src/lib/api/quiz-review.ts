import type { QuizQuestion, Result, TeacherQuiz } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export interface ReviewedQuizSubmission {
  id: string;
  learnerId: string;
  quizId: string;
  status: string;
  score: number;
  maxScore: number;
  pctCorrect: number;
  submittedAt: string | null;
  gradedAt: string | null;
}
export interface QuizSubmissionReviewDetail {
  quiz: TeacherQuiz;
  learner: { id: string; name: string };
  submission: ReviewedQuizSubmission;
  questions: QuizQuestion[];
  responses: { id: string; questionId: string; response: string | null; isCorrect: boolean | null; pointsEarned: number }[];
  version: string;
  questionSource: "current_authored_questions";
  canReview: boolean;
  reviewBlockedReason: "submission_not_pending" | "question_set_changed" | null;
}
export interface QuizSubmissionReviewReceipt {
  submission: ReviewedQuizSubmission;
  version: string;
  deduped: boolean;
}

const unavailable = <T>(): Promise<Result<T>> => Promise.resolve({
  status: "error", error: { code: "FAMILY_SERVICE_UNAVAILABLE", message: "Quiz review is unavailable right now.", ref: "AIVO-FAMILY-503" },
});
const path = (quizId: string, submissionId: string) => `/api/family/teacher/quizzes/${encodeURIComponent(quizId)}/submissions/${encodeURIComponent(submissionId)}`;

/** The exact record is required; failure never substitutes a different quiz/learner. */
export const getTeacherQuizSubmission = (quizId: string, submissionId: string) =>
  viaService<QuizSubmissionReviewDetail, QuizSubmissionReviewDetail>("family", path(quizId, submissionId), (wire) => wire, unavailable<QuizSubmissionReviewDetail>);

/** Retain this version/key through an uncertain retry; rotate the key for edited scores. */
export const reviewTeacherQuizSubmission = (
  quizId: string,
  submissionId: string,
  scores: { responseId: string; pointsEarned: number }[],
  options: { version: string; idempotencyKey: string },
) => viaServiceWrite<QuizSubmissionReviewReceipt, QuizSubmissionReviewReceipt>(
  "family", `${path(quizId, submissionId)}/review`,
  { method: "POST", body: { scores }, headers: { "If-Match": options.version, "Idempotency-Key": options.idempotencyKey } },
  (wire) => wire, unavailable<QuizSubmissionReviewReceipt>,
);
