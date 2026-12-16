import { PreparationInvites } from "@/components/prelearner/PreparationInvites";
import { redirect } from "next/navigation";
import { getCurrentUser, getSession } from "@/lib/auth/session";
import { learnerStageEnabled } from "@/server/services/learner-stage-config";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";
import { ReceiptToastProvider } from "@/components/adaptive/ReceiptToast";
import { TodayGate } from "@/components/learner/today/TodayGate";

export default async function LearnerHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Day-One Adaptive Intelligence (design_handoff_aivo_day_one_intelligence
  // LEARNER-TODAY-01): the Today plan renders when the plan service serves a
  // real plan; otherwise TodayGate falls back to the real-lesson-state home
  // (Role Home Framework) unchanged — the legacy static quest page stays
  // gone, and nothing here fabricates a plan. holidayPlans (syllabus-sync
  // S5) gates the fallback home's Today holiday card and rides through the
  // gate untouched; the home still resolves its own presentation through
  // useLearnerPresentation — nothing about support level, profile or age
  // band is decided here on the server.
  const session = await getSession();
  const [flags, initialStageEnabled] = await Promise.all([
    resolveWebTenantFlags(user.tenantId),
    learnerStageEnabled(session),
  ]);
  const account = session?.impersonator as { userId?: string } | undefined;
  return (
    <ReceiptToastProvider>
      {user.role === "learner" ? <PreparationInvites learnerId={user.id} /> : null}
      <TodayGate
        initialStageEnabled={initialStageEnabled}
        scope={user.role === "learner" && user.tenantId ? { accountId: account?.userId ?? user.id, tenantId: user.tenantId, learnerId: user.id } : undefined}
        userId={user.id}
        name={user.name}
        holidayPlans={flags.holidayPlans}
        classroomLiveSessions={flags.classroomLiveSessions}
        learningExperienceFlags={flags}
      />
    </ReceiptToastProvider>
  );
}
