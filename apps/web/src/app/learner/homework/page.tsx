import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { HomeworkIntakeClient } from "@/components/learner/HomeworkIntakeClient";

/**
 * Homework mode entry: intake → subject detection → the subject tutor's
 * lesson shell in homework mode (guardrails on). Assignment-specific help
 * remains at /learner/homework/[assignmentId].
 */
export default async function HomeworkHelperPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <HomeworkIntakeClient learnerId={user.id} />;
}
