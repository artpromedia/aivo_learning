import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ReceiptToastProvider } from "@/components/adaptive/ReceiptToast";
import { TodayGate } from "@/components/learner/today/TodayGate";

export default async function LearnerHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  // Day-One Adaptive Intelligence (design_handoff_aivo_day_one_intelligence
  // LEARNER-TODAY-01): the Today plan renders when the plan service serves a
  // real plan; otherwise TodayGate falls back to the W1 real-lesson-state
  // home (Role Home Framework) unchanged — the legacy static quest page
  // stays gone, and nothing here fabricates a plan.
  return (
    <ReceiptToastProvider>
      <TodayGate userId={user.id} name={user.name} />
    </ReceiptToastProvider>
  );
}
