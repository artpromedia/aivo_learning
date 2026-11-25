import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { HOMEWORK_CAPTURE_CLIENT_BUILD } from "@aivo/stage-runtime";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveLearnerSpeechCaptureEligibility } from "@/server/services/learner-stage-config";
import { HomeworkSessionClient } from "@/components/learner/HomeworkSessionClient";

/** Guided homework working surface: works through ONE uploaded assignment. */
export default async function HomeworkSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ assignmentId: string }>;
  searchParams?: Promise<{ confirmedItems?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { assignmentId } = await params;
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
      <HomeworkSessionClient
        learnerId={user.id}
        assignmentId={assignmentId}
        speechCaptureEnabled={eligibility.speechCaptureEnabled}
        confirmedItemsJson={query.confirmedItems}
      />
    </div>
  );
}
