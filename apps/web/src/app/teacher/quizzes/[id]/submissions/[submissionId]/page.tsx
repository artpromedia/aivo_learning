import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import QuizSubmissionReviewClient from "@/components/teacher/QuizSubmissionReviewClient";

export default async function TeacherQuizSubmissionPage({
  params,
}: {
  params: Promise<{ id: string; submissionId: string }>;
}) {
  const { id, submissionId } = await params;
  return <TeacherSurface><QuizSubmissionReviewClient quizId={id} submissionId={submissionId} /></TeacherSurface>;
}
