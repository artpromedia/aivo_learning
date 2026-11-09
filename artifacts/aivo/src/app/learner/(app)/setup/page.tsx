import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { MyLearningSetup } from "@/components/learner/setup/MyLearningSetup";

/**
 * /learner/setup, My Learning Setup (design handoff D4, board 3a).
 *
 * The learner's own preference surface, and the destination the learner nav
 * "settings" row now points at. The old /learner/settings route redirects
 * here: what used to live there was an adult-style name and email form
 * writing to identity-svc, which is not a thing a learner needs and not a
 * thing this product asks a child to maintain.
 *
 * The learner id is the signed-in user id. assessment-svc canonicalizes
 * either the learners row id or the user id, so this is the same identity the
 * mobile client writes with.
 */
export default async function LearnerSetupPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <div className={styles.page}><MyLearningSetup learnerId={user.id} /></div>;
}
