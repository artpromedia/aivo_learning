import QuizSubmissionReviewClient from "@/components/teacher/QuizSubmissionReviewClient";

export default async function TeacherQuizSubmissionPage({
  params,
}: {
  params: Promise<{ id: string; submissionId: string }>;
}) {
  const { id, submissionId } = await params;
  return <QuizSubmissionReviewClient quizId={id} submissionId={submissionId} />;
}
