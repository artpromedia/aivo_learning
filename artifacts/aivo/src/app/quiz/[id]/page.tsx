import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { QuizRunnerClient } from "@/components/learner/work/QuizRunnerClient";

/**
 * /quiz/[id]: the take-quiz surface (design handoff D10, board 4d).
 *
 * This route sits outside the learner (app) route group on purpose: a quiz
 * link is shared and followed directly, and the runner owns the whole frame
 * while it is open. It is a server component only to resolve WHO is taking
 * the quiz, because the in-flight attempt (answers plus the questions the
 * learner marked to come back to) is stored per learner and the local
 * attempt route is learner-self in both directions.
 *
 * A non-learner session can still open and read a quiz; it simply has no
 * attempt of its own to save, so the runner is told there is no learner and
 * never writes one.
 */
export default async function TakeQuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <QuizRunnerClient quizId={id} learnerId={user.role === "learner" ? user.id : null} />;
}
