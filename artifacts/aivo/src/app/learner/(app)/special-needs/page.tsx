import styles from "@/app/learner/inner-pages.module.css";
import { getCurrentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { SpecialNeedsExperience } from "@/components/learner/SpecialNeedsExperience";

// Learner-facing: the signed-in learner participates in their OWN session (self-scoped on the server).
export default async function LearnerSpecialNeedsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <div className={styles.page}><SpecialNeedsExperience learnerId={user.id} /></div>;
}
