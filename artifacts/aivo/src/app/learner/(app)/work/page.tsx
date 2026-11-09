import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { WorkFeedClient } from "@/components/learner/work/WorkFeedClient";

/**
 * /learner/work (design handoff D10, board 4b): the merged work surface.
 *
 * Synced classwork, AIVO-native homework and teacher quizzes in ONE list, so
 * "what do I have to do?" has a single answer instead of three. The data
 * sources stay separate and each row says where it came from; nothing is
 * merged that the learner would have to un-merge in their head.
 *
 * /learner/classwork redirects here. /learner/homework stays the capture and
 * intake surface (this feed links to it), and both item-detail routes keep
 * working exactly as they did.
 */
export default async function LearnerWorkPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <div className={styles.page}><WorkFeedClient learnerId={user.id} learningExperienceFlags={flags} /></div>;
}
