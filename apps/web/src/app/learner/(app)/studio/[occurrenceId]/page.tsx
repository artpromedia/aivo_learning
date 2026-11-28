import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { StudioSequenceClient } from "@/components/learner/studio/StudioSequenceClient";

export default async function LearnerStudioPage({ params, searchParams }: {
  params: Promise<{ occurrenceId: string }>;
  searchParams: Promise<{ assignmentId?: string; expectedGenerationId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "learner") redirect("/learner");
  const [{ occurrenceId }, query] = await Promise.all([params, searchParams]);
  const unifiedStudioEnabled = process.env.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO === "true";
  return <div className={styles.page}><StudioSequenceClient learnerId={user.id} tenantId={user.tenantId ?? ""} occurrenceId={occurrenceId}
    assignmentId={query.assignmentId} expectedGenerationId={query.expectedGenerationId} unifiedStudioEnabled={unifiedStudioEnabled} /></div>;
}
