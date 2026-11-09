import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { HomeworkSessionClient } from "@/components/learner/HomeworkSessionClient";

/** Guided homework working surface: works through ONE uploaded assignment. */
export default async function HomeworkSessionPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { assignmentId } = await params;
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  let speechCaptureEnabled = false;
  if (flags.stageRealSpeechCapture && user.tenantId) {
    const db = await getDb();
    speechCaptureEnabled = await hasSpeechCaptureConsent(db, user.tenantId, user.id);
  }
  return (
    <div className={styles.page}>
    <HomeworkSessionClient
      learnerId={user.id}
      assignmentId={assignmentId}
      speechCaptureEnabled={speechCaptureEnabled}
    />
      </div>
  );
}
