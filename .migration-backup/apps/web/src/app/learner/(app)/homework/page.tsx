import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { HomeworkIntakeClient } from "@/components/learner/HomeworkIntakeClient";

/**
 * Homework mode entry: intake → subject detection → the subject tutor's
 * lesson shell in homework mode (guardrails on). Assignment-specific help
 * remains at /learner/homework/[assignmentId].
 */
export default async function HomeworkHelperPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  let speechCaptureEnabled = false;
  if (flags.stageRealSpeechCapture && user.tenantId) {
    const db = await getDb();
    speechCaptureEnabled = await hasSpeechCaptureConsent(db, user.tenantId, user.id);
  }
  return (
    <div className={styles.page}>
    <HomeworkIntakeClient
      learnerId={user.id}
      speechCaptureEnabled={speechCaptureEnabled}
    />
      </div>
  );
}
