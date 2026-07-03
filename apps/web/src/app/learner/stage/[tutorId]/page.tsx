import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LessonShellClient } from "@/components/learner/lesson-shell/LessonShellClient";

/**
 * The learner tutor stage — the Adaptive Lesson Shell (design handoff
 * specs/01). Tapping a tutor never lands on a bare chat input: the shell
 * prepares a structured six-stage lesson (or an explicit setup state)
 * through the lesson-shell runtime. `?mode=homework` opens the same tutor's
 * shell in homework mode (intake-first, guardrails on).
 */
export default async function TutorStagePage({
  params,
  searchParams,
}: {
  params: Promise<{ tutorId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { tutorId } = await params;
  const { mode } = await searchParams;
  return (
    <LessonShellClient
      learnerId={user.id}
      tutorSlug={tutorId}
      mode={mode === "homework" ? "homework" : "lesson"}
    />
  );
}
