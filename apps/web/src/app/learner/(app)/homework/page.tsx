import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { HOMEWORK_CAPTURE_CLIENT_BUILD } from "@aivo/stage-runtime";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveLearnerSpeechCaptureEligibility } from "@/server/services/learner-stage-config";
import { HomeworkIntakeClient } from "@/components/learner/HomeworkIntakeClient";

/**
 * Homework mode entry: intake → subject detection → the subject tutor's
 * lesson shell in homework mode (guardrails on). Assignment-specific help
 * remains at /learner/homework/[assignmentId].
 */
export default async function HomeworkHelperPage({
  searchParams,
}: {
  searchParams?: Promise<{ assignmentId?: string; highlightItemIndex?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const query = searchParams ? await searchParams : {};
  let locale = "en-US";
  try {
    locale = await getLocale();
  } catch {
    locale = "en-US";
  }
  const eligibility = await resolveLearnerSpeechCaptureEligibility(
    {
      userId: user.id,
      role: user.role,
      tenantId: user.tenantId,
      accessToken: (user as { accessToken?: string | null }).accessToken ?? null,
    },
    {
      locale,
      captureBuild: HOMEWORK_CAPTURE_CLIENT_BUILD,
    },
  );
  return (
    <div className={styles.page}>
      <HomeworkIntakeClient
        learnerId={user.id}
        speechCaptureEnabled={eligibility.speechCaptureEnabled}
        initialAssignmentId={query.assignmentId}
        highlightItemIndex={
          typeof query.highlightItemIndex === "string" && /^\d+$/.test(query.highlightItemIndex)
            ? Number(query.highlightItemIndex)
            : undefined
        }
      />
    </div>
  );
}
