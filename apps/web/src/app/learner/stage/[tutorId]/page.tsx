import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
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
  // ADR-003 §1: real microphone capture on speak steps is gated behind the
  // enterprise flag until the guardian-consent flow exists. Default off →
  // the simulated recording + tap-counts-too experience.
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return (
    <LessonShellClient
      learnerId={user.id}
      tutorSlug={tutorId}
      mode={mode === "homework" ? "homework" : "lesson"}
      realSpeechCapture={flags.stageRealSpeechCapture}
    />
  );
}
